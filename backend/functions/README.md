# Falco Center Cloud Functions

Node 20 + TypeScript + Firebase Admin SDK. This is a staging scaffold, not a deployed service.

## Security model
- Firebase Authentication owns credentials. No password hashes or plaintext passwords are stored in Sheets/Firestore.
- Staff profiles and permission checks are server-side.
- Firestore client access is denied by default; callable functions use Admin SDK.
- Username login is mapped to a Firebase Auth email alias: `<username>@login.falco-center.com`. The client must use the same deterministic alias when calling Firebase email/password sign-in. The alias domain does not need to receive mail, but password reset must be handled by an administrator workflow until a verified email is collected.
- The first owner must be provisioned once by a trusted administrator script/console, never through a public signup endpoint.
- Assistant owners may manage employees only if explicitly granted the permission; they cannot create an owner or alter owner accounts.

## Setup
1. Create a separate Firebase project named for staging. Do not use production.
2. Copy `.firebaserc.example` to `.firebaserc` and set the staging project ID.
3. Enable Email/Password in Firebase Authentication and create Firestore in the selected region.
4. Install dependencies in this directory: `npm install`.
5. Set up the first owner manually in Firebase Auth and create matching `staff/{uid}` profile with role `owner`, active `true`, permissions `["*"]`.
6. Run `npm run serve` for local emulators.
7. Review rules and tests before deploying with `npm run deploy:staging`.

## Important
This initial backend only implements employee creation, listing and activation/deactivation. It does not yet connect Google Sheets, create maintenance jobs, sales, inventory or customer notifications. Do not deploy until staging project credentials, App Check, rate limiting, username collision tests and owner bootstrap have been reviewed.
