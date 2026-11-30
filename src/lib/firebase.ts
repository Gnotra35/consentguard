/**
 * lib/firebase.ts
 * Initializes Firebase app, Auth (web-extension), Firestore, App Check, Remote Config, and AI.
 * Must not crash if env values are missing – throws a clear readable error when used.
 */

import { FirebaseError, initializeApp, type FirebaseApp } from 'firebase/app';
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
  CustomProvider,
  getToken,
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

export function hasGoogleOAuthConfig(): boolean {
  return Boolean((import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID as string | undefined)?.trim());
}

export function signInErrorMessage(error: unknown, method: 'google' | 'anonymous'): string {
  if (error instanceof FirebaseError) {
    if (error.code === 'auth/operation-not-allowed' || error.code === 'auth/admin-restricted-operation') {
      const provider = method === 'google' ? 'Google' : 'Anonymous';
      return `Enable ${provider} in Firebase Console → Authentication → Sign-in method, then retry.`;
    }
    if (error.code === 'auth/network-request-failed') {
      return 'Firebase Authentication could not connect. Check your connection and retry.';
    }
  }
  return error instanceof Error && error.message.trim()
    ? error.message
    : 'Sign-in failed. Try again in Account settings.';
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

function describeAppCheckFailure(cause: unknown): string {
  const registrationHelp =
    "Register this extension's debug token for the matching Firebase Web app, then retry.";

  if (cause instanceof FirebaseError && cause.code.startsWith('appCheck/')) {
    const status = cause.customData?.httpStatus;
    if (cause.code === 'appCheck/fetch-network-error') {
      return 'The extension could not reach Firebase App Check. In DevTools → Network, check whether the exchangeDebugToken request was blocked.';
    }
    if (typeof status === 'number') {
      const detail = `Firebase App Check token exchange failed (HTTP ${status}).`;
      if (status === 403) {
        return `${detail} Check the token registration and whether the Web app's API key allows the Firebase App Check API.`;
      }
      return `${detail} ${registrationHelp}`;
    }
  }

  return `Firebase AI Logic rejected App Check. ${registrationHelp}`;
}

export class FirebaseAppCheckError extends Error {
  constructor(message?: string, cause?: unknown) {
    super(message ?? describeAppCheckFailure(cause), { cause });
    this.name = 'FirebaseAppCheckError';
  }
}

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

  // Initialize App Check first when a debug token is configured.
  // ReCaptchaEnterpriseProvider loads external scripts blocked by MV3 CSP,
  // so extensions use CustomProvider + debug token exchange in dev/judging.
  const debugToken = (import.meta.env.VITE_APPCHECK_DEBUG_TOKEN as string | undefined)?.trim();
  if (!appCheck && debugToken) {
    (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN =
      debugToken === 'true' ? true : debugToken;

    appCheck = initializeAppCheck(firebaseApp, {
      provider: new CustomProvider({
        // The SDK handles debug token exchange before consulting this provider.
        getToken: async () => {
          throw new Error('An App Check provider is required outside debug mode.');
        },
      }),
      isTokenAutoRefreshEnabled: true,
    });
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

  export async function verifyFirebaseAppCheck(): Promise<void> {
    if (!appCheck) {
      throw new FirebaseAppCheckError(
        'App Check is required for cloud analysis. Set VITE_APPCHECK_DEBUG_TOKEN=true in .env for local testing, then rebuild and reload the extension.'
      );
    }

    try {
      await getToken(appCheck);
    } catch (error) {
      const message = error instanceof FirebaseError ? undefined : 'Firebase App Check could not verify this extension. Check the exchangeDebugToken request in DevTools → Network.';
      throw new FirebaseAppCheckError(message, error);
    }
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
      return () => { };
    }
    const authInstance = getFirebaseAuth();
    return onAuthStateChanged(authInstance, callback);
  }
