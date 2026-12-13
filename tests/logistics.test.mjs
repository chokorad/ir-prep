import {test} from 'node:test';
import assert from 'node:assert/strict';
import {backup, entity, newMaterial, newProcedure, newItem, createCase, roomReady} from '../src/domain.ts';
import {newCart, startCart, countCart, resetCartCount, closeCart, cartReady, cartState, cartWhatsapp, newSettings, projectSchedule, forecast, failedSchedule, scheduleFresh, tomorrow, sheetDay, closingScheduleDays} from '../src/logistics.ts';
import {readSchedule, SheetsError} from '../src/sheets-reader.ts';
import {abbreviatedPatient} from '../src/live-details.ts';

test('cierre anticipa el lunes desde el viernes y conserva el día siguiente',()=>{
  const zone='America/Mexico_City';
  assert.deepEqual(closingScheduleDays(new Date('2026-12-12T03:00:00Z'),zone),
    {nextDay:'2026-12-12',monday:'2026-12-14'});
  assert.deepEqual(closingScheduleDays(new Date('2026-12-12T18:00:00Z'),zone),
    {nextDay:'2026-12-13',monday:'2026-12-14'});
  assert.deepEqual(closingScheduleDays(new Date('2026-12-13T18:00:00Z'),zone),
    {nextDay:'2026-12-14',monday:undefined});
  assert.deepEqual(closingScheduleDays(new Date('2027-12-31T18:00:00Z'),zone),
    {nextDay:'2028-01-01',monday:'2028-01-03'});
});

const material={...newMaterial(),name:'Consumible ficticio',consumable:true};
const protocol={...newProcedure(),name:'Procedimiento ficticio'};
protocol.items=[{...newItem(material.id,protocol.categories[0].id),quantity:3,priority:true}];
const settings={...newSettings(),aliases:[{id:'alias-test',alias:'Alias de prueba',protocol:protocol.id}]};
const template={...newCart(),items:[{id:'cart-item',material:material.id,name:material.name,category:'Cajón A',target:5,required:true,critical:true}]};

test('carrito fijo: vacío no listo, conteo, faltantes, reposición confirmada y nueva jornada',()=>{
  assert.equal(cartReady(startCart(newCart())),false);
  const fresh=startCart(template);
  assert.equal(cartState(fresh.items[0]),'pendiente');
  assert.throws(()=>closeCart(fresh,true),/Faltan/);
  const short=countCart(fresh,'cart-item',2);
  assert.equal(cartState(short.items[0]),'faltante');
  assert.equal(cartWhatsapp(short),'- 3 × Consumible ficticio');
  assert.equal(closeCart(short,false).outcome,'pending');
  const replenished=countCart(short,'cart-item',5);
  assert.equal(cartReady(replenished),true);
  assert.equal(cartReady(resetCartCount(replenished,'cart-item')),false);
  assert.equal(resetCartCount(replenished,'cart-item').items[0].counted,null);
  assert.equal(closeCart(replenished,true).outcome,'ready');
  assert.throws(()=>countCart(closeCart(replenished,true),'cart-item',0),/cerrada/);
  assert.equal(startCart(template).items[0].counted,null);
  assert.equal(template.items[0].target,5);
  assert.throws(()=>countCart(fresh,'cart-item',-1),/entero/);
});
test('crítico siempre bloquea, aunque esté marcado opcional',()=>{
  const c=startCart({...template,items:[{...template.items[0],required:false}]});
  assert.equal(cartReady(c),false);
});
test('mañana usa zona horaria de origen y respeta cambio de mes y año',()=>{
  assert.equal(tomorrow(new Date('2026-12-31T20:00:00Z'),'America/Mexico_City'),'2027-01-01');
  assert.equal(tomorrow(new Date('2026-11-20T05:30:00Z'),'America/Mexico_City'),'2026-11-20');
  assert.equal(sheetDay(46346),'2026-11-20');
  assert.equal(sheetDay('11/20/2026'),'2026-11-20');
  assert.equal(sheetDay('2026-02-30'),null);
});
const row=(source='Upcoming',time='09:00',procedure='Alias de prueba')=>({source,date:'2026-11-20',time,procedure});
test('programación: equivalencias exactas, sin texto libre y sin duplicar fuentes',()=>{
  const s=projectSchedule([row(),row(),row('HGM'),row('Upcoming','10:00','PERSONA FICTICIA TEL 555000 EXP ABC')],settings,[protocol],'2026-11-20');
  assert.equal(s.events.length,2);
  assert.equal(s.events[0].count,2); // Same source multiplicity preserved, second source not added.
  assert.equal(s.events[0].ambiguous,true);
  assert.equal(s.events[1].protocol,null);
  const missingTime=projectSchedule([row('Upcoming','', 'Texto de prueba'),row('HGM','', 'Texto de prueba')],settings,[protocol],'2026-11-20');
  assert.equal(missingTime.events.length,1);assert.equal(missingTime.events[0].ambiguous,true);
  assert.doesNotMatch(JSON.stringify(s),/PERSONA|555000|ABC|Alias de prueba/);
  assert.equal(projectSchedule([row('Upcoming','09:00','alias de prueb')],settings,[protocol],'2026-11-20').events[0].protocol,null);
});
test('previsión: consumibles suman, catálogo no es stock y conteos antiguos no dan disponibilidad',()=>{
  const s=projectSchedule([row(),row('Upcoming','11:00')],settings,[protocol],'2026-11-20');
  let need=forecast(s.events,[protocol],[material],undefined,12)[0];
  assert.equal(need.quantity,6);assert.equal(need.state,'Sin verificar');
  const counted=countCart(startCart(template),'cart-item',5);
  need=forecast(s.events,[protocol],[material],counted,12)[0];
  assert.equal(need.state,'Faltante');assert.equal(need.missing,1);
  counted.items[0].verifiedAt='2020-01-01T00:00:00Z';
  assert.equal(forecast(s.events,[protocol],[material],counted,12)[0].state,'Sin verificar');
  assert.equal(roomReady(createCase(protocol,[material],[])),false); // Cart never verifies a procedure.
});
test('reutilización solo explícita y secuencial, condiciones y ambigüedad no confirman disponibilidad',()=>{
  const rows=projectSchedule([row(),row('Upcoming','11:00')],settings,[protocol],'2026-11-20').events;
  const counted=countCart(startCart(template),'cart-item',5);
  assert.equal(forecast(rows,[protocol],[{...material,consumable:false}],counted,12)[0].quantity,3);
  const concurrent=projectSchedule([row(),row()],settings,[protocol],'2026-11-20').events;
  assert.equal(forecast(concurrent,[protocol],[{...material,consumable:false}],counted,12)[0].quantity,6);
  assert.equal(forecast(rows,[protocol],[{...material,consumable:undefined}],counted,12)[0].quantity,6);
  const ambiguous=projectSchedule([row(),row('HGM')],settings,[protocol],'2026-11-20').events;
  assert.equal(forecast(ambiguous,[protocol],[material],counted,12)[0].state,'Sin verificar');
  const conditional={...protocol,items:protocol.items.map(i=>({...i,condition:'optional'}))};
  assert.equal(forecast(rows,[conditional],[material],counted,12)[0].state,'Sin verificar');
});
test('error y offline conservan descarga, nunca significan ausencia de procedimientos',()=>{
  const good=projectSchedule([row()],settings,[protocol],'2026-11-20');
  const failed=failedSchedule(good,'2026-11-20','offline');
  assert.deepEqual(failed.events,good.events);assert.equal(failed.fetchedAt,good.fetchedAt);
  assert.equal(scheduleFresh(failed,'2026-11-20'),false);
  assert.equal(scheduleFresh(good,'2026-11-21'),false);
  assert.equal(failedSchedule(undefined,'2026-11-20','source').fetchedAt,null);
});
test('respaldo 3 incorpora nuevos tipos y sigue leyendo 1/2 sin alterar registros',()=>{
  const c=startCart(template),s=projectSchedule([row()],settings,[protocol],'2026-11-20');
  const data={format:'ir-prep',version:3,records:[material,protocol,template,c,settings,s]};
  assert.deepEqual(backup.parse(data),data);
  for(const version of [1,2]) assert.deepEqual(backup.parse({format:'ir-prep',version,records:[material,protocol]}).records,[material,protocol]);
  assert.equal(entity.safeParse({...s,events:[{...s.events[0],patient:'No almacenar'}]}).success,false);
});

function fakeSheets({consolidatesHGM=false,fail=false,changed=false}={}) {
  const calls=[];
  const request=async(url,options)=>{
    calls.push({url,options});const u=new URL(url);
    if(fail)return new Response('{}',{status:503});
    let body;
    if(u.pathname.endsWith('/values:batchGet')) {
      const ranges=u.searchParams.getAll('ranges');
      if(ranges.every(r=>/^'(Upcoming|HGM)'![CF]\d+:[CF]\d+$/.test(r))) body={valueRanges:ranges.map(r=>({values:[[r.includes('HGM')?'Bruno Confidencial Apellido':'Ana Confidencial Apellido']]}))};
      else if(ranges[0].endsWith('A1:F1')) body={valueRanges:[{values:[['Date (19-Nov-2026)','Time','Patient Name','ID','Pathology ','Source']]},{values:[['Followup','Status','','Intervencion','Time','Name Patient','','','','','Procedimiento']]}]};
      else body={valueRanges:[{values:[[46346,0.375],[],['Título de otra sección'],['Date (20-Nov-2026)'],['No upcoming procedures']]},{values:[['Alias de prueba']]},...(consolidatesHGM?[]:[{values:[[false,'Programado']]},{values:[[46346,0.5]]},{values:[['Alias de prueba']]}])]};
    } else if(u.searchParams.get('includeGridData'))body={sheets:[{},{data:[{rowData:[{values:[{userEnteredValue:{formulaValue:`=VSTACK(Hospitalizados!E:E,Consulta!D:D,Referencias!D:D${consolidatesHGM?',HGM!D:D':''})`}}]}]}]}]};
    else body={properties:{locale:changed?'es_MX':'en_US',timeZone:'America/Mexico_City'},sheets:[{properties:{title:'Upcoming',gridProperties:{rowCount:1001}}},{properties:{title:'HGM',gridProperties:{rowCount:1028}}}]};
    return new Response(JSON.stringify(body),{status:200});
  };
  return {calls,request};
}
test('lector Sheets: solo GET de columnas permitidas, sin duplicar HGM si ya está consolidado',async()=>{
  const mock=fakeSheets();const s=await readSchedule('ephemeral-token',settings,[protocol],'2026-11-20',mock.request);
  assert.equal(s.events.length,2);assert.equal(s.events[0].time,'09:00');
  const dataCall=mock.calls.find(c=>new URL(c.url).searchParams.get('ranges')==="'Upcoming'!A2:B1001");
  assert.deepEqual(new URL(dataCall.url).searchParams.getAll('ranges'),["'Upcoming'!A2:B1001","'Upcoming'!E2:E1001","'HGM'!A2:B1028","'HGM'!D2:E1028","'HGM'!K2:K1028"]);
  assert.ok(mock.calls.every(c=>c.options.cache==='no-store'&&!c.options.method&&!c.options.body));
  assert.doesNotMatch(JSON.stringify(s),/ephemeral-token|Patient Name/);
  const consolidated=fakeSheets({consolidatesHGM:true});
  await readSchedule('token',settings,[protocol],'2026-11-20',consolidated.request);
  assert.ok(consolidated.calls.every(c=>!new URL(c.url).searchParams.getAll('ranges').some(r=>r.startsWith("'HGM'!A2"))));
});
test('lector Sheets rechaza error de red o cambio de estructura, sin convertirlos en lista vacía',async()=>{
  for(const options of [{fail:true},{changed:true}]) {
    await assert.rejects(readSchedule('token',settings,[protocol],'2026-11-20',fakeSheets(options).request),SheetsError);
  }
});


test('detalle conectado: nombre abreviado en memoria, nunca en programación ni respaldo',async()=>{
  assert.equal(abbreviatedPatient('Ana María Apellido'),'Ana');
  assert.equal(abbreviatedPatient('Apellido, Ana María'),'Ana');
  assert.equal(abbreviatedPatient('EXP123 555000'),'');
  const mock=fakeSheets();let live;
  const persisted=await readSchedule('token',settings,[protocol],'2026-11-20',mock.request,value=>{live=value;});
  assert.equal(live.fetchedAt,persisted.fetchedAt);
  assert.equal(live.details[persisted.events[0].id][0].patient,'Ana');
  assert.equal(live.details[persisted.events[1].id][0].patient,'Bruno');
  assert.equal(live.details[persisted.events[0].id][0].procedure,'Alias de prueba');
  const payload=backup.parse({format:'ir-prep',version:3,records:[persisted]});
  assert.doesNotMatch(JSON.stringify(payload),/Ana|Bruno|Confidencial|Apellido|Alias de prueba/);
  const nameCall=mock.calls.find(c=>new URL(c.url).searchParams.get('ranges')==="'Upcoming'!C2:C2");
  assert.deepEqual(new URL(nameCall.url).searchParams.getAll('ranges'),["'Upcoming'!C2:C2","'HGM'!F2:F2"]);
});

test('consulta anticipada muestra el procedimiento sin leer nombres de pacientes',async()=>{
  const mock=fakeSheets();let live;
  const persisted=await readSchedule('token',settings,[protocol],'2026-11-20',mock.request,value=>{live=value;},false);
  assert.equal(live.details[persisted.events[0].id][0].procedure,'Alias de prueba');
  assert.ok(Object.values(live.details).flat().every(row=>row.patient===''));
  assert.ok(mock.calls.every(call=>new URL(call.url).searchParams.getAll('ranges').every(range=>!/^'(Upcoming|HGM)'![CF]/.test(range))));
});

test('las lecturas repetidas conservan el identificador de la programación para aplicar asignaciones',async()=>{
  const first=await readSchedule('token',settings,[protocol],'2026-11-20',fakeSheets().request);
  const next=await readSchedule('token',settings,[protocol],'2026-11-20',fakeSheets().request);
  assert.deepEqual(next.events.map(event=>event.id),first.events.map(event=>event.id));
  assert.equal(new Set(first.events.map(event=>event.id)).size,first.events.length);
  first.events[0].assignedProtocol=protocol.id;
  const restored=backup.parse({format:'ir-prep',version:3,records:[first]});
  assert.equal(restored.records[0].events[0].assignedProtocol,protocol.id);
});
