import {useState} from 'react';
import {ArrowLeft, Check, ChevronDown, ClipboardList, Copy, MessageCircle, MoreHorizontal, Plus, Share2} from 'lucide-react';
import {createCase, date, statusOf, verified, roomReady, setMaterialStatus, forRoom, newItem, newMaterial, uid, whatsapp, type Entity, type Material, type Preparation, type Procedure} from './domain';
import {Field, Toggle, errorText} from './editors';
import {Modal, shortDate} from './widgets';

export function StartCase({procedure, materials, start, close}: {
  procedure: Procedure; materials: Material[]; start: (c: Preparation) => Promise<void>; close: () => void;
}) {
  const [active, set] = useState<string[]>([]);
  const [error, fail] = useState('');
  const [busy, setBusy] = useState(false);
  return <form className="stack" onSubmit={async e => {
    e.preventDefault(); fail(''); setBusy(true);
    try {await start(createCase(procedure, materials, active));}
    catch (cause) {fail(errorText(cause)); setBusy(false);}
  }}>
    <h3>{procedure.name}</h3>
    {procedure.notes && <p>{procedure.notes}</p>}
    {procedure.conditions.length > 0 && <fieldset className="stack compact"><legend>Condiciones de esta preparación</legend>
      {procedure.conditions.map(c => <Toggle key={c.id} label={c.name} checked={active.includes(c.id)}
        change={yes => set(old => yes ? [...old, c.id] : old.filter(id => id !== c.id))}/>)}</fieldset>}
    {error && <p role="alert" className="error">{error}</p>}
    <div className="actions end"><button type="button" onClick={close}>Cancelar</button><button className="primary" disabled={busy}>Iniciar checklist</button></div>
  </form>;
}

export function CaseView({value: storedValue, materials, procedure, incidents, write, back}: {
  value: Preparation; materials: Material[]; procedure?: Procedure; incidents: import('./domain').Feedback[];
  write: (changes: Entity[]) => Promise<void>; back: () => void;
}) {
  const [optimistic, setOptimistic] = useState<Preparation>();
  const value = optimistic ?? storedValue;
  const [modal, setModal] = useState<'room' | 'buy' | 'feedback' | null>(null);
  const [materialId,setMaterialId]=useState<string>();
  const selectedItem=value.items.find(i=>i.id===materialId);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const room = value.items.filter(i => forRoom(i) || i.priority || i.verification?.length);
  const checked = room.filter(i => verified(value, i)).length;
  async function change(changes: Entity[]) {
    setBusy(true); setError('');
    setOptimistic(changes.find((r): r is Preparation => r.kind === 'case' && r.id === value.id));
    try {await write(changes);}
    catch (cause) {setError(errorText(cause)); throw cause;}
    finally {setOptimistic(undefined); setBusy(false);}
  }
  const attempt = (changes: Entity[]) => void change(changes).catch(() => {});
  const exported = modal === 'room' || modal === 'buy' ? whatsapp(value, modal) : '';
  return <div className="stack">
    <button className="quiet align-start" onClick={back}><ArrowLeft size={17}/> Volver a procedimientos</button>
    <header className="page-heading between"><div><p className="muted">{shortDate(value.date)}</p><h1>{value.name}</h1></div>
      {value.finished && roomReady(value) && <span className="pill success"><Check size={15}/> Sala lista</span>}</header>
    <section className="panel prep-status">
      <div className="between"><h2>Preparación de sala</h2><strong>{checked} de {room.length}</strong></div>
      <progress max={room.length || 1} value={checked} aria-label="Avance de preparación"/>
      <div className="actions"><button onClick={() => {setMessage(''); setModal('room');}}><MessageCircle size={17}/> Material para sala</button>
        <button onClick={() => {setMessage(''); setModal('buy');}}><MessageCircle size={17}/> Lista de compra</button></div>
    </section>
    {!roomReady(value) && <p role="status" className="error">Sala pendiente: verifica todos los materiales indispensables.</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {room.length === 0 && <p className="empty">Esta preparación todavía no tiene material para sala.</p>}
    {value.categories.map(g => {
      const group = room.filter(i => i.category === g.id);
      if (!group.length) return null;
      return <details className="panel checklist" key={g.id} open>
        <summary><ClipboardList size={18}/><strong>{g.name}</strong><span className="muted">{group.filter(i => verified(value, i)).length}/{group.length}</span><ChevronDown size={17}/></summary>
        {group.map(i => <div className={`material-line ${verified(value,i)?'is-checked':''} ${statusOf(value,i)==='no disponible'?'is-missing':''}`} key={i.id}>
          <label className="material-check"><input type="checkbox" disabled={busy || value.finished} checked={verified(value,i)} aria-label={`Verificar ${i.info.name}`} onChange={e=>{
            if(e.target.checked&&i.verification?.length){setMaterialId(i.id);return;}
            try{attempt(setMaterialStatus(value,i.id,e.target.checked?'verificado':'pendiente'));}catch(cause){setError(errorText(cause));}
          }}/><span><strong>{i.quantity} × {i.info.name}</strong>{(i.specs||i.info.specs)&&<small>{i.specs||i.info.specs}</small>}</span></label>
          <div className="material-signals">{statusOf(value,i)==='no disponible'&&<span className="mini-alert">Falta</span>}{i.priority&&<span className="required-dot" aria-label="Indispensable">•</span>}{incidents.some(f=>f.material===i.material)&&<span className="history-dot" title="Antecedente de material faltante" aria-label="Antecedente de material faltante">!</span>}
          <button className="quiet icon" aria-label={`Opciones de ${i.info.name}`} onClick={()=>setMaterialId(i.id)}><MoreHorizontal size={21}/></button></div>
        </div>)}
      </details>;
    })}
    <CaseNotes key={value.id} value={value.notes} disabled={busy || value.finished} save={notes => change([{...value, notes}])}/>
    <div className="actions">
      <button onClick={() => setModal('feedback')}><Plus size={17}/> Registrar material faltante</button>
      {!value.finished && <button className="primary" disabled={busy || !roomReady(value)} onClick={() => {
        if (!roomReady(value)) return;
        if (checked === room.length || confirm('Quedan materiales pendientes. ¿Finalizar esta preparación?')) attempt([{...value, finished: true}]);
      }}><Check size={17}/> Finalizar preparación</button>}
    </div>
    {(modal === 'room' || modal === 'buy') && <Modal title={modal === 'room' ? 'Material para sala' : 'Lista de compra'} close={() => setModal(null)}>
      <div className="stack">
        {exported ? <textarea className="export-text" aria-label="Texto para WhatsApp" readOnly value={exported} /> : <p>No hay materiales para esta lista.</p>}
        {message && <p role="status">{message}</p>}
        <div className="actions end">
          <button disabled={!exported} onClick={async () => {
            try {await navigator.clipboard.writeText(exported); setMessage('Texto copiado.');}
            catch {setMessage('Selecciona y copia el texto manualmente.');}
          }}><Copy size={16}/> Copiar texto</button>
          <a className={exported ? 'button primary' : 'button disabled'} aria-disabled={!exported}
            href={exported ? `https://wa.me/?text=${encodeURIComponent(exported)}` : undefined}
            target="_blank" rel="noopener noreferrer"><Share2 size={16}/> Abrir WhatsApp</a>
        </div>
      </div>
    </Modal>}
    {selectedItem&&<Modal title={selectedItem.info.name} close={()=>setMaterialId(undefined)}><MaterialActions key={selectedItem.id} value={value} item={selectedItem} incidents={incidents} busy={busy} save={change} close={()=>setMaterialId(undefined)}/></Modal>}
    {modal === 'feedback' && <Modal title="Material faltante" close={() => setModal(null)}>
      <FeedbackForm value={value} materials={materials} procedure={procedure} busy={busy} submit={async changes => {
        await change(changes); setModal(null);
      }}/>
    </Modal>}
  </div>;
}
function MaterialActions({value,item,incidents,busy,save,close}:{value:Preparation;item:Preparation['items'][number];incidents:import('./domain').Feedback[];busy:boolean;save:(changes:Entity[])=>Promise<void>;close:()=>void}) {
  const [confirmations,setConfirmations]=useState<string[]>(verified(value,item)?item.confirmations??[]:[]);
  const [error,setError]=useState('');
  const checks=item.verification??[];
  async function status(next:'pendiente'|'verificado'|'no disponible') {
    try{const base={...value,items:value.items.map(i=>i.id===item.id?{...i,confirmations}:i)};await save(setMaterialStatus(base,item.id,next));close();}catch(e){setError(errorText(e));}
  }
  return <div className="stack material-actions">
    <p>{item.quantity} × {item.specs||item.info.specs||item.info.category}{item.priority?' · Indispensable':''}</p>
    {incidents.some(f=>f.material===item.material)&&<p className="error">Antecedente de material faltante: comprobar disponibilidad.</p>}
    {!!checks.length&&<fieldset className="stack compact"><legend>Comprobación física obligatoria</legend>{checks.map(key=><label key={key}><input type="checkbox" checked={confirmations.includes(key)} disabled={busy||value.finished} onChange={e=>setConfirmations(old=>e.target.checked?[...old,key]:old.filter(k=>k!==key))}/>{key}</label>)}</fieldset>}
    <button className="primary" disabled={busy||value.finished||!checks.every(key=>confirmations.includes(key))} onClick={()=>void status('verificado')}>Confirmar verificación física</button>
    <div className="actions"><button disabled={busy||value.finished} onClick={()=>void status('no disponible')}>Marcar no disponible</button><button disabled={busy||value.finished} onClick={()=>void status('pendiente')}>Dejar pendiente</button></div>
    <label className="toggle"><input type="checkbox" disabled={busy||value.finished} checked={item.buy} onChange={e=>void save([{...value,items:value.items.map(i=>i.id===item.id?{...i,buy:e.target.checked}:i)}]).catch(e=>setError(errorText(e)))}/>Marcar para solicitar</label>
    <details><summary>Ver ficha del material</summary><p>{[item.info.specs,item.info.brand,item.info.supplier,item.info.notes].filter(Boolean).join(' · ')||'Sin detalles adicionales'}</p></details>
    {error&&<p className="error" role="alert">{error}</p>}
  </div>;
}

function CaseNotes({value, disabled, save}: {value: string; disabled: boolean; save: (value: string) => Promise<void>}) {
  const [draft, set] = useState<{text: string; base: string} | null>(null);
  return <form className="panel stack compact" onSubmit={e => {
    e.preventDefault(); if (draft && draft.base === value) void save(draft.text).then(() => set(null)).catch(() => {});
  }}>
    <Field label="Notas de preparación"><textarea value={draft?.text ?? value} maxLength={1600} disabled={disabled}
      placeholder="Anotaciones de logística, sin datos de pacientes" onChange={e => set({text: e.target.value, base: draft?.base ?? value})}/></Field>
    {draft && draft.base !== value && <p role="alert" className="error">Las notas cambiaron en otro dispositivo. Copia tu borrador antes de abrir la versión actual.</p>}
    {draft && <div className="actions"><button disabled={disabled || draft.base !== value}>Guardar notas</button>
      <button type="button" onClick={() => set(null)}>{draft.base === value ? 'Descartar borrador' : 'Abrir notas actuales'}</button></div>}
  </form>;
}
function FeedbackForm({value, materials, procedure, busy, submit}: {
  value: Preparation; materials: Material[]; procedure?: Procedure; busy: boolean;
  submit: (changes: Entity[]) => Promise<void>;
}) {
  const [selected, select] = useState('');
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [buy, setBuy] = useState(false);
  const [addToProtocol, setAdd] = useState(false);
  const [notes, setNotes] = useState('');
  const [category, setCategory] = useState(value.categories[0].id);
  const [error, fail] = useState('');
  const canApply = !!procedure && procedure.items.length < 100 && !procedure.items.some(i => i.material === selected);
  return <form className="stack" onSubmit={async e => {
    e.preventDefault();
    const creating = selected === 'new';
    const material = creating ? {...newMaterial(), name} : materials.find(m => m.id === selected);
    if (!material) return;
    const changes: Entity[] = [{id: uid(), kind: 'feedback', procedure: value.procedure, caseId: value.id,
      material: material.id, name: material.name, quantity, notes, applied: canApply && addToProtocol, date: date()}];
    if (creating) changes.push(material);
    const item = {...newItem(material.id, category), quantity, buy};
    if (!value.finished && value.items.length < 100) changes.push({...value, items: [...value.items, {...item, info: material}]});
    if (procedure && canApply && addToProtocol) changes.push({...procedure, items: [...procedure.items, {
      ...item, category: procedure.categories.find(g => g.id === category)?.id ?? procedure.categories[0].id,
    }]});
    try {await submit(changes);} catch (cause) {fail(errorText(cause));}
  }}>
    <Field label="Material del catálogo"><select required value={selected} onChange={e => select(e.target.value)}>
      <option value="">Seleccionar material</option>{materials.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
      <option value="new">Crear una ficha nueva</option></select></Field>
    {selected === 'new' && <Field label="Nombre del material"><input required maxLength={120} value={name} onChange={e => setName(e.target.value)}/></Field>}
    <div className="form-grid">
      <Field label="Cantidad"><input type="number" required min={1} max={999} value={quantity || ''} onChange={e => setQuantity(Number(e.target.value))}/></Field>
      <Field label="Categoría"><select value={category} onChange={e => setCategory(e.target.value)}>
        {value.categories.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
    </div>
    <Toggle label="Incluir en compra" checked={buy} change={setBuy}/>
    {canApply && <Toggle label="Agregar al protocolo para futuras preparaciones" checked={addToProtocol} change={setAdd}/>}
    <Field label="Observación"><textarea maxLength={1600} value={notes} onChange={e => setNotes(e.target.value)}/></Field>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary align-start" disabled={busy || !selected}>Guardar feedback</button>
  </form>;
}



