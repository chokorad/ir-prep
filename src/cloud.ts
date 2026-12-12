import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithPopup, signOut, type User } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

const env = import.meta.env;
const config = {
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  appId: env.VITE_FIREBASE_APP_ID,
};
export const owner = env.VITE_FIREBASE_OWNER_EMAIL?.trim().toLowerCase() as string | undefined;
export const emulators = env.VITE_FIREBASE_EMULATORS === 'true';
const ready = Object.values(config).every(Boolean) && owner;
const app = ready ? initializeApp(config) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
export const project = config.projectId;
if (emulators && auth && db) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings: true});
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
export const isOwner = (user: User) => user.emailVerified && user.email?.toLowerCase() === owner;
export async function login() {
  if (!auth) return;
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({prompt: 'select_account', login_hint: owner!});
  const result = await signInWithPopup(auth, provider);
  if (!isOwner(result.user)) {
    await signOut(auth);
    throw new Error('Usa la cuenta de Google autorizada para IR Prep.');
  }
}
