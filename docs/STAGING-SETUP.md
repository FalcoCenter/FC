# Staging Environment and Safe Rollout

## Non-negotiable boundary

The existing production site, `main` branch, current Apps Script deployment, and live spreadsheet must remain unchanged during development.

## Required staging resources

Create separate resources for the rebuild:

1. A new Google Spreadsheet named `Falco Center - STAGING`.
2. A separate Firebase project for staging (never reuse the production Firebase project).
3. Enable Firebase Authentication Email/Password in the staging project.
4. A staging Cloud Functions deployment; it is the trusted API gateway and verifies Firebase ID tokens.
5. A dedicated backend service identity with access only to the staging spreadsheet through the Google Sheets API.
6. A reserved internal username-alias domain and documented username normalization rules.
7. Synthetic test customers, jobs, products, and sales only. Do not copy real customer phone numbers or private notes into staging.
8. GitHub development branch: `falco-center-rebuild`.

Apps Script is not the public staff API in this architecture. It may be added later for trusted scheduled automation only, with narrowly scoped permissions. Do not deploy an unauthenticated Apps Script endpoint that exposes staff or business data.

## Staging sheet tabs

Create these tabs in the staging spreadsheet:

- Settings
- Users
- Roles
- Permissions
- RolePermissions
- UserOverrides
- Customers
- ServiceJobs
- JobStatusHistory
- JobParts
- JobTests
- Products
- InventoryMovements
- Sales
- SaleItems
- Purchases
- Expenses
- Payments
- Notifications
- AuditLog

Each tab must have a fixed header row and stable ID column. Do not rename or reorder columns manually after the backend is connected. The Users tab stores profile metadata and Firebase UID only; never store passwords, password hashes, ID tokens, refresh tokens, or reset tokens.

## Before any deployment

- Confirm the staging spreadsheet, Firebase project, and Cloud Functions deployment are separate from production.
- Provision a bootstrap Owner securely; never commit credentials or secrets to GitHub.
- Test username sign-in, duplicate usernames, invalid passwords, suspended accounts, temporary-password change, and token revocation.
- Test at least one account for each staff role and a custom per-user grant/denial.
- Verify that customer tracking cannot read internal notes or staff-only fields.
- Verify that an unauthorized employee cannot change statuses, prices, stock, or permissions.
- Verify duplicate submissions do not create duplicate jobs, sales, or payments.
- Verify every status, stock, account, and permission change creates an audit/history record.
- Test backend access boundaries: the browser must not read the spreadsheet directly.
- Test backup and restore on staging.
- Confirm the app reports server-confirmed results, not optimistic success.

## Production cutover

Production migration is a separate, explicit approval step. Before cutover:

1. Take a dated backup of the live spreadsheet and current Apps Script source.
2. Run a migration rehearsal against a copy.
3. Compare record counts and sample records.
4. Prepare rollback instructions and preserve the previous deployment.
5. Obtain the owner's explicit approval.

No production cutover is authorized by this document.
