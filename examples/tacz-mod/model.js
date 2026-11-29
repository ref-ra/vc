// Bedrock cube geometry and numeric keyframes adapted to Three.js. No Molang evaluator.
function sample(track,time,def){
  const vec=v=>{if(v&&typeof v==='object'&&!Array.isArray(v))v=v.post??v.pre; if(typeof v==='number')v=[v,v,v];return Array.isArray(v)?v.map((x,i)=>typeof x==='number'?x:def[i]):def;};
  if(Array.isArray(track)||typeof track==='number')return vec(track);
  if(!track||typeof track!=='object')return def;
  const keys=Object.keys(track).map(Number).filter(Number.isFinite).sort((a,b)=>a-b);if(!keys.length)return def;
  let i=0;while(i+1<keys.length&&keys[i+1]<=time)i++;
  const a=vec(track[String(keys[i])]??track[Object.keys(track).find(k=>Number(k)===keys[i])]);
  if(i===keys.length-1||time<=keys[i])return a;
  const raw=track[Object.keys(track).find(k=>Number(k)===keys[i+1])];const b=vec(raw&&raw.pre!==undefined?raw.pre:raw);
  const t=Math.max(0,Math.min(1,(time-keys[i])/(keys[i+1]-keys[i])));return a.map((n,j)=>n+(b[j]-n)*t);
}
module.exports=function(ctx,id){
  const T=ctx.systems.get('engine:THREE'),geo=ctx.package.json('assets/'+id+'.geo.json')['minecraft:geometry'][0],defs=geo.bones;
  const animations=ctx.package.json('assets/'+id+'.animation.json').animations;
  const tex=new T.TextureLoader().load(ctx.package.url('assets/'+id+'.png'));tex.magFilter=T.NearestFilter;tex.minFilter=T.NearestFilter;tex.generateMipmaps=false;tex.encoding=T.sRGBEncoding;
  const material=new T.MeshBasicMaterial({map:tex,alphaTest:.1,side:T.DoubleSide,depthTest:true,depthWrite:true});
  const container=new T.Group(),root=new T.Group();container.add(root);
  const nodes={},byName=Object.fromEntries(defs.map(b=>[b.name,b]));
  // Optional attachments and duplicate loose rounds do not belong to a default gun.
  const excluded=new Set(['muzzle_1','muzzle_2','muzzle_3','Muzzlegroup','ScopeGroup','mount','fix_carry_m','bullet','bullet_shell','bullet_in_barrel','bullet_in_mag']);
  function isExcluded(b){for(let cur=b;cur;cur=byName[cur.parent])if(excluded.has(cur.name))return true;return false;}
  const pivot=b=>b?.pivot||[0,0,0],rad=Math.PI/180;
  for(const b of defs){const n=new T.Group();n.name=b.name;nodes[b.name]=n;const parent=nodes[b.parent];const base=pivot(b),pp=parent?pivot(byName[b.parent]):[0,0,0];n.position.set(...base.map((x,i)=>x-pp[i]));const r=b.rotation||[0,0,0];n.rotation.set(-r[0]*rad,-r[1]*rad,r[2]*rad,'ZYX');n.userData.basePos=n.position.clone();n.userData.baseRot=n.rotation.clone();(parent||root).add(n);
    if(isExcluded(b))continue;
    for(const c of b.cubes||[]){
      const [x,y,z]=c.origin,[w,h,d]=c.size,inflate=c.inflate||0;const geometry=new T.BoxGeometry(Math.max(.001,w+inflate*2),Math.max(.001,h+inflate*2),Math.max(.001,d+inflate*2));
      // BoxGeometry's six groups are +X, -X, +Y, -Y, +Z, -Z.
      const names=['east','west','up','down','south','north'],uv=geometry.attributes.uv,indices=[];
      for(let f=0;f<6;f++){const face=c.uv?.[names[f]];if(!face)continue;const [u,v]=face.uv,[uw,vh]=face.uv_size;const x1=u/geo.description.texture_width,x2=(u+uw)/geo.description.texture_width,y1=1-v/geo.description.texture_height,y2=1-(v+vh)/geo.description.texture_height;
        [[x1,y1],[x2,y1],[x1,y2],[x2,y2]].forEach((p,i)=>uv.setXY(f*4+i,...p));const start=f*6;for(let j=0;j<6;j++)indices.push(geometry.index.array[start+j]);
      }geometry.setIndex(indices);uv.needsUpdate=true;geometry.clearGroups();
      const mesh=new T.Mesh(geometry,material);mesh.renderOrder=1000;
      if(c.rotation){const cp=c.pivot||c.origin,group=new T.Group();group.position.set(...cp.map((v,i)=>v-base[i]));group.rotation.set(-c.rotation[0]*rad,-c.rotation[1]*rad,c.rotation[2]*rad,'ZYX');mesh.position.set(x+w/2-cp[0],y+h/2-cp[1],z+d/2-cp[2]);group.add(mesh);n.add(group);}
      else {mesh.position.set(x+w/2-base[0],y+h/2-base[1],z+d/2-base[2]);n.add(mesh);}
    }
  }
  // Frame the unanimated default gun in camera space, preserving its proportions.
  root.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(root),center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
  const scale=(id==='m1911'?.48:.98)/Math.max(size.z,1);root.scale.setScalar(scale);root.position.set(-center.x*scale,-center.y*scale,-center.z*scale);
  function pose(clips){
    for(const n of Object.values(nodes)){n.position.copy(n.userData.basePos);n.rotation.copy(n.userData.baseRot);n.scale.set(1,1,1);}
    for(const [name,time] of clips){const anim=animations['animation.'+id+'.'+name];if(!anim)continue;
      for(const [bone,tracks] of Object.entries(anim.bones||{})){const n=nodes[bone];if(!n||!['rot','mag_and_lefthand','mag_and_bullet','slide','slide2','bolt','pull2','hammer','hold_release','panel','constraint'].includes(bone))continue;
        if(tracks.position){const v=sample(tracks.position,time,[0,0,0]);n.position.add(new T.Vector3(...v));}
        if(tracks.rotation){const v=sample(tracks.rotation,time,[0,0,0]);n.rotation.x+=-v[0]*rad;n.rotation.y+=-v[1]*rad;n.rotation.z+=v[2]*rad;}
        if(tracks.scale){const v=sample(tracks.scale,time,[1,1,1]);n.scale.set(...v);}
      }
    }
  }
  function length(name){return animations['animation.'+id+'.'+name]?.animation_length||0;}
  return {container,root,nodes,animations,pose,length,texture:tex,material};
};
module.exports.sample=sample;
