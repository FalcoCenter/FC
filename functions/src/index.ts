import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { setGlobalOptions } from "firebase-functions/v2";
import { quantity, money, weightedAverageCost, canAdvanceRepairStatus, canAdvanceStoreOrderStatus } from "./domain";

// Firebase Functions backend for Falco Tech business operations.
initializeApp();
setGlobalOptions({ region: "europe-west1", maxInstances: 10 });
const db = getFirestore();

type Role = "owner" | "assistant_owner" | "sales" | "technician";
type Ctx = { uid: string; role: Role; name: string };
const allowed = (roles: Role[]) => async (request: any): Promise<Ctx> => {
  if (!request.auth) throw new HttpsError("unauthenticated", "سجّل الدخول أولاً.");
  if (!request.app) throw new HttpsError("failed-precondition", "App Check token مطلوب.");
  const userSnap = await db.doc(`users/${request.auth.uid}`).get();
  if (!userSnap.exists || userSnap.data()?.active !== true) throw new HttpsError("permission-denied", "الحساب غير مفعّل.");
  const user = userSnap.data()!;
  const role = user.role as Role;
  if (!roles.includes(role)) throw new HttpsError("permission-denied", "ليست لديك صلاحية لهذه العملية.");
  return { uid: request.auth.uid, role, name: String(user.displayName || "") };
};
const cleanText = (v: unknown, max = 180) => String(v ?? "").trim().slice(0, max);
const positive = (v: unknown) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw new HttpsError("invalid-argument", "القيمة يجب أن تكون أكبر من صفر.");
  return n;
};
const call = (handler: (request: any) => Promise<any>) => onCall({ enforceAppCheck: true }, handler);
const nextId = (prefix: string) => prefix + "-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
const audit = async (actor: Ctx, action: string, entityType: string, entityId: string, summary: string) => {
  await db.collection("activityLogs").add({ actorUid: actor.uid, actorName: actor.name, actorRole: actor.role, action, entityType, entityId, summary, createdAt: FieldValue.serverTimestamp() });
};

export const getMyProfile = call(async request => {
  const actor = await allowed(["owner", "assistant_owner", "sales", "technician"])(request);
  return { uid: actor.uid, role: actor.role, displayName: actor.name };
});

export const listStoreProducts = call(async () => {
  const snap = await db.collection("products").where("active", "==", true).orderBy("name").limit(100).get();
  return { products: snap.docs.map(d => { const p = d.data(); return { id: d.id, name: p.name, sku: p.sku, category: p.category, description: p.description, price: p.price, qty: p.qty, active: p.active }; }) };
});

export const createProduct = call(async request => {
  const actor = await allowed(["owner", "assistant_owner"])(request);
  const name = cleanText(request.data?.name);
  const sku = cleanText(request.data?.sku, 60);
  const minQty = Number(request.data?.minQty ?? 0);
  if (!Number.isSafeInteger(minQty) || minQty < 0) throw new HttpsError("invalid-argument", "حد التنبيه يجب أن يكون صفرًا أو عددًا صحيحًا موجبًا.");
  if (!name || !sku) throw new HttpsError("invalid-argument", "اسم المنتج والكود مطلوبان.");
  const ref = db.collection("products").doc();
  await db.runTransaction(async tx => {
    const duplicate = await tx.get(db.collection("products").where("sku", "==", sku).limit(1));
    if (!duplicate.empty) throw new HttpsError("already-exists", "كود المنتج مستخدم بالفعل.");
    tx.create(ref, {
      name, sku, category: cleanText(request.data?.category, 80), description: cleanText(request.data?.description, 500),
      price: money(request.data?.price), cost: money(request.data?.cost ?? 0), qty: 0,
      minQty, active: request.data?.active !== false,
      createdAt: FieldValue.serverTimestamp(), createdBy: actor.uid, updatedAt: FieldValue.serverTimestamp()
    });
  });
  await audit(actor, "product_created", "product", ref.id, "إضافة منتج جديد للمخزون");
  return { productId: ref.id };
});

export const receiveStock = call(async request => {
  const actor = await allowed(["owner", "assistant_owner"])(request);
  const productId = cleanText(request.data?.productId, 120);
  const qty = quantity(request.data?.qty);
  const unitCost = money(request.data?.unitCost ?? 0);
  const ref = db.collection("products").doc(productId);
  await db.runTransaction(async tx => {
    const p = await tx.get(ref);
    if (!p.exists) throw new HttpsError("not-found", "المنتج غير موجود.");
    const oldQty = Number(p.data()!.qty || 0), oldCost = Number(p.data()!.cost || 0);
    const weightedCost = weightedAverageCost(oldQty, oldCost, qty, unitCost);
    tx.update(ref, { qty: FieldValue.increment(qty), cost: Math.round(weightedCost * 100) / 100, updatedAt: FieldValue.serverTimestamp() });
    const movement = db.collection("stockMovements").doc();
    tx.create(movement, { productId, productName: p.data()!.name, type: "purchase_in", qty, unitCost, referenceType: "stock_receipt", referenceId: cleanText(request.data?.reference, 100), actorUid: actor.uid, actorName: actor.name, createdAt: FieldValue.serverTimestamp() });
  });
  await audit(actor, "stock_received", "product", productId, "إضافة كمية واردة للمخزون: " + qty);
  return { success: true };
});

export const createRepairJob = call(async request => {
  const actor = await allowed(["owner", "assistant_owner", "technician"])(request);
  const data = request.data || {};
  const customerName = cleanText(data.customerName);
  const phone = cleanText(data.phone, 30);
  const deviceType = cleanText(data.deviceType, 80), serviceType = cleanText(data.serviceType, 120);
  if (!customerName || !phone || !deviceType || !serviceType) throw new HttpsError("invalid-argument", "بيانات العميل والجهاز مطلوبة.");
  const id = nextId("REP");
  await db.collection("repairJobs").doc(id).set({
    jobNumber: id, customerName, phone, deviceType, serviceType, brand: cleanText(data.brand, 80), model: cleanText(data.model, 100),
    issue: cleanText(data.issue, 1500), diagnosis: "", status: "استلام الجهاز",
    estimatedCost: money(data.estimatedCost ?? 0), laborCost: 0, partsCost: 0, totalCost: 0,
    assignedTechnicianUid: cleanText(data.technicianUid, 128) || actor.uid,
    createdBy: actor.uid, createdByName: actor.name, createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(), history: [{ status: "استلام الجهاز", at: new Date().toISOString(), by: actor.uid }]
  });
  await audit(actor, "repair_created", "repair", id, "فتح طلب صيانة لجهاز " + deviceType);
  return { jobId: id };
});

export const updateRepairStatus = call(async request => {
  const actor = await allowed(["owner", "assistant_owner", "technician"])(request);
  const jobId = cleanText(request.data?.jobId, 120);
  const status = cleanText(request.data?.status, 80);
  const valid = ["استلام الجهاز", "قيد الفحص", "بانتظار موافقة العميل", "بانتظار قطع الغيار", "جاري الإصلاح", "اختبار الجودة", "جاهز للتسليم", "تم التسليم", "ملغي"];
  if (!valid.includes(status)) throw new HttpsError("invalid-argument", "حالة غير معتمدة.");
  const ref = db.collection("repairJobs").doc(jobId);
  await db.runTransaction(async tx => {
    const job = await tx.get(ref);
    if (!job.exists) throw new HttpsError("not-found", "طلب الصيانة غير موجود.");
    if (actor.role === "technician" && job.data()!.assignedTechnicianUid !== actor.uid) throw new HttpsError("permission-denied", "الطلب غير مسند إليك.");
    if (!canAdvanceRepairStatus(String(job.data()!.status), status)) throw new HttpsError("failed-precondition", "انتقال حالة الصيانة غير مسموح.");
    tx.update(ref, { status, updatedAt: FieldValue.serverTimestamp(), history: FieldValue.arrayUnion({ status, at: new Date().toISOString(), by: actor.uid, byName: actor.name }) });
  });
  await audit(actor, "repair_status_changed", "repair", jobId, "تحديث حالة الصيانة إلى " + status);
  return { success: true };
});

export const consumeRepairPart = call(async request => {
  const actor = await allowed(["owner", "assistant_owner", "technician"])(request);
  const jobId = cleanText(request.data?.jobId, 120);
  const productId = cleanText(request.data?.productId, 120);
  const qty = quantity(request.data?.qty);
  const jobRef = db.collection("repairJobs").doc(jobId);
  const productRef = db.collection("products").doc(productId);
  const partRef = db.collection("repairParts").doc();
  await db.runTransaction(async tx => {
    const [job, product] = await Promise.all([tx.get(jobRef), tx.get(productRef)]);
    if (!job.exists || !product.exists) throw new HttpsError("not-found", "طلب الصيانة أو قطعة الغيار غير موجودة.");
    if (actor.role === "technician" && job.data()!.assignedTechnicianUid !== actor.uid) throw new HttpsError("permission-denied", "لا يمكنك الصرف لهذا الطلب.");
    if (["تم التسليم", "ملغي"].includes(String(job.data()!.status))) throw new HttpsError("failed-precondition", "لا يمكن صرف قطع غيار لطلب مغلق.");
    const p = product.data()!;
    if (Number(p.qty) < qty) throw new HttpsError("failed-precondition", "الكمية المتاحة لا تكفي.");
    const unitCost = money(p.cost ?? 0);
    const total = unitCost * qty;
    tx.update(productRef, { qty: FieldValue.increment(-qty), updatedAt: FieldValue.serverTimestamp() });
    tx.create(partRef, { jobId, productId, productName: p.name, sku: p.sku, qty, unitCost, totalCost: total, actorUid: actor.uid, actorName: actor.name, createdAt: FieldValue.serverTimestamp() });
    const movement = db.collection("stockMovements").doc();
    tx.create(movement, { productId, productName: p.name, type: "repair_use", qty: -qty, unitCost, referenceType: "repair_job", referenceId: jobId, actorUid: actor.uid, actorName: actor.name, createdAt: FieldValue.serverTimestamp() });
    tx.update(jobRef, { partsCost: FieldValue.increment(total), totalCost: FieldValue.increment(total), updatedAt: FieldValue.serverTimestamp() });
  });
  await audit(actor, "repair_part_consumed", "repair", jobId, "صرف قطعة غيار من المخزون: " + productId + " × " + qty);
  return { success: true, repairPartId: partRef.id };
});

export const createSale = call(async request => {
  const actor = await allowed(["owner", "assistant_owner", "sales"])(request);
  const items = Array.isArray(request.data?.items) ? request.data.items : [];
  if (!items.length || items.length > 50) throw new HttpsError("invalid-argument", "أضف منتجات صحيحة للبيع.");
  if (new Set(items.map((x: any) => cleanText(x.productId, 120))).size !== items.length) throw new HttpsError("invalid-argument", "لا تكرر المنتج في نفس الفاتورة.");
  const saleRef = db.collection("sales").doc(nextId("SALE"));
  let saleTotal = 0;
  await db.runTransaction(async tx => {
    let total = 0;
    const normalized: any[] = [];
    for (const item of items) {
      const productId = cleanText(item.productId, 120), qty = quantity(item.qty);
      const ref = db.collection("products").doc(productId);
      const p = await tx.get(ref);
      if (!p.exists || p.data()!.active !== true) throw new HttpsError("not-found", "منتج غير متاح.");
      const product = p.data()!;
      if (Number(product.qty) < qty) throw new HttpsError("failed-precondition", "المخزون غير كافٍ للمنتج: " + product.name);
      const unitPrice = money(product.price), unitCost = money(product.cost ?? 0);
      total += unitPrice * qty;
      normalized.push({ ref, productId, name: product.name, sku: product.sku, qty, unitPrice, unitCost });
    }
    saleTotal = total;
    const paid = money(request.data?.paid ?? total);
    if (paid > total) throw new HttpsError("invalid-argument", "المبلغ المدفوع أكبر من إجمالي الفاتورة.");
    for (const item of normalized) {
      tx.update(item.ref, { qty: FieldValue.increment(-item.qty), updatedAt: FieldValue.serverTimestamp() });
      const movement = db.collection("stockMovements").doc();
      tx.create(movement, { productId: item.productId, productName: item.name, type: "sale_out", qty: -item.qty, unitCost: item.unitCost, referenceType: "sale", referenceId: saleRef.id, actorUid: actor.uid, actorName: actor.name, createdAt: FieldValue.serverTimestamp() });
    }
    tx.create(saleRef, { source: "pos", items: normalized.map(({ref, ...v}) => v), total, paid, due: total-paid, customerName: cleanText(request.data?.customerName, 150), customerPhone: cleanText(request.data?.customerPhone, 30), employeeUid: actor.uid, employeeName: actor.name, createdAt: FieldValue.serverTimestamp() });
  });
  await audit(actor, "sale_created", "sale", saleRef.id, "تسجيل فاتورة بيع بقيمة " + saleTotal);
  return { saleId: saleRef.id };
});

export const placeStoreOrder = call(async request => {
  const data = request.data || {};
  const items = Array.isArray(data.items) ? data.items : [];
  const customerName = cleanText(data.customerName), phone = cleanText(data.phone, 30), address = cleanText(data.address, 500);
  if (!customerName || !phone || !items.length || items.length > 30) throw new HttpsError("invalid-argument", "بيانات الطلب غير مكتملة.");
  if (new Set(items.map((x: any) => cleanText(x.productId, 120))).size !== items.length) throw new HttpsError("invalid-argument", "لا تكرر المنتج في نفس الطلب.");
  const orderRef = db.collection("storeOrders").doc(nextId("ORD"));
  const trackingCode = Math.random().toString(36).slice(2, 10).toUpperCase();
  await db.runTransaction(async tx => {
    let total = 0;
    const lines: any[] = [];
    for (const item of items) {
      const productId = cleanText(item.productId, 120), qty = quantity(item.qty), ref = db.collection("products").doc(productId);
      const snap = await tx.get(ref);
      if (!snap.exists || snap.data()!.active !== true) throw new HttpsError("not-found", "منتج غير متاح.");
      const p = snap.data()!;
      if (Number(p.qty) < qty) throw new HttpsError("failed-precondition", "الكمية غير متاحة: " + p.name);
      const unitPrice = money(p.price);
      total += unitPrice * qty;
      lines.push({ ref, productId, name: p.name, sku: p.sku, qty, unitPrice, unitCost: money(p.cost ?? 0) });
    }
    for (const line of lines) {
      tx.update(line.ref, { qty: FieldValue.increment(-line.qty), updatedAt: FieldValue.serverTimestamp() });
      const movement = db.collection("stockMovements").doc();
      tx.create(movement, { productId: line.productId, productName: line.name, type: "store_order_reserved", qty: -line.qty, unitCost: line.unitCost, referenceType: "store_order", referenceId: orderRef.id, createdAt: FieldValue.serverTimestamp() });
    }
    tx.create(orderRef, { customerName, phone, address, items: lines.map(({ref,...v})=>v), total, status: "جديد", statusHistory: [{ status: "جديد", at: new Date().toISOString() }], trackingCode, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
  });
  await db.collection("activityLogs").add({ actorUid: "customer", actorName: customerName, actorRole: "customer", action: "store_order_created", entityType: "store_order", entityId: orderRef.id, summary: "طلب جديد من Falco Store", createdAt: FieldValue.serverTimestamp() });
  return { orderId: orderRef.id, trackingCode };
});

export const trackStoreOrder = call(async request => {
  const code = cleanText(request.data?.trackingCode, 20).toUpperCase();
  const phone = cleanText(request.data?.phone, 30);
  if (!code || !phone) throw new HttpsError("invalid-argument", "رقم التتبع والهاتف مطلوبان.");
  const snap = await db.collection("storeOrders").where("trackingCode", "==", code).where("phone", "==", phone).limit(1).get();
  if (snap.empty) throw new HttpsError("not-found", "لم نعثر على الطلب بهذه البيانات.");
  const d = snap.docs[0].data();
  return { status: d.status, statusHistory: (d.statusHistory || []).map((h: any) => ({ status: h.status, at: h.at })), createdAt: d.createdAt?.toDate?.()?.toISOString?.() || null, items: (d.items || []).map((i: any) => ({ name: i.name, qty: i.qty, unitPrice: i.unitPrice })), total: d.total };
});

export const trackRepairJob = call(async request => {
  const jobId = cleanText(request.data?.jobId, 120), phone = cleanText(request.data?.phone, 30);
  if (!jobId || !phone) throw new HttpsError("invalid-argument", "رقم الطلب والهاتف مطلوبان.");
  const snap = await db.collection("repairJobs").doc(jobId).get();
  if (!snap.exists || snap.data()!.phone !== phone) throw new HttpsError("not-found", "لم نعثر على طلب الصيانة بهذه البيانات.");
  const d = snap.data()!;
  return { jobNumber: d.jobNumber, deviceType: d.deviceType, model: d.model, status: d.status, history: (d.history || []).map((h: any) => ({ status: h.status, at: h.at })) };
});

export const setStoreOrderStatus = call(async request => {
  const actor = await allowed(["owner", "assistant_owner", "sales"])(request);
  const orderId = cleanText(request.data?.orderId, 120), status = cleanText(request.data?.status, 60);
  if (!["قيد التجهيز", "جاهز للشحن", "تم الشحن"].includes(status)) throw new HttpsError("invalid-argument", "حالة طلب غير صالحة.");
  const ref = db.collection("storeOrders").doc(orderId);
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "طلب المتجر غير موجود.");
    const current = snap.data()!.status;
    if (!canAdvanceStoreOrderStatus(String(current), status)) throw new HttpsError("failed-precondition", "انتقال حالة طلب المتجر غير مسموح.");
    tx.update(ref, { status, updatedAt: FieldValue.serverTimestamp(), statusHistory: FieldValue.arrayUnion({ status, at: new Date().toISOString(), by: actor.uid, byName: actor.name }) });
  });
  await audit(actor, "store_order_status_changed", "store_order", orderId, "تحديث حالة طلب المتجر إلى " + status);
  return { success: true };
});

export const fulfillStoreOrder = call(async request => {
  const actor = await allowed(["owner", "assistant_owner", "sales"])(request);
  const orderId = cleanText(request.data?.orderId, 120), orderRef = db.collection("storeOrders").doc(orderId);
  const saleRef = db.collection("sales").doc(nextId("SALE"));
  await db.runTransaction(async tx => {
    const order = await tx.get(orderRef);
    if (!order.exists) throw new HttpsError("not-found", "طلب المتجر غير موجود.");
    const d = order.data()!;
    if (!["جاهز للشحن", "تم الشحن"].includes(d.status)) throw new HttpsError("failed-precondition", "يجب تجهيز الطلب وجعله جاهزاً للشحن قبل التسليم.");
    const paid = money(request.data?.paid ?? 0);
    if (paid > Number(d.total)) throw new HttpsError("invalid-argument", "المبلغ المدفوع أكبر من إجمالي الطلب.");
    tx.update(orderRef, { status: "تم التسليم", statusHistory: FieldValue.arrayUnion({ status: "تم التسليم", at: new Date().toISOString(), by: actor.uid, byName: actor.name }), updatedAt: FieldValue.serverTimestamp(), fulfilledBy: actor.uid });
    tx.create(saleRef, { source: "store", storeOrderId: orderId, items: d.items, total: d.total, paid, due: Number(d.total)-paid, customerName: d.customerName, customerPhone: d.phone, employeeUid: actor.uid, employeeName: actor.name, createdAt: FieldValue.serverTimestamp() });
  });
  await audit(actor, "store_order_fulfilled", "store_order", orderId, "تسليم طلب متجر وإنشاء فاتورة " + saleRef.id);
  return { saleId: saleRef.id };
});

export const cancelStoreOrder = call(async request => {
  const actor = await allowed(["owner", "assistant_owner", "sales"])(request);
  const orderId = cleanText(request.data?.orderId, 120), orderRef = db.collection("storeOrders").doc(orderId);
  await db.runTransaction(async tx => {
    const order = await tx.get(orderRef);
    if (!order.exists) throw new HttpsError("not-found", "طلب المتجر غير موجود.");
    const d = order.data()!;
    if (["تم التسليم", "ملغي"].includes(d.status)) throw new HttpsError("failed-precondition", "الطلب مسلّم أو ملغي بالفعل.");
    const returns: any[] = [];
    for (const item of d.items || []) {
      const productRef = db.collection("products").doc(item.productId);
      const product = await tx.get(productRef);
      if (!product.exists) throw new HttpsError("not-found", "منتج الطلب لم يعد موجوداً.");
      returns.push({ item, productRef });
    }
    for (const row of returns) {
      tx.update(row.productRef, { qty: FieldValue.increment(Number(row.item.qty)), updatedAt: FieldValue.serverTimestamp() });
      const movement = db.collection("stockMovements").doc();
      tx.create(movement, { productId: row.item.productId, productName: row.item.name, type: "store_order_cancel_return", qty: Number(row.item.qty), unitCost: Number(row.item.unitCost || 0), referenceType: "store_order", referenceId: orderId, actorUid: actor.uid, actorName: actor.name, createdAt: FieldValue.serverTimestamp() });
    }
    tx.update(orderRef, { status: "ملغي", statusHistory: FieldValue.arrayUnion({ status: "ملغي", at: new Date().toISOString(), by: actor.uid, byName: actor.name }), updatedAt: FieldValue.serverTimestamp(), cancelledBy: actor.uid });
  });
  await audit(actor, "store_order_cancelled", "store_order", orderId, "إلغاء الطلب وإرجاع الكميات للمخزون");
  return { success: true };
});

export const getOwnerDashboard = call(async request => {
  await allowed(["owner", "assistant_owner"])(request);
  const [sales, jobs, products, orders, movements, repairParts, activityLogs] = await Promise.all([
    db.collection("sales").orderBy("createdAt", "desc").limit(500).get(),
    db.collection("repairJobs").orderBy("createdAt", "desc").limit(500).get(),
    db.collection("products").limit(500).get(),
    db.collection("storeOrders").orderBy("createdAt", "desc").limit(300).get(),
    db.collection("stockMovements").orderBy("createdAt", "desc").limit(500).get(),
    db.collection("repairParts").orderBy("createdAt", "desc").limit(300).get(),
    db.collection("activityLogs").orderBy("createdAt", "desc").limit(100).get()
  ]);
  const saleRows: any[] = sales.docs.map(d => ({id:d.id,...d.data()})), jobRows: any[] = jobs.docs.map(d => ({id:d.id,...d.data()})), productRows: any[] = products.docs.map(d => ({id:d.id,...d.data()})), orderRows: any[] = orders.docs.map(d=>({id:d.id,...d.data()}));
  const top = (rows: any[], key: string, valueKey?: string) => {
    const map = new Map<string, number>();
    rows.forEach(r => { const k = String(r[key] || "غير محدد"); map.set(k, (map.get(k)||0)+(valueKey ? Number(r[valueKey]||0) : 1)); });
    return [...map.entries()].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([name,count])=>({name,count,units:count}));
  };
  const salesTotal = saleRows.reduce((s,r)=>s+Number(r.total||0),0);
  const partsCost = jobRows.reduce((s,r)=>s+Number(r.partsCost||0),0);
  const repairQuotedValue = jobRows.reduce((s,r)=>s+Number(r.totalCost||r.estimatedCost||0),0);
  const repairCollected = jobRows.reduce((s,r)=>s+Number(r.paid||0),0);
  const productCost = saleRows.reduce((s,r)=>s+(r.items||[]).reduce((t: number,i: any)=>t+Number(i.unitCost||0)*Number(i.qty||0),0),0);
  return {
    kpis: { salesCount: saleRows.length, salesTotal, collected: saleRows.reduce((s,r)=>s+Number(r.paid||0),0), repairCount: jobRows.length, repairQuotedValue, repairCollected, productCost, grossProductProfit: salesTotal - productCost, openRepairs: jobRows.filter(r=>!["تم التسليم","ملغي"].includes(r.status)).length, partsCost, storeOrders: orderRows.length, lowStock: productRows.filter(p=>Number(p.qty||0)<=Number(p.minQty||0)).length },
    topProducts: top(saleRows.flatMap(r=>r.items||[]).map(i=>({name:i.name,qty:i.qty})),"name","qty"),
    topDevices: top(jobRows.map(r=>({name:r.deviceType})),"name"),
    topRepairTypes: top(jobRows.map(r=>({name:r.serviceType||r.issueType||r.issue})),"name"),
    recentSales: saleRows.slice(0,30), recentRepairs: jobRows.slice(0,30), products: productRows,
    recentOrders: orderRows.slice(0,30), recentStockMovements: movements.docs.slice(0,50).map(d=>({id:d.id,...d.data()})), recentRepairParts: repairParts.docs.slice(0,100).map(d=>({id:d.id,...d.data()})), recentActivity: activityLogs.docs.slice(0,100).map(d=>({id:d.id,...d.data()}))
  };
});

export const createEmployee = call(async request => {
  const actor = await allowed(["owner"])(request);
  const email = cleanText(request.data?.email, 180).toLowerCase();
  const displayName = cleanText(request.data?.displayName, 120);
  const role = cleanText(request.data?.role, 40) as Role;
  if (!email || !displayName || !["assistant_owner", "sales", "technician"].includes(role)) throw new HttpsError("invalid-argument", "البريد والاسم والدور مطلوبة.");
  let user;
  try { user = await getAuth().createUser({ email, displayName, emailVerified: false, disabled: false }); }
  catch (e: any) { throw new HttpsError("already-exists", e.message || "تعذر إنشاء الحساب."); }
  await db.doc(`users/${user.uid}`).set({ email, displayName, role, active: true, createdAt: FieldValue.serverTimestamp(), createdBy: actor.uid });
  await getAuth().setCustomUserClaims(user.uid, { role });
  const passwordSetupLink = await getAuth().generatePasswordResetLink(email);
  await audit(actor, "employee_created", "user", user.uid, "إنشاء حساب موظف بدور " + role);
  return { uid: user.uid, email, role, passwordSetupLink };
});

export const setRepairFinancials = call(async request => {
  const actor = await allowed(["owner", "assistant_owner"])(request);
  const jobId = cleanText(request.data?.jobId, 120);
  const laborCost = money(request.data?.laborCost ?? 0);
  const ref = db.collection("repairJobs").doc(jobId);
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "طلب الصيانة غير موجود.");
    const partsCost = Number(snap.data()!.partsCost || 0);
    const totalCost = partsCost + laborCost;
    if (Number(snap.data()!.paid || 0) > totalCost) throw new HttpsError("failed-precondition", "التكلفة الجديدة أقل من المبالغ المحصلة بالفعل.");
    tx.update(ref, { laborCost, totalCost, due: totalCost - Number(snap.data()!.paid || 0), updatedAt: FieldValue.serverTimestamp(), financialsUpdatedBy: actor.uid });
  });
  await audit(actor, "repair_financials_updated", "repair", jobId, "تحديث أجرة العمل والتكلفة النهائية");
  return { success: true };
});

export const recordRepairPayment = call(async request => {
  const actor = await allowed(["owner", "assistant_owner", "sales"])(request);
  const jobId = cleanText(request.data?.jobId, 120), amount = money(request.data?.amount);
  if (amount <= 0) throw new HttpsError("invalid-argument", "قيمة التحصيل يجب أن تكون أكبر من صفر.");
  const jobRef = db.collection("repairJobs").doc(jobId), paymentRef = db.collection("repairPayments").doc();
  await db.runTransaction(async tx => {
    const job = await tx.get(jobRef);
    if (!job.exists) throw new HttpsError("not-found", "طلب الصيانة غير موجود.");
    const d = job.data()!, total = Number(d.totalCost || d.estimatedCost || 0), paid = Number(d.paid || 0);
    if (paid + amount > total) throw new HttpsError("failed-precondition", "قيمة التحصيل تتجاوز المتبقي.");
    tx.create(paymentRef, { jobId, amount, method: cleanText(request.data?.method || "cash", 30), actorUid: actor.uid, actorName: actor.name, createdAt: FieldValue.serverTimestamp() });
    tx.update(jobRef, { paid: paid + amount, due: total - paid - amount, updatedAt: FieldValue.serverTimestamp() });
  });
  await audit(actor, "repair_payment_received", "repair", jobId, "تحصيل دفعة صيانة بقيمة " + amount);
  return { paymentId: paymentRef.id };
});

export const setEmployeeRole = call(async request => {
  const actor = await allowed(["owner"])(request);
  const uid = cleanText(request.data?.uid, 128), role = cleanText(request.data?.role, 40) as Role;
  if (!uid || !["assistant_owner","sales","technician"].includes(role)) throw new HttpsError("invalid-argument", "الدور أو المستخدم غير صحيح.");
  if (uid === actor.uid) throw new HttpsError("failed-precondition", "لا يمكنك تغيير دور حسابك بنفسك.");
  const userRef = db.doc(`users/${uid}`);
  const target = await userRef.get();
  if (!target.exists) throw new HttpsError("not-found", "حساب الموظف غير موجود.");
  if (target.data()?.role === "owner") {
    const activeOwners = await db.collection("users").where("role", "==", "owner").where("active", "==", true).get();
    if (activeOwners.size <= 1) throw new HttpsError("failed-precondition", "لا يمكن خفض صلاحية المالك الأخير.");
  }
  await userRef.set({ role, active: request.data?.active !== false, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid }, { merge: true });
  await getAuth().setCustomUserClaims(uid, { role });
  await audit(actor, "employee_role_updated", "user", uid, "تعديل دور الموظف إلى " + role);
  return { success: true };
});
