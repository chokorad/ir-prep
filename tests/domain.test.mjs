import {test} from 'node:test';
import assert from 'node:assert/strict';
import {backup, createCase, newItem, newMaterial, newProcedure, syncDecision, validateLinks, whatsapp} from '../src/domain.ts';

const p = newProcedure();
p.name = 'Ejemplo';
const [a,b,c,d] = ['Bandeja', 'Funda', 'Etiqueta', 'Separador'].map(name => ({...newMaterial(), name}));
const g = p.categories[0].id;
p.categories.push({id:'other', name:'Otra categoría'});
p.conditions.push({id:'extra', name:'Estación adicional'});
p.items = [
  {...newItem(a.id, g), quantity: 2},
  {...newItem(b.id, 'other'), room: false, buy: true},
  {...newItem(c.id, g), condition: 'extra', buy: true, specs: 'Lote\n pequeño'},
  {...newItem(d.id, g), room: false},
];
const materials = [a,b,c,d];

test('WhatsApp: sala incluye compras, compra solo compras, sin agrupar y en orden global', () => {
  const c = createCase(p, materials, ['extra']);
  assert.equal(whatsapp(c, 'room'), '- 2 × Bandeja\n- 1 × Funda\n- 1 × Etiqueta (Lote pequeño)');
  assert.equal(whatsapp(c, 'buy'), '- 1 × Funda\n- 1 × Etiqueta (Lote pequeño)');
});
test('condiciones filtran ítems y el caso conserva un protocolo previo', () => {
  const c = createCase(p, materials, []);
  const updated = {...p, items: p.items.slice(1)};
  assert.equal(c.items.length, 3);
  assert.equal(createCase(updated, materials, []).items.length, 2);
  assert.equal(c.items[0].info.name, 'Bandeja');
  assert.throws(() => createCase(p, [], []), /faltan/);
});
test('respaldo valida formato, IDs únicos y referencias', () => {
  const valid = {format:'ir-prep', version:2, records:[...materials,p]};
  assert.ok(backup.safeParse(valid).success);
  assert.equal(backup.safeParse({...valid, version:4}).success, false);
  assert.equal(backup.safeParse({...valid, records:[a,a]}).success, false);
  const old = backup.parse({...valid, version:1, records:[{...a, photo:'img'}], photos:{img:'legacy'}});
  assert.deepEqual(old, {format:'ir-prep', version:1, records:[a]});
  assert.doesNotThrow(() => validateLinks(valid.records));
  assert.throws(() => validateLinks([p]), /Faltan fichas/);
});
test('control de revisiones: edición limpia, reintento idempotente, conflicto y alta', () => {
  assert.equal(syncDecision('base', 'local', 'base'), 'write');
  assert.equal(syncDecision('base', 'local', 'local'), 'ack');
  assert.equal(syncDecision('base', 'local', 'otra'), 'conflict');
  assert.equal(syncDecision(null, 'local', null), 'write');
  assert.equal(syncDecision(null, 'local', 'otra'), 'conflict');
});

test('disponibilidad: frasco, bloqueo, incidente, exportación y compatibilidad de respaldo', async () => {
  const {roomReady, setMaterialStatus, statusOf, entity} = await import('../src/domain.ts');
  const local = {...newMaterial(), name: 'Frasco de prueba'};
  const protocol = {...newProcedure(), name: 'Logística de prueba'};
  protocol.items = [{...newItem(local.id, protocol.categories[0].id), priority: true, verification: ['Existencia física', 'Concentración', 'Caducidad', 'Integridad', 'Cantidad']}];
  let prep = createCase(protocol, [local], []);
  const id = prep.items[0].id;
  assert.equal(roomReady(prep), false);
  assert.throws(() => setMaterialStatus(prep, id, 'verificado'), /verificaciones/);
  const changes = setMaterialStatus(prep, id, 'no disponible');
  assert.equal(changes.length, 2);
  assert.equal(changes[1].kind, 'feedback');
  prep = changes[0];
  assert.equal(setMaterialStatus(prep, id, 'no disponible').length, 1);
  assert.equal(roomReady(prep), false);
  assert.match(whatsapp(prep, 'room'), /Frasco de prueba/);
  assert.equal(whatsapp(prep, 'buy'), '');
  prep.items[0].buy = true;
  assert.match(whatsapp(prep, 'buy'), /Frasco de prueba/);
  prep.items[0].confirmations = [...protocol.items[0].verification];
  prep = setMaterialStatus(prep, id, 'verificado')[0];
  assert.equal(roomReady(prep), true);
  assert.equal(entity.parse(prep).items[0].status, 'verificado');
  assert.equal(backup.parse({format:'ir-prep', version:2, records:[prep]}).records[0].items[0].confirmations.length, 5);
  const next = createCase(protocol, [local], []);
  assert.equal(statusOf(next, next.items[0]), 'pendiente');
  const legacy = {...prep, items: prep.items.map(({status, confirmations, ...i}) => i)};
  assert.equal(roomReady(entity.parse(legacy)), false);
});
