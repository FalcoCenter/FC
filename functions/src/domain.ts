export const quantity = (value: unknown): number => {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error("quantity must be a positive integer");
  return n;
};

export const money = (value: unknown): number => {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw new Error("money must be a non-negative finite number");
  return Math.round(n * 100) / 100;
};

export const weightedAverageCost = (oldQty: number, oldCost: number, incomingQty: number, incomingCost: number): number => {
  if (![oldQty, oldCost, incomingQty, incomingCost].every(Number.isFinite) || oldQty < 0 || oldCost < 0 || incomingQty <= 0 || incomingCost < 0) {
    throw new Error("invalid stock valuation inputs");
  }
  return Math.round((((oldQty * oldCost) + (incomingQty * incomingCost)) / (oldQty + incomingQty)) * 100) / 100;
};

const repairTransitions: Record<string, string[]> = {
  "استلام الجهاز": ["قيد الفحص", "ملغي"],
  "قيد الفحص": ["بانتظار موافقة العميل", "بانتظار قطع الغيار", "جاري الإصلاح", "ملغي"],
  "بانتظار موافقة العميل": ["بانتظار قطع الغيار", "جاري الإصلاح", "ملغي"],
  "بانتظار قطع الغيار": ["جاري الإصلاح", "ملغي"],
  "جاري الإصلاح": ["بانتظار قطع الغيار", "اختبار الجودة", "ملغي"],
  "اختبار الجودة": ["جاري الإصلاح", "جاهز للتسليم"],
  "جاهز للتسليم": ["جاري الإصلاح", "تم التسليم"],
  "تم التسليم": [],
  "ملغي": []
};

const storeTransitions: Record<string, string[]> = {
  "جديد": ["قيد التجهيز", "ملغي"],
  "قيد التجهيز": ["جاهز للشحن", "ملغي"],
  "جاهز للشحن": ["تم الشحن", "ملغي"],
  "تم الشحن": ["ملغي"],
  "تم التسليم": [],
  "ملغي": []
};

export const canAdvanceRepairStatus = (current: string, next: string): boolean =>
  (repairTransitions[current] || []).includes(next);

export const canAdvanceStoreOrderStatus = (current: string, next: string): boolean =>
  (storeTransitions[current] || []).includes(next);
