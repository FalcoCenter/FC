const test = require("node:test");
const assert = require("node:assert/strict");
const {
  quantity, money, weightedAverageCost,
  canAdvanceRepairStatus, canAdvanceStoreOrderStatus
} = require("../lib/domain.js");

test("inventory quantities must be positive whole numbers", () => {
  assert.equal(quantity(3), 3);
  for (const value of [0, -1, 1.5, "abc"]) assert.throws(() => quantity(value));
});

test("money is non-negative and rounded to cents", () => {
  assert.equal(money(10.236), 10.24);
  assert.equal(money("0"), 0);
  for (const value of [-1, Infinity, "NaN"]) assert.throws(() => money(value));
});

test("stock receipt uses weighted average unit cost", () => {
  assert.equal(weightedAverageCost(10, 5, 10, 7), 6);
  assert.equal(weightedAverageCost(0, 0, 4, 12.5), 12.5);
  assert.throws(() => weightedAverageCost(1, 5, 0, 7));
});

test("repair workflow allows valid progress and blocks reopening terminal jobs", () => {
  assert.equal(canAdvanceRepairStatus("استلام الجهاز", "قيد الفحص"), true);
  assert.equal(canAdvanceRepairStatus("قيد الفحص", "جاري الإصلاح"), true);
  assert.equal(canAdvanceRepairStatus("تم التسليم", "جاري الإصلاح"), false);
  assert.equal(canAdvanceRepairStatus("ملغي", "قيد الفحص"), false);
});

test("store orders must progress sequentially and cannot reopen after delivery", () => {
  assert.equal(canAdvanceStoreOrderStatus("جديد", "قيد التجهيز"), true);
  assert.equal(canAdvanceStoreOrderStatus("قيد التجهيز", "جاهز للشحن"), true);
  assert.equal(canAdvanceStoreOrderStatus("جديد", "تم الشحن"), false);
  assert.equal(canAdvanceStoreOrderStatus("تم التسليم", "قيد التجهيز"), false);
});
