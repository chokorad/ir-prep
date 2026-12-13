import {useEffect, useRef, useState} from 'react';
import {ClipboardList, Copy, Plus, RefreshCw, Settings, ShoppingCart, MoreHorizontal} from 'lucide-react';
import {date, uid, newMaterial, type Entity, type Material, type Preparation, type Procedure} from './domain';
import {Field, errorText} from './editors';
import {Modal, shortDate} from './widgets';
import {cartMissing, cartReady, cartState, cartWhatsapp, closeCart, countCart, resetCartCount, dayInZone, demandWhatsapp, failedSchedule, forecast, newCart, newSettings, normalize, scheduleFresh, startCart, closingScheduleDays} from './logistics';
import type {CartReview, CartTemplate, Schedule, ScheduleEvent, ScheduleSettings} from './logistics-schema';
import type {LiveSchedule} from './live-details';
import {authorizeSheets, readSchedule, SheetsError} from './sheets';

export type SheetsAccess={token:string;expires:number};
export function Closing({records,materials,procedures,write,openProtocol,cartOnly,agendaOnly=false,access,setAccess,signedIn}: {
  records:Entity[];materials:Material[];procedures:Procedure[];write:(rows:Entity[])=>Promise<void>;
  openProtocol:(p:Procedure)=>void;cartOnly:boolean;agendaOnly?:boolean;signedIn:boolean;access?:SheetsAccess;setAccess:(value:SheetsAccess|undefined)=>void;
}) {
  const template=records.find((r):r is CartTemplate=>r.kind==='cart-template'&&r.id==='daily-cart-template')??records.find((r):r is CartTemplate=>r.kind==='cart-template')??newCart();
  const settings=records.find((r):r is ScheduleSettings=>r.kind==='schedule-settings'&&r.id==='logistics-settings')??records.find((r):r is ScheduleSettings=>r.kind==='schedule-settings')??newSettings();
  const reviews=records.filter((r):r is CartReview=>r.kind==='cart-review').sort((a,b)=>b.date.localeCompare(a.date));
  const [selected,select]=useState<string>();
  const review=selected?reviews.find(r=>r.id===selected):reviews.find(r=>r.day===dayInZone());
  const today=dayInZone();
  const {nextDay,monday}=closingScheduleDays(new Date(),settings.timeZone);
  const [selectedScheduleDay,setSelectedScheduleDay]=useState<string>();
  const target=selectedScheduleDay===nextDay?nextDay:monday??nextDay;
  const targetLabel=target===nextDay?'mañana':'el lunes';
  const snapshots=records.filter((r):r is Schedule=>r.kind==='schedule').sort((a,b)=>b.day.localeCompare(a.day));
  const currentDownload=snapshots.find(s=>s.day===target);
  const cached=currentDownload?.fetchedAt?currentDownload:snapshots.find(s=>!!s.fetchedAt)??currentDownload;
  const latestAttempt=currentDownload??cached;
  const relevant=cached?.day===target?cached.events.map(event=>({
    ...event,protocol:event.assignedProtocol??event.protocol,
  })).sort((a,b)=>a.time.localeCompare(b.time)):[];
  const needs=forecast(relevant,procedures,materials,reviews[0],settings.freshHours);
  const [modal,setModal]=useState<'template'|'settings'|'cart-export'|'demand-export'|null>(null);
  const [assignment,setAssignment]=useState<ScheduleEvent>();
  const [assignedProtocol,setAssignedProtocol]=useState('');
  const [live,setLive]=useState<LiveSchedule>();
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [online,setOnline]=useState(navigator.onLine);
  const [clock,tick]=useState(Date.now());
  const auto=useRef('');
  const fresh=online&&latestAttempt?.error==='none'&&scheduleFresh(cached,target,Date.now());
  const run=async(fn:()=>Promise<void>)=>{setBusy(true);setError('');try{await fn();}catch(e){setError(errorText(e));}finally{setBusy(false);}};
  async function refresh(auth=access) {
    let next:Schedule;
    setLive(undefined);
    try {
      if(!navigator.onLine)throw new SheetsError('offline');
      if(!auth||auth.expires<=Date.now())throw new SheetsError('authorization');
      next=await readSchedule(auth.token,settings,procedures,target,fetch,details=>{if(navigator.onLine&&document.visibilityState==='visible')setLive(details);},target===nextDay);
      const assignments=new Map(currentDownload?.events.map(event=>[event.id,event.assignedProtocol]));
      next.events=next.events.map(event=>{
        const assignedProtocol=assignments.get(event.id);
        return assignedProtocol?{...event,assignedProtocol}:event;
      });
    } catch(e) {
      const code=e instanceof SheetsError?e.code:'source';
      if(code==='authorization')setAccess(undefined);
      next=failedSchedule(cached?.day===target?cached:undefined,target,code);
      setError(e instanceof SheetsError?e.message:'No se pudo actualizar. Se conserva la última programación.');
    }
    await write([next]);
  }
  useEffect(()=>{
    const update=()=>{setOnline(navigator.onLine);if(!navigator.onLine)setLive(undefined);tick(Date.now());auto.current='';};
    const visibility=()=>{if(document.hidden)setLive(undefined);else update();};
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('online',update);window.addEventListener('offline',update);
    const interval=window.setInterval(()=>tick(Date.now()),60000);
    return()=>{document.removeEventListener('visibilitychange',visibility);clearInterval(interval);window.removeEventListener('online',update);window.removeEventListener('offline',update);};
  },[]);
  useEffect(()=>{
    const key=`${target}:${access?.expires??0}:${online}:${Math.floor(clock/900000)}`;
    if(cartOnly||!access||!online||busy||assignment||auto.current===key)return;
    auto.current=key;void run(()=>refresh());
  },[cartOnly,access?.expires,online,target,nextDay,clock,busy,assignment,JSON.stringify(settings),JSON.stringify(procedures.map(p=>[p.id,p.name]))]);
  useEffect(()=>{
    if(!access||!signedIn){setLive(undefined);return;}
    const timeout=window.setTimeout(()=>setLive(undefined),Math.max(0,access.expires-Date.now()));
    return()=>clearTimeout(timeout);
  },[access?.expires,signedIn]);
  const visibleLive=online&&signedIn&&access&&access.expires>Date.now()&&live?.day===target&&live?.fetchedAt===cached?.fetchedAt?live:undefined;
  const cartCountsFresh=!!review&&review.items.filter(i=>i.required||i.critical).every(i=>!!i.verifiedAt&&Date.now()-Date.parse(i.verifiedAt)>=0&&Date.now()-Date.parse(i.verifiedAt)<=settings.freshHours*3600000);
  const cartStatus=review&&review.day!==today?'Revisión histórica; el carrito de hoy sigue pendiente':review?.outcome==='ready'&&cartReady(review)&&cartCountsFresh?'Carrito listo':review?.outcome==='pending'?'Revisado con pendientes':'Carrito pendiente de revisar';
  const criticalMissing=(review?.items.filter(i=>i.critical&&cartState(i)!=='verificado').length??template.items.filter(i=>i.critical).length)+needs.filter(n=>n.critical&&n.state!=='Disponible').length;
  return <div className="stack closing">
    {!agendaOnly&&<header className="page-heading"><h1>{cartOnly?'Preparar carrito':'Cierre de jornada'}</h1><p>{today} · Carrito fijo y materiales especiales por separado.</p></header>}
    {error&&<p className="error" role="alert">{error}</p>}
    {!agendaOnly&&<section className="panel stack">
      <div className="between wrap"><h2><ShoppingCart size={20}/> Carrito diario</h2><button onClick={()=>setModal('template')}><Settings size={16}/> Editar carrito fijo</button></div>
      <p>Cuenta físicamente cada material. La programación nunca modifica esta lista.</p>
      <div className="actions"><button className="primary" disabled={busy||!template.items.length} onClick={()=>void run(async()=>{const next=startCart(template);await write([next]);select(next.id);})}><Plus size={17}/> Nueva revisión de hoy</button>
        {review&&<span className={`pill ${review.outcome==='ready'&&cartReady(review)&&cartCountsFresh?'success':'pending'}`}>{cartStatus}</span>}</div>
      {!template.items.length&&<p className="empty">Configura materiales y cantidades objetivo en «Editar carrito fijo».</p>}
      {review&&<>
        <p className="muted">Revisión del {review.day} · {shortDate(review.date)}{review.closedAt&&` · Cerrada: ${shortDate(review.closedAt)}`}</p>
        {[...new Set(review.items.map(i=>i.category))].map(category=><section className="stack compact" key={category}><h3>{category}</h3>
          {review.items.filter(i=>i.category===category).map(i=><CartCount key={`${review.id}:${i.id}:${i.verifiedAt}`} item={i} disabled={busy||review.outcome!=='draft'} save={async count=>{await run(async()=>{await write([count===null?resetCartCount(review,i.id):countCart(review,i.id,count)]);});}}/>)}</section>)}
        <p className="muted">Los materiales sin conteo siguen pendientes. Reponer requiere un nuevo conteo confirmado; no se descuenta material automáticamente.</p>
        <div className="actions"><button onClick={()=>setModal('cart-export')}><Copy size={16}/> Faltantes del carrito</button>
          {review.outcome==='draft'&&<><button disabled={busy||review.day!==today} onClick={()=>void run(()=>write([closeCart(review,false)]))}>Guardar: Revisado con pendientes</button>
          <button className="primary" disabled={busy||!cartReady(review)||!cartCountsFresh||review.day!==today} onClick={()=>void run(()=>write([closeCart(review,true)]))}>Confirmar Carrito listo</button></>}</div>
      </>}
      <details><summary>Historial de revisiones ({reviews.length})</summary><div className="stack compact">{reviews.map(r=><button key={r.id} onClick={()=>select(r.id)}>{r.day} · {shortDate(r.date)} · {r.outcome==='ready'?'Carrito listo':r.outcome==='pending'?'Revisado con pendientes':'En revisión'}</button>)}</div></details>
    </section>}
    {!cartOnly&&<section className="panel stack">
      <div className="between wrap"><h2><ClipboardList size={20}/> {target===nextDay?'Procedimientos de mañana':'Procedimientos del lunes'}</h2><button onClick={()=>setModal('settings')}><Settings size={16}/> Conexión y equivalencias</button></div>
      {monday&&<div className="actions" role="group" aria-label="Fecha de programación">
        <button className={target===monday?'selected':undefined} disabled={busy} aria-pressed={target===monday} onClick={()=>setSelectedScheduleDay(monday)}>Lunes · {monday}</button>
        <button className={target===nextDay?'selected':undefined} disabled={busy} aria-pressed={target===nextDay} onClick={()=>setSelectedScheduleDay(nextDay)}>Mañana · {nextDay}</button>
      </div>}
      <p>{target} · Zona horaria de la hoja: {settings.timeZone}. Lectura de Upcoming{settings.includeHGM?' + HGM':''}.</p>
      <div className="actions"><button disabled={busy||!online||!signedIn} onClick={()=>void run(async()=>{const next=await authorizeSheets();setAccess(next);auto.current=`${target}:${next.expires}:${online}:${Math.floor(clock/900000)}`;await refresh(next);})}>Conectar Google Sheets (solo lectura)</button>
        <button disabled={busy} onClick={()=>void run(()=>refresh())}><RefreshCw size={16}/> Actualizar programación</button>
        {access&&<button disabled={busy} onClick={()=>{auto.current='';setAccess(undefined);setLive(undefined);}}>Desconectar Sheets en este dispositivo</button>}</div>
      <p role="status" className={fresh?'success-message':'error'}>{fresh?'Programación actualizada':'Programación no actualizada. La información puede estar desactualizada; no equivale a ausencia de procedimientos.'}</p>
      <p className="muted">Última descarga correcta: {cached?.fetchedAt?shortDate(cached.fetchedAt):'Nunca'}{cached?.day!==target&&cached?` · Copia disponible del ${cached.day}`:''}.</p>
      {!signedIn&&<p className="error">Inicia sesión con Google en Configuración antes de conectar Sheets.</p>}
      {!access&&<p className="muted">Autoriza la lectura en Google para actualizar. El permiso de ChatGPT no se comparte con la PWA.</p>}
      {latestAttempt?.error!=='none'&&latestAttempt?.error&&<p className="error">{({offline:'Sin conexión',authorization:'Autorización de Sheets pendiente',source:'Error al consultar la hoja',structure:'Estructura de hoja modificada'})[latestAttempt.error]}. Conservamos la última descarga correcta.</p>}
      {cached&&cached.day!==target&&<details><summary>Ver última programación descargada — posiblemente desactualizada</summary>{cached.events.map(e=><p key={e.id}>{e.time} · {procedures.find(p=>p.id===e.protocol)?.name??'Sin protocolo configurado'} · {e.count} procedimiento(s)</p>)}</details>}
      {fresh&&!relevant.length&&<p>No hay procedimientos programados para {targetLabel} en las fuentes consultadas.</p>}
      {!visibleLive&&relevant.length>0&&<p className="muted">Conecta o actualiza Sheets para ver {target===nextDay?'el procedimiento original y un nombre abreviado':'el procedimiento original'}. Esos detalles no se guardan en la copia offline.</p>}
      {relevant.map(e=>{const p=procedures.find(p=>p.id===e.protocol),details=visibleLive?.details[e.id];return <article className="logistics-row schedule-card" key={e.id}>
        <span className="schedule-time">{e.time}</span>
        {details?.length?<div className="schedule-live">{details.map((detail,n)=><div className="schedule-person" key={n}><strong>{detail.procedure||p?.name||'Procedimiento por aclarar'}</strong>{detail.patient&&<span className="patient-reference">Nombre abreviado: {detail.patient}</span>}</div>)}</div>:<strong>{e.count} × {p?.name??'Procedimiento por vincular'}</strong>}
        <small>{e.source} · {e.count} procedimiento(s){p?` · Protocolo: ${p.name}`:''}</small>
        {e.ambiguous&&<><p className="error">Coincidencia entre fuentes: confirmar multiplicidad antes de preparar. Se conserva el mayor conteo por fuente.</p><EventCount initial={e.count} disabled={busy} save={count=>run(async()=>{if(!cached)return;await write([{...cached,events:cached.events.map(row=>row.id===e.id?{...row,count,ambiguous:false}:row)}]);})}/></>}
        {!p&&<p className="muted">Sin protocolo configurado.</p>}
        <div className="actions">
          <button disabled={busy||!procedures.length} onClick={()=>{setAssignedProtocol(p?.id??'');setAssignment(e);}}>{p?'Cambiar preparación':'Asignar preparación'}</button>
          {p&&<button disabled={busy} onClick={()=>openProtocol(p)}>Abrir checklist de preparación</button>}
        </div>
        {!procedures.length&&<p className="muted">Agrega un protocolo a la biblioteca para asignarlo.</p>}
      </article>;})}
      {!agendaOnly&&<><h3>Materiales adicionales y especiales</h3>
      <p className="muted">Se compara con el último conteo físico confirmado (máximo {settings.freshHours} h). No reserva existencias ni sustituye la verificación antes de cada procedimiento. La previsión puede cambiar tras consumos.</p>
      {needs.map(n=><article className="logistics-row" key={n.material}><strong>{n.quantity} × {n.name}</strong><span className={`pill ${n.state==='Disponible'?'success':'pending'}`}>{n.state}</span>
        <small>{n.available===null?'Sin conteo físico vigente':`Conteo verificado: ${n.available} · Faltan: ${n.missing}`}{n.critical?' · Indispensable':''}</small>
        {n.conditional&&<p className="error">Condiciones o coincidencias por confirmar. Revisa la checklist del procedimiento.</p>}</article>)}
      <button className="align-start" disabled={!needs.length} onClick={()=>setModal('demand-export')}><Copy size={16}/> Material adicional para preparar o solicitar</button></>}
    </section>}
    {!cartOnly&&!agendaOnly&&<section className="panel stack compact"><h2>Resumen de cierre</h2><p>{cartStatus}</p><p>{fresh?'Programación actualizada':'Programación no actualizada'}</p>
      <p>Procedimientos detectados: {cached?.day===target&&cached.fetchedAt?relevant.reduce((sum,e)=>sum+e.count,0):'Sin confirmar'}{relevant.some(e=>e.ambiguous)?' (hay coincidencias por resolver)':''}</p>
      <p>Materiales especiales pendientes: {needs.filter(n=>n.state!=='Disponible').length}</p><p>Materiales críticos faltantes o sin verificar: {criticalMissing}</p>
      {relevant.some(e=>!e.protocol||!procedures.some(p=>p.id===e.protocol))&&<p className="error">Hay procedimientos sin protocolo; los requerimientos todavía están incompletos.</p>}</section>}
    {assignment&&<Modal title="Asignar preparación" close={()=>setAssignment(undefined)}>
      <form className="stack" onSubmit={event=>{event.preventDefault();void run(async()=>{
        if(!currentDownload||!currentDownload.events.some(row=>row.id===assignment.id)||!procedures.some(p=>p.id===assignedProtocol))throw new Error('La programación o la biblioteca cambió. Cierra la selección y vuelve a abrir el procedimiento.');
        await write([{...currentDownload,events:currentDownload.events.map(row=>row.id===assignment.id?{...row,assignedProtocol}:row)}]);
        setAssignment(undefined);
      });}}>
        <Field label="Preparación de la biblioteca"><select required value={assignedProtocol} onChange={event=>setAssignedProtocol(event.target.value)}>
          <option value="">Selecciona una preparación</option>
          {procedures.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select></Field>
        <button className="primary" disabled={busy||!assignedProtocol}>Guardar asignación</button>
      </form>
    </Modal>}
    {modal==='template'&&<Modal title="Carrito fijo" close={()=>setModal(null)}><CartEditor initial={template} materials={materials} save={async changes=>{await write(changes);setModal(null);}}/></Modal>}
    {modal==='settings'&&<Modal title="Conexión y equivalencias" close={()=>setModal(null)}><ScheduleEditor initial={settings} procedures={procedures} save={async v=>{await write([v]);auto.current='';setModal(null);}}/></Modal>}
    {(modal==='cart-export'||modal==='demand-export')&&<Modal title={modal==='cart-export'?'Faltantes del carrito':'Material adicional'} close={()=>setModal(null)}><PlainExport text={modal==='cart-export'&&review?cartWhatsapp(review):demandWhatsapp(needs)}/>{modal==='cart-export'&&review?.items.some(i=>cartState(i)==='pendiente')&&<p className="error">Quedan materiales sin contar. Esta lista solo incluye faltantes con cantidad conocida.</p>}</Modal>}
  </div>;
}
function CartCount({item,disabled,save}:{item:CartReview['items'][number];disabled:boolean;save:(count:number|null)=>Promise<void>}) {
  const [count,setCount]=useState(item.counted?.toString()??''),[open,setOpen]=useState(false);
  const checked=cartState(item)==='verificado';
  return <><div className={`material-line ${checked?'is-checked':''}`}>
    <label className="material-check"><input type="checkbox" disabled={disabled} checked={checked} aria-label={`Verificar existencia de ${item.name}`} onChange={e=>e.target.checked?setOpen(true):void save(null)}/><span><strong>{item.name}</strong><small>{item.counted===null?'Sin contar':item.counted} / {item.target}</small></span></label>
    <div className="material-signals">{(cartMissing(item)??0)>0&&<span className="mini-alert">Faltan {cartMissing(item)}</span>}{item.critical&&<span className="required-dot" aria-label="Crítico">•</span>}<button className="quiet icon" aria-label={`Contar ${item.name}`} onClick={()=>setOpen(true)}><MoreHorizontal size={21}/></button></div>
  </div>
  {open&&<Modal title={item.name} close={()=>setOpen(false)}><form className="stack" onSubmit={async e=>{e.preventDefault();await save(Number(count));setOpen(false);}}>
    <p>Objetivo: {item.target}{item.critical?' · Crítico':item.required?' · Obligatorio':''}. Cuenta lo que hay físicamente; después de reponer, vuelve a contar.</p>
    <Field label={`Conteo físico de ${item.name}`}><input type="number" required autoFocus min={0} max={9999} step={1} disabled={disabled} value={count} onChange={e=>setCount(e.target.value)}/></Field>
    <button className="primary" disabled={disabled||count===''}>Confirmar conteo{item.counted!==null&&(cartMissing(item)??0)>0?' o reposición':''}</button>
    {item.verifiedAt&&<small>Última confirmación: {shortDate(item.verifiedAt)}</small>}
  </form></Modal>}</>;
}
function CartEditor({initial,materials,save}:{initial:CartTemplate;materials:Material[];save:(changes:Entity[])=>Promise<void>}) {
  const [value,set]=useState(initial),[query,search]=useState(''),[created,setCreated]=useState<Material[]>([]),[name,setName]=useState(''),[category,setCategory]=useState('General'),[error,fail]=useState(''),[busy,setBusy]=useState(false);
  const catalog=[...materials,...created];
  const available=catalog.filter(m=>!value.items.some(i=>i.material===m.id)&&normalize(m.name).includes(normalize(query))).slice(0,30);
  function add(m:Material) {if(value.items.some(i=>i.material===m.id))return;set(old=>({...old,items:[...old.items,{id:uid(),material:m.id,name:m.name,category:m.category,target:1,required:true,critical:false}]}));search('');}
  return <form className="stack" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await save([...created,value]);}catch(e){fail(errorText(e));setBusy(false);}}}>
    <p>Añade materiales y define cuántos debe haber. Puedes crear uno aquí mismo si el catálogo está vacío.</p>
    <Field label="Buscar material para el carrito"><input type="search" value={query} onChange={e=>search(e.target.value)} placeholder="Escribe el nombre…"/></Field>
    <div className="cart-picker">{available.map(m=><button type="button" key={m.id} disabled={value.items.length>=100} onClick={()=>add(m)} aria-label={`Agregar ${m.name} al carrito`}><Plus size={16}/>{m.name}</button>)}</div>
    {!available.length&&<p className="muted">{!catalog.length?'Todavía no hay materiales. Crea el primero abajo.':'Sin materiales disponibles con esa búsqueda. Puedes crear uno nuevo.'}</p>}
    <details open={!catalog.length}><summary>Crear material nuevo</summary><div className="stack compact">
      <Field label="Nombre del nuevo material"><input maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></Field>
      <Field label="Cajón o categoría del nuevo material"><input maxLength={120} value={category} onChange={e=>setCategory(e.target.value)}/></Field>
      <button type="button" disabled={!name.trim()||!category.trim()||value.items.length>=100} onClick={()=>{const existing=catalog.find(m=>normalize(m.name)===normalize(name));if(existing){add(existing);}else{const m={...newMaterial(),name:name.trim(),category:category.trim()};setCreated(old=>[...old,m]);add(m);}setName('');}}>Crear y agregar al carrito</button>
    </div></details>
    <h3>Materiales del carrito ({value.items.length})</h3>
    {value.items.map(i=><section className="cart-edit-line stack compact" key={i.id}><strong>{i.name}</strong>
      <Field label={`Cantidad objetivo de ${i.name}`}><input required type="number" min={1} max={9999} value={i.target||''} onChange={e=>set({...value,items:value.items.map(row=>row.id===i.id?{...row,target:Number(e.target.value)}:row)})}/></Field>
      <details><summary>Más opciones de {i.name}</summary><div className="stack compact"><Field label={`Cajón o categoría de ${i.name}`}><input required maxLength={120} value={i.category} onChange={e=>set({...value,items:value.items.map(row=>row.id===i.id?{...row,category:e.target.value}:row)})}/></Field>
      <label><input type="checkbox" checked={i.required} onChange={e=>set({...value,items:value.items.map(row=>row.id===i.id?{...row,required:e.target.checked}:row)})}/>Obligatorio</label>
      <label><input type="checkbox" checked={i.critical} onChange={e=>set({...value,items:value.items.map(row=>row.id===i.id?{...row,critical:e.target.checked}:row)})}/>Crítico</label>
      <button type="button" onClick={()=>set({...value,items:value.items.filter(row=>row.id!==i.id)})}>Quitar de plantilla</button></div></details></section>)}
    {error&&<p role="alert" className="error">{error}</p>}<button className="primary" disabled={busy}>Guardar carrito fijo</button>
  </form>;
}

function ScheduleEditor({initial,procedures,save}:{initial:ScheduleSettings;procedures:Procedure[];save:(v:ScheduleSettings)=>Promise<void>}) {
  const [value,set]=useState(initial),[alias,setAlias]=useState(''),[protocol,setProtocol]=useState(''),[error,fail]=useState(''),[busy,setBusy]=useState(false);
  return <form className="stack" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await save(value);}catch(e){fail(errorText(e));setBusy(false);}}}>
    <p>Hoja: Seguimientos Intervención · Solo lectura. Upcoming reúne Hospitalizados, Consulta y Referencias. HGM se consulta aparte si la fórmula todavía no lo consolida.</p>
    <p>El procedimiento original y un nombre abreviado se muestran solo conectado. No se guardan nombres ni texto clínico en Firebase o en la copia offline.</p>
    <label><input type="checkbox" checked={value.includeHGM} onChange={e=>set({...value,includeHGM:e.target.checked})}/>Incluir HGM</label>
    <Field label="Vigencia del conteo físico (horas)"><input type="number" min={1} max={24} required value={value.freshHours} onChange={e=>set({...value,freshHours:Number(e.target.value)})}/></Field>
    <p>El nombre exacto del protocolo ya se reconoce. Añade aquí equivalencias exactas; no uses datos de pacientes.</p>
    <Field label="Nombre equivalente en programación"><input maxLength={120} value={alias} onChange={e=>setAlias(e.target.value)}/></Field>
    <Field label="Protocolo equivalente"><select value={protocol} onChange={e=>setProtocol(e.target.value)}><option value="">Seleccionar protocolo</option>{procedures.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
    <button type="button" disabled={!alias.trim()||!protocol||value.aliases.length>=200} onClick={()=>{if(value.aliases.some(a=>normalize(a.alias)===normalize(alias))){fail('Ese nombre ya tiene una equivalencia.');return;}set({...value,aliases:[...value.aliases,{id:uid(),alias:alias.trim(),protocol}]});setAlias('');}}>Agregar equivalencia</button>
    {value.aliases.map(a=><div className="between wrap" key={a.id}><span>{a.alias} → {procedures.find(p=>p.id===a.protocol)?.name??'Protocolo ausente'}</span><button type="button" onClick={()=>set({...value,aliases:value.aliases.filter(row=>row.id!==a.id)})}>Quitar equivalencia</button></div>)}
    {error&&<p className="error" role="alert">{error}</p>}<button className="primary" disabled={busy}>Guardar conexión y equivalencias</button>
  </form>;
}
function PlainExport({text}:{text:string}) {
  const [message,set]=useState('');
  return <div className="stack">{text?<textarea className="export-text" aria-label="Lista plana para WhatsApp" readOnly value={text}/>:<p>No hay faltantes con cantidad conocida para esta lista.</p>}
    <button disabled={!text} onClick={async()=>{try{await navigator.clipboard.writeText(text);set('Lista copiada.');}catch{set('Selecciona el texto y cópialo manualmente.');}}}><Copy size={16}/> Copiar para WhatsApp</button>
    <a className={text?'button':'button disabled'} aria-disabled={!text} href={text?`https://wa.me/?text=${encodeURIComponent(text)}`:undefined} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>{message&&<p role="status">{message}</p>}</div>;
}

function EventCount({initial,disabled,save}:{initial:number;disabled:boolean;save:(count:number)=>Promise<void>}) {
  const [value,set]=useState(String(initial));
  return <form className="actions" onSubmit={e=>{e.preventDefault();void save(Number(value));}}><Field label="Cantidad confirmada de procedimientos"><input required type="number" min={1} max={1000} step={1} value={value} disabled={disabled} onChange={e=>set(e.target.value)}/></Field><button disabled={disabled}>Confirmar cantidad de procedimientos</button></form>;
}
