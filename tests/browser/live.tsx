// Local test fixture only; not an entry point of the production build.
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Closing,type SheetsAccess} from '../../src/closing';
import {entity,type Entity} from '../../src/domain';
import '../../src/styles.css';
function Fixture(){
  const [records,setRecords]=useState<Entity[]>([]);
  const [access,setAccess]=useState<SheetsAccess|undefined>(()=>({token:'fictitious-memory-token',expires:Date.now()+3600000}));
  return <Closing records={records} materials={[]} procedures={[]} signedIn cartOnly={false} access={access} setAccess={setAccess} openProtocol={()=>{}} write={async changes=>{
    const safe=changes.map(r=>entity.parse(r));
    (window as unknown as {__saved:string}).__saved=JSON.stringify(safe);
    setRecords(old=>[...old.filter(r=>!safe.some(s=>s.id===r.id)),...safe]);
  }}/>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
