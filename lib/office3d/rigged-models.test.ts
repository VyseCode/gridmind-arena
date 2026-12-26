import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

type Gltf={
  nodes:{name?:string}[];
  skins:{joints:number[]}[];
  images:{bufferView?:number}[];
  materials:{name:string;pbrMetallicRoughness?:{baseColorTexture?:{index:number}}}[];
  animations:{name:string;channels:{sampler:number;target:{node:number;path:string}}[];
    samplers:{output:number}[]}[];
  accessors:{bufferView:number;byteOffset?:number;count:number}[];
  bufferViews:{byteOffset?:number;byteStride?:number}[];
};
for(const name of ['lumi','nori']){
  test(name+' has a continuous skeletal rig with animated knees and legs',()=>{
    const file=readFileSync(new URL('../../public/office-models/'+(name==='lumi'?'lumi-idle-sculpt.glb':'nori-detailed.glb'),import.meta.url));
    assert.equal(file.toString('ascii',0,4),'glTF');
    const jsonLength=file.readUInt32LE(12);
    const gltf=JSON.parse(file.toString('utf8',20,20+jsonLength)) as Gltf;
    const binStart=20+jsonLength+8;
    assert.ok(gltf.skins.length);
    const face=gltf.materials.find(m=>m.name.toLowerCase().includes(name==='lumi'?'painted silk atlas':'painted face'));
    assert.ok(face?.pbrMetallicRoughness?.baseColorTexture,'Face color map must be embedded');
    assert.ok(gltf.images.some(image=>image.bufferView!==undefined));
    for(const clip of ['Idle','Walk','Run','Type','Play'])
      assert.ok(gltf.animations.some(a=>a.name===clip));
    for(const clip of ['Walk','Run']){
      const animation=gltf.animations.find(a=>a.name===clip)!;
      for(const bone of ['leg.L','leg.R','shin.L','shin.R']){
        const channel=animation.channels.find(c=>c.target.path==='rotation' && gltf.nodes[c.target.node]?.name===bone);
        assert.ok(channel,clip+' must animate '+bone);
        const accessor=gltf.accessors[animation.samplers[channel.sampler].output];
        const view=gltf.bufferViews[accessor.bufferView];
        const offset=binStart+(view.byteOffset??0)+(accessor.byteOffset??0);
        const stride=view.byteStride??16;
        const first=file.readFloatLE(offset);
        let changed=false;
        for(let k=1;k<accessor.count;k++)
          if(Math.abs(file.readFloatLE(offset+k*stride)-first)>.01)changed=true;
        assert.ok(changed,clip+' must move '+bone);
      }
    }
  });
}
