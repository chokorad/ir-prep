import {newItem, newMaterial, newProcedure} from './domain';
export function demoRecords() {
  const labels = {...newMaterial(), name: 'Etiquetas de inventario', category: 'Identificación', specs: 'Paquete de etiquetas adhesivas'};
  const covers = {...newMaterial(), name: 'Fundas protectoras', category: 'Consumibles', specs: 'Paquete cerrado'};
  const trays = {...newMaterial(), name: 'Bandeja organizadora', category: 'Organización', specs: 'Bandeja de compartimentos'};
  const spare = {...newMaterial(), name: 'Separadores de bandeja', category: 'Organización'};
  const setup = {id: 'setup', name: 'Organización de sala'};
  const supplies = {id: 'supplies', name: 'Consumibles'};
  const extra = {id: 'extra', name: 'Estación adicional'};
  const p = {...newProcedure(), name: 'Preparación de sala · ejemplo', favorite: true,
    notes: 'Ejemplo ficticio de logística para explorar el checklist y las listas de WhatsApp.',
    categories: [setup, supplies], conditions: [extra],
    items: [newItem(trays.id, setup.id), newItem(labels.id, setup.id),
      {...newItem(covers.id, supplies.id), buy: true, room: false, priority: true},
      {...newItem(spare.id, supplies.id), condition: extra.id, quantity: 2}]};
  return [labels, covers, trays, spare, p];
}
