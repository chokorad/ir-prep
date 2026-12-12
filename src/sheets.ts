import {GoogleAuthProvider, signInWithPopup} from 'firebase/auth';
import {auth, isOwner} from './cloud';
import {SheetsError} from './sheets-reader';
export {readSchedule,SheetsError} from './sheets-reader';
export const SHEETS_SCOPE='https://www.googleapis.com/auth/spreadsheets.readonly';
export async function authorizeSheets() {
  if(!auth)throw new SheetsError('authorization');
  const provider=new GoogleAuthProvider();provider.addScope(SHEETS_SCOPE);
  provider.setCustomParameters({prompt:'select_account',login_hint:auth.currentUser?.email??'',include_granted_scopes:'true'});
  const result=await signInWithPopup(auth,provider);
  if(!isOwner(result.user))throw new SheetsError('authorization');
  const token=GoogleAuthProvider.credentialFromResult(result)?.accessToken;
  if(!token)throw new SheetsError('authorization');
  return {token,expires:Date.now()+50*60*1000};
}
