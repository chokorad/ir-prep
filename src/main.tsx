import {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {onAuthStateChanged, signOut, type User} from 'firebase/auth';
import {Activity, ArrowUpRight, Boxes, Check, ClipboardList, Cloud, CloudOff, Download, History,
  LayoutGrid, LogIn, Package, Pencil, Plus, Search, Settings, Star, Upload, WifiOff} from 'lucide-react';
import {auth, isOwner, login, project} from './cloud';
import {date, newMaterial, newProcedure, type Entity, type Feedback, type Material, type Preparation, type Procedure} from './domain';
import {conflict, current, openWorkspace, type Workspace} from './store';
import {errorText, MaterialEditor, ProcedureEditor} from './editors';
import {CaseView, StartCase} from './preparation';
import {Modal, shortDate} from './widgets';
import {biopsyRecords} from './biopsy';
import {Closing, type SheetsAccess} from './closing';
import {demoRecords} from './demo';
import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource-variable/geist/wght.css';
import './styles.css';

type Page = 'cart' | 'closing' | 'procedures' | 'catalog' | 'history' | 'settings';
type Screen = {type: 'material'; initial: Material; token?: string}
  | {type: 'procedure'; initial: Procedure; token?: string}
  | {type: 'start'; procedure: Procedure}
  | {type: 'preview'; procedure: Procedure}
  | {type: 'detail'; material: Material};
type InstallEvent = Event & {prompt(): Promise<unknown>};
const nav = [
  {id: 'procedures', label: 'Procedimientos', icon: LayoutGrid},
  {id: 'cart', label: 'Preparar carrito', icon: Package},
  {id: 'closing', label: 'Cierre de jornada', icon: ClipboardList},
  {id: 'catalog', label: 'Catálogo', icon: Boxes},
  {id: 'history', label: 'Historial', icon: History},
  {id: 'settings', label: 'Configuración', icon: Settings},
] as const;

function Root() {
  const [account, setAccount] = useState<User | null | undefined>(auth ? undefined : null);
  const [session, setSession] = useState<{scope: string; workspace: Workspace}>();
  const scope = account ? `${project}:${account.uid}` : 'local';
  const [authError, setError] = useState('');
  const [authBusy, setBusy] = useState(false);
  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, user => setAccount(user && isOwner(user) ? user : null), cause => {
      setError(errorText(cause)); setAccount(null);
    });
  }, []);
  useEffect(() => {
    if (account === undefined) return;
    const handle = openWorkspace(scope, account?.uid);
    setSession({scope, workspace: handle});
    return () => handle.close();
  }, [scope, account?.uid, account === undefined]);
  async function accountAction() {
    if (!auth || authBusy) return;
    setBusy(true); setError('');
    try {if (account) await signOut(auth); else await login();}
    catch (cause) {setError(errorText(cause));}
    finally {setBusy(false);}
  }
  if (!session || session.scope !== scope) return <p className="loading">Abriendo IR Prep…</p>;
  return <Dashboard key={account?.uid ?? 'local'} workspace={session.workspace} account={account ?? null}
    accountAction={accountAction} authError={authError} authBusy={authBusy}/>;
}

function Dashboard({workspace, account, accountAction, authError, authBusy}: {
  workspace: Workspace; account: User | null; accountAction: () => void; authError: string; authBusy: boolean;
}) {
  const [view, setView] = useState<Awaited<ReturnType<Workspace['view']>>>();
  const [page, navigate] = useState<Page>('procedures');
  const [query, search] = useState('');
  const [favorites, setFavorites] = useState(false);
  const [screen, setScreen] = useState<Screen | null>(null);
  const [caseId, setCase] = useState<string>();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sheetsAccess,setSheetsAccess] = useState<SheetsAccess>();
  const [install, setInstall] = useState<InstallEvent>();
  useEffect(() => {
    let live = true;
    let request = 0;
    const refresh = () => {
      const seq = ++request;
      return workspace.view().then(data => {if (live && seq === request) setView(data);})
        .catch(() => {if (live) setError('No se pudo abrir el almacenamiento local.');});
    };
    const stop = workspace.listen(() => {void refresh();});
    void refresh();
    return () => {live = false; stop();};
  }, [workspace]);
  useEffect(() => {
    const prompt = (event: Event) => {event.preventDefault(); setInstall(event as InstallEvent);};
    const installed = () => setInstall(undefined);
    window.addEventListener('beforeinstallprompt', prompt);
    window.addEventListener('appinstalled', installed);
    return () => {window.removeEventListener('beforeinstallprompt', prompt); window.removeEventListener('appinstalled', installed);};
  }, []);
  const rows = view?.rows ?? [];
  const records = rows.flatMap(row => current(row) ?? []);
  const procedureList = records.filter((r): r is Procedure => r.kind === 'procedure');
  const materials = records.filter((r): r is Material => r.kind === 'material').sort((a,b) => a.name.localeCompare(b.name, 'es'));
  const cases = records.filter((r): r is Preparation => r.kind === 'case').sort((a,b) => b.date.localeCompare(a.date));
  const feedback = records.filter((r): r is Feedback => r.kind === 'feedback').sort((a,b) => b.date.localeCompare(a.date));
  const conflicts = rows.filter(conflict);
  const pending = rows.filter(row => row.draft).length;
  const active = cases.find(c => c.id === caseId);
  const token = (id: string) => {
    const row = rows.find(r => r.id === id);
    return (row?.draft ?? row?.remote)?.token;
  };
  const write = async (records: Entity[]) => {
    await workspace.save(records.map(value => ({value, expected: token(value.id)})));
    setView(await workspace.view());
  };
  async function action(run: () => Promise<void>) {
    setBusy(true); setError(''); setStatus('');
    try {await run(); setView(await workspace.view());}
    catch (cause) {setError(errorText(cause));}
    finally {setBusy(false);}
  }
  function go(next: Page) {navigate(next); search(''); setCase(undefined); setError(''); setStatus('');}
  const normalized = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const matches = (...text: string[]) => normalized(text.join(' ')).includes(normalized(query.trim()));
  const filtered = procedureList.filter(p => (!favorites || p.favorite) && matches(p.name, p.notes))
    .sort((a,b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name, 'es'));
  const catalog = materials.filter(m => matches(m.name, m.category, m.specs, m.brand, m.supplier, m.notes));
  const syncText = !view ? 'Abriendo datos' : !view.online ? 'Sin conexión'
    : view.error ? 'Error de sincronización' : conflicts.length ? `${conflicts.length} en conflicto`
    : !account ? 'Modo local' : pending || view.busy || !view.confirmed ? 'Sincronización pendiente' : 'Sincronizado';
  return <div className="shell">
    <aside className="sidebar">
      <button className="brand" onClick={() => go('procedures')}><span className="brand-icon"><Activity size={23}/></span>
        <span><strong>IR Prep</strong><small>Radiología intervencionista</small></span></button>
      <nav aria-label="Principal">{nav.map(({id, label, icon: Icon}) => <button key={id} aria-current={page === id ? 'page' : undefined}
        className={page === id ? 'selected' : ''} onClick={() => go(id)}><Icon size={19}/><span>{label}</span></button>)}</nav>
      <div className="sidebar-foot"><span className="avatar">{account?.email?.[0]?.toUpperCase() ?? 'IR'}</span>
        <div><strong>{account?.displayName ?? 'Espacio personal'}</strong><small>{account ? 'Cuenta de Google' : 'En este dispositivo'}</small></div></div>
    </aside>
    <main>
      <div className="topbar between"><span>{active ? 'Preparación' : nav.find(n => n.id === page)?.label} <small>· {import.meta.env.VITE_APP_VERSION}</small></span>
        <button className={`sync ${view?.error ? 'danger' : conflicts.length ? 'attention' : ''}`} onClick={() => go('settings')}>
          {!view?.online ? <WifiOff size={16}/> : account ? <Cloud size={16}/> : <CloudOff size={16}/>} {syncText}</button></div>
      <div className="content">
        {(error || authError) && <p className="error" role="alert">{error || authError}</p>}
        {status && <p role="status" className="success-message">{status}</p>}
        {active ? <CaseView key={active.id} value={active} materials={materials}
          incidents={feedback.filter(f => f.procedure === active.procedure)} procedure={procedureList.find(p => p.id === active.procedure)} write={write} back={() => setCase(undefined)}/>
          : page === 'cart' || page === 'closing' ? <Closing records={records} materials={materials} procedures={procedureList} write={write} cartOnly={page==='cart'} signedIn={!!account} access={sheetsAccess} setAccess={setSheetsAccess} openProtocol={procedure=>setScreen({type:'start',procedure})}/> : page === 'procedures' ? <>
            <Closing records={records} materials={materials} procedures={procedureList} write={write} cartOnly={false} agendaOnly signedIn={!!account} access={sheetsAccess} setAccess={setSheetsAccess} openProtocol={procedure=>setScreen({type:'start',procedure})}/>
            <header className="hero">
              <div className="hero-art" aria-hidden="true"><span/><span/><span/><Activity size={92} strokeWidth={1.1}/></div>
              <div className="hero-content"><div className="hero-icon"><ClipboardList size={25}/></div>
                <h1>Mis procedimientos</h1><p>Organiza el material y prepara el checklist de sala.</p>
                <button className="primary" onClick={() => setScreen({type: 'procedure', initial: newProcedure()})}><Plus size={18}/> Nuevo procedimiento</button></div>
            </header>
            <div className="metrics">
              <div className="metric"><LayoutGrid size={20}/><div><strong>{procedureList.length}</strong><span>Procedimientos</span></div></div>
              <button className="metric" onClick={() => go('catalog')}><Package size={20}/><div><strong>{materials.length}</strong><span>Materiales</span></div><ArrowUpRight size={15}/></button>
              <button className="metric" onClick={() => go('history')}><ClipboardList size={20}/><div><strong>{cases.filter(c => !c.finished).length}</strong><span>En preparación</span></div><ArrowUpRight size={15}/></button>
            </div>
            <section className="stack">
              {!procedureList.some(p => p.id === 'biopsy-us-v1') && <button disabled={busy} onClick={() => void action(async () => {await write(biopsyRecords());})}>Añadir protocolo Biopsia percutánea US</button>}
              <div className="between wrap"><h2>Biblioteca</h2><button className={favorites ? 'selected' : ''} aria-pressed={favorites} onClick={() => setFavorites(!favorites)}><Star size={16}/> Favoritos</button></div>
              <label className="search"><Search size={19}/><input aria-label="Buscar procedimientos" placeholder="Buscar procedimiento…" value={query} onChange={e => search(e.target.value)}/></label>
              {filtered.length === 0 && <div className="empty">
                <span className="empty-icon"><ClipboardList size={25}/></span>
                <h3>{!view ? 'Cargando procedimientos…' : procedureList.length ? 'Sin coincidencias' : 'Tu biblioteca está vacía'}</h3>
                {!account && view && !records.length && <button disabled={busy} onClick={() => void action(async () => {
                  await workspace.save(demoRecords().map(value => ({value}))); setStatus('Ejemplo ficticio cargado.');
                })}><Plus size={16}/> Cargar ejemplo ficticio</button>}
              </div>}
              <div className="procedure-list">{filtered.map(p => <article className="panel procedure-row" key={p.id}>
                <span className="tile-icon"><ClipboardList size={23}/></span>
                <div className="row-title"><h3><button className="procedure-name" onClick={() => setScreen({type: 'preview', procedure: p})}>{p.name}</button> {p.favorite && <Star className="star" size={15} fill="currentColor" aria-label="Favorito"/>}</h3>
                  <p>{p.items.length} materiales · {p.categories.length} categorías</p></div>
                <div className="actions"><button aria-label={`Editar ${p.name}`} onClick={() => setScreen({type: 'procedure', initial: p, token: token(p.id)})}><Pencil size={16}/></button>
                  <button className="primary subtle" onClick={() => setScreen({type: 'start', procedure: p})}>Preparar <ArrowUpRight size={15}/></button></div>
              </article>)}</div>
              {!!cases.length && <><div className="between"><h2>Preparaciones recientes</h2><button className="quiet" onClick={() => go('history')}>Ver historial <ArrowUpRight size={15}/></button></div>
                {cases.slice(0, 3).map(c => <CaseLink key={c.id} value={c} open={() => setCase(c.id)}/>)}</>}
            </section>
          </> : page === 'catalog' ? <section className="stack">
            <header className="page-heading between wrap"><div><h1>Catálogo de materiales</h1><p>Fichas reutilizables para tus procedimientos.</p></div>
              <button className="primary" onClick={() => setScreen({type: 'material', initial: newMaterial()})}><Plus size={18}/> Nuevo material</button></header>
            <label className="search"><Search size={19}/><input aria-label="Buscar materiales" placeholder="Buscar material, marca o proveedor…" value={query} onChange={e => search(e.target.value)}/></label>
            {catalog.length === 0 && <div className="empty"><span className="empty-icon"><Package size={25}/></span><h3>{materials.length ? 'Sin coincidencias' : 'Tu catálogo está vacío'}</h3></div>}
            <div className="catalog-grid">{catalog.map(m => <article className="panel material-card" key={m.id}>
              <div className="stack compact material-body"><div className="material-meta"><span className="tile-icon"><Package size={19}/></span><span className="muted">{m.category}</span></div><h3>{m.name}</h3>{m.specs && <p>{m.specs}</p>}
                <div className="actions"><button onClick={() => setScreen({type: 'detail', material: m})}>Ver ficha</button>
                  <button aria-label={`Editar ${m.name}`} onClick={() => setScreen({type: 'material', initial: m, token: token(m.id)})}><Pencil size={16}/></button></div></div>
            </article>)}</div>
          </section> : page === 'history' ? <section className="stack">
            <header className="page-heading"><h1>Historial</h1><p>Preparaciones guardadas y materiales faltantes.</p></header>
            <h2>Preparaciones</h2>
            {cases.length ? cases.map(c => <CaseLink key={c.id} value={c} open={() => setCase(c.id)}/>) : <p className="empty">Aún no hay preparaciones.</p>}
            <h2>Feedback</h2>
            {feedback.length ? feedback.map(f => <article className="panel feedback-row" key={f.id}><div><h3>{f.quantity} × {f.name}</h3>
              <p>{shortDate(f.date)}{f.notes && ` · ${f.notes}`}</p></div><span className={`pill ${f.applied ? 'success' : ''}`}>{f.applied ? 'Incorporado al protocolo' : 'Registrado'}</span></article>)
              : <p className="empty">Aún no hay observaciones.</p>}
          </section> : <section className="stack settings">
            <header className="page-heading"><h1>Configuración</h1><p>Cuenta, sincronización y respaldos.</p></header>
            <section className="panel stack">
              <h2>Cuenta y sincronización</h2>
              <p>{account?.email ?? (auth ? 'Inicia sesión con la cuenta autorizada para sincronizar.' : 'Firebase aún no está configurado. Los datos se guardan en este dispositivo.')}</p>
              <p className="muted">{syncText}{pending ? ` · ${pending} cambios locales` : ''}</p>
              {view?.error && <p className="error" role="alert">{view.error}</p>}
              {auth && <button className="align-start" disabled={authBusy || !view?.online} onClick={accountAction}><LogIn size={17}/> {account ? 'Cerrar sesión' : 'Continuar con Google'}</button>}
              {auth && !account && <p className="muted">Para llevar tu biblioteca local a tu cuenta, exporta un respaldo e impórtalo después de iniciar sesión.</p>}
              {!!conflicts.length && <><h3>Conflictos</h3>{conflicts.map(row => row.remote && row.draft && <article className="conflict stack compact" key={row.id}>
                <h3>{row.draft.value?.name ?? row.remote.value?.name}</h3>
                <div className="form-grid">{[['En este dispositivo', row.draft], ['En la nube', row.remote]].map(([label, version]) => {
                  if (typeof version === 'string') return null;
                  return <details key={String(label)}><summary>{String(label)} · {shortDate(version.changedAt)}</summary><pre>{JSON.stringify(version.value, null, 2)}</pre></details>;
                })}</div>
                <div className="actions">{[true, false].map(local => <button key={String(local)} disabled={busy} onClick={() => void action(async () => {
                  await workspace.resolve(row.id, local, row.remote!.token, row.draft!.token);
                  setStatus('Conflicto resuelto.');
                })}>{local ? 'Conservar versión local' : 'Conservar versión de la nube'}</button>)}</div>
              </article>)}</>}
            </section>
            <section className="panel stack">
              <h2>Respaldo JSON</h2><p>El respaldo incluye fichas, procedimientos, preparaciones y feedback. La importación agrega una copia de los registros.</p>
              <div className="actions"><button disabled={busy} onClick={() => void action(async () => {
                if (conflicts.length) throw new Error('Resuelve los conflictos antes de exportar el respaldo.');
                const data = await workspace.export();
                const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'}));
                const link = document.createElement('a');
                link.href = url; link.download = `ir-prep-${date().slice(0,10)}.json`; link.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                setStatus('Respaldo generado.');
              })}><Download size={17}/> Exportar JSON</button>
                <label className="button"><Upload size={17}/> Importar JSON<input type="file" aria-label="Importar JSON" accept=".json,application/json" disabled={busy}
                  onChange={e => {
                    const file = e.target.files?.[0]; e.target.value = '';
                    if (!file || !confirm('¿Agregar al espacio actual una copia de los registros del respaldo?')) return;
                    void action(async () => {
                      if (file.size > 100_000_000) throw new Error('El respaldo supera el límite de 100 MB.');
                      const count = await workspace.restore(JSON.parse(await file.text()));
                      setStatus(`${count} registros importados.`);
                    });
                  }}/></label></div>
            </section>
            <section className="panel stack"><h2>Instalación</h2><p>En Chrome o Edge, abre el menú del navegador y selecciona la opción para instalar IR Prep.</p>
              {install && <button className="primary align-start" onClick={() => void action(async () => {await install.prompt(); setInstall(undefined);})}><Download size={17}/> Instalar IR Prep</button>}
            </section>
            <p className="muted">Espacio personal de logística. Usa solo notas de logística, sin información de pacientes.</p>
          </section>}
      </div>
    </main>
    {screen && <Modal title={screen.type === 'preview' ? screen.procedure.name : screen.type === 'start' ? 'Nueva preparación' : screen.type === 'detail' ? 'Ficha de material'
      : screen.token ? screen.type === 'material' ? 'Editar material' : 'Editar procedimiento'
      : screen.type === 'material' ? 'Nuevo material' : 'Nuevo procedimiento'} close={() => setScreen(null)}>
      {screen.type === 'procedure' && <ProcedureEditor initial={screen.initial} materials={materials} close={() => setScreen(null)}
        save={async value => {await workspace.save([{value, expected: screen.token}]); setView(await workspace.view()); setScreen(null);}}/>}
      {screen.type === 'material' && <MaterialEditor initial={screen.initial} close={() => setScreen(null)}
        save={async value => {await workspace.save([{value, expected: screen.token}]); setView(await workspace.view()); setScreen(null);}}/>}
      {screen.type === 'preview' && <ProcedurePreview procedure={screen.procedure} materials={materials}/>}
      {screen.type === 'start' && <StartCase procedure={screen.procedure} materials={materials} close={() => setScreen(null)}
        start={async c => {await write([c]); setCase(c.id); setStatus(''); setScreen(null);}}/>}
      {screen.type === 'detail' && <div className="stack">
        <h3>{screen.material.name}</h3><p>{screen.material.category}</p>
        {([['Especificaciones', screen.material.specs], ['Marca', screen.material.brand], ['Proveedor', screen.material.supplier], ['Notas', screen.material.notes]]).map(([label, value]) =>
          value && <div key={label}><strong>{label}</strong><p>{value}</p></div>)}</div>}
    </Modal>}
  </div>;
}
function ProcedurePreview({procedure, materials}: {procedure: Procedure; materials: Material[]}) {
  const materialById = new Map(materials.map(material => [material.id, material]));
  const conditionById = new Map(procedure.conditions.map(condition => [condition.id, condition.name]));

  return <div className="stack">
    {procedure.notes && <p>{procedure.notes}</p>}
    {!procedure.items.length && <p>Este protocolo aún no tiene materiales.</p>}
    {procedure.categories.map(category => {
      const items = procedure.items.filter(item => item.category === category.id);
      if (!items.length) return null;

      return <section className="stack compact" key={category.id}>
        <h3>{category.name}</h3>
        <ul className="protocol-materials">
          {items.map(item => {
            const material = materialById.get(item.material);
            return <li key={item.id}>
              <strong>{item.quantity} × {material?.name ?? 'Material sin ficha en el catálogo'}</strong>
              {item.priority && <span className="pill pending">Indispensable</span>}
              {item.condition && <p>Variante: {conditionById.get(item.condition)}</p>}
              {item.specs && <p>{item.specs}</p>}
              {material?.specs && material.specs !== item.specs && <p>{material.specs}</p>}
              {material?.notes && <p>{material.notes}</p>}
              {!!item.verification?.length && <p>Verificar: {item.verification.join(' · ')}</p>}
            </li>;
          })}
        </ul>
      </section>;
    })}
  </div>;
}
function CaseLink({value, open}: {value: Preparation; open: () => void}) {
  return <button className="panel case-link" onClick={open}><span className="tile-icon"><ClipboardList size={19}/></span>
    <span className="row-title"><strong>{value.name}</strong><small>{shortDate(value.date)}</small></span>
    <span className={`pill ${value.finished ? 'success' : 'pending'}`}>{value.finished && <Check size={14}/>} {value.finished ? 'Finalizada' : 'En curso'}</span>
    <ArrowUpRight size={17}/></button>;
}

createRoot(document.getElementById('root')!).render(<Root/>);
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  void navigator.serviceWorker.register('/sw.js', {updateViaCache: 'none'}).catch(error => console.error('IR Prep service worker', error));




