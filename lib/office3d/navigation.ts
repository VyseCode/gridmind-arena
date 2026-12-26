export type Point = { x:number; z:number };
export const desks:Point[] = [{x:-3.5,z:-1.1},{x:3.5,z:-1.1}];
export const obstacles = [
  {x:-3.5,z:-3,width:3.4,depth:1.6},{x:3.5,z:-3,width:3.4,depth:1.6},
  {x:-6.4,z:-3.8,width:1.1,depth:1.1},{x:6.4,z:-3.8,width:1.1,depth:1.1},
  {x:0,z:-4.3,width:2,depth:.9}
];
export function blocked(p:Point) {
  return p.x < -6.8 || p.x > 6.8 || p.z < -4.6 || p.z > 4.6 ||
    obstacles.some(o=>Math.abs(p.x-o.x)<o.width/2+.28 && Math.abs(p.z-o.z)<o.depth/2+.28);
}
export function route(from:Point,to:Point):Point[] {
  const step=.4, key=(x:number,z:number)=>x+','+z;
  const snap=(p:Point)=>({x:Math.round(p.x/step),z:Math.round(p.z/step)});
  const a=snap(from), b=snap(to), start=key(a.x,a.z), goal=key(b.x,b.z);
  const open=[{...a,g:0}], costs=new Map([[start,0]]), prev=new Map<string,string>();
  for(let n=0;n<1600 && open.length;n++){
    open.sort((u,v)=>u.g+Math.abs(u.x-b.x)+Math.abs(u.z-b.z)-v.g-Math.abs(v.x-b.x)-Math.abs(v.z-b.z));
    const p=open.shift()!, k=key(p.x,p.z);
    if(k===goal){
      const result:Point[]=[];let cur=k;
      while(cur!==start){const [x,z]=cur.split(',').map(Number);result.unshift({x:x*step,z:z*step});cur=prev.get(cur)!;}
      result.push(to);return result;
    }
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const x=p.x+dx,z=p.z+dz,nk=key(x,z),g=p.g+1;
      if(blocked({x:x*step,z:z*step}) || g >= (costs.get(nk)??Infinity))continue;
      costs.set(nk,g);prev.set(nk,k);open.push({x,z,g});
    }
  }
  return [];
}
