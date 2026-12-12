import {date, newItem, newMaterial, newProcedure, type Entity} from './domain';
export const vialChecks = ['Existencia física', 'Concentración comprobada', 'Caducidad vigente', 'Integridad del envase', 'Cantidad suficiente'];
export function biopsyRecords(): Entity[] {
  const category = {id: 'anestesia-local', name: 'Anestesia local'};
  const supplies = {id: 'biopsy-material', name: 'Material de sala'};
  const setup = {id: 'biopsy-setup', name: 'Preparación'};
  const names = ['Gasas', 'Asepsia', 'Campo hendido', 'Jeringa 10 ml', 'Vaso con formol', 'Aguja Trucut', 'Aguja 20 G', 'Aguja 22 G', 'Preservativo', 'Bisturí del 11', 'Septsiol', 'Parche dérmico', 'Dar de alta al paciente en RIS', 'Prender ultrasonido'];
  const materials = names.map((name, n) => ({...newMaterial(), id: `biopsy-material-${n}`, name, category: n < 12 ? supplies.name : setup.name}));
  const lidocaine = {...newMaterial(), id: 'lidocaine-vial', name: 'Frasco de lidocaína', category: category.name, notes: 'Verificar físicamente antes de preparar la sala.'};
  const p = {...newProcedure(), id: 'biopsy-us-v1', name: 'Biopsia percutánea guiada por US', categories: [supplies, category, setup],
    items: [...materials.map((m,n) => ({...newItem(m.id, n < 12 ? supplies.id : setup.id), priority: true})), {...newItem(lidocaine.id, category.id), priority: true, verification: vialChecks}]};
  return [...materials, lidocaine, p, {id: 'lidocaine-reported-incident', kind: 'feedback', procedure: p.id, caseId: 'historical-report', material: lidocaine.id, name: lidocaine.name, quantity: 1, notes: 'Incidente comunicado por el usuario: se olvidó verificar el frasco y no había lidocaína.', applied: true, date: date()}];
}
