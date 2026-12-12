// Display-only data. Never include this type in Entity, a backup, or a cache.
export type ProcedureDetail = {procedure:string;patient:string};
export type LiveSchedule = {day:string;fetchedAt:string;details:Record<string,ProcedureDetail[]>};
export function abbreviatedPatient(value:unknown):string {
  if(typeof value!=='string')return '';
  const name=(value.includes(',')?value.split(',')[1]:value).trim().split(/\s+/)[0]??'';
  return /^[\p{L}][\p{L}'’-]{0,34}$/u.test(name)?name:'';
}
export function procedureLabel(value:unknown):string {
  return typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,180):'';
}
