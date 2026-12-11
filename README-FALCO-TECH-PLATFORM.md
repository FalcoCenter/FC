# Falco Tech / فالكو تيك — Business Platform

## Product identity
- Website: **Falco Tech — فالكو تيك**
- Embedded commerce: **Falco Store — متجر فالكو ستور**
- Promise: **Place you can trust**

## Operating model
One central Firestore product catalogue and inventory ledger powers:
1. Falco Store customer orders.
2. Counter/POS sales.
3. Repair jobs and technician parts consumption.

A repair part issue is a stock movement linked to the repair job, technician and product. It updates the same product quantity used by store orders and counter sales. Every inventory movement is recorded in `stockMovements`; repair part details are recorded in `repairParts`.

## Collections
- `users`: active employee account and role (owner, assistant_owner, sales, technician).
- `products`: shared catalogue, SKU, cost, sale price, quantity, reorder threshold and active flag.
- `sales`: point-of-sale invoices, line items, collected amount and balance.
- `storeOrders`: Falco Store orders and customer tracking code.
- `repairJobs`: device intake, diagnosis, workflow, labor/parts/total costs and status history.
- `repairParts`: exact spare parts consumed by each repair.
- `stockMovements`: immutable-style movement ledger for receipts, POS sales, store reservations, repair usage and adjustments.
- `customers`: customer master data (to be connected in next iteration).
- `notifications`: customer status and order updates (FCM integration is a later deployment step).

## Security
- Firebase Authentication supplies identity.
- App Check is required on every callable function in this initial backend.
- Callable functions enforce role checks against server-owned `users/{uid}` records.
- Firestore client rules deny all direct writes and reads except active public catalogue items.
- Employee roles must only be assigned by the owner through `setEmployeeRole`; bootstrap the first owner account using a trusted Admin SDK environment, never from browser code.
- Never commit service-account credentials or private API secrets.

## Callable operations implemented in this branch
- `listStoreProducts`, `placeStoreOrder`
- `createProduct`, `receiveStock`
- `createSale`
- `createRepairJob`, `updateRepairStatus`, `consumeRepairPart`
- `getOwnerDashboard`
- `setEmployeeRole`

## Local staging preparation\n- The default Firebase CLI alias in `.firebaserc` is the isolated project `falco-center---staging`; verify this is the intended project before any deployment.\n- Local emulator ports are Auth 9099, Firestore 8080, Functions 5001 and Emulator UI 4000. Start them with `firebase emulators:start --only auth,firestore,functions`.\n- Run backend domain tests with `cd functions && npm test`. These tests cover quantity/money validation, weighted inventory valuation and allowed repair/store status transitions; they are unit tests, not a substitute for authenticated emulator end-to-end tests.\n- Bootstrap the first owner only after creating that person’s Firebase Authentication account: from `functions/`, set `GOOGLE_APPLICATION_CREDENTIALS`, `FIREBASE_PROJECT_ID=falco-center---staging`, and `OWNER_UID`, then run `node scripts/bootstrap-owner.cjs`. Never store service-account credentials in GitHub.\n\n## Important release gates
This branch is a backend foundation, not a deployed production system. Before production:
1. Run `cd functions && npm test`; then add authenticated callable-function tests against the Auth, Firestore and Functions emulators.
2. Add emulator tests for inventory concurrency, insufficient stock, role denial and repair cost accounting.
3. Wire the website, storefront, customer tracking and owner dashboard to Firebase Auth + App Check + these callables.
4. Configure Firebase project, billing, App Check site key and deploy permissions.
5. Bootstrap the first owner securely, verify metrics, then enable App Check enforcement in production.
6. Implement FCM notifications and order cancellation/return stock compensation workflows.
7. Do not seed demo data into production.


Latest validation note: Functions are configured for Node.js 22; CI compiles the TypeScript before review. No production data is seeded.
