# Falco Center API Contract (Draft v1)

This contract defines the first backend boundary for the rebuild. It is documentation only: it does not connect to the live spreadsheet or deploy an Apps Script project.

## Principles

- The server is the source of truth. Browser storage is for temporary UI preferences only.
- Every staff action is authenticated and authorized on the server.
- Customer-facing tracking never returns internal notes, employee details, or financial internals.
- Every status change creates an immutable history record.
- Money values are stored as integer minor units (piastres) or as validated decimal strings; never rely on floating-point arithmetic for accounting.
- All mutations return an explicit success/error response. A request being sent is not proof that it was saved.
- Every request carries a request ID; every mutation records actor, timestamp, entity, and action in the audit log.

## Response envelope

Success:
```json
{ "ok": true, "requestId": "req_...", "data": {} }
```

Failure:
```json
{ "ok": false, "requestId": "req_...", "error": { "code": "VALIDATION_ERROR", "message": "راجع البيانات المدخلة" } }
```

Do not expose stack traces, spreadsheet IDs, internal notes, or secrets to clients.

## Initial actions

| Action | Access | Purpose |
|---|---|---|
| `public.createServiceRequest` | Public, rate-limited | Create a customer service request |
| `public.trackServiceRequest` | Public, verification required | Return a safe customer-facing status |
| `auth.login` | Staff | Establish a staff session |
| `auth.logout` | Authenticated staff | Revoke the current session |
| `owner.getDashboard` | Owner / delegated manager | Dashboard aggregates |
| `jobs.list` | Permission: jobs.read | Filter service jobs |
| `jobs.get` | Permission: jobs.read | Read job details with field-level filtering |
| `jobs.updateStatus` | Permission: jobs.status.update | Change status and append history |
| `jobs.addDiagnosis` | Permission: jobs.diagnosis.write | Save diagnosis |
| `jobs.submitQuote` | Permission: jobs.quote.write | Send quote to customer |
| `jobs.recordCustomerApproval` | Customer verification or authorized staff flow | Record approval/rejection and evidence |
| `jobs.addInternalNote` | Permission: jobs.notes.internal | Add private staff note |
| `inventory.list` | Permission: inventory.read | Read products and stock |
| `sales.create` | Permission: sales.create | Create sale and sale items atomically |
| `reports.get` | Permission: reports.read | Read permitted reports |

## Service job lifecycle

`RECEIVED -> INSPECTING -> DIAGNOSED -> AWAITING_CUSTOMER_APPROVAL -> APPROVED -> IN_PROGRESS -> TESTING -> READY_FOR_PICKUP -> DELIVERED`

Additional terminal or exception states: `REJECTED`, `CANCELLED`, `ON_HOLD`.

Rules:
1. A transition must be valid from the current state.
2. Quote amount, scope, and customer approval are required before repair begins, except for an explicitly configured no-charge workflow.
3. Each transition appends a row to `JobStatusHistory`; history is never overwritten.
4. Delivery requires a recorded final test/checklist and a payment/settlement decision.
5. Customer tracking exposes only approved public status labels and customer-safe messages.

## Data entities

- `Customers`: customer identity and contact details.
- `ServiceJobs`: job header, device, issue, diagnosis, quote, current state, assigned technician.
- `JobStatusHistory`: append-only status transitions.
- `JobParts`: parts consumed by job and cost/selling price.
- `JobTests`: test checklist and result before delivery.
- `Products`, `InventoryMovements`: stock master and append-only stock movements.
- `Sales`, `SaleItems`: sales and line items.
- `Purchases`, `Expenses`, `Payments`: financial transactions.
- `Users`, `Roles`, `Permissions`, `UserRoleAssignments`: staff identity and authorization.
- `Notifications`: delivery queue and notification outcomes.
- `AuditLog`: append-only security and business activity log.
- `Settings`: controlled system configuration.

## Authorization model

Roles are templates, not the final authority. The server checks explicit permissions for the authenticated user on every request. Initial role templates:

- Owner: all permissions, including user and system administration.
- Assistant Owner: only permissions explicitly delegated by Owner.
- Manager: operational permissions explicitly granted.
- Sales Employee: assigned sales/customer/inventory permissions.
- Maintenance Employee: assigned job intake/diagnosis/repair/test permissions.

Hiding a button in the browser is not authorization. Never accept a role or user ID supplied by the browser as proof of identity.

## Validation and concurrency

- Validate type, length, allowed enum values, required fields, and normalized phone numbers server-side.
- Use a script lock around operations that allocate sequential job numbers or modify stock balances.
- Use idempotency keys for create-sale, create-job, and payment operations to prevent duplicate submissions.
- Store timestamps in ISO 8601 UTC and render local time in the UI.
- Escape user-provided text on output. Protect CSV exports against formula injection.

## Google Sheets implementation notes

Sheets can support the first low-volume version, but they are not a relational database. Keep stable IDs, explicit headers, append-only histories, and server-side query functions. Avoid formulas as the only source of business truth. Design repository/service functions so storage can later move to Firestore or PostgreSQL without rewriting the UI.

## Not in scope for this draft

- Live credentials, deployment URLs, API secrets, or real customer data.
- A final authentication mechanism. This must be selected and tested before staff endpoints are implemented.
- Sending WhatsApp/SMS/email. Notifications require a chosen provider and delivery logging.
