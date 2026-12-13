import {test,expect} from '@playwright/test';
import {tomorrow} from '../../src/logistics';
test('muestra procedimiento y nombre abreviado, los descarta offline y no los entrega al guardado',async({page,context})=>{
  const day=tomorrow(new Date(),'America/Mexico_City');
  await page.route('https://sheets.googleapis.com/**',async route=>{
    const u=new URL(route.request().url());let body:unknown;
    if(u.pathname.endsWith('/values:batchGet')){
      const ranges=u.searchParams.getAll('ranges');
      if(ranges[0].endsWith('A1:F1'))body={valueRanges:[{values:[['Date (20-Nov-2026)','Time','Patient Name','ID','Pathology ','Source']]},{values:[['Followup','Status','','Intervencion','Time','Name Patient','','','','','Procedimiento']]}]};
      else if(ranges[0].includes('C2:C2'))body={valueRanges:[{values:[['Ana Completa Apellido Confidencial']]}]};
      else body={valueRanges:[{values:[[day,0.375]]},{values:[['Procedimiento ficticio sin vínculo']]},{values:[]},{values:[]},{values:[]}]};
    }else if(u.searchParams.get('includeGridData'))body={sheets:[{},{data:[{rowData:[{values:[{userEnteredValue:{formulaValue:'=VSTACK(Hospitalizados!E:E,Consulta!D:D,Referencias!D:D)'}}]}]}]}]};
    else body={properties:{locale:'en_US',timeZone:'America/Mexico_City'},sheets:[{properties:{title:'Upcoming',gridProperties:{rowCount:1001}}},{properties:{title:'HGM',gridProperties:{rowCount:1028}}}]};
    await route.fulfill({json:body});
  });
  await page.goto('/tests/browser/live.html');
  const nextDay=page.getByRole('button',{name:/^Mañana ·/});
  if(await nextDay.isVisible()) await nextDay.click();
  await expect(page.getByText('Procedimiento ficticio sin vínculo',{exact:true})).toBeVisible();
  await expect(page.getByText('Nombre abreviado: Ana',{exact:true})).toBeVisible();
  await expect(page.getByText(/Completa Apellido Confidencial/)).toHaveCount(0);
  const saved=await page.evaluate(()=>(window as unknown as {__saved:string}).__saved);
  expect(saved).not.toMatch(/Ana|Confidencial|Procedimiento ficticio sin vínculo|fictitious-memory-token/);
  await context.setOffline(true);
  await expect(page.getByText('Nombre abreviado: Ana',{exact:true})).toHaveCount(0);
  await expect(page.getByText('Procedimiento ficticio sin vínculo',{exact:true})).toHaveCount(0);
  await expect(page.getByText(/Sin conexión · Consulta la última descarga/)).toBeVisible();
});
