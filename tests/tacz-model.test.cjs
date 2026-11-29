const {test}=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const path=require('node:path');
const T=require('three');
const build=require('../examples/tacz-mod/model');
const archive=path.join(__dirname,'../TACZ_v17_public.mcaddon');
function asset(p){const name=path.basename(p);const gun=name.split('.')[0];const folder=name.includes('.geo.')?'models/entity':'animations';return JSON.parse(execFileSync('unzip',['-p',archive,`TACZ_RP/${folder}/${name}`]));}
test('TACZ models contain textured cubes and animated bones',()=>{
  const old=T.TextureLoader.prototype.load;T.TextureLoader.prototype.load=()=>new T.Texture();
  try{
    const ctx={systems:{get:()=>T}};
    for(const id of ['m1911','m16a1','m870']){
      const data={[id]:{geometry:asset(id+'.geo.json'),animations:asset(id+'.animation.json'),texture:'unused'}};const m=build(ctx,id,data);let count=0;m.root.traverse(o=>{if(o.isMesh){count++;assert.ok(o.geometry.index.count>0);assert.equal(o.material.map,m.texture);}});assert.ok(count>100,id);
      const size=new T.Box3().setFromObject(m.root).getSize(new T.Vector3());assert.ok(size.z>.4&&size.z<1.01,id);
      m.pose([['fp.reload',.4]]);assert.ok(Math.abs(m.nodes.rot.rotation.z-m.nodes.rot.userData.baseRot.z)>.1,id);
      m.pose([]);assert.equal(m.nodes.rot.rotation.z,m.nodes.rot.userData.baseRot.z);
      if(id==='m16a1'){m.pose([['shoot',.0333]]);assert.ok(m.nodes.bolt.position.distanceTo(m.nodes.bolt.userData.basePos)>4);}
      if(id==='m870'){m.pose([['fp.pump',.25]]);assert.ok(m.nodes.slide2.position.distanceTo(m.nodes.slide2.userData.basePos)>0.1);}
      const disposed=new Set();m.root.traverse(o=>{if(o.geometry&&!disposed.has(o.geometry)){disposed.add(o.geometry);o.geometry.dispose();}});m.material.dispose();m.texture.dispose();
    }
  }finally{T.TextureLoader.prototype.load=old;}
});
test('keyframe sampler interpolates and safely ignores Molang expressions',()=>{
  assert.deepEqual(build.sample({'0.0':[0,0,0],'1.0':{pre:[2,4,6],post:[4,8,12]}},.5,[0,0,0]),[1,2,3]);
  assert.deepEqual(build.sample([1,'query.foo',3],0,[0,0,0]),[1,0,3]);
});
