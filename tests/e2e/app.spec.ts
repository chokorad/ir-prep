import {chromium, test, expect} from '@playwright/test';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const demo = 'Preparación de sala · ejemplo';

test('manifiesto, iconos, elegibilidad de instalación Chromium y recarga offline', async ({baseURL}) => {
  const profile = await mkdtemp(join(tmpdir(), 'ir-prep-browser-'));
  const context = await chromium.launchPersistentContext(profile, {baseURL, channel: process.env.PW_CHANNEL || 'chrome'});
  const page = context.pages()[0];
  try {
    await page.goto('/');
    await expect(page.getByRole('heading', {name: 'Mis procedimientos'})).toBeVisible();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    const cdp = await context.newCDPSession(page);
    const manifest = await cdp.send('Page.getAppManifest');
    expect(manifest.errors).toEqual([]);
    expect(JSON.parse(manifest.data!).display).toBe('standalone');
    const install = await cdp.send('Page.getInstallabilityErrors');
    expect(install.installabilityErrors).toEqual([]);
    const icon = await page.request.get('/icon-512.png');
    expect(icon.headers()['content-type']).toContain('image/png');
    expect((await icon.body()).readUInt32BE(16)).toBe(512);
    await page.getByRole('button', {name: 'Cargar ejemplo ficticio'}).click();
    await page.getByRole('button', {name: 'Preparar', exact: true}).click();
    await page.getByRole('checkbox', {name: 'Estación adicional'}).check();
    await page.getByRole('button', {name: 'Iniciar checklist'}).click();
    await context.setOffline(true);
    await expect(page.getByRole('button', {name: 'Sin conexión', exact: true})).toBeVisible();
    await page.getByRole('checkbox', {name: /Bandeja organizadora/}).check();
    await expect(page.getByText('1 de 4')).toBeVisible();
    await page.reload();
    const hasNetwork = await page.evaluate(async () => {
      try {await fetch('/prueba-de-red', {cache: 'no-store'}); return true;}
      catch {return false;}
    });
    expect(hasNetwork).toBe(false);
    await page.getByRole('button', {name: new RegExp(demo + '.*En curso')}).click();
    await expect(page.getByRole('checkbox', {name: /Bandeja organizadora/})).toBeChecked();
    await page.getByRole('button', {name: 'Material para sala'}).click();
    await expect(page.getByRole('textbox', {name: 'Texto para WhatsApp'})).toHaveValue(
      '- 1 × Bandeja organizadora (Bandeja de compartimentos)\n- 1 × Etiquetas de inventario (Paquete de etiquetas adhesivas)\n- 1 × Fundas protectoras (Paquete cerrado)\n- 2 × Separadores de bandeja'
    );
    await page.getByRole('button', {name: 'Cerrar', exact: true}).click();
    await page.getByRole('button', {name: 'Lista de compra'}).click();
    await expect(page.getByRole('textbox', {name: 'Texto para WhatsApp'})).toHaveValue('- 1 × Fundas protectoras (Paquete cerrado)');
  } finally {
    await context.close();
    await rm(profile, {recursive: true, force: true, maxRetries: 3});
  }
});

test('catálogo, edición, feedback, historial y restauración JSON', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/');
  await page.getByRole('button', {name: 'Cargar ejemplo ficticio'}).click();
  await page.getByRole('button', {name: 'Catálogo', exact: true}).click();
  await page.getByRole('button', {name: 'Nuevo material'}).click();
  await page.getByRole('textbox', {name: 'Nombre', exact: true}).fill('Carpeta de prueba');
  await page.getByRole('textbox', {name: 'Especificaciones'}).fill('Plástico');
  await page.getByRole('button', {name: 'Guardar material'}).click();
  await page.getByRole('textbox', {name: 'Buscar materiales'}).fill('carpeta');
  await expect(page.getByRole('heading', {name: 'Carpeta de prueba'})).toBeVisible();
  await page.getByRole('button', {name: 'Procedimientos', exact: true}).click();
  await page.getByRole('button', {name: new RegExp('Editar ' + demo)}).click();
  await page.getByRole('button', {name: 'Agregar categoría'}).click();
  await page.getByRole('textbox', {name: 'Nombre de categoría'}).last().fill('Documentación');
  await page.getByRole('button', {name: 'Guardar procedimiento'}).click();
  await page.getByRole('button', {name: 'Preparar', exact: true}).click();
  await page.getByRole('button', {name: 'Iniciar checklist'}).click();
  await expect(page.getByText('0 de 3')).toBeVisible();
  await page.getByRole('button', {name: 'Registrar material faltante'}).click();
  await page.getByLabel('Material del catálogo').selectOption({label:'Carpeta de prueba'});
  await page.getByLabel('Categoría', {exact: true}).selectOption({label:'Documentación'});
  await page.getByRole('checkbox', {name: 'Agregar al protocolo para futuras preparaciones'}).check();
  await page.getByRole('button', {name: 'Guardar feedback'}).click();
  await expect(page.getByText('0 de 4')).toBeVisible();
  await page.getByRole('checkbox', {name: /Fundas protectoras/}).check();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', {name: 'Finalizar preparación'}).click();
  await expect(page.getByRole('checkbox', {name: /Carpeta de prueba/})).toBeDisabled();
  await page.getByRole('button', {name: 'Historial', exact: true}).click();
  await expect(page.getByText('Incorporado al protocolo')).toBeVisible();
  await page.getByRole('button', {name: 'Configuración', exact: true}).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Exportar JSON'}).click();
  const file = await (await downloading).path();
  const contents = JSON.parse(await readFile(file!, 'utf8'));
  expect(contents.records).toHaveLength(8);
  expect(contents.version).toBe(3);
  expect(contents).not.toHaveProperty('photos');
  page.once('dialog', dialog => dialog.accept());
  await page.getByLabel('Importar JSON').setInputFiles({name:'respaldo.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(contents))});
  await expect(page.getByText('8 registros importados.')).toBeVisible();
  await page.getByRole('button', {name: 'Catálogo', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Carpeta de prueba'})).toHaveCount(2);
});



test('migra los registros locales de la versión anterior', async ({page}) => {
  await page.route('**/migration-test', route => route.fulfill({contentType: 'text/html', body: '<title>Prueba</title>'}));
  await page.goto('/migration-test');
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('ir-prep-v1:local', 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      const rows = database.createObjectStore('rows', {keyPath: 'id'});
      database.createObjectStore('photos').put('adjunto de prueba', 'legacy-photo');
      rows.add({id: 'legacy-material', remote: {token: crypto.randomUUID(), version: 1,
        changedAt: new Date().toISOString(), value: {id: 'legacy-material', kind: 'material',
          name: 'Material anterior', category: 'General', specs: '', brand: '', supplier: '',
          notes: '', photo: 'legacy-photo'}}});
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {request.result.close(); resolve();};
  }));
  await page.goto('/');
  await page.getByRole('button', {name: 'Catálogo', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Material anterior'})).toBeVisible();
  const stores = await page.evaluate(() => new Promise<string[]>((resolve, reject) => {
    const request = indexedDB.open('ir-prep-v1:local');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      resolve([...request.result.objectStoreNames]);
      request.result.close();
    };
  }));
  expect(stores).toEqual(['rows']);
});


test('frasco obligatorio, opciones discretas, incidente persistente y compra explícita', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name:'Añadir protocolo Biopsia percutánea US'}).click();
  await page.getByRole('button', {name:'Preparar',exact:true}).click();
  await page.getByRole('button', {name:'Iniciar checklist'}).click();
  const main=page.getByRole('checkbox',{name:'Verificar Frasco de lidocaína',exact:true});
  await expect(page.getByRole('combobox')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Finalizar preparación'})).toBeDisabled();
  await main.click();
  await expect(page.getByRole('button',{name:'Confirmar verificación física'})).toBeDisabled();
  await page.getByRole('button',{name:'Marcar no disponible'}).click();
  await expect(page.getByText('Falta',{exact:true})).toBeVisible();
  await page.reload();
  await page.getByRole('button',{name:/Biopsia.*En curso/}).click();
  await expect(page.getByText('Falta',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Opciones de Frasco de lidocaína',exact:true}).click();
  await expect(page.getByText('Antecedente de material faltante: comprobar disponibilidad.')).toBeVisible();
  await page.getByRole('button',{name:'Cerrar',exact:true}).click();
  await page.getByRole('button',{name:'Material para sala',exact:true}).click();
  await expect(page.getByLabel('Texto para WhatsApp')).toHaveValue(/Frasco de lidocaína/);
  await page.getByRole('button',{name:'Cerrar',exact:true}).click();
  await page.getByRole('button',{name:'Lista de compra',exact:true}).click();
  await expect(page.getByText('No hay materiales para esta lista.')).toBeVisible();
  await page.getByRole('button',{name:'Cerrar',exact:true}).click();
  await page.getByRole('button',{name:'Opciones de Frasco de lidocaína',exact:true}).click();
  await page.getByLabel('Marcar para solicitar').check();
  for(const label of ['Existencia física','Concentración comprobada','Caducidad vigente','Integridad del envase','Cantidad suficiente'])await page.getByLabel(label,{exact:true}).check();
  await page.getByRole('button',{name:'Confirmar verificación física'}).click();
  await expect(main).toBeChecked();
  await expect(page.getByRole('button',{name:'Finalizar preparación'})).toBeDisabled();
  await page.getByRole('button',{name:'Lista de compra',exact:true}).click();
  await expect(page.getByLabel('Texto para WhatsApp')).toHaveValue('- 1 × Frasco de lidocaína');
  await page.getByRole('button',{name:'Cerrar',exact:true}).click();
  for(const box of await page.locator('.material-line .material-check input').all())if(!await box.isChecked()){await box.check();await expect(box).toBeChecked();}
  await page.getByRole('button',{name:'Finalizar preparación'}).click();
  await expect(page.getByText('Sala lista',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Volver a procedimientos'}).click();
  await page.getByRole('button',{name:'Preparar',exact:true}).click();
  await page.getByRole('button',{name:'Iniciar checklist'}).click();
  await expect(main).not.toBeChecked();
  await page.getByRole('button',{name:'Opciones de Frasco de lidocaína',exact:true}).click();
  await expect(page.getByText('Antecedente de material faltante: comprobar disponibilidad.')).toBeVisible();
});

test('consulta el material del protocolo sin crear una preparación', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/');
  await page.getByRole('button', {name: 'Cargar ejemplo ficticio'}).click();
  await page.getByRole('button', {name: demo, exact: true}).click();
  const preview = page.getByRole('dialog', {name: demo});
  await expect(preview.getByText('1 × Bandeja organizadora')).toBeVisible();
  await expect(preview.getByText('2 × Separadores de bandeja')).toBeVisible();
  await expect(preview.getByText('Variante: Estación adicional')).toBeVisible();
  await preview.getByRole('button', {name: 'Cerrar', exact: true}).click();
  await page.getByRole('button', {name: 'Historial', exact: true}).click();
  await expect(page.getByText('Aún no hay preparaciones.')).toBeVisible();
});
