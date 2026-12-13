import { openDB, unwrap, type DBSchema } from 'idb';
import { collection, doc, onSnapshot, runTransaction } from 'firebase/firestore';
import {cartReady} from './logistics.ts';
import { db } from './cloud';
import { backup, entity, roomReady, syncDecision, uid, validateLinks, type Entity } from './domain';

type Revision = {token: string; version: number; value: Entity; changedAt: string};
export type Row = {id: string; remote?: Revision; draft?: Revision; base?: string | null};
interface Schema extends DBSchema {
  rows: {key: string; value: Row};
}
export const conflict = (row: Row) => !!row.draft
  && syncDecision(row.base ?? null, row.draft.token, row.remote?.token ?? null) === 'conflict';
export const current = (row: Row) => {
  const value = (row.draft ?? row.remote)?.value;
  if (value?.kind === 'cart-review' && value.outcome === 'ready' && !cartReady(value)) return {...value, outcome: 'pending' as const};
  return value?.kind === 'case' && value.finished && !roomReady(value) ? {...value, finished: false} : value;
};
const revision = (value: Entity, version: number): Revision => ({
  value, token: uid(), version, changedAt: new Date().toISOString(),
});
export function openWorkspace(scope: string, account?: string) {
  const local = openDB<Schema>(`ir-prep-v1:${scope}`, 2, {upgrade(database, oldVersion, _newVersion, transaction) {
    if (oldVersion === 0) database.createObjectStore('rows', {keyPath: 'id'});
    if (oldVersion === 1) {
      const previous = unwrap(database);
      if (previous.objectStoreNames.contains('photos')) previous.deleteObjectStore('photos');
      void (async () => {
        let cursor = await transaction.objectStore('rows').openCursor();
        while (cursor) {
          const row = cursor.value;
          if (row.remote) row.remote.value = entity.parse(row.remote.value);
          if (row.draft) row.draft.value = entity.parse(row.draft.value);
          await cursor.update(row);
          cursor = await cursor.continue();
        }
      })().catch(() => transaction.abort());
    }
  }});
  const channel = new BroadcastChannel(`ir-prep:${scope}`);
  const server = db && account ? collection(db, 'users', account, 'records') : null;
  let stopped = false;
  let error = '';
  let busy = false;
  let queued = false;
  let confirmed = false;
  let subscribed = false;
  let unsubscribe: (() => void) | undefined;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach(fn => fn());
  const changed = () => {if (!stopped) {channel.postMessage('changed'); notify();}};
  const fail = (message: string) => {error = message; notify();};
  async function merge(id: string, incoming: Revision) {
    const database = await local;
    const tx = database.transaction('rows', 'readwrite');
    const row = await tx.store.get(id) ?? {id};
    if ((row.remote?.version ?? 0) <= incoming.version) row.remote = incoming;
    if (row.draft?.token === incoming.token) {
      delete row.draft;
      delete row.base;
    }
    await tx.store.put(row);
    await tx.done;
  }
  async function acknowledge(sent: Row, incoming: Revision) {
    const database = await local;
    const tx = database.transaction('rows', 'readwrite');
    const row = await tx.store.get(sent.id) ?? {id: sent.id};
    if ((row.remote?.version ?? 0) <= incoming.version) row.remote = incoming;
    if (row.draft?.token === incoming.token) {
      delete row.draft;
      delete row.base;
    } else if (row.draft && row.base === sent.base) {
      row.base = incoming.token;
    }
    await tx.store.put(row);
    await tx.done;
  }
  async function flush() {
    if (!server || !db || stopped || !navigator.onLine) return;
    if (busy) {queued = true; return;}
    busy = true;
    notify();
    try {
      await navigator.locks.request(`ir-prep-sync:${scope}`, async () => {
        const database = await local;
        for (const row of await database.getAll('rows')) {
          if (stopped || !navigator.onLine) break;
          const draft = row.draft;
          if (!draft || conflict(row)) continue;
          const pointer = doc(server, row.id);
          const result = await runTransaction(db!, async transaction => {
            const snapshot = await transaction.get(pointer);
            const remote = snapshot.data() as Revision | undefined;
            const action = syncDecision(row.base ?? null, draft.token, remote?.token ?? null);
            if (action !== 'write') return {action, remote};
            const next = {...draft, version: (remote?.version ?? 0) + 1};
            transaction.set(pointer, next);
            return {action, remote: next};
          });
          if (result.remote) {
            if (result.action === 'conflict') await merge(row.id, {...result.remote, value: entity.parse(result.remote.value)});
            else await acknowledge(row, {...result.remote, value: entity.parse(result.remote.value)});
            changed();
          }
        }
      });
      if (subscribed) error = '';
    } catch (cause) {
      fail(`Sincronización pendiente. ${cause instanceof Error ? cause.message : 'Revisa la conexión.'}`);
    } finally {
      busy = false;
      notify();
      if (queued) {queued = false; void flush();}
    }
  }
  function connect() {
    if (!server || stopped || unsubscribe) return;
    unsubscribe = onSnapshot(server, {includeMetadataChanges: true}, async snapshot => {
      if (snapshot.metadata.fromCache || stopped) return;
      try {
        for (const item of snapshot.docs) {
          if (item.metadata.hasPendingWrites) continue;
          const data = item.data() as Revision;
          const value = {...data, value: entity.parse(data.value)};
          await merge(item.id, value);
        }
        confirmed = true;
        subscribed = true;
        notify();
        void flush();
      } catch { fail('No se pudo guardar la copia local de la nube.'); }
    }, cause => {
      unsubscribe = undefined;
      subscribed = false;
      fail(`No se pudo leer Firestore. ${cause.message}`);
    });
  }
  function online() {connect(); void flush(); notify();}
  channel.onmessage = notify;
  window.addEventListener('online', online);
  window.addEventListener('offline', notify);
  const retry = server ? window.setInterval(online, 15000) : undefined;
  connect();
  void flush();
  return {
    listen(fn: () => void) {listeners.add(fn); return () => {listeners.delete(fn);};},
    async view() {
      const rows = await (await local).getAll('rows');
      return {rows, busy, error, confirmed, online: navigator.onLine};
    },
    async save(changes: {value: Entity; expected?: string}[]) {
      const parsed = changes.map(change => ({...change, value: entity.parse(change.value)}));
      if (parsed.some(({value}) => value.kind === 'case' && value.finished && !roomReady(value))) throw new Error('Hay material indispensable sin verificar.');
      if (parsed.some(({value}) => value.kind === 'cart-review' && value.outcome === 'ready' && !cartReady(value))) throw new Error('El carrito tiene materiales obligatorios sin verificar o incompletos.');
      const database = await local;
      const tx = database.transaction('rows', 'readwrite');
      const rows = tx.store;
      try {
        for (const {value, expected} of parsed) {
          const row = await rows.get(value.id) ?? {id: value.id};
          const token = (row.draft ?? row.remote)?.token;
          if (token !== expected || conflict(row)) throw new Error('Este registro cambió. Abre la versión actual antes de editar.');
          if (account) {
            row.base = row.draft ? row.base : row.remote?.token ?? null;
            row.draft = revision(value, 0);
          } else row.remote = revision(value, (row.remote?.version ?? 0) + 1);
          await rows.put(row);
        }
        await tx.done;
      } catch (cause) {
        try {tx.abort();} catch { /* The transaction already ended. */ }
        await tx.done.catch(() => {});
        throw cause;
      }
      changed();
      void flush();
    },
    async resolve(id: string, useLocal: boolean, expectedRemote: string, expectedDraft: string) {
      const database = await local;
      const tx = database.transaction('rows', 'readwrite');
      const row = await tx.store.get(id);
      if (!row?.draft || !conflict(row) || row.remote?.token !== expectedRemote || row.draft.token !== expectedDraft)
        throw new Error('El conflicto cambió. Revisa las versiones actuales.');
      if (useLocal) row.base = row.remote.token;
      else {delete row.draft; delete row.base;}
      await tx.store.put(row);
      await tx.done;
      changed();
      void flush();
    },
    async export() {
      const records = (await (await local).getAll('rows')).flatMap(row => current(row) ?? []);
      return backup.parse({format: 'ir-prep', version: 3, records});
    },
    async restore(raw: unknown) {
      const payload = backup.parse(raw);
      validateLinks(payload.records);
      // Copy imports so an existing local or cloud record is never silently overwritten.
      const ids = new Map<string, string>();
      const copyId = (id: string) => {
        if (!ids.has(id)) ids.set(id, uid());
        return ids.get(id)!;
      };
      const records = payload.records.map(e => {
        const id = copyId(e.id);
        switch (e.kind) {
          case 'material': return {...e, id};
          case 'procedure': return {...e, id, items: e.items.map(i => ({...i, material: copyId(i.material)}))};
          case 'case': return {...e, id, procedure: copyId(e.procedure),
            items: e.items.map(i => ({...i, material: copyId(i.material)}))};
          case 'cart-template': return {...e, id, items: e.items.map(i => ({...i, material: copyId(i.material)}))};
          case 'cart-review': return {...e, id, items: e.items.map(i => ({...i, material: copyId(i.material)}))};
          case 'schedule-settings': return {...e, id, aliases: e.aliases.map(a => ({...a, protocol: copyId(a.protocol)}))};
          case 'schedule': return {...e, id, events: e.events.map(i => ({...i, protocol: i.protocol ? copyId(i.protocol) : null, ...(i.assignedProtocol ? {assignedProtocol: copyId(i.assignedProtocol)} : {})}))};
          case 'feedback': return {...e, id, procedure: copyId(e.procedure), caseId: copyId(e.caseId), material: copyId(e.material)};
        }
      });
      const tx = (await local).transaction('rows', 'readwrite');
      const writes: Promise<string>[] = [];
      for (const value of records) {
        writes.push(tx.store.add(account ? {id: value.id, draft: revision(value, 0), base: null}
          : {id: value.id, remote: revision(value, 1)}));
      }
      await Promise.all([...writes, tx.done]);
      changed();
      void flush();
      return records.length;
    },
    close() {
      stopped = true;
      unsubscribe?.();
      clearInterval(retry);
      window.removeEventListener('online', online);
      window.removeEventListener('offline', notify);
      listeners.clear();
      channel.close();
      void local.then(database => database.close()).catch(() => {});
    },
  };
}
export type Workspace = ReturnType<typeof openWorkspace>;


