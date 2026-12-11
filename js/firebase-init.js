/**
 * Falco Center — Firebase App Check bootstrap (STAGING)
 * This file initializes Firebase App Check only. It does not enable enforcement,
 * authenticate users, or protect Google Apps Script endpoints by itself.
 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app-check.js";

const firebaseConfig = {
  apiKey: "AIzaSyDVgoB3iZzXdahT9u_hBD7B-edMmQ9mnyY",
  authDomain: "falco-center---staging.firebaseapp.com",
  projectId: "falco-center---staging",
  storageBucket: "falco-center---staging.firebasestorage.app",
  messagingSenderId: "625342802481",
  appId: "1:625342802481:web:7282d1d29cddedd9150310",
  measurementId: "G-ELR3LY2DQ9"
};

const RECAPTCHA_ENTERPRISE_SITE_KEY =
  "6LffKEUuAAAAABzYuxeN_ITE5b6x1CWKraSlL1pt";

try {
  const app = initializeApp(firebaseConfig);
  const appCheck = initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_ENTERPRISE_SITE_KEY),
    isTokenAutoRefreshEnabled: true
  });

  // Expose readiness for later Firebase Auth/Functions integration.
  window.falcoFirebaseApp = app;
  window.falcoAppCheck = appCheck;
  window.falcoAppCheckReady = Promise.resolve(appCheck);
  console.info("[Falco] Firebase App Check initialized (staging, monitor-only).");
} catch (error) {
  // Do not break the public website while App Check is being rolled out.
  window.falcoAppCheckReady = Promise.reject(error);
  window.falcoAppCheckReady.catch(() => {});
  console.error("[Falco] App Check initialization failed:", error);
}
