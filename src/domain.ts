import { z } from 'zod';
import {cartTemplate, cartReview, scheduleSettings, schedule} from './logistics-schema.ts';

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const name = z.string().trim().min(1).max(120);
const notes = z.string().max(1600);
const labels = z.object({id, name});
const unique = <T extends {id: string}>(values: T[]) => new Set(values.map(v => v.id)).size === values.length;
const materialFields = z.object({
  consumable: z.boolean().optional(), name, category: name, specs: notes, brand: name.or(z.literal('')),
  supplier: name.or(z.literal('')), notes,
});
const item = z.object({
  id, material: id, category: id, quantity: z.number().int().min(1).max(999),
  verification: z.array(z.string().max(120)).max(10).optional(), room: z.boolean(), buy: z.boolean(), priority: z.boolean(), condition: id.nullable(), specs: notes,
});
const procedure = z.object({
  id, kind: z.literal('procedure'), name, notes, favorite: z.boolean(),
  categories: z.array(labels).min(1).max(30).refine(unique),
  conditions: z.array(labels).max(30).refine(unique),
  items: z.array(item).max(100).refine(unique),
}).refine(p => p.items.every(i => p.categories.some(c => c.id === i.category)
  && (!i.condition || p.conditions.some(c => c.id === i.condition))), 'Categoría o condición inválida');

const caseItem = item.extend({ info: materialFields, status: z.enum(['pendiente', 'verificado', 'no disponible']).optional(), confirmations: z.array(z.string()).optional() });
const preparation = z.object({
  id, kind: z.literal('case'), procedure: id, name, date: z.string().datetime(), notes,
  categories: z.array(labels).min(1).max(30).refine(unique),
  active: z.array(id).max(30), items: z.array(caseItem).max(100).refine(unique),
  checked: z.array(id).max(100), finished: z.boolean(),
}).refine(c => c.items.every(i => c.categories.some(g => g.id === i.category))
  && c.checked.every(k => c.items.some(i => i.id === k)), 'Preparación inválida');

export const entity = z.union([
  materialFields.extend({ id, kind: z.literal('material') }),
  procedure, preparation, cartTemplate, cartReview, scheduleSettings, schedule,
  z.object({id, kind: z.literal('feedback'), procedure: id, caseId: id, material: id,
    name, quantity: z.number().int().min(1).max(999), notes, applied: z.boolean(), date: z.string().datetime()}),
]);

export type Entity = z.infer<typeof entity>;
export type Material = Extract<Entity, {kind: 'material'}>;
export type Procedure = Extract<Entity, {kind: 'procedure'}>;
export type Preparation = Extract<Entity, {kind: 'case'}>;
export type Feedback = Extract<Entity, {kind: 'feedback'}>;
export type Item = z.infer<typeof item>;
export const uid = () => crypto.randomUUID();
export const date = () => new Date().toISOString();
export const newMaterial = (): Material => ({
  id: uid(), kind: 'material', name: '', category: 'General', specs: '', brand: '', supplier: '', notes: '',
});
export const newProcedure = (): Procedure => ({
  id: uid(), kind: 'procedure', name: '', notes: '', favorite: false,
  categories: [{id: uid(), name: 'General'}], conditions: [], items: [],
});
export const newItem = (material: string, category: string): Item => ({
  id: uid(), material, category, quantity: 1, room: true, buy: false, priority: false, condition: null, specs: '',
});
export function createCase(p: Procedure, materials: Material[], active: string[]): Preparation {
  const lookup = new Map(materials.map(m => [m.id, m]));
  const items = p.items.flatMap(i => {
    if (i.condition && !active.includes(i.condition)) return [];
    const info = lookup.get(i.material);
    if (!info) throw new Error('El protocolo contiene materiales que faltan en el catálogo.');
    return [{...i, info, status: 'pendiente' as const, confirmations: []}];
  });
  return {id: uid(), kind: 'case', procedure: p.id, name: p.name, date: date(), notes: '',
    categories: p.categories, active, items, checked: [], finished: false};
}
export const forRoom = (i: Item) => i.room || i.buy;
export function whatsapp(c: Preparation, mode: 'room' | 'buy') {
  const line = (s: string) => s.replace(/\s+/g, ' ').trim();
  return c.items.filter(mode === 'room' ? forRoom : i => i.buy)
    .map(i => {
      const spec = line(i.specs || i.info.specs);
      return `- ${i.quantity} × ${line(i.info.name)}${spec ? ` (${spec})` : ''}`;
    }).join('\n');
}
export const backup = z.object({
  format: z.literal('ir-prep'), version: z.union([z.literal(1), z.literal(2), z.literal(3)]), records: z.array(entity).max(5000).refine(unique),
});
export function validateLinks(records: Entity[]) {
  const ids = new Set(records.filter(e => e.kind === 'material').map(e => e.id));
  if (records.some(e => (e.kind === 'procedure' || e.kind === 'cart-template') && e.items.some(i => !ids.has(i.material))))
    throw new Error('Faltan fichas del catálogo referenciadas por los protocolos.');
}
export function syncDecision(base: string | null, pending: string, remote: string | null) {
  if (remote === pending) return 'ack';
  return remote === base ? 'write' : 'conflict';
}


export const statusOf = (c: Preparation, i: Preparation['items'][number]) => i.status ?? (i.priority || i.verification?.length ? 'pendiente' : c.checked.includes(i.id) ? 'verificado' : 'pendiente');
export const verified = (c: Preparation, i: Preparation['items'][number]) => statusOf(c, i) === 'verificado' && (i.verification ?? []).every(key => i.confirmations?.includes(key));
export const roomReady = (c: Preparation) => c.items.filter(i => i.priority || i.verification?.length).every(i => verified(c, i));
export function setMaterialStatus(c: Preparation, id: string, status: 'pendiente' | 'verificado' | 'no disponible'): Entity[] {
  const i = c.items.find(i => i.id === id);
  if (!i) throw new Error('Material desconocido');
  if (status === 'verificado' && !(i.verification ?? []).every(key => i.confirmations?.includes(key))) throw new Error('Completa todas las verificaciones del frasco.');
  const changes: Entity[] = [{...c, finished: false, items: c.items.map(row => row.id === id ? {...row, status} : row), checked: status === 'verificado' ? [...new Set([...c.checked, id])] : c.checked.filter(key => key !== id)}];
  if (status === 'no disponible' && statusOf(c, i) !== status) changes.push({id: uid(), kind: 'feedback', procedure: c.procedure, caseId: c.id, material: i.material, name: i.info.name, quantity: i.quantity, notes: 'Incidente: material no disponible físicamente.', applied: false, date: date()});
  return changes;
}
