# Legacy Website Audit — FC

Reviewed on 2026-12-11 against branch `falco-center-rebuild`. This report is observational; legacy files were not modified.

## Current repository structure
- Public website: `index.html`
- Store page: `shop.html`
- Frontend logic: `js/app.js`, `js/utils.js`
- Styling: `css/styles.css`, `css/components.css`, `css/responsive.css`
- Brand/store assets: `assets/logo/logo.png`, `assets/store/*`

## Confirmed risks in the legacy frontend

### Booking submission
- `js/app.js` sends a POST request with `mode: "no-cors"`.
- The browser cannot read the server response in no-cors mode, but the code returns a success-shaped result and locally generates a tracking number. The UI can therefore report success without proving that the backend saved the order.
- A fixed `apiKey` value is embedded in public JavaScript. Any visitor can inspect it; it is not authentication and must not be treated as a secret.

### Order history and status changes
- `tech_service_orders` is stored in browser `localStorage`; it is not a shared database and is not visible across devices.
- The public frontend contains a status update flow and sends `action: "updateStatus"` through a no-cors request. The UI updates local state without verifying a successful server response.
- Staff-only status changes and internal notes must move behind authenticated server-side permission checks.
- Public tracking must return a deliberately limited customer-safe response, never internal notes or staff-only fields.

### Falco Store
- `shop.html` still contains the placeholder `YOUR_GOOGLE_SCRIPT_URL`.
- Checkout uses `no-cors` and returns success after a request that cannot be verified by the browser.
- The cart in localStorage can remain a convenience feature, but stock, order totals, product prices, and payment state must be recalculated and validated on the server.

### Data and trust
- The existing public site combines presentation, booking, local order history, and administrative status controls.
- The new architecture separates customer intake, staff operations, customer-safe tracking, inventory, payments, and audit history.
- Do not migrate or expose the existing spreadsheet until a separate staging copy, API contract, access model, and rollback plan are ready.

## Recommended replacement
1. Customer form submits to a server endpoint that returns a real JSON response and canonical job number.
2. Server validates all fields, assigns unique IDs, locks concurrent writes, and records an audit event.
3. Staff authentication and role permissions are checked on every mutation.
4. Customer tracking is read-only and exposes only approved status messages.
5. Quotes require a versioned approval event before repair work starts.
6. Store checkout checks stock and prices server-side, then writes sale, sale items, payment, and inventory movements as one controlled operation.
7. Notification sending is an outbox process; failure to send a message must not falsely mark the underlying order as unsaved.

## Scope note
This audit does not certify the current Apps Script deployment or spreadsheet because their live contents and permissions have not been independently inspected in this session. The backend must be reviewed again from its exact current source before integration.
