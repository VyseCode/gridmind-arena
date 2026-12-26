export type Point = {x:number;z:number};
export const bounds={x:22,z:16};
export const desks:Point[]=[{x:-7.2,z:-9.35},{x:7.2,z:-9.35}];
export const workstations=Array.from({length:5},(_,row)=>Array.from({length:8},(_,col)=>({
  x:(col-3.5)*4.8,z:-11+row*5, row,col
}))).flat();
export const plants=[-20,20].flatMap(x=>[-13,-5,3,12].map(z=>({x,z})));
export const obstacles=[
  ...workstations.map(d=>({x:d.x,z:d.z,width:2.5,depth:1.35})),
  ...plants.map(p=>({...p,width:1.1,depth:1.1})),
  {x:-12,z:14,width:5,depth:1.5},{x:12,z:14,width:5,depth:1.5}
];
export function blocked(p:Point){
  return Math.abs(p.x)>21.3||Math.abs(p.z)>15.3||
    obstacles.some(o=>Math.abs(p.x-o.x)<o.width/2+.25&&Math.abs(p.z-o.z)<o.depth/2+.25);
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
      result.push(to);return result;
    }
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const x=p.x+dx,z=p.z+dz,nk=key(x,z),g=p.g+1;
      if(blocked({x:x*step,z:z*step})||g>=(costs.get(nk)??Infinity))continue;
      costs.set(nk,g);prev.set(nk,k);open.push({x,z,g});
    }
  }
  return [];
}
