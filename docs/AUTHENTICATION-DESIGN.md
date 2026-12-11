# Falco Center — Staff Authentication & Authorization Design

**Status:** Approved architecture baseline for implementation on `falco-center-rebuild`  
**Scope:** Staff sign-in, account lifecycle, permission administration, and protected API access.  
**Production status:** Not deployed. No live credentials or customer data are used here.

## 1. Product decision

Falco Center staff use an internal **username + password** sign-in. The Owner manages staff accounts from the owner dashboard:

- Create an account and assign a unique username.
- Set or issue a temporary password.
- Activate, suspend, or reactivate an account.
- Change the employee's display name and job assignment.
- Grant or revoke individual permissions, or apply a role template.
- Review last sign-in and security/activity events.

The system must not hard-delete an employee who has historical jobs, sales, payments, or audit events. Use account suspension/deactivation and preserve the actor's historical identity.

## 2. Authentication provider

Use **Firebase Authentication (Email/Password)** as the credential and session provider. Firebase does not natively offer username/password as a sign-in provider, so the implementation will use a deterministic internal email alias derived from the normalized username (for example, `normalized-username@staff.falco-center.com`). This alias is an authentication identifier only; it is not presented as the employee's contact email and is not used to send mail.

Requirements:
- Choose and reserve the alias domain before implementation. It must be a valid domain string accepted by Firebase Auth; it need not receive mail, but must not collide with real customer email addresses.
- Normalize usernames consistently (trim, lowercase, allow only a documented character set, enforce length, reject reserved names).
- Enforce username uniqueness in the trusted account-provisioning function. Do not rely on client-side checks.
- Firebase Auth stores password credentials; Google Sheets never stores passwords, password hashes, reset tokens, or session tokens.
- The client signs in with the derived alias and password using the Firebase client SDK.
- Password reset is Owner-administered in the first release: issue a random temporary password through a trusted Admin SDK function, set `require_password_change=true` in the staff profile, and require the employee to change it before accessing business screens. Never display or log the temporary password after the one-time issuance flow.
- Do not reveal whether a username exists in public error messages. Apply Firebase/App Check protections where supported, rate limits, and monitoring.

## 3. Trusted backend boundary

Use **Firebase Cloud Functions** as the public API gateway and trusted account-administration layer.

- Every protected request must carry a Firebase ID token.
- Cloud Functions verify the token using the Firebase Admin SDK, then load the staff profile and check `active`, `require_password_change`, and explicit permissions server-side.
- Never trust a user ID, role, permission list, or account status supplied by browser code.
- Only trusted Admin SDK functions may create, disable, or reset staff credentials.
- Only the Owner permission `users.manage` may administer staff accounts and grants. The bootstrap Owner is provisioned out-of-band and cannot be removed or demoted through ordinary staff-management screens.
- Use custom claims only for coarse security metadata if needed; the authoritative fine-grained permission grants remain in the backend data store and are rechecked for each privileged action.
- The browser must not access staff, finance, audit, or inventory sheets directly.

## 4. Google Sheets data boundary

Google Sheets may remain the initial low-volume business data store, but access must be server-mediated:

1. Create a dedicated **staging** spreadsheet.
2. Share it only with the backend service identity using the minimum required access.
3. Cloud Functions read/write through the Google Sheets API using server-side credentials.
4. Keep all spreadsheet IDs and service credentials out of public JavaScript.
5. Apps Script may later be used for trusted scheduled automation, but it must not become a public unauthenticated route to staff data.

This keeps the frontend independent of the storage provider and allows a later move to Firestore or PostgreSQL.

## 5. Staff profile and permission model

Minimum staff profile fields:
- `user_id` — immutable internal ID.
- `auth_uid` — Firebase Authentication UID.
- `username_normalized` — unique sign-in name.
- `display_name`.
- `role_id` — role template reference.
- `active`.
- `require_password_change`.
- `created_at`, `created_by`, `updated_at`.
- `last_sign_in_at` (updated from trusted authentication events).

Authorization:
- Roles are reusable permission templates, not proof of authorization.
- Per-user grants and explicit denials are supported; explicit denial wins over a role grant.
- The Owner has full access. Assistant Owner and Manager receive only delegated permissions.
- Every protected endpoint checks the required permission and, where applicable, record scope (for example, assigned jobs only).
- UI hiding is convenience only; server checks are mandatory.

Initial permission keys:
- `dashboard.read`
- `jobs.read`, `jobs.create`, `jobs.assign`, `jobs.status.update`
- `jobs.diagnosis.write`, `jobs.quote.write`, `jobs.notes.internal`, `jobs.tests.write`, `jobs.deliver`
- `customers.read`, `customers.write`
- `inventory.read`, `inventory.adjust`
- `sales.read`, `sales.create`, `sales.discount.apply`, `sales.refund`
- `purchases.manage`, `expenses.manage`, `payments.read`, `payments.record`
- `reports.read`, `finance.read`
- `users.read`, `users.manage`, `roles.manage`, `settings.manage`, `audit.read`

## 6. Account lifecycle and audit

- Account creation, suspension, reactivation, password reset, role changes, and permission changes are audited.
- Suspension blocks new sign-ins and protected requests. Revoke refresh tokens when suspending an account.
- Preserve historical records when an employee leaves; mark the profile inactive.
- Record actor, target user, action, timestamp, request ID, and safe before/after permission metadata.
- Do not record passwords, ID tokens, refresh tokens, or other secrets in logs.
- Require recent re-authentication for high-risk actions such as changing the bootstrap Owner or granting `users.manage` to another account.
- The Owner account recovery process must be documented before production launch.

## 7. Required API operations

- `auth.login` / `auth.logout`: Firebase client SDK session operations; logout clears the client session.
- `owner.users.list`: requires `users.read`.
- `owner.users.create`: requires `users.manage`; creates Firebase Auth identity and staff profile as one recoverable workflow.
- `owner.users.update`: requires `users.manage`.
- `owner.users.setActive`: requires `users.manage`; suspending also revokes refresh tokens.
- `owner.users.issueTemporaryPassword`: requires `users.manage`; returns the temporary password once only.
- `owner.permissions.get` / `owner.permissions.update`: require `roles.manage` or `users.manage` as appropriate.
- `owner.audit.list`: requires `audit.read`.

Provisioning must be idempotent and recoverable if Firebase account creation succeeds but the profile write fails (or vice versa). Do not silently create duplicate identities.

## 8. Release gates

Before connecting real staff:
- Confirm the final alias domain and username rules.
- Enable Firebase Authentication Email/Password and configure authorized app domains.
- Deploy Cloud Functions to a separate staging Firebase project.
- Create a staging spreadsheet and grant access only to the backend service identity.
- Provision a bootstrap Owner securely; do not hardcode credentials in source control.
- Test disabled accounts, invalid passwords, brute-force/rate limits, permission denial, record scoping, password-change-required flow, token revocation, audit logging, and account provisioning failure recovery.
- Perform a security review before production credentials or customer data are introduced.

## 9. Explicit non-goals

- No plaintext passwords or password hashes in Google Sheets.
- No custom password hashing or session implementation in Apps Script.
- No staff-data access directly from browser JavaScript.
- No production Firebase project, live spreadsheet, or live Apps Script deployment is changed by this document.
