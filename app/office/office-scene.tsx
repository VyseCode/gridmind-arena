'use client';
import { useEffect, useRef, useState } from 'react';
import { createOfficeScene } from '@/lib/office3d/scene';
import { Focus, RotateCcw, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';

export function OfficeScene({jobs,onArrival}:{jobs:(string|null)[];onArrival:(employee:number,id:string)=>void}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const scene=useRef<ReturnType<typeof createOfficeScene>|null>(null);
  const latest=useRef({jobs,onArrival});
  const [error,setError]=useState('');
  const [view,setView]=useState(1);
  useEffect(()=>{latest.current={jobs,onArrival};},[jobs,onArrival]);
  useEffect(()=>{
    if(!canvas.current)return;
    let frame=0,previous=0,elapsed=0;
    let world:ReturnType<typeof createOfficeScene>;
    try{world=createOfficeScene(canvas.current);scene.current=world;}
    catch{setTimeout(()=>setError('WebGL is unavailable. Enable hardware acceleration to view the 3D office.'),0);return;}
    const animate=(now:number)=>{
      const dt=previous?Math.min(.05,(now-previous)/1000):0;previous=now;elapsed+=dt;
      world.update(dt,latest.current.jobs,latest.current.onArrival,elapsed);
      frame=requestAnimationFrame(animate);
    };
    frame=requestAnimationFrame(animate);
    return()=>{cancelAnimationFrame(frame);world.dispose();scene.current=null;};
  },[]);
  useEffect(()=>{scene.current?.zoom(view);},[view]);
  return <div className="office-world">
    <canvas ref={canvas} aria-label="3D office with Lumi and Nori walking and working at their desks"/>
    {error&&<p role="alert" className="office-webgl-error">{error}</p>}
    <div className="office-camera">
      <button className="small-button" aria-label="Focus on employee desks" onClick={()=>{setView(2.6);scene.current?.focus();}}><Focus size={16}/></button>
      <button className="small-button" aria-label="Zoom out" onClick={()=>setView(v=>Math.max(.7,v-.1))}><ZoomOut size={16}/></button>
      <button className="small-button" aria-label="Rotate view left" onClick={()=>scene.current?.orbit(-Math.PI/6)}><RotateCcw size={16}/></button>
      <button className="small-button" aria-label="Rotate view right" onClick={()=>scene.current?.orbit(Math.PI/6)}><RotateCw size={16}/></button>
      <button className="small-button" aria-label="Reset view" onClick={()=>{setView(1);scene.current?.resetView();}}><RotateCcw size={16}/></button>
      <button className="small-button" aria-label="Zoom in" onClick={()=>setView(v=>Math.min(5,v+.3))}><ZoomIn size={16}/></button>
    </div>
  </div>;
}
