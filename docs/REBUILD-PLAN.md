# Falco Center Business System — Rebuild Plan

**Brand:** سنتر الصقر / Falco Center  
**Promise:** Place You Can Trust  
**Status:** Design and isolated frontend foundation  
**Development branch:** `falco-center-rebuild`

## Safety boundary
- The existing root website and its assets remain the legacy production site.
- All new system work is isolated under `/system` and `/docs` on the rebuild branch.
- Do not change `main`, the live GitHub Pages site, the current spreadsheet, or the production Apps Script deployment during development.
- The dashboard preview contains explicitly illustrative values. It does not read or write customer records.
- Before backend integration, create a separate staging spreadsheet and Apps Script deployment.

## Product areas
1. Public customer website and service request intake.
2. Customer order tracking with customer-safe status history.
3. Staff workspace for service jobs and sales.
4. Owner dashboard with operational and financial visibility.
5. Falco Store catalog, stock, sales, purchasing, and payments.
6. Role and permission administration.
7. Notifications and immutable activity/audit history.

## Service job workflow
Received → Inspection → Diagnosis → Quote prepared → Customer approval → In progress → Parts required (when applicable) → Quality test → Ready for pickup → Delivered → Warranty/follow-up.

A repair must not start before a recorded customer approval of the quote, except for a separately documented inspection fee or explicitly authorized exception. Each transition records actor, timestamp, previous state, new state, and optional note. Internal notes must never be exposed by public tracking.

## Roles
- Owner: all permissions.
- Assistant Owner: only permissions explicitly delegated by Owner.
- Manager: operational permissions within assigned scope.
- Sales Employee: assigned sales, customer, and stock operations.
- Maintenance Employee: assigned service jobs and technical workflow.

Authorization must be enforced server-side on every protected action. Hiding a button in the browser is not security.

## Proposed technical boundaries
- Frontend: static HTML/CSS/JavaScript hosted separately from the production website during preview.
- Backend: Google Apps Script Web App as a low-cost first implementation.
- Data: dedicated staging Google Spreadsheet, normalized by entity sheets and stable IDs.
- Future migration: keep service/data access behind a repository/API layer so Sheets can later be replaced by Firebase or PostgreSQL.

## Required engineering controls
- No API keys or privileged secrets in public JavaScript.
- No `no-cors` request pattern that treats an unreadable response as success.
- Explicit JSON request/response contract and server-side validation.
- Authentication/session design and role checks before exposing staff data.
- Locking or unique IDs for concurrent writes.
- Audit log for sensitive changes.
- Separate customer-visible status messages from private internal notes.
- CSV formula-injection protection.
- Backups, staging tests, and deployment rollback plan.

## Implementation sequence
1. Inventory and preserve legacy files/assets.
2. Agree on data dictionary and status transitions.
3. Build staging spreadsheet schema and secure Apps Script API.
4. Implement authentication and permission checks.
5. Implement customer intake and tracking.
6. Implement staff maintenance and sales workspaces.
7. Implement owner dashboard, reports, and audit log.
8. Integrate Falco Store and inventory movements.
9. Test role boundaries, concurrency, failure cases, and mobile usability.
10. Deploy to a separate preview URL; production cutover only after owner approval.
