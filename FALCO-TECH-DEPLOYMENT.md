# Falco Tech deployment checklist

This branch targets Firebase project `falco-center---staging`. It is not deployed by GitHub Pages automatically.

## First owner bootstrap
1. In Firebase Authentication, create the first owner account manually.
2. Obtain that account's Firebase Auth UID.
3. On a trusted computer, download a service-account JSON for the staging Firebase project. Never upload it to GitHub or the website.
4. Set `GOOGLE_APPLICATION_CREDENTIALS` to that local JSON path and `FALCO_OWNER_UID` to the owner UID.
5. Run `node scripts/bootstrap-owner.mjs` from a trusted environment.
6. Delete/revoke the downloaded key when no longer needed and re-authenticate the owner.

## Deploy backend
- Enable Firebase Authentication Email/Password.
- Ensure the project is on a billing plan that supports Cloud Functions.
- Confirm App Check's reCAPTCHA Enterprise provider is registered for the deployed website hostname.
- Install Firebase CLI and authenticate as a project administrator.
- Run `npm --prefix functions install`.
- Run `npm --prefix functions run build`.
- Deploy rules, indexes and functions: `firebase deploy --only firestore:rules,firestore:indexes,functions --project falco-center---staging`.

## Website
- `index.html` is the Falco Tech / فالكو تيك public site.
- `shop.html` is Falco Store / متجر فالكو ستور.
- `owner.html` is the staff sign-in and owner dashboard.
- GitHub Pages publishes the static pages; Cloud Functions must be deployed separately.

## Not production-complete yet
- FCM customer push notifications and delivery tokens are not wired.
- Repair tracking UI and SMS/WhatsApp notifications need a customer-facing workflow.
- Payment gateway and refunds are not integrated.
- Emulator integration tests, role matrix tests and concurrency tests are required before real business use.
- Review cancellation/return accounting and financial reports before enabling live orders.
- Do not enable App Check enforcement or direct Firestore access exceptions until deployed endpoints and client flows are verified.
