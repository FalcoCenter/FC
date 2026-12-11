# Falco Center — Initial Data Model

Use immutable text IDs (UUID-style) rather than spreadsheet row numbers as entity identifiers. Store timestamps in ISO 8601 UTC and render in the business timezone. Keep phone numbers as text.

| Sheet / Entity | Purpose | Core fields |
|---|---|---|
| Customers | One customer profile | customer_id, name, phone, email, created_at |
| ServiceJobs | Repair/service job | job_id, job_number, customer_id, device_type, brand_model, serial_ref, intake_condition, reported_issue, diagnosis, quote_total, approval_status, job_status, assigned_to, received_at, updated_at |
| JobStatusHistory | Full workflow history | history_id, job_id, from_status, to_status, customer_message, internal_note, changed_by, changed_at |
| JobParts | Parts used by a job | job_part_id, job_id, product_id, quantity, unit_cost, unit_price |
| JobTests | Quality-control checklist | test_id, job_id, test_name, result, notes, tested_by, tested_at |
| Products | Store/service catalog | product_id, sku, name, category, description, sale_price, cost_price, reorder_level, active |
| InventoryMovements | Stock ledger | movement_id, product_id, movement_type, quantity, unit_cost, reference_type, reference_id, created_by, created_at |
| Sales | Sale header | sale_id, invoice_number, customer_id, subtotal, discount, total, payment_status, created_by, created_at |
| SaleItems | Sale lines | sale_item_id, sale_id, product_id, quantity, unit_price, unit_cost |
| Purchases | Supplier purchase header | purchase_id, supplier_id, reference, total, created_by, created_at |
| Expenses | Operating expenses | expense_id, category, description, amount, paid_at, recorded_by |
| Payments | Cash/payment ledger | payment_id, reference_type, reference_id, amount, method, direction, received_by, paid_at |
| Users | Staff identities only; never credentials | user_id, auth_uid, username_normalized, display_name, phone, active, require_password_change, role_id, created_at, created_by, updated_at, last_sign_in_at |
| Roles | Named role templates | role_id, role_name |
| Permissions | Fine-grained grants | permission_id, permission_key, description |
| RolePermissions | Role-to-permission map | role_id, permission_id |
| UserOverrides | Per-user permission grants/denials | user_id, permission_id, effect (ALLOW/DENY), granted_by, granted_at |
| Notifications | Delivery/outbox queue | notification_id, recipient, channel, template_key, payload, status, attempts, created_at, sent_at |
| AuditLog | Append-only security and activity trail | audit_id, actor_id, target_user_id, action, entity_type, entity_id, before_json, after_json, request_id, created_at |
| Settings | Business configuration | setting_key, setting_value, updated_by, updated_at |

## Data rules
- Customer tracking returns only approved public fields and customer-facing status text.
- Never return internal notes, staff-only fields, cost price, or audit payloads to public clients.
- Quote approval is a recorded event with method, time, and quote version; changing a quote invalidates an earlier approval.
- Stock is derived from inventory movements, not manually overwritten as the source of truth.
- Sales and payments are separate records; partial payments and refunds must be representable.
- Financial reports distinguish gross sales, cost of goods, service revenue, expenses, refunds, and net result.
- Deleting financial or workflow history should be prohibited; use reversal/correction entries.
- Every privileged mutation checks the authenticated actor and permission on the server.
- Firebase Authentication owns password credentials and tokens; the Users sheet stores only the Firebase UID and staff profile metadata.
- Deactivating a staff account preserves all historical references and audit events.
