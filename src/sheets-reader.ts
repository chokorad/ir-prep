import {abbreviatedPatient,procedureLabel,type LiveSchedule} from './live-details.ts';
import {normalize, projectSchedule, sheetDay, type SourceRow} from './logistics.ts';
import type {Procedure} from './domain.ts';
import type {ScheduleSettings} from './logistics-schema.ts';
export class SheetsError extends Error {
  code:'offline'|'authorization'|'source'|'structure';
  constructor(code:'offline'|'authorization'|'source'|'structure') {super({offline:'Sin conexión. Conservamos la última programación.',authorization:'Conecta Google Sheets para autorizar la lectura.',source:'No se pudo actualizar Google Sheets. La copia anterior se conserva.',structure:'La estructura o consolidación de la hoja cambió. Revisa la conexión antes de confiar en la programación.'}[code]);this.code=code;}
}
export async function readSchedule(token:string, settings:ScheduleSettings, procedures:Procedure[], day:string, request:typeof fetch=fetch,onLive?:(live:LiveSchedule)=>void, includePatientNames=true) {
  if(typeof navigator!=='undefined'&&navigator.onLine===false)throw new SheetsError('offline');
  const base=`https://sheets.googleapis.com/v4/spreadsheets/${settings.spreadsheet}`;
  async function get(path:string, params:URLSearchParams) {
    let response:Response;
    try {response=await request(`${base}${path}?${params}`,{headers:{Authorization:`Bearer ${token}`},cache:'no-store',signal:AbortSignal.timeout(20000)});}
    catch {throw new SheetsError(typeof navigator!=='undefined'&&navigator.onLine===false?'offline':'source');}
    if(!response.ok)throw new SheetsError(response.status===401||response.status===403?'authorization':'source');
    return response.json();
  }
  const metadata=await get('',new URLSearchParams({fields:'properties(timeZone,locale),sheets(properties(title,gridProperties(rowCount)))'}));
  if(metadata.properties?.timeZone!==settings.timeZone||metadata.properties?.locale!=='en_US')throw new SheetsError('structure');
  const rowCount=(title:string)=>metadata.sheets?.find((s:{properties:{title:string}})=>s.properties.title===title)?.properties.gridProperties?.rowCount;
  const upcomingRows=rowCount('Upcoming'),hgmRows=rowCount('HGM');
  if(!upcomingRows||upcomingRows>20000||(settings.includeHGM&&(!hgmRows||hgmRows>20000)))throw new SheetsError('structure');
  async function values(ranges:string[]) {
    const params=new URLSearchParams({valueRenderOption:'UNFORMATTED_VALUE',dateTimeRenderOption:'SERIAL_NUMBER'});
    ranges.forEach(r=>params.append('ranges',r));
    return (await get('/values:batchGet',params)).valueRanges as {values?:unknown[][]}[];
  }
  const headers=await values(["'Upcoming'!A1:F1",...(settings.includeHGM?["'HGM'!A1:K1"]:[])]);
  const u=headers[0]?.values?.[0]??[],h=headers[1]?.values?.[0]??[];
  if(!/^Date/.test(String(u[0]))||u[1]!=='Time'||normalize(String(u[4]))!=='pathology'||u[5]!=='Source')throw new SheetsError('structure');
  if(settings.includeHGM&&(h[0]!=='Followup'||h[1]!=='Status'||h[3]!=='Intervencion'||h[4]!=='Time'||h[10]!=='Procedimiento'))throw new SheetsError('structure');
  if(onLive&&includePatientNames&&(u[2]!=='Patient Name'||(settings.includeHGM&&h[5]!=='Name Patient')))throw new SheetsError('structure');
  const params=new URLSearchParams({ranges:"'Upcoming'!A2",includeGridData:'true',fields:'sheets(data(rowData(values(userEnteredValue(formulaValue)))))'});
  const formulaData=await get('',params);
  const formula=formulaData.sheets?.flatMap((s:any)=>s.data??[]).flatMap((d:any)=>d.rowData??[]).flatMap((r:any)=>r.values??[]).map((v:any)=>v.userEnteredValue?.formulaValue).find((f:unknown)=>typeof f==='string');
  if(typeof formula!=='string'||!['Hospitalizados!','Consulta!','Referencias!','VSTACK'].every(part=>formula.includes(part)))throw new SheetsError('structure');
  const includesHGM=/['"]?HGM['"]?!/.test(formula);
  // These are the only data columns read. No names, IDs, contacts, pathology or comments.
  const ranges=[`'Upcoming'!A2:B${upcomingRows}`,`'Upcoming'!E2:E${upcomingRows}`];
  if(settings.includeHGM&&!includesHGM)ranges.push(`'HGM'!A2:B${hgmRows}`,`'HGM'!D2:E${hgmRows}`,`'HGM'!K2:K${hgmRows}`);
  const data=await values(ranges);
  const rows:SourceRow[]=[];
  for(let n=0;n<(data[0]?.values?.length??0);n++) {
    const value=data[0].values![n]?.[0];
    if(value===undefined||value===''||value==='No upcoming procedures')break;
    rows.push({source:'Upcoming',rowIndex:n+2,date:value,time:data[0].values![n]?.[1],procedure:data[1]?.values?.[n]?.[0]});
  }
  if(settings.includeHGM&&!includesHGM)for(let n=0;n<(data[3]?.values?.length??0);n++) {
    const status=normalize(String(data[2]?.values?.[n]?.[1]??''));
    rows.push({source:'HGM',rowIndex:n+2,date:data[3].values![n]?.[0],time:data[3].values![n]?.[1],procedure:data[4]?.values?.[n]?.[0],canceled:data[2]?.values?.[n]?.[0]===true||/muestra tomada|cancelad|realizado|completado/.test(status)});
  }
  if(rows.some(r=>r.date!==undefined&&r.date!==''&&r.date!=='No upcoming procedures'&&!sheetDay(r.date)))throw new SheetsError('structure');
  // Names are fetched only for tomorrow's active rows, abbreviated immediately, and never persisted.
  const targetRows=rows.filter(r=>!r.canceled&&sheetDay(r.date)===day);
  if(onLive&&includePatientNames){
    if(targetRows.length>2000)throw new SheetsError('structure');
    for(let offset=0;offset<targetRows.length;offset+=100){
      const batch=targetRows.slice(offset,offset+100);
      const names=await values(batch.map(r=>`'${r.source}'!${r.source==='Upcoming'?'C':'F'}${r.rowIndex}:${r.source==='Upcoming'?'C':'F'}${r.rowIndex}`));
      batch.forEach((r,n)=>{r.patient=abbreviatedPatient(names[n]?.values?.[0]?.[0]);});
    }
  }
  const details:LiveSchedule['details']={};
  const eventIds=new Map<string,Promise<string>>();
  const result=projectSchedule(rows,settings,procedures,day,(event,sourceRows)=>{
    // Match a scheduled group across refreshes without keeping sheet text or row identifiers.
    const labels=sourceRows.map(row=>typeof row.procedure==='string'?normalize(row.procedure):'').sort();
    const key=JSON.stringify([day,event.time,event.source,event.count,labels]);
    eventIds.set(event.id,crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))
      .then(bytes=>Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('')));
    if(onLive)details[event.id]=sourceRows.map(row=>({procedure:procedureLabel(row.procedure),patient:row.patient??''}));
  });
  await Promise.all(result.events.map(async event=>{
    const previousId=event.id;
    event.id=await eventIds.get(previousId)!;
    if(onLive&&event.id!==previousId){
      details[event.id]=details[previousId];
      delete details[previousId];
    }
  }));
  if(onLive)onLive({day,fetchedAt:result.fetchedAt!,details});
  return result;
}
