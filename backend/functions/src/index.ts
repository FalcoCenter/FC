import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";

initializeApp();
const db = getFirestore();

// All callable endpoints require a valid Firebase App Check token.
// Keep the public website's legacy Google Sheets flow separate until it is migrated.
const CALLABLE_OPTIONS = {
  region: "europe-west1",
  enforceAppCheck: true
} as const;

const ROLE_PERMISSIONS: Record<string, string[]> = {
  owner: ["*"],
  assistant_owner: ["dashboard.read", "employees.read", "employees.manage", "jobs.read", "jobs.manage", "sales.read", "sales.manage", "inventory.read", "inventory.manage", "reports.read"],
  manager: ["dashboard.read", "jobs.read", "jobs.manage", "sales.read", "sales.manage", "inventory.read", "inventory.manage", "reports.read"],
  sales_employee: ["sales.read", "sales.create", "customers.read", "inventory.read"],
  maintenance_employee: ["jobs.read", "jobs.update", "customers.read", "inventory.read"]
};

function clean(value: unknown, max = 100): string {
  if (typeof value !== "string") return "";
  return value.trim().replace(/[<>]/g, "").slice(0, max);
}

async function requirePermission(request: any, permission: string): Promise<{ uid: string; role: string }> {
  if (!request.auth) throw new HttpsError("unauthenticated", "يجب تسجيل الدخول أولاً.");
  const uid = request.auth.uid as string;
  const snap = await db.collection("staff").doc(uid).get();
  if (!snap.exists || snap.data()?.active !== true) {
    throw new HttpsError("permission-denied", "الحساب موقوف أو غير مسجل.");
  }
  const data = snap.data()!;
  const permissions = Array.isArray(data.permissions)
    ? data.permissions as string[]
    : ROLE_PERMISSIONS[data.role] || [];
  if (data.role !== "owner" && !permissions.includes("*") && !permissions.includes(permission)) {
    throw new HttpsError("permission-denied", "ليست لديك صلاحية لتنفيذ هذه العملية.");
  }
  return { uid, role: data.role as string };
}

// Employee provisioning. Assistant owners may create operational staff,
// but only the owner may create another assistant owner.
export const createEmployee = onCall(CALLABLE_OPTIONS, async (request) => {
  const actor = await requirePermission(request, "employees.manage");
  if (actor.role !== "owner" && actor.role !== "assistant_owner") {
    throw new HttpsError("permission-denied", "إدارة الحسابات متاحة للمالك والمفوّض فقط.");
  }

  const username = clean(request.data?.username, 32).toLowerCase();
  const displayName = clean(request.data?.displayName, 80);
  const password = typeof request.data?.temporaryPassword === "string"
    ? request.data.temporaryPassword
    : "";
  const role = clean(request.data?.role, 40);

  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    throw new HttpsError("invalid-argument", "اسم المستخدم يجب أن يكون 3 إلى 32 حرفاً إنجليزياً أو رقماً.");
  }
  if (displayName.length < 2) throw new HttpsError("invalid-argument", "أدخل اسم الموظف.");
  if (password.length < 12) throw new HttpsError("invalid-argument", "كلمة المرور المؤقتة يجب ألا تقل عن 12 حرفاً.");
  if (!ROLE_PERMISSIONS[role] || role === "owner") {
    throw new HttpsError("invalid-argument", "الدور المحدد غير مسموح.");
  }
  if (role === "assistant_owner" && actor.role !== "owner") {
    throw new HttpsError("permission-denied", "إنشاء مدير مساعد جديد متاح للمالك فقط.");
  }

  const email = `${username}@login.falco-center.com`;
  let createdUid: string | undefined;
  try {
    const user = await getAuth().createUser({ email, password, displayName, disabled: false });
    createdUid = user.uid;
    await db.collection("staff").doc(user.uid).set({
      username,
      displayName,
      role,
      permissions: ROLE_PERMISSIONS[role],
      active: true,
      mustChangePassword: true,
      createdAt: FieldValue.serverTimestamp(),
      createdBy: actor.uid
    });
    await db.collection("auditLog").add({
      actorUid: actor.uid,
      action: "employee.created",
      targetUid: user.uid,
      role,
      createdAt: FieldValue.serverTimestamp()
    });
    return { uid: user.uid, username, displayName, role, mustChangePassword: true };
  } catch (error: any) {
    // Avoid leaving an Auth account without its matching staff record.
    if (createdUid) {
      try { await db.collection("staff").doc(createdUid).delete(); } catch (cleanupError) {
        console.error("[Falco] Failed to clean up incomplete staff profile:", cleanupError);
      }
      try { await getAuth().deleteUser(createdUid); } catch (cleanupError) {
        console.error("[Falco] Failed to clean up incomplete employee account:", cleanupError);
      }
    }
    if (error?.code === "auth/email-already-exists") {
      throw new HttpsError("already-exists", "اسم المستخدم مستخدم بالفعل.");
    }
    if (error instanceof HttpsError) throw error;
    console.error("[Falco] Employee creation failed:", error);
    throw new HttpsError("internal", "تعذر إنشاء الحساب. راجع سجل الخادم.");
  }
});

export const listEmployees = onCall(CALLABLE_OPTIONS, async (request) => {
  await requirePermission(request, "employees.read");
  const snap = await db.collection("staff").orderBy("createdAt", "desc").limit(200).get();
  return {
    employees: snap.docs.map(doc => {
      const d = doc.data();
      return {
        uid: doc.id,
        username: d.username,
        displayName: d.displayName,
        role: d.role,
        permissions: d.permissions,
        active: d.active,
        createdAt: d.createdAt?.toDate?.().toISOString() ?? null
      };
    })
  };
});

export const setEmployeeActive = onCall(CALLABLE_OPTIONS, async (request) => {
  const actor = await requirePermission(request, "employees.manage");
  const uid = clean(request.data?.uid, 128);
  const active = request.data?.active;
  if (!uid || typeof active !== "boolean" || uid === actor.uid) {
    throw new HttpsError("invalid-argument", "بيانات غير صحيحة أو لا يمكن إيقاف حسابك الحالي.");
  }
  const ref = db.collection("staff").doc(uid);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.role === "owner") {
    throw new HttpsError("not-found", "الموظف غير موجود أو لا يمكن تعديل حساب المالك.");
  }
  if (actor.role !== "owner" && snap.data()?.role === "assistant_owner") {
    throw new HttpsError("permission-denied", "لا يمكن للمدير المساعد إيقاف حساب مدير مساعد آخر.");
  }
  await getAuth().updateUser(uid, { disabled: !active });
  await ref.update({ active, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
  await db.collection("auditLog").add({
    actorUid: actor.uid,
    action: active ? "employee.enabled" : "employee.disabled",
    targetUid: uid,
    createdAt: FieldValue.serverTimestamp()
  });
  return { uid, active };
});

const ALLOWED_PERMISSIONS = [
  "dashboard.read", "employees.read", "employees.manage",
  "jobs.read", "jobs.update", "jobs.manage",
  "sales.read", "sales.create", "sales.manage",
  "inventory.read", "inventory.manage", "customers.read", "reports.read"
];

export const setEmployeePermissions = onCall(CALLABLE_OPTIONS, async (request) => {
  const actor = await requirePermission(request, "employees.manage");
  const uid = clean(request.data?.uid, 128);
  const permissions = request.data?.permissions;
  if (!uid || !Array.isArray(permissions) ||
      permissions.some((p: unknown) => typeof p !== "string" || !ALLOWED_PERMISSIONS.includes(p))) {
    throw new HttpsError("invalid-argument", "قائمة الصلاحيات غير صحيحة.");
  }

  const ref = db.collection("staff").doc(uid);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.role === "owner") {
    throw new HttpsError("not-found", "لا يمكن تعديل حساب المالك أو الحساب غير الموجود.");
  }
  if (actor.role !== "owner" &&
      (permissions.includes("employees.manage") || snap.data()?.role === "assistant_owner")) {
    throw new HttpsError("permission-denied", "تعديل صلاحيات المدير المساعد أو منح إدارة الموظفين محصور بالمالك.");
  }

  const uniquePermissions = [...new Set(permissions as string[])];
  await ref.update({
    permissions: uniquePermissions,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: actor.uid
  });
  await db.collection("auditLog").add({
    actorUid: actor.uid,
    action: "employee.permissions.updated",
    targetUid: uid,
    permissions: uniquePermissions,
    createdAt: FieldValue.serverTimestamp()
  });
  return { uid, permissions: uniquePermissions };
});
