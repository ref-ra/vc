module.exports=function(T){
  const root=new T.Group(),booster=new T.Group(),capsule=new T.Group();root.add(booster,capsule);
  const white=new T.MeshStandardMaterial({color:0xe2e8e5,roughness:.4,metalness:.25});
  const dark=new T.MeshStandardMaterial({color:0x17232f,roughness:.3,metalness:.65});
  const copper=new T.MeshStandardMaterial({color:0xcf7844,roughness:.45,metalness:.7});
  const glass=new T.MeshStandardMaterial({color:0x164351,emissive:0x123d4c,emissiveIntensity:.7,roughness:.12,metalness:.65});
  function mesh(g,m,y,parent=booster){const o=new T.Mesh(g,m);o.position.y=y;parent.add(o);return o;}
  mesh(new T.CylinderGeometry(.85,1,5.1,24),white,3.2);
  mesh(new T.CylinderGeometry(1.02,1.02,.32,24),dark,1.1);
  mesh(new T.CylinderGeometry(.87,.87,.38,24),dark,5.25);
  for(let i=0;i<4;i++){const fin=mesh(new T.BoxGeometry(.1,1.9,1.2),copper,1.3);const a=i*Math.PI/2;fin.position.x=Math.sin(a)*1.05;fin.position.z=Math.cos(a)*1.05;fin.rotation.y=a;fin.rotation.x=.15;}
  for(let i=0;i<5;i++){const a=i*Math.PI/2,engine=mesh(new T.CylinderGeometry(.28,.44,.8,16,1,true),dark,.35);engine.position.x=i===4?0:Math.sin(a)*.52;engine.position.z=i===4?0:Math.cos(a)*.52;}
  mesh(new T.CylinderGeometry(.83,.83,1.7,24),white,6.5,capsule);
  mesh(new T.CylinderGeometry(.66,.83,1.2,24),dark,7.9,capsule);
  mesh(new T.ConeGeometry(.67,1.8,24),white,9.4,capsule);
  for(let i=0;i<4;i++){const a=i*Math.PI/2,window=mesh(new T.BoxGeometry(.45,.7,.08),glass,7.9,capsule);window.position.x=Math.sin(a)*.75;window.position.z=Math.cos(a)*.75;window.rotation.y=a;}
  // Four narrow blue telemetry strips give the silhouette a readable identity.
  const light=new T.MeshBasicMaterial({color:0x9ff6f2});
  for(let i=0;i<4;i++){const a=i*Math.PI/2,o=mesh(new T.BoxGeometry(.08,1.6,.05),light,3.6);o.position.x=Math.sin(a)*.91;o.position.z=Math.cos(a)*.91;o.rotation.y=a;}
  const plume=mesh(new T.ConeGeometry(.72,5,20,1,true),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{time:{value:0},power:{value:0}},vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float time;uniform float power;varying vec2 vUv;void main(){float n=.8+.2*sin(vUv.y*71.-time*48.+sin(vUv.x*36.));vec3 c=mix(vec3(1.,.18,.01),vec3(.45,.8,1.),vUv.y);gl_FragColor=vec4(c,power*n*pow(vUv.y,1.1)*.8);}' }),-2.5,root);
  // Cone points toward +Y: wide luminous base is at the engine, taper trails down.
  plume.rotation.z=Math.PI;
  const panels=[];
  for(const sign of [-1,1]){const pivot=new T.Group();pivot.position.set(sign*.8,6.5,0);capsule.add(pivot);const panel=new T.Mesh(new T.BoxGeometry(2.5,.035,1.35),new T.MeshStandardMaterial({color:0x142e69,metalness:.7,roughness:.3}));panel.position.x=sign*1.3;pivot.add(panel);for(let i=0;i<6;i++){const line=new T.Mesh(new T.BoxGeometry(.018,.04,1.3),light);line.position.x=sign*(.2+i*.43);pivot.add(line);}panels.push(pivot);pivot.scale.x=.01;}
  function update(t,power,stage){booster.visible=stage===1;plume.position.y=stage===1?-2.5:3.3;plume.material.uniforms.time.value=t;plume.material.uniforms.power.value=power;plume.visible=power>0;plume.scale.y=.75+Math.sin(t*41)*.06+power*.5;const deploy=Math.max(.01,Math.min(1,(t-45)/6));for(const panel of panels)panel.scale.x=deploy;}
  update(0,0,1);
  return {root,booster,capsule,plume,update};
};
