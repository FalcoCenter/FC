# Falco Center — Implementation Status

Updated: 2026-12-11

## Implemented on `falco-center-rebuild`
- Firebase project configuration template and local emulator settings.
- Firestore rules deny all direct browser reads/writes; trusted Cloud Functions use Admin SDK.
- TypeScript Cloud Functions:
  - `createEmployee`: creates Firebase Auth email/password identity using the username alias convention and stores a staff profile.
  - `listEmployees`: returns a restricted staff list.
  - `setEmployeeActive`: disables/enables the Firebase Auth identity and updates the staff profile.
  - `setEmployeePermissions`: saves an explicit allow-listed permission set.
- Owner/employee management page at `system/employees.html`, with staging Firebase config placeholders.
- Google Sheets staging schema initializer at `backend/sheets/Code.gs`. It creates empty business tables only in the spreadsheet to which it is explicitly bound.

## Not yet implemented or deployed
- Firebase STAGING project created by the user: `Falco Center - STAGING` (`falco-center---staging`, project number `625342802481`).
- No owner account has been provisioned.
- No Firebase credentials/config have been added to the repository.
- No Cloud Functions have been built, emulator-tested, or deployed.
- The Sheets initializer has not been run; no spreadsheet was created or modified.
- Cloud Functions do not yet read/write Google Sheets.
- Maintenance lifecycle, sales, stock transactions, customer tracking and notifications are not yet implemented.
- No production or staging deployment has been performed.

## Required next steps
1. In the Firebase STAGING project, enable Email/Password Authentication and create Firestore in the chosen region.
2. Root `.firebaserc` now targets `falco-center---staging` on this development branch. This project ID is a public identifier, not a secret.
3. Set the Firebase web config in `system/employees.html` using the staging project's public web config.
4. Provision the first owner manually through a trusted administrative process; never expose public owner registration.
5. Install backend dependencies and compile/test functions locally.
6. Create a NEW blank Google spreadsheet for STAGING, bind `backend/sheets/Code.gs` to it, and run `setupFalcoStagingSchema`.
7. Implement and test a secured server-to-server bridge before any Cloud Function accesses Sheets. Do not put service-account keys or shared secrets in browser code or public repository.
8. Enable App Check, rate limiting and audit review before deploying the staging functions.
9. Test permission boundaries, duplicate usernames, disabled users, owner protection and account provisioning failure/rollback.

## Architecture note
Firebase Authentication is the credential authority. The username is mapped to a deterministic Firebase email alias ending in `@login.falco-center.com`; this is an authentication identifier, not a mailbox. Account recovery must be an administrator-managed workflow until verified employee emails are collected. Google Sheets is the initial operational store only; it must be accessed from trusted server code, never directly from the public browser.
