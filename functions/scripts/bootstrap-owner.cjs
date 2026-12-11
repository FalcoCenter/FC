// Run from the functions directory with trusted Application Default Credentials.
// Required: OWNER_UID and FIREBASE_PROJECT_ID. Never run this from browser code.
const admin = require("firebase-admin");
const projectId = process.env.FIREBASE_PROJECT_ID || "falco-center---staging";
const uid = process.env.OWNER_UID;
if (!uid) throw new Error("Set OWNER_UID to the existing Firebase Authentication user UID.");
if (admin.apps.length === 0) admin.initializeApp({ credential: admin.credential.applicationDefault(), projectId });
(async () => {
  const auth = admin.auth();
  const db = admin.firestore();
  const user = await auth.getUser(uid);
  const owners = await db.collection("users").where("role", "==", "owner").where("active", "==", true).limit(2).get();
  if (owners.docs.some(doc => doc.id !== uid) && process.env.ALLOW_OWNER_BOOTSTRAP_OVERWRITE !== "1") {
    throw new Error("An active owner already exists. Refusing to create a second owner.");
  }
  await db.doc("users/" + uid).set({
    email: user.email || "",
    displayName: user.displayName || "Falco Tech Owner",
    role: "owner",
    active: true,
    bootstrappedAt: admin.firestore.FieldValue.serverTimestamp()
  }, { merge: true });
  await auth.setCustomUserClaims(uid, { ...(user.customClaims || {}), role: "owner" });
  process.stdout.write("Owner role configured for UID " + uid + " in " + projectId + ".\n");
})().catch(error => { process.stderr.write(String(error.stack || error) + "\n"); process.exitCode = 1; });
