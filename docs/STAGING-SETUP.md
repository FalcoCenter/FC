# Staging Environment and Safe Rollout

## Non-negotiable boundary

The existing production site, `main` branch, current Apps Script deployment, and live spreadsheet must remain unchanged during development.

## Required staging resources

Create separate resources for the rebuild:

1. A new Google Spreadsheet named `Falco Center - STAGING`.
2. A separate Apps Script project bound to that staging spreadsheet (or a standalone project configured with its staging spreadsheet ID).
3. A test deployment URL restricted to the intended testers.
4. Synthetic test customers, jobs, products, and sales only. Do not copy real customer phone numbers or private notes into staging.
5. GitHub development branch: `falco-center-rebuild`.

## Staging sheet tabs

Create these tabs in the staging spreadsheet:

- Settings
- Users
- Roles
- Permissions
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

Each tab must have a fixed header row and stable ID column. Do not rename or reorder columns manually after the backend is connected.

## Before any deployment

- Confirm the staging spreadsheet ID and Apps Script project are separate from production.
- Decide the staff authentication model and test it with at least two staff accounts.
- Verify that customer tracking cannot read internal notes or staff-only fields.
- Verify that an unauthorized employee cannot change statuses, prices, stock, or permissions.
- Verify duplicate submissions do not create duplicate jobs, sales, or payments.
- Verify every status and stock change creates an audit/history record.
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
