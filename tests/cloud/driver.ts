import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import { doc, getDocFromServer } from 'firebase/firestore';
import { auth, db, emulators } from '../../src/cloud';

export async function mockGoogle(email: string) {
  if (!emulators || !auth || !location.hostname.match(/^(localhost|127\.0\.0\.1)$/))
    throw new Error('Ejecutar exclusivamente con emuladores locales.');
  const credential = GoogleAuthProvider.credential(JSON.stringify({sub: email, email, email_verified: true}));
  return (await signInWithCredential(auth, credential)).user.uid;
}

export async function readRecord(uid: string, id: string) {
  try {return (await getDocFromServer(doc(db!, 'users', uid, 'records', id))).data();}
  catch (cause) {return (cause as {code: string}).code;}
}
