import * as THREE from 'three';
import { desks, obstacles, route, blocked, type Point } from './navigation';

const colors = [0xd3b4ff,0x72dce7];
function mesh(geometry:THREE.BufferGeometry,color:number,x:number,y:number,z:number) {
  const m=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,roughness:.75}));
  m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;return m;
}
const box=(w:number,h:number,d:number,c:number,x:number,y:number,z:number)=>mesh(new THREE.BoxGeometry(w,h,d),c,x,y,z);
const ball=(r:number,c:number,x:number,y:number,z:number)=>mesh(new THREE.SphereGeometry(r,20,16),c,x,y,z);
function character(i:number) {
  const root=new THREE.Group(), body=new THREE.Group();root.add(body);
  const hair=i?0x252744:0xe3d5fa, accent=colors[i], skin=0xffdccb;
  body.add(mesh(new THREE.CylinderGeometry(.22,.43,.65,16),i?0x38304f:0xbca1ed,0,.66,0));
  body.add(ball(.51,hair,0,1.35,-.09));
  body.add(ball(.425,skin,0,1.34,.14));
  const fringe=mesh(new THREE.SphereGeometry(.46,20,12,0,Math.PI*2,0,Math.PI/2),hair,0,1.44,.08);body.add(fringe);
  for(const x of [-.17,.17]){
    const eye=ball(.105,i?0x646889:0x9964d5,x,1.36,.49);eye.scale.set(.8,1,.4);body.add(eye);
    body.add(ball(.025,0xffffff,x-.02,1.4,.53));
    const cheek=ball(.065,0xf3a8ad,x*1.65,1.22,.43);cheek.scale.set(1,.4,.35);body.add(cheek);
  }
  for(const x of [-.4,.4]){
    const strand=ball(.22,hair,x,1.05,-.18);strand.scale.set(.7,3,.9);body.add(strand);
    const ear=mesh(new THREE.ConeGeometry(.15,.34,8),i?hair:accent,x*.75,1.79,-.04);
    ear.rotation.z=-x*.5;body.add(ear);
  }
  const arms:THREE.Group[]=[],legs:THREE.Group[]=[];
  for(const x of [-.29,.29]){
    const arm=new THREE.Group();arm.position.set(x,.91,0);
    arm.add(mesh(new THREE.CapsuleGeometry(.105,.27,4,10),i?0xeee4ef:accent,0,-.19,0));
    arm.add(ball(.095,skin,0,-.4,0));body.add(arm);arms.push(arm);
    const leg=new THREE.Group();leg.position.set(x*.56,.44,0);
    leg.add(mesh(new THREE.CapsuleGeometry(.105,.24,4,10),0xf2e7f5,0,-.18,0));
    leg.add(box(.2,.14,.32,i?0x343046:0x8e73bc,0,-.38,.06));body.add(leg);legs.push(leg);
  }
  const ribbon=mesh(new THREE.TorusGeometry(.13,.055,8,18),accent,0,1.72,.4);body.add(ribbon);
  const bow=ball(.14,accent,0,.91,.22);bow.scale.set(1.5,.6,.55);body.add(bow);
  const ring=mesh(new THREE.RingGeometry(.43,.49,32),accent,0,.025,0);ring.rotation.x=-Math.PI/2;root.add(ring);
  return {root,body,arms,legs};
}
function furnish(scene:THREE.Scene) {
  scene.add(box(14,.16,10,0x845539,0,-.12,0));
  for(let x=-7;x<7;x++)for(let z=-5;z<5;z++){
    scene.add(box(.991,.015,.991,(x+z)%2?0x966443:0x9d6947,x+.5,-.025,z+.5));
  }
  scene.add(box(14,4,.14,0x625578,0,2,-5));
  scene.add(box(.14,.35,10,0x524762,-7,.175,0));
  scene.add(box(.14,.35,10,0x514764,7,.175,0));
  for(const x of [-4,0,4]){
    scene.add(box(2.4,1.8,.16,0x302742,x,2.45,-4.89));
    const glass=box(2.18,1.56,.18,0x486c99,x,2.45,-4.78);
    (glass.material as THREE.MeshStandardMaterial).emissive.setHex(0x263e67);scene.add(glass);
    scene.add(box(.05,1.6,.2,0x756684,x,2.45,-4.66));
    scene.add(box(2.2,.05,.2,0x756684,x,2.45,-4.66));
    const moon=ball(.22,0xf9d9a3,x-.6,2.9,-4.6);scene.add(moon);
  }
  for(let i=0;i<2;i++){
    const x=i?3.5:-3.5,accent=colors[i];
    scene.add(box(3.4,.18,1.6,0xb17c51,x,.92,-3));
    for(const dx of [-1.4,1.4])scene.add(box(.16,.86,1.3,0x71452e,x+dx,.43,-3));
    scene.add(box(.85,.09,.5,0x353047,x,.99,-2.6));
    scene.add(box(.16,.45,.16,0x383548,x,1.2,-3.35));
    scene.add(box(1.5,.9,.14,0x272339,x,1.8,-3.4));
    const screen=box(1.32,.71,.025,accent,x,1.82,-3.31);
    (screen.material as THREE.MeshStandardMaterial).emissive.setHex(i?0x225561:0x65408b);scene.add(screen);
    scene.add(mesh(new THREE.CylinderGeometry(.13,.1,.22,12),accent,x+1.15,1.12,-2.8));
    for(let k=0;k<5;k++)scene.add(box(.12,.025,.12,0xbab3d2,x-.28+k*.14,1.05,-2.57));
    scene.add(box(.36,.035,.46,0xf0d18c,x-1.05,1.03,-2.6));
    scene.add(mesh(new THREE.CylinderGeometry(.12,.11,.28,14),0xffdcad,x+1.15,1.13,-2.8));
    const chair=mesh(new THREE.CylinderGeometry(.4,.35,.18,16),0x5b456e,x,.48,-1.75);scene.add(chair);
    scene.add(box(.72,.65,.13,0x5b456e,x,.81,-1.4));
  }
  for(const o of obstacles.slice(2,4)){
    scene.add(mesh(new THREE.CylinderGeometry(.32,.25,.5,12),0xb57850,o.x,.25,o.z));
    for(let k=0;k<5;k++){const leaf=ball(.3,0x57996b,o.x+Math.sin(k*2)*.23,.75+k*.12,o.z+Math.cos(k*2)*.2);leaf.scale.y=1.5;scene.add(leaf);}
  }
  scene.add(box(2,.85,.9,0x765477,0,.42,-4.3));
  const rug=mesh(new THREE.CircleGeometry(1,48),0x754d83,0,.001,1.4);
  rug.rotation.x=-Math.PI/2;rug.scale.set(2.5,1.5,1);scene.add(rug);
}
type Actor={model:ReturnType<typeof character>;pos:Point;path:Point[];goal:string;wait:number;phase:number;arrived:string|null};
export function createOfficeScene(canvas:HTMLCanvasElement) {
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x211b32);
  const camera=new THREE.OrthographicCamera(-10,10,7,-7,.1,100);
  camera.position.set(11,13,16);camera.lookAt(0,.5,0);
  scene.add(new THREE.HemisphereLight(0xffe5ff,0xb6c9ff,2.5));
  const key=new THREE.DirectionalLight(0xffdfb9,3);key.position.set(-3,10,6);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-12;key.shadow.camera.right=12;key.shadow.camera.top=12;key.shadow.camera.bottom=-12;scene.add(key);
  const fill=new THREE.PointLight(0x9b73ff,18,15);fill.position.set(-4,3,0);scene.add(fill);
  const cyan=new THREE.PointLight(0x70deff,14,12);cyan.position.set(4,3,0);scene.add(cyan);
  furnish(scene);
  const actors:Actor[]=[0,1].map(i=>{
    const model=character(i);model.body.scale.setScalar(1.22);scene.add(model.root);
    return {model,pos:{x:i?2:-2,z:1.5},path:[],goal:'',wait:0,phase:0,arrived:null};
  });
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    renderer.setSize(w,h,false);
    const aspect=w/h, size=6.8;
    camera.left=-size*aspect;camera.right=size*aspect;camera.top=size;camera.bottom=-size;camera.updateProjectionMatrix();
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
  function update(dt:number, jobs:(string|null)[], onArrival:(i:number,id:string)=>void, time:number) {
    actors.forEach((a,i)=>{
      const id=jobs[i], desk=desks[i];
      let destination:Point,goal:string, speed:number;
      if(id){destination=desk;goal='desk:'+id;speed=3.8;}
      else {
        // Shared play periods alternate with independent roaming.
        const together=Math.floor(time/18)%3===1;
        const slot=Math.floor(time/7);
        goal=(together?'play:':'roam:')+slot;
        const phase=slot*2.399+i*.7;
        destination=together?{x:i?.8:-.8,z:2.4}:{x:Math.cos(phase)*(3.5+i),z:1.2+Math.sin(phase)*2.5};
        if(blocked(destination))destination={x:i?2:-2,z:2};
        speed=together?1.8:1.45;
      }
      if(goal!==a.goal){a.goal=goal;a.path=route(a.pos,destination);a.arrived=null;}
      let moving=false;
      let budget=speed*Math.min(dt,.05);
      while(a.path.length && budget>0){
        const p=a.path[0],dx=p.x-a.pos.x,dz=p.z-a.pos.z,dist=Math.hypot(dx,dz);
        if(dist<=budget){a.pos={...p};a.path.shift();budget-=dist;}
        else {a.pos.x+=dx/dist*budget;a.pos.z+=dz/dist*budget;budget=0;}
        if(dist>.001){moving=true;a.model.root.rotation.y=Math.atan2(dx,dz);}
      }
      const seated=!!id && !a.path.length && Math.hypot(a.pos.x-desk.x,a.pos.z-desk.z)<.1;
      if(!moving && goal.startsWith('play:')) a.model.root.rotation.y=i?-Math.PI/2:Math.PI/2;
      if(seated){
        a.model.root.rotation.y=Math.PI;
        if(a.arrived!==id){a.arrived=id;onArrival(i,id!);}
      }
      a.phase+=dt*(moving?(id?15:8):2);
      a.model.root.position.set(a.pos.x,0,a.pos.z);
      a.model.body.position.y=seated?-.3:moving?Math.abs(Math.sin(a.phase))*.035:goal.startsWith('play:')?Math.abs(Math.sin(time*5))*.12:0;
      a.model.legs.forEach((leg,j)=>{leg.rotation.x=seated?-1.05:moving?Math.sin(a.phase+j*Math.PI)*.65:0;});
      a.model.arms.forEach((arm,j)=>{arm.rotation.x=seated?-1.05+Math.sin(time*15+j*3)*.18:moving?Math.sin(a.phase+j*Math.PI)*.55:goal.startsWith('play:')?Math.sin(time*5+j)*.65:0;});
    });
    renderer.render(scene,camera);
  }
  let angle=Math.atan2(11,16);
  const radius=Math.hypot(11,16);
  return {update,zoom(value:number){camera.zoom=value;camera.updateProjectionMatrix();},
    orbit(delta:number){angle+=delta;camera.position.set(Math.sin(angle)*radius,13,Math.cos(angle)*radius);camera.lookAt(0,.5,0);},
    resetView(){angle=Math.atan2(11,16);camera.position.set(11,13,16);camera.lookAt(0,.5,0);camera.zoom=1;camera.updateProjectionMatrix();},dispose(){observer.disconnect();scene.traverse(obj=>{
    if(obj instanceof THREE.Mesh){obj.geometry.dispose();const mats=Array.isArray(obj.material)?obj.material:[obj.material];mats.forEach(m=>m.dispose());}
  });renderer.dispose();}};
}
