# Falco Center Cloud Functions

Node 20 + TypeScript + Firebase Admin SDK. This is a staging scaffold, not a deployed service.

## Security model
- Firebase Authentication owns credentials. No password hashes or plaintext passwords are stored in Sheets/Firestore.
- Staff profiles and permission checks are server-side.
- Every callable function in this staging branch requires a valid Firebase App Check token (enforceAppCheck: true).
- Firestore client access is denied by default; callable functions use Admin SDK.
- Username login is mapped to a Firebase Auth email alias: `<username>@login.falco-center.com`. The client must use the same deterministic alias when calling Firebase email/password sign-in. The alias domain does not need to receive mail, but password reset must be handled by an administrator workflow until a verified email is collected.
- The first owner must be provisioned once by a trusted administrator script/console, never through a public signup endpoint.
- Only the owner may create another assistant owner, change an assistant owner's permissions, or deactivate an assistant owner. Assistant owners may create operational staff roles.

## Setup
1. Create a separate Firebase project named for staging. Do not use production.
2. Copy `.firebaserc.example` to `.firebaserc` and set the staging project ID.
3. Enable Email/Password in Firebase Authentication and create Firestore in the selected region.
4. Register the reCAPTCHA Enterprise site key in Firebase App Check for the staging web app.
5. Install dependencies in this directory: `npm install`.
6. Set up the first owner manually in Firebase Auth and create matching `staff/{uid}` profile with role `owner`, active `true`, permissions `["*"]`.
7. Run `npm run serve` for local emulators.
8. Review rules and tests before deploying with `npm run deploy:staging`.

## Important
This initial backend currently implements employee creation, listing, activation/deactivation and permission updates. The public website has not yet been migrated from its legacy Google Apps Script booking flow to Firebase callable functions, and the browser does not yet sign in staff or call these functions. Therefore:
- Do not deploy these enforced callable functions until the staff client is integrated and tested with App Check tokens.
- App Check protects only Firebase services/functions that verify its token; it does not protect the legacy Google Apps Script endpoint.
- The legacy booking flow still uses `no-cors` and local browser storage; it must be replaced before treating bookings or order statuses as authoritative.
- Do not deploy until staging credentials, rate limiting, username collision tests, owner bootstrap and end-to-end App Check behavior have been reviewed.
