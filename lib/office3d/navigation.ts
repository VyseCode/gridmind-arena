export type Point = {x:number;z:number};
export const bounds={x:22,z:16};
export const plants=[-20,20].flatMap(x=>[-13,-5,3,12].map(z=>({x,z})));
// Seeded placement keeps the floor stable across reloads and clients.
function distributeWorkstations() {
  let seed=73109;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const placed:Point[]=[];
  for(let attempt=0;attempt<50000 && placed.length<40;attempt++){
    const p={x:Math.round((-18.5+random()*37)*100)/100,z:Math.round((-13+random()*24)*100)/100};
    if(placed.some(q=>Math.abs(q.x-p.x)<3.25 && Math.abs(q.z-p.z)<3.5))continue;
    if(plants.some(q=>Math.abs(q.x-p.x)<2 && Math.abs(q.z-p.z)<2.2))continue;
    placed.push(p);
  }
  if(placed.length!==40)throw new Error('Unable to place office workstations');
  // Choose two desks on opposite sides for the employees.
  const take=(x:number,z:number)=>{
    let best=0;
    for(let i=1;i<placed.length;i++)
      if(Math.hypot(placed[i].x-x,placed[i].z-z)<Math.hypot(placed[best].x-x,placed[best].z-z))best=i;
    return placed.splice(best,1)[0];
  };
  const assigned=[take(-7,-10),take(7,-10)];
  return [...assigned,...placed].map((p,index)=>({...p,index}));
}
export const workstations=distributeWorkstations();
export const desks:Point[]=workstations.slice(0,2).map(p=>({x:p.x,z:p.z+1.65}));
export const obstacles=[
  ...workstations.map(d=>({x:d.x,z:d.z,width:2.5,depth:1.35})),
  ...plants.map(p=>({...p,width:1.1,depth:1.1})),
  {x:-12,z:14,width:5,depth:1.5},{x:12,z:14,width:5,depth:1.5}
];
export function blocked(p:Point){
  return Math.abs(p.x)>21.3||Math.abs(p.z)>15.3||
    obstacles.some(o=>Math.abs(p.x-o.x)<o.width/2+.25&&Math.abs(p.z-o.z)<o.depth/2+.25);
}
// Remove grid stair-steps while keeping each segment clear of furniture.
function clearSegment(from:Point,to:Point){
  const steps=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.12));
  for(let i=1;i<=steps;i++){
    const t=i/steps;
    if(blocked({x:from.x+(to.x-from.x)*t,z:from.z+(to.z-from.z)*t}))return false;
  }
  return true;
}
function smoothPath(from:Point,path:Point[]){
  const result:Point[]=[];
  for(let i=0;i<path.length;){
    let end=path.length-1;
    while(end>i && !clearSegment(from,path[end]))end--;
    result.push(path[end]);from=path[end];i=end+1;
  }
  return result;
}
export function route(from:Point,to:Point):Point[]{
  const step=.65,key=(x:number,z:number)=>x+','+z;
  const snap=(p:Point)=>({x:Math.round(p.x/step),z:Math.round(p.z/step)});
  const a=snap(from),b=snap(to),start=key(a.x,a.z),goal=key(b.x,b.z);
  const open=[{...a,g:0}],costs=new Map([[start,0]]),prev=new Map<string,string>();
  for(let n=0;n<8000&&open.length;n++){
    open.sort((u,v)=>u.g+Math.abs(u.x-b.x)+Math.abs(u.z-b.z)-v.g-Math.abs(v.x-b.x)-Math.abs(v.z-b.z));
    const p=open.shift()!,k=key(p.x,p.z);
    if(k===goal){
      const result:Point[]=[];let cur=k;
      while(cur!==start){const [x,z]=cur.split(',').map(Number);result.unshift({x:x*step,z:z*step});cur=prev.get(cur)!;}
      result.push(to);return smoothPath(from,result);
    }
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const x=p.x+dx,z=p.z+dz,nk=key(x,z),g=p.g+1;
      if(blocked({x:x*step,z:z*step})||g>=(costs.get(nk)??Infinity))continue;
      costs.set(nk,g);prev.set(nk,k);open.push({x,z,g});
    }
  }
  return [];
}
