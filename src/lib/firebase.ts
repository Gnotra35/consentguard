/**
 * lib/firebase.ts
 * Initializes Firebase app, Auth (web-extension), Firestore, App Check, Remote Config, and AI.
 * Must not crash if env values are missing – throws a clear readable error when used.
 */

import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signInAnonymously,
  onAuthStateChanged,
  signOut as fbSignOut,
  type Auth,
  type User,
} from 'firebase/auth/web-extension';
import { getFirestore, type Firestore } from 'firebase/firestore';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';
import { getRemoteConfig, type RemoteConfig } from 'firebase/remote-config';
import { getAI, GoogleAIBackend, type AI } from 'firebase/ai';

const REQUIRED_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

export function hasFirebaseConfig(): boolean {
  return REQUIRED_ENV_KEYS.every((k) => Boolean(import.meta.env[k]));
}

function requireEnv(key: string): string {
  const val = import.meta.env[key] as string | undefined;
  if (!val) {
    throw new Error(
      `Missing Firebase configuration (${key}). Add your Firebase Web app credentials to .env and rebuild.`
    );
  }
  return val;
}

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;
let ai: AI | undefined;
let remoteConfig: RemoteConfig | undefined;
let appCheck: AppCheck | undefined;

function getFirebaseApp(): FirebaseApp {
  if (app) return app;

  const firebaseConfig = {
    apiKey: requireEnv('VITE_FIREBASE_API_KEY'),
    authDomain: requireEnv('VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: requireEnv('VITE_FIREBASE_PROJECT_ID'),
    storageBucket: requireEnv('VITE_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: requireEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
    appId: requireEnv('VITE_FIREBASE_APP_ID'),
  };

  app = initializeApp(firebaseConfig);
  return app;
}

export function initFirebase(): {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  ai: AI;
  remoteConfig: RemoteConfig;
} {
  const firebaseApp = getFirebaseApp();

  // Initialize App Check first. Set debug token globally before init if provided.
  const debugToken = (import.meta.env.VITE_APPCHECK_DEBUG_TOKEN as string | undefined)?.trim();
  if (debugToken) {
    (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN =
      debugToken === 'true' ? true : debugToken;
  }

  if (!appCheck) {
    try {
      appCheck = initializeAppCheck(firebaseApp, {
        // Placeholder ReCaptchaEnterpriseProvider when debug token is active (documented for extensions)
        provider: new ReCaptchaEnterpriseProvider('placeholder-site-key'),
        isTokenAutoRefreshEnabled: true,
      });
    } catch {
      // Already initialized in this runtime
    }
  }

  if (!auth) auth = getAuth(firebaseApp);
  if (!db) db = getFirestore(firebaseApp);
  if (!remoteConfig) remoteConfig = getRemoteConfig(firebaseApp);

  if (!ai) {
    // Initialize Firebase AI Logic with the Gemini Developer API backend (C1)
    ai = getAI(firebaseApp, { backend: new GoogleAIBackend() });
  }

  return { app: firebaseApp, auth, db, ai, remoteConfig };
}

export function getFirebaseAuth(): Auth {
  if (!auth) initFirebase();
  return auth!;
}

export function getFirestoreDb(): Firestore {
  if (!db) initFirebase();
  return db!;
}

export function getFirebaseAI(): AI {
  if (!ai) initFirebase();
  return ai!;
}

export function getFirebaseRemoteConfig(): RemoteConfig {
  if (!remoteConfig) initFirebase();
  return remoteConfig!;
}

/** Sign in with Google using chrome.identity + Firebase signInWithCredential */
export async function signInWithGoogle(): Promise<User> {
  const authInstance = getFirebaseAuth();
  const clientId = (import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID as string | undefined)?.trim();
  if (!clientId) {
    throw new Error(
      'Google OAuth client ID is not configured. Set VITE_GOOGLE_OAUTH_CLIENT_ID in .env or continue with anonymous sync.'
    );
  }

  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive: true }, async (token) => {
      if (chrome.runtime.lastError || !token) {
        reject(new Error(chrome.runtime.lastError?.message ?? 'Failed to get Google auth token'));
        return;
      }

      try {
        const credential = GoogleAuthProvider.credential(null, token);
        const result = await signInWithCredential(authInstance, credential);
        resolve(result.user);
      } catch (err) {
        reject(err);
      }
    });
  });
}

/** Anonymous Auth fallback so Firestore history still works if Google OAuth is not set up */
export async function signInAnonymouslyFallback(): Promise<User> {
  const authInstance = getFirebaseAuth();
  const result = await signInAnonymously(authInstance);
  return result.user;
}

export async function signOut(): Promise<void> {
  if (!auth) return;
  await fbSignOut(auth);
}

export function getCurrentUser(): User | null {
  if (!auth) return null;
  return auth.currentUser;
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  if (!hasFirebaseConfig()) {
    callback(null);
    return () => {};
  }
  const authInstance = getFirebaseAuth();
  return onAuthStateChanged(authInstance, callback);
}
