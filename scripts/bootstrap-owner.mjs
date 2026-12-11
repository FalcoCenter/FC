import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const uid = process.env.FALCO_OWNER_UID;
const serviceAccountPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!uid || !serviceAccountPath) {
  throw new Error("Set FALCO_OWNER_UID and GOOGLE_APPLICATION_CREDENTIALS to a trusted service-account JSON file.");
}
const serviceAccount = JSON.parse(readFileSync(serviceAccountPath, "utf8"));
initializeApp({ credential: cert(serviceAccount), projectId: "falco-center---staging" });
const auth = getAuth();
const user = await auth.getUser(uid);
await getFirestore().doc(`users/${uid}`).set({
  email: user.email || "",
  displayName: user.displayName || "Falco Tech Owner",
  role: "owner",
  active: true,
  createdAt: FieldValue.serverTimestamp(),
  bootstrapSource: "trusted-admin-script"
}, { merge: true });
await auth.setCustomUserClaims(uid, { ...(user.customClaims || {}), role: "owner" });
console.log(`Owner role assigned to UID ${uid}. Re-authenticate before using the dashboard.`);
