import { cloneElement, useId, useState, type FormEvent, type ReactElement } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { newItem, uid, type Material, type Procedure, type Item } from './domain';

export const errorText = (cause: unknown) => cause instanceof Error ? cause.message : 'No se pudo completar la operación.';
export function Field({label, children}: {label: string; children: ReactElement<{id?: string}>}) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label>{cloneElement(children, {id})}</div>;
}
export function Toggle({label, checked, change}: {label: string; checked: boolean; change: (value: boolean) => void}) {
  return <label className="toggle"><input type="checkbox" checked={checked} onChange={e => change(e.target.checked)} />{label}</label>;
}
export function MaterialEditor({initial, save, close}: {
  initial: Material;
  save: (m: Material) => Promise<void>; close: () => void;
}) {
  const [draft, set] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const field = (key: 'name' | 'category' | 'brand' | 'supplier' | 'specs' | 'notes', value: string) =>
    set(old => ({...old, [key]: value}));
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try {await save(draft);}
    catch (cause) {setError(errorText(cause)); setBusy(false);}
  }
  return <form className="stack" onSubmit={submit}>
    <div className="form-grid">
      <Field label="Nombre"><input required maxLength={120} value={draft.name} onChange={e => field('name', e.target.value)} /></Field>
      <Field label="Categoría"><input required maxLength={120} value={draft.category} onChange={e => field('category', e.target.value)} /></Field>
      <Field label="Marca"><input maxLength={120} value={draft.brand} onChange={e => field('brand', e.target.value)} /></Field>
      <Field label="Proveedor"><input maxLength={120} value={draft.supplier} onChange={e => field('supplier', e.target.value)} /></Field>
    </div>
    <Field label="Uso entre procedimientos"><select value={draft.consumable === undefined ? "unknown" : String(draft.consumable)} onChange={e => {const next={...draft};if(e.target.value==="unknown")delete next.consumable;else next.consumable=e.target.value==="true";set(next);}}><option value="unknown">Sin definir: sumar cantidades por seguridad</option><option value="true">Consumible: sumar cantidades</option><option value="false">Reutilizable: solo entre horarios distintos</option></select></Field>
    <Field label="Especificaciones"><textarea maxLength={1600} value={draft.specs} onChange={e => field('specs', e.target.value)}/></Field>
    <Field label="Notas"><textarea maxLength={1600} value={draft.notes} onChange={e => field('notes', e.target.value)}/></Field>
    {error && <p role="alert" className="error">{error}</p>}
    <div className="actions end"><button type="button" onClick={close}>Cancelar</button><button className="primary" disabled={busy}>Guardar material</button></div>
  </form>;
}
export function ProcedureEditor({initial, materials, save, close}: {
  initial: Procedure; materials: Material[]; save: (p: Procedure) => Promise<void>; close: () => void;
}) {
  const [draft, set] = useState(initial);
  const [add, setAdd] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const editItem = (id: string, patch: Partial<Item>) =>
    set(p => ({...p, items: p.items.map(i => i.id === id ? {...i, ...patch} : i)}));
  function move(index: number, offset: number) {
    const items = [...draft.items];
    [items[index], items[index + offset]] = [items[index + offset], items[index]];
    set({...draft, items});
  }
  async function submit(e: FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    try {await save(draft);}
    catch (cause) {setError(errorText(cause)); setBusy(false);}
  }
  return <form className="stack" onSubmit={submit}>
    <Field label="Nombre del procedimiento"><input required maxLength={120} value={draft.name} onChange={e => set({...draft, name: e.target.value})}/></Field>
    <Field label="Notas del protocolo"><textarea maxLength={1600} value={draft.notes} onChange={e => set({...draft, notes: e.target.value})}/></Field>
    <Toggle label="Favorito" checked={draft.favorite} change={favorite => set({...draft, favorite})}/>
    <div className="form-grid">
      {(['categories', 'conditions'] as const).map(key => <section className="panel stack compact" key={key}>
        <h3>{key === 'categories' ? 'Categorías' : 'Condiciones'}</h3>
        {draft[key].map(g => <div className="input-row" key={g.id}>
          <input aria-label={key === 'categories' ? 'Nombre de categoría' : 'Nombre de condición'} required maxLength={120}
            value={g.name} onChange={e => set({...draft, [key]: draft[key].map(c => c.id === g.id ? {...c, name: e.target.value} : c)})}/>
          <button type="button" className="icon" aria-label="Quitar" disabled={key === 'categories' && (draft.categories.length === 1 || draft.items.some(i => i.category === g.id))}
            onClick={() => set({...draft, [key]: draft[key].filter(c => c.id !== g.id),
              items: draft.items.map(i => i.condition === g.id && key === 'conditions' ? {...i, condition: null} : i)})}><Trash2 size={16}/></button>
        </div>)}
        <button type="button" disabled={draft[key].length >= 30} onClick={() => set({...draft, [key]: [...draft[key], {id: uid(), name: ''}]})}>
          <Plus size={16}/> {key === 'categories' ? 'Agregar categoría' : 'Agregar condición'}</button>
      </section>)}
    </div>
    <h3>Materiales del protocolo</h3>
    <div className="input-row">
      <select aria-label="Material del catálogo" value={add} onChange={e => setAdd(e.target.value)}>
        <option value="">Seleccionar material del catálogo</option>
        {materials.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      <button type="button" disabled={!add || draft.items.length >= 100} onClick={() => {
        set({...draft, items: [...draft.items, newItem(add, draft.categories[0].id)]}); setAdd('');
      }}><Plus size={16}/> Agregar</button>
    </div>
    {draft.items.map((i, index) => <section className="panel stack compact" key={i.id}>
      <div className="between"><strong>{materials.find(m => m.id === i.material)?.name ?? 'Material ausente'}</strong>
        <div className="actions">
          <button type="button" className="icon" aria-label="Subir" disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={16}/></button>
          <button type="button" className="icon" aria-label="Bajar" disabled={index === draft.items.length - 1} onClick={() => move(index, 1)}><ArrowDown size={16}/></button>
          <button type="button" className="icon" aria-label="Quitar material" onClick={() => set({...draft, items: draft.items.filter(row => row.id !== i.id)})}><Trash2 size={16}/></button>
        </div>
      </div>
      <div className="form-grid three">
        <Field label="Cantidad"><input required type="number" min={1} max={999} value={i.quantity || ''} onChange={e => editItem(i.id, {quantity: Number(e.target.value)})}/></Field>
        <Field label="Categoría"><select value={i.category} onChange={e => editItem(i.id, {category: e.target.value})}>
          {draft.categories.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
        <Field label="Condición"><select value={i.condition ?? ''} onChange={e => editItem(i.id, {condition: e.target.value || null})}>
          <option value="">Siempre</option>{draft.conditions.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
      </div>
      <Field label="Especificación en este protocolo"><input maxLength={1600} value={i.specs} onChange={e => editItem(i.id, {specs: e.target.value})}/></Field>
      <div className="actions"><Toggle label="Sala" checked={i.room} change={room => editItem(i.id, {room})}/>
        <Toggle label="Compra" checked={i.buy} change={buy => editItem(i.id, {buy})}/>
        <Toggle label="Indispensable" checked={i.priority} change={priority => editItem(i.id, {priority})}/></div>
    </section>)}
    {error && <p role="alert" className="error">{error}</p>}
    <div className="actions end"><button type="button" onClick={close}>Cancelar</button><button className="primary" disabled={busy}>Guardar procedimiento</button></div>
  </form>;
}

