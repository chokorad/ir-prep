import {expect, test, type Page} from '@playwright/test';

const owner = 'owner@example.invalid';
const path = '/tests/cloud/driver.ts';
async function authenticate(page: Page, email: string) {
  await page.goto('/');
  await expect(page.getByRole('heading', {name:'Mis procedimientos'})).toBeVisible();
  return page.evaluate(async ({path, email}) => (await import(path)).mockGoogle(email), {path, email});
}
async function edit(page: Page, old: string, next: string) {
  await page.getByRole('button', {name: `Editar ${old}`}).click();
  await page.getByRole('textbox', {name:'Nombre', exact:true}).fill(next);
  await page.getByRole('button', {name:'Guardar material'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('sincronización entre dispositivos, acceso privado y ambas resoluciones de conflicto', async ({browser, baseURL}) => {
  const [one, two, other] = await Promise.all(Array.from({length:3}, () => browser.newContext({baseURL})));
  try {
    const [a,b,c] = await Promise.all([one.newPage(), two.newPage(), other.newPage()]);
    const uid = await authenticate(a, owner);
    expect(await authenticate(b, owner)).toBe(uid);
    await authenticate(c, 'other@example.invalid');
    for (const page of [a,b]) {
      await expect(page.getByRole('button', {name:'Sincronizado', exact:true})).toBeVisible();
      await page.getByRole('button', {name:'Catálogo', exact:true}).click();
    }
    await a.getByRole('button', {name:'Nuevo material'}).click();
    const initial = `Ficha ${Date.now()}`;
    await a.getByRole('textbox', {name:'Nombre', exact:true}).fill(initial);
    await a.getByRole('button', {name:'Guardar material'}).click();
    await expect(b.getByRole('heading', {name: initial, exact: true})).toBeVisible();
    const id = await a.evaluate(async (initial) => {
      const name = (await indexedDB.databases()).find(d => d.name?.startsWith('ir-prep-v1:demo-ir-prep:'))!.name!;
      return new Promise<string>((resolve, reject) => {
        const db = indexedDB.open(name);
        db.onerror = () => reject(db.error);
        db.onsuccess = () => {
          const request = db.result.transaction('rows').objectStore('rows').getAll();
          request.onsuccess = () => {
            const row = request.result.find(r => (r.draft ?? r.remote).value.name === initial);
            resolve(row.id);
            db.result.close();
          };
          request.onerror = () => reject(request.error);
        };
      });
    }, initial);
    expect(await c.evaluate(async ({path, uid, id}) => {
      return (await import(path)).readRecord(uid, id);
    }, {path, uid, id})).toBe('permission-denied');

    await two.setOffline(true);
    const offline = initial + ' sin conexión';
    await edit(b, initial, offline);
    await expect(a.getByRole('heading', {name:initial, exact:true})).toBeVisible();
    await two.setOffline(false);
    await expect(a.getByRole('heading', {name:offline, exact:true})).toBeVisible();
    await expect(b.getByRole('button', {name:'Sincronizado', exact:true})).toBeVisible();

    let current = offline;
    for (const keepLocal of [true, false]) {
      const local = `${current} local`;
      const remote = `${current} nube`;
      await two.setOffline(true);
      await edit(b, current, local);
      await expect(b.getByRole('button', {name:'Sin conexión', exact:true})).toBeVisible();
      await edit(a, current, remote);
      await expect(a.getByRole('button', {name:'Sincronizado', exact:true})).toBeVisible();
      await two.setOffline(false);
      await b.getByRole('button', {name:'1 en conflicto'}).click();
      await expect(b.getByRole('heading', {name:'Conflictos'})).toBeVisible();
      await b.getByRole('button', {name:keepLocal ? 'Conservar versión local' : 'Conservar versión de la nube'}).click();
      await expect(b.getByRole('button', {name:'Sincronizado', exact:true})).toBeVisible();
      await b.getByRole('button', {name:'Catálogo', exact:true}).click();
      current = keepLocal ? local : remote;
      for (const page of [a,b]) await expect(page.getByRole('heading', {name:current, exact:true})).toBeVisible();
    }
  } finally {
    await Promise.all([one.close(), two.close(), other.close()]);
  }
});



test('estados y confirmaciones conservados por Firebase con incidente', async ({browser, baseURL}) => {
  const one = await browser.newContext({baseURL});
  const two = await browser.newContext({baseURL});
  try {
    const a = await one.newPage();
    const b = await two.newPage();
    const uid = await authenticate(a, owner);
    await authenticate(b, owner);
    await expect(a.getByRole('button', {name:'Sincronizado', exact:true})).toBeVisible();
    const result = await a.evaluate(async uid => {
      const domainPath = '/src/domain.ts';
      const storePath = '/src/store.ts';
      const d = await import(domainPath);
      const {openWorkspace} = await import(storePath);
      const w = openWorkspace(`demo-ir-prep:${uid}`, uid);
      const material = {...d.newMaterial(), name:'Frasco ficticio de logística'};
      const procedure = {...d.newProcedure(), name:'Protocolo ficticio'};
      procedure.items = [{...d.newItem(material.id, procedure.categories[0].id), priority:true, verification:['Control de prueba']}];
      const prep = d.createCase(procedure, [material], []);
      const changes = d.setMaterialStatus(prep, prep.items[0].id, 'no disponible');
      await w.save([material, procedure, ...changes].map(value => ({value})));
      // Keep this workspace active until the test context closes so its pending writes flush.
      return {caseId:prep.id, feedbackId:changes[1].id};
    }, uid);
    await expect.poll(() => b.evaluate(async ({path, uid, id}) => (await import(path)).readRecord(uid, id), {path, uid, id:result.caseId})).toMatchObject({value:{items:[{status:'no disponible'}]}});
    await expect.poll(() => b.evaluate(async ({path, uid, id}) => (await import(path)).readRecord(uid, id), {path, uid, id:result.feedbackId})).toMatchObject({value:{kind:'feedback', caseId:result.caseId}});
  } finally {await one.close(); await two.close();}
});

test('carrito y programación logística sincronizan sin exponer datos a otra cuenta',async({browser,baseURL})=>{
  const one=await browser.newContext({baseURL}),two=await browser.newContext({baseURL}),other=await browser.newContext({baseURL});
  try{
    const a=await one.newPage(),b=await two.newPage(),c=await other.newPage();
    const uid=await authenticate(a,owner);await authenticate(b,owner);await authenticate(c,'unauthorized@example.invalid');
    await expect(a.getByRole('button',{name:'Sincronizado',exact:true})).toBeVisible();
    const result=await a.evaluate(async uid=>{
      const domainPath='/src/domain.ts',storePath='/src/store.ts',logisticsPath='/src/logistics.ts';
      const d=await import(domainPath),l=await import(logisticsPath),{openWorkspace}=await import(storePath);
      const w=openWorkspace(`demo-ir-prep:${uid}`,uid);
      const material={...d.newMaterial(),name:'Consumible ficticio sincronizado'};
      const p={...d.newProcedure(),name:'Procedimiento ficticio sincronizado'};p.items=[d.newItem(material.id,p.categories[0].id)];
      const template={...l.newCart(),id:d.uid(),items:[{id:d.uid(),material:material.id,name:material.name,category:'Cajón ficticio',target:5,required:true,critical:true}]};
      const review=l.countCart(l.startCart(template),template.items[0].id,3);
      const settings={...l.newSettings(),id:d.uid()};
      const day=l.tomorrow();const schedule={...l.projectSchedule([{source:'Upcoming',date:day,time:'09:00',procedure:p.name}],settings,[p],day),id:d.uid()};
      await w.save([material,p,template,review,settings,schedule].map(value=>({value})));
      return {review:review.id,schedule:schedule.id};
    },uid);
    await expect.poll(()=>b.evaluate(async({path,uid,id})=>(await import(path)).readRecord(uid,id),{path,uid,id:result.review})).toMatchObject({value:{kind:'cart-review',items:[{counted:3}]}});
    await expect.poll(()=>b.evaluate(async({path,uid,id})=>(await import(path)).readRecord(uid,id),{path,uid,id:result.schedule})).toMatchObject({value:{kind:'schedule',events:[{time:'09:00'}]}});
    expect(await c.evaluate(async({path,uid,id})=>(await import(path)).readRecord(uid,id),{path,uid,id:result.schedule})).toBe('permission-denied');
    await two.setOffline(true);
    await b.getByRole('button',{name:'Preparar carrito',exact:true}).click();
    // Choose the fixture review in history; old fixtures may coexist from earlier tests.
    await b.getByText(/Historial de revisiones/).click();
    await expect(b.getByRole('button',{name:/En revisión/}).last()).toBeVisible();
  }finally{await one.close();await two.close();await other.close();}
});
