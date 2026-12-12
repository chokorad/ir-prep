import {date, uid, type Material, type Procedure} from './domain.ts';
import {schedule, scheduleSpreadsheet, type CartTemplate, type CartReview, type Schedule, type ScheduleSettings, type ScheduleEvent} from './logistics-schema.ts';

export const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase();
export function dayInZone(now = new Date(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone, year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const part = (key: string) => parts.find(p => p.type === key)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export function tomorrow(now = new Date(), timeZone = 'America/Mexico_City') {
  return new Date(Date.parse(dayInZone(now, timeZone)+'T12:00:00Z')+86400000).toISOString().slice(0,10);
}
export function closingScheduleDays(now: Date, timeZone: string) {
  const nextDay = tomorrow(now, timeZone);
  const day = Date.parse(dayInZone(now, timeZone) + 'T12:00:00Z');
  const weekday = new Date(day).getUTCDay();
  const monday = weekday === 5 || weekday === 6
    ? new Date(day + (8 - weekday) * 86400000).toISOString().slice(0, 10)
    : undefined;
  return {nextDay, monday};
}
export function newSettings(): ScheduleSettings {
  return {id:'logistics-settings',kind:'schedule-settings',name:'Conexión de programación',spreadsheet:scheduleSpreadsheet,timeZone:'America/Mexico_City',includeHGM:true,freshHours:12,aliases:[]};
}
export function newCart(): CartTemplate {return {id:'daily-cart-template',kind:'cart-template',name:'Carrito diario',items:[]};}
export function startCart(template: CartTemplate, day = dayInZone()): CartReview {
  return {id:uid(),kind:'cart-review',name:'Revisión de carrito',day,date:date(),items:template.items.map(i=>({...i,counted:null,verifiedAt:null})),outcome:'draft',closedAt:null};
}
export const cartMissing = (i: CartReview['items'][number]) => i.counted === null ? null : Math.max(0,i.target-i.counted);
export const cartState = (i: CartReview['items'][number]) => i.counted === null || !i.verifiedAt ? 'pendiente' : i.counted < i.target ? 'faltante' : 'verificado';
export const cartReady = (review: CartReview) => review.items.length > 0 && review.items.filter(i=>i.required || i.critical).every(i=>cartState(i)==='verificado');
export function countCart(review: CartReview, id: string, counted: number): CartReview {
  if (review.outcome !== 'draft') throw new Error('La revisión está cerrada. Inicia otra revisión.');
  if (!Number.isInteger(counted) || counted < 0 || counted > 9999) throw new Error('Introduce un conteo entero entre 0 y 9999.');
  return {...review,items:review.items.map(i=>i.id===id?{...i,counted,verifiedAt:date()}:i)};
}
export function resetCartCount(review:CartReview,id:string):CartReview {
  if(review.outcome!=='draft')throw new Error('La revisión está cerrada. Inicia otra revisión.');
  return {...review,items:review.items.map(i=>i.id===id?{...i,counted:null,verifiedAt:null}:i)};
}
export function closeCart(review: CartReview, ready: boolean): CartReview {
  if (ready && !cartReady(review)) throw new Error('Faltan verificaciones o cantidades obligatorias.');
  return {...review,outcome:ready?'ready':'pending',closedAt:date()};
}
export function cartWhatsapp(review: CartReview) {
  return review.items.filter(i=>(cartMissing(i) ?? 0)>0).map(i=>`- ${cartMissing(i)} × ${i.name.replace(/\s+/g,' ').trim()}`).join('\n');
}
export function sheetDay(value: unknown): string | null {
  if (typeof value === 'number' && value > 1 && value < 100000) return new Date(Date.UTC(1899,11,30)+Math.floor(value)*86400000).toISOString().slice(0,10);
  if (typeof value !== 'string') return null;
  const iso=value.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T].*)?$/);
  if (iso) return validDay(`${iso[1]}-${iso[2]}-${iso[3]}`);
  // Sheet locale is en_US. Numeric serial values are requested to avoid ambiguous display dates.
  const us=value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return us ? validDay(`${us[3]}-${us[1].padStart(2,'0')}-${us[2].padStart(2,'0')}`) : null;
}
function validDay(day: string) {return !Number.isNaN(Date.parse(day+'T12:00:00Z')) && new Date(day+'T12:00:00Z').toISOString().slice(0,10)===day ? day : null;}
export function sheetTime(value: unknown) {
  if(typeof value === 'number' && value>=0 && value<1) {const n=Math.round(value*1440)%1440;return `${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;}
  if(typeof value !== 'string') return 'Sin hora';
  const m=value.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if(!m) return 'Sin hora';
  let h=Number(m[1]);const minutes=Number(m[2]);
  if(m[3]) {if(h<1||h>12)return 'Sin hora';h=h%12+(m[3].toUpperCase()==='PM'?12:0);}
  return h<24 && minutes<60 ? `${String(h).padStart(2,'0')}:${m[2]}`:'Sin hora';
}
export type SourceRow = {source:'Upcoming'|'HGM'; date:unknown; time:unknown; procedure:unknown; patient?:string; rowIndex?:number; canceled?:boolean};
export function projectSchedule(rows: SourceRow[], settings: ScheduleSettings, protocols: Procedure[], day: string, onEvent?:(event:ScheduleEvent,rows:SourceRow[])=>void): Schedule {
  const known = new Map(protocols.map(p=>[normalize(p.name),{protocol:p.id,alias:null as string|null}]));
  for(const a of settings.aliases) if(protocols.some(p=>p.id===a.protocol)) {
    const key=normalize(a.alias), old=known.get(key);
    if(old && old.protocol!==a.protocol) throw new Error('Hay un sinónimo asociado a protocolos diferentes.');
    known.set(key,{protocol:a.protocol,alias:a.id});
  }
  const groups = new Map<string, ScheduleEvent[]>();
  const sourceRows=new Map<string,SourceRow>();
  for(const row of rows) {
    if(row.canceled || sheetDay(row.date)!==day)continue;
    const match=typeof row.procedure==='string'?known.get(normalize(row.procedure)):undefined;
    const time=sheetTime(row.time);
    // Free text never enters the persisted schedule; the optional display callback is memory-only.
    const label=match?.protocol??(typeof row.procedure==='string'?normalize(row.procedure):'');
    const key=`${time}|${label}`;
    const list=groups.get(key)??[];
    const event={id:uid(),day,time,protocol:match?.protocol??null,alias:match?.alias??null,source:row.source,count:1,ambiguous:false};
    list.push(event);sourceRows.set(event.id,row);
    groups.set(key,list);
  }
  const events:ScheduleEvent[]=[];
  for(const list of groups.values()) {
    const sources=new Set(list.map(e=>e.source));
    const selectedSource=[...sources].sort((a,b)=>list.filter(e=>e.source===b).length-list.filter(e=>e.source===a).length)[0];
    if(sources.size>1) {
      // Do not sum repeated feeds. Keep the larger within-source multiplicity and flag uncertainty.
      const counts=[...sources].map(source=>list.filter(e=>e.source===source).length);
      events.push({...list.find(e=>e.source===selectedSource)!,count:Math.max(...counts),ambiguous:true});
    } else events.push({...list[0],count:list.length});
    const event=events[events.length-1];
    onEvent?.(event,list.filter(e=>e.source===selectedSource).map(e=>sourceRows.get(e.id)!));
  }
  const now=date();
  return schedule.parse({id:`schedule-${day}`,kind:'schedule',name:'Programación logística',day,timeZone:settings.timeZone,fetchedAt:now,attemptedAt:now,error:'none',events});
}
export function failedSchedule(previous: Schedule|undefined, day:string, error:Schedule['error']):Schedule {
  return previous ? {...previous,attemptedAt:date(),error} : {id:`schedule-${day}`,kind:'schedule',name:'Programación logística',day,timeZone:'America/Mexico_City',fetchedAt:null,attemptedAt:date(),error,events:[]};
}
export function scheduleFresh(s:Schedule|undefined, target:string, now=Date.now()) {
  return !!s && s.day===target && s.error==='none' && !!s.fetchedAt && now-Date.parse(s.fetchedAt)>=0 && now-Date.parse(s.fetchedAt)<60*60*1000;
}
export type Demand = {material:string;name:string;quantity:number;critical:boolean;conditional:boolean;state:'Disponible'|'Faltante'|'Sin verificar';available:number|null;missing:number|null};
export function forecast(events:ScheduleEvent[], protocols:Procedure[], materials:Material[], review:CartReview|undefined, freshHours:number, now=Date.now()):Demand[] {
  const needs=new Map<string,{material:Material;sum:number;slots:Map<string,number>;critical:boolean;conditional:boolean}>();
  for(const event of events) {
    const p=protocols.find(p=>p.id===event.protocol);if(!p)continue;
    for(const i of p.items.filter(i=>i.room||i.buy||i.priority)) {
      const m=materials.find(m=>m.id===i.material);if(!m)continue;
      const n=needs.get(m.id)??{material:m,sum:0,slots:new Map<string,number>(),critical:false,conditional:false};
      const amount=i.quantity*event.count;n.sum+=amount;
      const slot=event.time==='Sin hora'?'unknown':event.time;
      n.slots.set(slot,(n.slots.get(slot)??0)+amount);
      n.critical ||= i.priority;n.conditional ||= !!i.condition || event.ambiguous;
      needs.set(m.id,n);
    }
  }
  return [...needs.values()].map(n=>{
    // Reuse must be explicitly configured, and unknown times prevent assuming sequential use.
    const quantity=n.material.consumable===false && !n.slots.has('unknown') ? Math.max(...n.slots.values()):n.sum;
    const stock=review?.items.find(i=>i.material===n.material.id);
    const age=stock?.verifiedAt?now-Date.parse(stock.verifiedAt):Infinity;
    const available=stock && stock.counted!==null && age>=0 && age<=freshHours*3600000 && !n.conditional?stock.counted:null;
    return {material:n.material.id,name:n.material.name,quantity,critical:n.critical,conditional:n.conditional,available,missing:available===null?null:Math.max(0,quantity-available),state:available===null?'Sin verificar':available<quantity?'Faltante':'Disponible'};
  });
}
export const demandWhatsapp = (needs:Demand[]) => needs.filter(n=>n.state!=='Disponible').map(n=>`- ${n.missing??n.quantity} × ${n.name.replace(/\s+/g,' ').trim()}${n.state==='Sin verificar'?' (sin verificar)':''}`).join('\n');
