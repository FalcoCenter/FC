# Falco Center API Contract (Draft v2)

This contract defines the first backend boundary for the rebuild. It is documentation only: it does not connect to the live spreadsheet or deploy any backend.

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

## Authentication and authorization

Staff sign in with a username and password. Firebase Authentication Email/Password is the credential provider; the trusted backend maps a normalized username to a reserved internal email alias. The alias is not a contact email. Firebase ID tokens are verified by Firebase Cloud Functions using the Admin SDK.

- Google Sheets never stores passwords, password hashes, reset tokens, or session tokens.
- Cloud Functions are the public API gateway and enforce account status, permission grants, and record scope on every protected request.
- The browser never reads or writes staff, finance, audit, or inventory sheets directly.
- Roles are permission templates. Per-user grants/denials are evaluated server-side; explicit denial wins.
- See [AUTHENTICATION-DESIGN.md](./AUTHENTICATION-DESIGN.md) for the full account lifecycle and release gates.

## Initial actions

| Action | Access | Purpose |
|---|---|---|
| `public.createServiceRequest` | Public, rate-limited | Create a customer service request |
| `public.trackServiceRequest` | Public, verification required | Return a safe customer-facing status |
| `auth.login` | Staff, Firebase Auth | Establish a staff session |
| `auth.logout` | Authenticated staff | Clear the current client session |
| `owner.getDashboard` | Permission: dashboard.read | Dashboard aggregates |
| `owner.users.list` | Permission: users.read | List staff accounts |
| `owner.users.create` | Permission: users.manage | Create staff account |
| `owner.users.update` | Permission: users.manage | Update staff profile |
| `owner.users.setActive` | Permission: users.manage | Suspend/reactivate account |
| `owner.users.issueTemporaryPassword` | Permission: users.manage | Issue one-time temporary password |
| `owner.permissions.get` | Permission: roles.manage | Read role templates and grants |
| `owner.permissions.update` | Permission: roles.manage / users.manage | Update grants and denials |
| `owner.audit.list` | Permission: audit.read | Read security/business audit events |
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
- `Users`, `Roles`, `Permissions`, `UserRoleAssignments`, `UserOverrides`: staff identity and authorization.
- `Notifications`: delivery queue and notification outcomes.
- `AuditLog`: append-only security and business activity log.
- `Settings`: controlled system configuration.

## Validation and concurrency

- Validate type, length, allowed enum values, required fields, and normalized phone numbers server-side.
- Use atomic/serialized allocation for sequential job numbers and stock movements.
- Use idempotency keys for create-sale, create-job, and payment operations to prevent duplicate submissions.
- Store timestamps in ISO 8601 UTC and render local time in the UI.
- Escape user-provided text on output. Protect CSV exports against formula injection.

## Initial storage implementation

Google Sheets is the initial low-volume data store, accessed only by trusted Cloud Functions through the Google Sheets API using server-side credentials. The spreadsheet is shared with the backend service identity only. Apps Script may later handle trusted scheduled automation; it must not expose staff data through unauthenticated public endpoints.

Keep stable IDs, explicit headers, append-only histories, and server-side query functions. Avoid formulas as the only source of business truth. Keep the repository/service boundary so storage can later move to Firestore or PostgreSQL without rewriting the UI.

## Release boundaries

- No production credentials, deployment URLs, API secrets, or real customer data in source control.
- Staging Firebase project, staging spreadsheet, and staging backend must be created and tested separately.
- No production cutover until the Owner explicitly approves it.
