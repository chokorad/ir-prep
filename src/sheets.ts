import {GoogleAuthProvider, reauthenticateWithPopup} from 'firebase/auth';
import {auth, isOwner} from './cloud';
import {SheetsError} from './sheets-reader';
export {readSchedule,SheetsError} from './sheets-reader';
export const SHEETS_SCOPE='https://www.googleapis.com/auth/spreadsheets.readonly';
export async function authorizeSheets() {
  const user=auth?.currentUser;
  if(!user||!isOwner(user))throw new SheetsError('authorization');
  const provider=new GoogleAuthProvider();provider.addScope(SHEETS_SCOPE);
  provider.setCustomParameters({login_hint:user.email??'',include_granted_scopes:'true'});
  const result=await reauthenticateWithPopup(user,provider);
  if(!isOwner(result.user))throw new SheetsError('authorization');
  const token=GoogleAuthProvider.credentialFromResult(result)?.accessToken;
  if(!token)throw new SheetsError('authorization');
  return {token,expires:Date.now()+50*60*1000};
}
