/** Falco Center STAGING schema initializer.
 * Run only in a NEW staging spreadsheet. Never point this at the live ServiceOrders file.
 */
const FALCO_STAGING_TABLES = {
  Settings: ["key", "value", "updatedAt"],
  Customers: ["customerId", "name", "phone", "email", "createdAt"],
  ServiceJobs: ["jobId", "jobNumber", "customerId", "deviceType", "brand", "model", "problem", "conditionAtIntake", "status", "assignedTo", "quotedAmount", "approvedAt", "createdAt", "updatedAt"],
  JobStatusHistory: ["eventId", "jobId", "fromStatus", "toStatus", "publicMessage", "changedBy", "createdAt"],
  JobParts: ["lineId", "jobId", "productId", "quantity", "unitCost", "createdAt"],
  JobTests: ["testId", "jobId", "testName", "result", "notes", "testedBy", "createdAt"],
  Products: ["productId", "sku", "name", "category", "salePrice", "costPrice", "active", "createdAt"],
  InventoryMovements: ["movementId", "productId", "type", "quantity", "referenceType", "referenceId", "createdBy", "createdAt"],
  Sales: ["saleId", "saleNumber", "customerId", "subtotal", "discount", "total", "paymentStatus", "createdBy", "createdAt"],
  SaleItems: ["lineId", "saleId", "productId", "quantity", "unitPrice", "lineTotal"],
  Purchases: ["purchaseId", "supplier", "total", "createdBy", "createdAt"],
  Expenses: ["expenseId", "category", "description", "amount", "createdBy", "createdAt"],
  Payments: ["paymentId", "referenceType", "referenceId", "amount", "method", "receivedBy", "createdAt"],
  Notifications: ["notificationId", "customerId", "jobId", "channel", "message", "status", "createdAt", "sentAt"],
  AuditLog: ["auditId", "actorId", "action", "entityType", "entityId", "createdAt"]
};

function setupFalcoStagingSchema() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("Open this script from the NEW staging spreadsheet.");
  Object.keys(FALCO_STAGING_TABLES).forEach(name => {
    let sheet = ss.getSheetByName(name);
    if (!sheet) sheet = ss.insertSheet(name);
    const headers = FALCO_STAGING_TABLES[name];
    const existing = sheet.getLastRow() ? sheet.getRange(1, 1, 1, headers.length).getValues()[0] : [];
    if (existing.length && existing.some((value, i) => value && value !== headers[i])) {
      throw new Error("Header mismatch in " + name + ". No data was changed.");
    }
    if (!sheet.getLastRow()) sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  });
  SpreadsheetApp.flush();
  return { ok: true, spreadsheetId: ss.getId(), tables: Object.keys(FALCO_STAGING_TABLES) };
}
