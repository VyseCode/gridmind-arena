'use client';
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { BriefcaseBusiness, Check, ClipboardList, FileText, LoaderCircle, Pause, Play, Plus, Settings2, X } from 'lucide-react';
import { OfficeScene } from './office-scene';
import { LabHeader } from '@/components/lab-header';
import { ThinkingToggle } from '@/components/thinking-toggle';
import { assignments, employees, type Work } from '@/lib/office/tasks';
import './office.css';

type Settings = { models:string[]; extended:boolean };
type Job = { id:string; employee:number; task:string; status:'queued'|'working'|'done'|'error'; work?:Work; error?:string };
const initial:Settings={models:['',''],extended:false};
const storage='gridmind-office-v1';
function jobFor(employee:number,task:string):Job {
  return {id:crypto.randomUUID(),employee,task,status:'queued'};
}
function Worker({job,config,running,setJobs,arrived}:{job?:Job;config:Settings;running:boolean;setJobs:Dispatch<SetStateAction<Job[]>>;arrived:boolean}){
  const id=job?.id, employee=job?.employee, task=job?.task;
  useEffect(()=>{
    if(!running||!arrived||!id||employee===undefined||!task)return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      setJobs(old=>old.map(j=>j.id===id?{...j,status:'working'}:j));
      try{
        const r=await fetch('/api/office',{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},
          body:JSON.stringify({employee,task,model:config.models[employee],extended:config.extended})});
        const data=await r.json();
        if(!r.ok)throw new Error(data.error);
        if(controller.signal.aborted)return;
        const work:Work={id,employee,task,result:data.result,model:data.model,ms:data.ms,at:Date.now()};
        setJobs(old=>old.map(j=>j.id===id?{...j,status:'done',work}:j));
      }catch(e){
        if(!controller.signal.aborted)setJobs(old=>old.map(j=>j.id===id?{...j,status:'error',error:e instanceof Error?e.message:'Task failed.'}:j));
      }
    },0);
    return()=>{clearTimeout(timer);controller.abort();};
  },[id,employee,task,config,running,setJobs,arrived]);
  return null;
}
export default function Office(){
  const [config,setConfig]=useState(initial),[draft,setDraft]=useState(initial);
  const [models,setModels]=useState<string[]>([]),[connected,setConnected]=useState<'checking'|'online'|'offline'>('checking');
  const [jobs,setJobs]=useState<Job[]>([]),[running,setRunning]=useState(false),[ready,setReady]=useState(false);
  const [task,setTask]=useState(''),[employee,setEmployee]=useState(0),[selected,setSelected]=useState<string|null>(null);
  const [warning,setWarning]=useState('');
  const [arrived,setArrived]=useState<Record<number,string>>({});
  const onArrival=useCallback((employee:number,id:string)=>{
    setArrived(old=>old[employee]===id?old:{...old,[employee]:id});
  },[]);
  const settings=useRef<HTMLDialogElement>(null),result=useRef<HTMLDialogElement>(null);
  const current=jobs.find(j=>j.id===selected);
  const available=config.models.every(m=>models.includes(m));
  async function discover(){
    setConnected('checking');
    try{
      const data=await(await fetch('/api/models',{cache:'no-store'})).json();
      if(!data.connected)throw new Error();
      const list:string[]=data.models;setModels(list);setConnected('online');
      const preferred=list.find(m=>m==='gemma4:e2b')??list[0]??'';
      const fill=(c:Settings)=>({...c,models:c.models.map(m=>list.includes(m)?m:preferred)});
      setConfig(fill);setDraft(fill);
    }catch{setConnected('offline');setModels([]);}
  }
  useEffect(()=>{
    const t=setTimeout(()=>{
      try{
        const saved=JSON.parse(localStorage.getItem(storage)||'null');
        if(saved?.config?.models?.length===2&&Array.isArray(saved.jobs)){
          setConfig(saved.config);setDraft(saved.config);
          setJobs(saved.jobs.map((j:Job)=>j.status==='working'?{...j,status:'queued'}:j));
        }
      }catch{setWarning('Saved office data could not be read.');}
      setReady(true);void discover();
    },0);return()=>clearTimeout(t);
  },[]);
  useEffect(()=>{
    if(!ready)return;
    try{localStorage.setItem(storage,JSON.stringify({config,jobs}));}
    catch{return void setTimeout(()=>setWarning('Browser storage is full or unavailable.'),0);}
  },[ready,config,jobs]);
  function pause(){
    setRunning(false);setArrived({});setJobs(old=>old.map(j=>j.status==='working'?{...j,status:'queued'}:j));
  }
  function start(){
    if(!available)return;
    const samples=assignments.slice(0,4).map((t,i)=>jobFor(i%2,t));
    setJobs(old=>old.length?old.map(j=>j.status==='error'?{...j,status:'queued',error:undefined}:j):samples);
    setRunning(true);
  }
  function add(){
    if(!task.trim())return;
    const next=jobFor(employee,task.trim());setJobs(old=>[...old,next]);setTask('');
  }
  return <div className="app-shell office-app"><LabHeader office connection={connected} onRefresh={()=>void discover()}/>
    {[0,1].map(i=>{
      const job=jobs.find(j=>j.employee===i&&(j.status==='queued'||j.status==='working'));
      return <Worker key={i} job={job} config={config} running={running} setJobs={setJobs} arrived={!!job && arrived[i]===job.id}/>;
    })}
    <main className="workspace office-workspace">
      <div className="office-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> AGENT ROOMS / WORKSPACE</div>
        <h1>The office<span className="heading-dot">.</span></h1></div>
        <button className="small-button" onClick={()=>{pause();setDraft(config);settings.current?.showModal();}}><Settings2 size={16}/> Office settings</button></div>
      <OfficeScene jobs={[0,1].map(i=>running ? jobs.find(j=>j.employee===i&&(j.status==='queued'||j.status==='working'))?.id ?? null : null)} onArrival={onArrival}/>
      <div className="office-presence">
        {employees.map((name,i)=>{
          const job=jobs.find(j=>j.employee===i&&(j.status==='queued'||j.status==='working'));
          return <div key={name}><strong>{name}</strong><small>{!running?'Free time':job ? job.status==='working'?'Working at desk':'Running to desk':'Roaming'}</small></div>;
        })}
      </div>
      <section className="office-controls panel">
        <div><strong>Office shift</strong><small>{running?'Employees are working on queued assignments.':'Start a shift to process the task queue.'}</small></div>
        <button className="start-button" disabled={!available} onClick={()=>running?pause():start()}>{running?<Pause size={16}/>:<Play size={16}/>} {running?'Pause shift':'Start shift'}</button>
      </section>
      {!available&&connected!=='checking'&&<p className="inline-error">Connect a local Ollama model in Office settings.</p>}
      {warning&&<p className="inline-error">{warning}</p>}
      <div className="office-columns">
        <section className="panel office-queue"><div className="section-title"><span className="section-icon"><ClipboardList size={18}/></span><div><h2>Task queue</h2><p>Assign a writing task to either employee</p></div></div>
          <form onSubmit={e=>{e.preventDefault();add();}}>
            <textarea aria-label="Assignment" placeholder="Write a task for the office…" maxLength={500} value={task} onChange={e=>setTask(e.target.value)} required/>
            <div><select aria-label="Assign to" value={employee} onChange={e=>setEmployee(Number(e.target.value))}>{employees.map((n,i)=><option key={n} value={i}>{n}</option>)}</select>
              <button className="small-button" disabled={!task.trim()}><Plus size={15}/> Add task</button></div>
          </form>
          {jobs.map(j=><div className="office-job" key={j.id}><span>{j.status==='working'?<LoaderCircle className="office-spin" size={16}/>:j.status==='done'?<Check size={16}/>:<FileText size={16}/>}</span>
            <div><strong>{j.task}</strong><small>{employees[j.employee]} · {j.status}</small>{j.error&&<p>{j.error}</p>}</div>
            {j.status==='done'&&<button className="small-button" onClick={()=>{setSelected(j.id);result.current?.showModal();}}>View</button>}
            {j.status==='error'&&<button className="small-button" onClick={()=>setJobs(old=>old.map(x=>x.id===j.id?{...x,status:'queued',error:undefined}:x))}>Retry</button>}
          </div>)}
        </section>
        <aside className="panel office-queue"><div className="section-title"><span className="section-icon"><BriefcaseBusiness size={18}/></span><div><h2>Assignment ideas</h2><p>Add a sample task</p></div></div>
          <div className="office-presets">{assignments.map(t=><button key={t} onClick={()=>setTask(t)}>{t}<Plus size={15}/></button>)}</div>
        </aside>
      </div>
    </main>
    <dialog className="room-debug" ref={settings}><form onSubmit={e=>{e.preventDefault();pause();setConfig(draft);settings.current?.close();}}>
      <div className="office-dialog-title"><h2>Office settings</h2><button type="button" className="small-button" onClick={()=>settings.current?.close()}><X size={16}/></button></div>
      {employees.map((n,i)=><label key={n}>{n} · local model<select value={draft.models[i]} onChange={e=>setDraft({...draft,models:draft.models.map((m,j)=>i===j?e.target.value:m)})}>{models.map(m=><option key={m}>{m}</option>)}</select></label>)}
      <button type="button" className="small-button" onClick={()=>void discover()}>Refresh models</button>
      <ThinkingToggle enabled={draft.extended} onChange={extended=>setDraft({...draft,extended})}/>
      <button className="start-button">Apply settings</button>
    </form></dialog>
    <dialog className="room-debug office-result" ref={result}><div className="office-dialog-title"><h2>Completed assignment</h2><button className="small-button" onClick={()=>result.current?.close()}><X size={16}/></button></div>
      <p>{current?.task}</p><small>{current&&employees[current.employee]} · {current?.work?.model}</small><pre>{current?.work?.result}</pre>
    </dialog>
  </div>;
}
