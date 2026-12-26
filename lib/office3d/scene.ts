import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { desks, workstations, plants, route, blocked, type Point } from './navigation';

const colors = [0xd3b4ff,0x72dce7];
function mesh(geometry:THREE.BufferGeometry,color:number,x:number,y:number,z:number) {
  const m=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,roughness:.75}));
  m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;return m;
}
const box=(w:number,h:number,d:number,c:number,x:number,y:number,z:number)=>mesh(new THREE.BoxGeometry(w,h,d),c,x,y,z);
const ball=(r:number,c:number,x:number,y:number,z:number)=>mesh(new THREE.SphereGeometry(r,20,16),c,x,y,z);
// Camera-facing illustrated characters move through the same 3D world as the furniture.
function character(i:number, textures:THREE.Texture[]) {
  const root=new THREE.Group();
  const material=new THREE.SpriteMaterial({map:textures[i*3],transparent:true,depthWrite:false,alphaTest:.08});
  const sprite=new THREE.Sprite(material);
  sprite.center.set(.5,0);
  sprite.scale.set(2.65,2.65,1);
  sprite.position.y=.025;
  root.add(sprite);
  const ring=mesh(new THREE.RingGeometry(.43,.49,32),colors[i],0,.025,0);
  ring.rotation.x=-Math.PI/2;root.add(ring);
  return {root,sprite,material,frame:0};
}
function furnish(scene:THREE.Scene) {
  const add=(o:THREE.Object3D)=>scene.add(o);
  add(box(44,.24,32,0x80513c,0,-.15,0));
  const floor=box(44,.025,32,0xa67555,0,-.015,0);
  const tex=document.createElement('canvas');tex.width=1024;tex.height=1024;
  const ctx=tex.getContext('2d')!;
  ctx.fillStyle='#9b684d';ctx.fillRect(0,0,1024,1024);
  for(let y=0;y<32;y++)for(let x=0;x<16;x++){
    const shade=(x*17+y*31)%13;
    ctx.fillStyle='rgb('+(145+shade*2)+','+(91+shade)+','+(65+shade)+')';
    ctx.fillRect(x*64+(y%2?32:0),y*32,63,31);
    ctx.fillStyle='#d2a07c44';ctx.fillRect(x*64+(y%2?32:0)+4,y*32+7,48,1);
  }
  const texture=new THREE.CanvasTexture(tex);texture.colorSpace=THREE.SRGBColorSpace;
  (floor.material as THREE.MeshStandardMaterial).map=texture;
  (floor.material as THREE.MeshStandardMaterial).color.setHex(0xffffff);add(floor);
  add(box(44,5,.22,0x66577f,0,2.5,-16));
  add(box(.2,.45,32,0x544568,-22,.2,0));add(box(.2,.45,32,0x544568,22,.2,0));
  add(box(44,.18,.25,0xb993cd,0,.2,-15.85));
  // Tall windows, night sky, moon and stars along the back wall.
  for(let x=-18;x<=18;x+=4.5){
    add(box(3.5,2.6,.2,0x302843,x,3.05,-15.83));
    const glass=box(3.22,2.32,.12,0x365780,x,3.05,-15.68);
    (glass.material as THREE.MeshStandardMaterial).emissive.setHex(0x20365d);add(glass);
    add(box(.07,2.4,.15,0x9a7fab,x,3.05,-15.57));
    add(box(3.3,.07,.15,0x9a7fab,x,2.8,-15.57));
    add(ball(.25,0xffdfad,x-.95,3.65,-15.48));
    for(let s=0;s<5;s++)add(ball(.035,0xffdb96,x-.9+s*.48,3.35+Math.sin(s*4+x)*.45,-15.48));
  }
  // Garland lights and colorful wall panels.
  for(let x=-21;x<21;x+=.7){
    const light=ball(.105,0xffcb80,x,4.55-Math.abs(Math.sin(x*.8))*.3,-15.45);
    (light.material as THREE.MeshStandardMaterial).emissive.setHex(0x9b5425);add(light);
  }
  // Woven rugs, colorful floor runners and hanging lanterns warm the work areas.
  for(const {x,z} of workstations.filter((_,i)=>i%4===0)){
    const rug=mesh(new THREE.CircleGeometry(1,36),x<0?0x9268aa:0x507e9d,x,.012,z);
    rug.rotation.x=-Math.PI/2;rug.scale.set(1.75,.42,1);add(rug);
    const trim=mesh(new THREE.RingGeometry(.89,.94,36),0xd2a6aa,x,.018,z);
    trim.rotation.x=-Math.PI/2;trim.scale.set(1.75,.42,1);add(trim);
  }
  for(let x=-18;x<=18;x+=4.5){
    add(box(.035,.8,.035,0x59476a,x,4.45,-13.4));
    const lamp=ball(.26,0xffce91,x,4.02,-13.4);
    (lamp.material as THREE.MeshStandardMaterial).emissive.setHex(0x9c522a);add(lamp);
    add(box(.48,.08,.48,0x805c83,x,4.24,-13.4));
    // Curtain panels beside each window.
    for(const dx of [-1.72,1.72]){
      add(box(.24,2.5,.2,x+dx,3.05,-15.38,x<0?0xa47ec3:0x628aa9));
      add(box(.3,.14,.24,0xe5b687,x+dx,2.35,-15.3));
    }
  }
  for(const d of workstations){
    const {x,z,index}=d,accent=colors[index%2];
    add(box(2.5,.14,1.35,0xb47c58,x,.94,z));
    for(const dx of [-1,1])add(box(.13,.87,1.05,0x734b3e,x+dx,.44,z));
    add(box(1.15,.72,.12,0x33304b,x,1.63,z-.38));
    const screen=box(1.01,.58,.035,accent,x,1.64,z-.30);
    (screen.material as THREE.MeshStandardMaterial).emissive.setHex(0x25415e);add(screen);
    add(box(.14,.32,.15,0x39364a,x,1.16,z-.38));
    add(box(.81,.05,.3,0x514463,x,1.04,z+.27));
    add(box(.22,.04,.3,0xbda8df,x+.59,1.04,z+.27));
    add(mesh(new THREE.CylinderGeometry(.12,.1,.25,10),accent,x+.97,1.13,z-.1));
    add(box(.28,.06,.37,0xf1c791,x-.97,1.05,z+.13));
    // Desk lamp, tiny plant and stacked notebooks.
    add(mesh(new THREE.CylinderGeometry(.15,.2,.08,12),0x75527d,x-.99,1.07,z-.37));
    add(box(.06,.52,.06,0xa87c9c,x-.99,1.32,z-.37));
    const shade=mesh(new THREE.ConeGeometry(.22,.23,12),0xffcf91,x-.99,1.6,z-.37);
    (shade.material as THREE.MeshStandardMaterial).emissive.setHex(0x442511);add(shade);
    add(box(.32,.06,.42,0xc58ba5,x+.97,1.04,z+.35));
    add(mesh(new THREE.CylinderGeometry(.32,.32,.14,12),0x6e547e,x,.48,z+1.05));
    add(box(.62,.46,.12,0x6e547e,x,.75,z+1.35));
  }
  for(const p of plants){
    add(mesh(new THREE.CylinderGeometry(.4,.3,.65,12),0xb67c59,p.x,.33,p.z));
    for(let k=0;k<9;k++){
      const leaf=ball(.31,k%2?0x57966b:0x78b782,p.x+Math.sin(k*2.4)*.32,.85+k*.105,p.z+Math.cos(k*2.4)*.32);
      leaf.scale.set(.85,1.6,.85);add(leaf);
    }
  }
  for(const x of [-12,12]){
    const rug=mesh(new THREE.CircleGeometry(1,40),x<0?0x9169a5:0x527e9e,x,.02,14);
    rug.rotation.x=-Math.PI/2;rug.scale.set(3.8,1.5,1);add(rug);
    add(box(5,.55,1.5,0x886696,x,.38,14));
    add(box(5,.7,.25,0x72517e,x,.82,14.65));
    for(let k=-2;k<=2;k++)add(box(.85,.22,1.15,0xb79bce,x+k*.94,.7,14));
    add(box(1.8,.16,.9,0xa67355,x, .52,12.4));
    add(box(.15,.45,.65,0x744c41,x-.65,.25,12.4));
    add(box(.15,.45,.65,0x744c41,x+.65,.25,12.4));
    add(box(.45,.11,.32,0xe1a1be,x,.66,12.4));
    add(mesh(new THREE.CylinderGeometry(.13,.1,.24,12),0xf5d2aa,x+.5,.7,12.4));
  }
  for(const x of [-21,0,21]){
    add(box(1.8,2,.55,0x745577,x,1,-15.4));
    for(let r=0;r<3;r++)for(let k=0;k<6;k++)
      add(box(.19,.42,.34,[0xb185cf,0x79b4c5,0xe3aa76,0x91a976][(r+k)%4],x-.7+k*.27,.35+r*.59,-15.08));
  }
}

function batchFurniture(scene:THREE.Scene){
  const groups=new Map<string,{material:THREE.Material; geometries:THREE.BufferGeometry[]}>();
  for(const obj of [...scene.children]){
    if(!(obj instanceof THREE.Mesh)||Array.isArray(obj.material))continue;
    const mat=obj.material as THREE.MeshStandardMaterial;
    // Keep the textured floor separate.
    if(mat.map)continue;
    const key=mat.color.getHex()+':'+mat.emissive.getHex();
    let group=groups.get(key);
    if(!group){group={material:mat.clone(),geometries:[]};groups.set(key,group);}
    obj.updateMatrix();
    const geometry=obj.geometry.clone().applyMatrix4(obj.matrix);
    group.geometries.push(geometry);
    scene.remove(obj);obj.geometry.dispose();mat.dispose();
  }
  for(const group of groups.values()){
    const merged=mergeGeometries(group.geometries);
    group.geometries.forEach(g=>g.dispose());
    if(merged){const obj=new THREE.Mesh(merged,group.material);obj.castShadow=true;obj.receiveShadow=true;scene.add(obj);}
  }
}
type Actor={model:ReturnType<typeof character>;pos:Point;path:Point[];goal:string;wait:number;phase:number;arrived:string|null;heading:Point};
export function createOfficeScene(canvas:HTMLCanvasElement) {
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x211b32);
  const camera=new THREE.OrthographicCamera(-10,10,7,-7,.1,100);
  camera.position.set(28,35,44);camera.lookAt(0,.5,0);
  scene.add(new THREE.HemisphereLight(0xffe5ff,0xb6c9ff,2.5));
  const key=new THREE.DirectionalLight(0xffdfb9,3);key.position.set(-8,28,14);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-35;key.shadow.camera.right=35;key.shadow.camera.top=35;key.shadow.camera.bottom=-35;key.shadow.camera.updateProjectionMatrix();scene.add(key);
  const fill=new THREE.PointLight(0x9b73ff,18,15);fill.position.set(-4,3,0);scene.add(fill);
  const cyan=new THREE.PointLight(0x70deff,14,12);cyan.position.set(4,3,0);scene.add(cyan);
  furnish(scene);batchFurniture(scene);
  const loader=new THREE.TextureLoader();
  const textures=Array.from({length:6},(_,i)=>{
    const texture=loader.load('/office-characters/'+i+'.webp');
    texture.colorSpace=THREE.SRGBColorSpace;return texture;
  });
  // The seated artwork types toward the left. Mirror it when the desk projects
  // to the right of the employee in the current camera view.
  const mirroredSeats=[textures[2],textures[5]].map(texture=>{
    const mirrored=texture.clone();
    mirrored.wrapS=THREE.RepeatWrapping;
    mirrored.repeat.x=-1;mirrored.offset.x=1;mirrored.needsUpdate=true;
    return mirrored;
  });
  const rearSeats=[0,1].map(i=>{
    const texture=loader.load('/office-characters/working-back-'+i+'.webp');
    texture.colorSpace=THREE.SRGBColorSpace;return texture;
  });
  const rearMirrors=rearSeats.map(texture=>{
    const mirrored=texture.clone();mirrored.wrapS=THREE.RepeatWrapping;
    mirrored.repeat.x=-1;mirrored.offset.x=1;mirrored.needsUpdate=true;return mirrored;
  });
  const runBacks=[0,1].map(i=>{
    const texture=loader.load('/office-characters/run-back-'+i+'.webp');
    texture.colorSpace=THREE.SRGBColorSpace;return texture;
  });
  function mirror(texture:THREE.Texture){
    const result=texture.clone();result.wrapS=THREE.RepeatWrapping;
    result.repeat.x=-1;result.offset.x=1;result.needsUpdate=true;return result;
  }
  const runBackMirrors=runBacks.map(mirror);
  const runFrontMirrors=[textures[1],textures[4]].map(mirror);
  const cameraRight=new THREE.Vector3(), cameraForward=new THREE.Vector3();
  const actors:Actor[]=[0,1].map(i=>{
    const model=character(i,textures);scene.add(model.root);
    return {model,pos:{x:i?3:-3,z:3},path:[],goal:'',wait:0,phase:0,arrived:null,heading:{x:0,z:1}};
  });
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    renderer.setSize(w,h,false);
    const aspect=w/h, size=Math.max(22,30/aspect);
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
        if(dist>.001){moving=true;a.heading={x:dx/dist,z:dz/dist};}
      }
      const seated=!!id && !a.path.length && Math.hypot(a.pos.x-desk.x,a.pos.z-desk.z)<.1;
      if(seated && a.arrived!==id){a.arrived=id;onArrival(i,id!);}
      a.phase+=dt*(moving?(id?15:8):2);
      a.model.root.position.set(a.pos.x,0,a.pos.z);
      const playful=!moving && goal.startsWith('play:');
      const pose=seated?2:moving?((Math.floor(a.phase/Math.PI)%2===0)?1:0):playful?1:0;
      camera.updateMatrixWorld();
      cameraRight.setFromMatrixColumn(camera.matrixWorld,0);
      // The desk is on the negative Z side of each seated employee.
      const faceRight=cameraRight.z<0;
      // From the aisle we see the back of the employee looking into the monitor.
      // From the monitor side the front three-quarter artwork remains appropriate.
      const fromAisle=camera.position.z>a.pos.z;
      camera.getWorldDirection(cameraForward);
      const away=a.heading.x*cameraForward.x+a.heading.z*cameraForward.z > .18;
      const screenRight=a.heading.x*cameraRight.x+a.heading.z*cameraRight.z > 0;
      const map=seated
        ? fromAisle
          ? (faceRight === (i===0) ? rearSeats[i] : rearMirrors[i])
          : (faceRight ? mirroredSeats[i] : textures[i*3+2])
        : moving
          ? away ? (screenRight ? runBacks[i] : runBackMirrors[i])
            : screenRight ? runFrontMirrors[i] : textures[i*3+1]
          : textures[i*3+pose];
      if(a.model.material.map!==map){
        a.model.frame=pose;a.model.material.map=map;a.model.material.needsUpdate=true;
      }
      const bob=seated?Math.sin(time*15)*.012:moving?Math.abs(Math.sin(a.phase))*.045:playful?Math.abs(Math.sin(time*5))*.12:Math.sin(time*2+i)*.012;
      a.model.sprite.position.y=.025+Math.max(0,bob);
      a.model.sprite.material.rotation=moving?Math.sin(a.phase)*.025:playful?Math.sin(time*5)*.05:0;
    });
    renderer.render(scene,camera);
  }
  const target=new THREE.Vector3(0,.5,0);
  let angle=Math.atan2(28,44);
  const radius=Math.hypot(28,44);
  return {update,zoom(value:number){camera.zoom=value;camera.updateProjectionMatrix();},
    orbit(delta:number){angle+=delta;camera.position.set(target.x+Math.sin(angle)*radius,35,target.z+Math.cos(angle)*radius);camera.lookAt(target);},
    focus(){target.set(0,.5,-8);camera.zoom=2.6;camera.position.set(12,23,14);camera.lookAt(target);camera.updateProjectionMatrix();},
    resetView(){target.set(0,.5,0);angle=Math.atan2(11,16);camera.position.set(28,35,44);camera.lookAt(0,.5,0);camera.zoom=1;camera.updateProjectionMatrix();},dispose(){observer.disconnect();scene.traverse(obj=>{
    if(obj instanceof THREE.Mesh){obj.geometry.dispose();const mats=Array.isArray(obj.material)?obj.material:[obj.material];mats.forEach(m=>m.dispose());}
  });actors.forEach(a=>a.model.material.dispose());textures.forEach(t=>t.dispose());mirroredSeats.forEach(t=>t.dispose());rearSeats.forEach(t=>t.dispose());rearMirrors.forEach(t=>t.dispose());runBacks.forEach(t=>t.dispose());runBackMirrors.forEach(t=>t.dispose());runFrontMirrors.forEach(t=>t.dispose());renderer.dispose();}};
}
