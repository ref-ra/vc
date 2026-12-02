// Original procedural artwork; no network images or texture licenses required.
module.exports=function(T){
  const textures=[];
  const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
  const texture=c=>{const t=new T.CanvasTexture(c);t.wrapS=T.RepeatWrapping;textures.push(t);return t;};
  const hash=(x,y)=>{let n=Math.imul(x,374761393)+Math.imul(y,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
  function noise(x,y){const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);return (hash(ix,iy)*(1-u)+hash(ix+1,iy)*u)*(1-v)+(hash(ix,iy+1)*(1-u)+hash(ix+1,iy+1)*u)*v;}
  function fbm(x,y){return .53*noise(x,y)+.27*noise(x*2,y*2)+.13*noise(x*4,y*4)+.07*noise(x*8,y*8);}
  const land=canvas(1024,512),ctx=land.getContext('2d');
  // Simplified geographic silhouettes in longitude/latitude, not seed-derived continents.
  const continents=[
    [[-168,66],[-145,71],[-125,60],[-110,69],[-81,73],[-54,52],[-67,45],[-80,25],[-88,17],[-98,22],[-110,31],[-125,48],[-145,58]],
    [[-81,12],[-69,10],[-50,0],[-35,-7],[-41,-23],[-55,-55],[-70,-51],[-76,-24],[-80,-2]],
    [[-53,60],[-42,60],[-20,77],[-40,84],[-62,80]],
    [[-11,36],[-10,56],[6,58],[19,70],[36,70],[52,55],[72,70],[120,73],[180,65],[165,51],[141,43],[130,30],[120,20],[106,8],[99,20],[79,7],[68,25],[43,12],[35,32],[25,40],[12,36],[3,42]],
    [[-17,35],[9,37],[32,31],[51,12],[40,-5],[35,-22],[18,-35],[10,-20],[-2,5],[-16,15]],
    [[112,-11],[134,-12],[146,-22],[153,-27],[145,-39],[126,-34],[114,-26]],
    [[47,-13],[50,-16],[48,-26],[44,-23]],[[130,32],[142,43],[145,35],[137,31]],
    [[96,5],[106,-5],[120,-9],[129,-4],[118,1]],[[166,-35],[178,-39],[170,-47],[165,-44]],
    [[-180,-70],[-120,-76],[-55,-66],[0,-72],[60,-66],[110,-71],[180,-70],[180,-90],[-180,-90]]
  ];
  ctx.fillStyle='#fff';for(const points of continents){ctx.beginPath();points.forEach(([lon,lat],i)=>ctx[i?'lineTo':'moveTo']((lon+180)/360*1024,(90-lat)/180*512));ctx.closePath();ctx.fill();}
  const mask=ctx.getImageData(0,0,1024,512),image=ctx.createImageData(1024,512),a=image.data;
  for(let y=0;y<512;y++)for(let x=0;x<1024;x++){
    const i=(y*1024+x)*4,lat=Math.abs(90-y/512*180),n=fbm(x/35,y/28),isLand=mask.data[i+3]>100;
    let c;if(lat>76||isLand&&lat>61+n*15)c=[205+n*37,220+n*28,227+n*24];
    else if(isLand){const desert=(lat>13&&lat<34&&x>430&&x<710);c=desert?[133+n*81,111+n*72,67+n*65]:[24+n*42,65+n*61,37+n*33];}
    else c=[4+n*8,25+n*19,66+n*49];
    a[i]=c[0];a[i+1]=c[1];a[i+2]=c[2];a[i+3]=255;
  }ctx.putImageData(image,0,0);
  const earthMap=texture(land);earthMap.anisotropy=4;
  const clouds=canvas(512,256),cc=clouds.getContext('2d'),ci=cc.createImageData(512,256);
  for(let y=0;y<256;y++)for(let x=0;x<512;x++){const i=(y*512+x)*4,n=fbm((x+Math.sin(y*.06)*8)/19,y/8);ci.data[i]=ci.data[i+1]=ci.data[i+2]=255;ci.data[i+3]=Math.max(0,(n-.48)*650);}
  // Match both longitude edges so the cloud shell has no straight UV seam.
  for(let y=0;y<256;y++)for(let k=0;k<32;k++){const a=(y*512+k)*4+3,b=(y*512+511-k)*4+3,l=ci.data[a],r=ci.data[b],w=.5*(1-k/32);ci.data[a]=l*(1-w)+r*w;ci.data[b]=r*(1-w)+l*w;}
  cc.putImageData(ci,0,0);const cloudMap=texture(clouds);
  const night=canvas(1024,512),nc=night.getContext('2d');nc.fillStyle='black';nc.fillRect(0,0,1024,512);
  for(const [lon,lat]of [[-74,41],[-118,34],[-87,42],[-99,19],[-46,-24],[-58,-35],[0,51],[2,49],[13,52],[31,30],[3,6],[29,41],[37,56],[72,19],[77,29],[90,24],[116,40],[121,31],[139,36],[127,38],[121,14],[106,-6],[151,-34]]){
    for(let k=0;k<18;k++){const x=(lon+180)/360*1024+(hash(k,lon)*2-1)*6,y=(90-lat)/180*512+(hash(k,lat)*2-1)*4;const g=nc.createRadialGradient(x,y,0,x,y,1.8);g.addColorStop(0,'#ffe2a1');g.addColorStop(1,'#0000');nc.fillStyle=g;nc.fillRect(x-2,y-2,4,4);}
  }const nightMap=texture(night);
  const sun=new T.Vector3(-.7,.35,.65).normalize();
  const earthMaterial=new T.ShaderMaterial({uniforms:{dayMap:{value:earthMap},nightMap:{value:nightMap},sun:{value:sun}},vertexShader:'varying vec2 vUv;varying vec3 vN;varying vec3 vP;void main(){vUv=uv;vN=normalize(mat3(modelMatrix)*normal);vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform sampler2D dayMap;uniform sampler2D nightMap;uniform vec3 sun;varying vec2 vUv;varying vec3 vN;varying vec3 vP;void main(){vec3 n=normalize(vN);float light=dot(n,sun);vec3 day=texture2D(dayMap,vUv).rgb;vec3 city=texture2D(nightMap,vUv).rgb;float rim=pow(1.-max(0.,dot(normalize(cameraPosition-vP),n)),3.);vec3 color=day*(.045+1.08*smoothstep(-.15,.75,light))+city*(1.-smoothstep(-.2,.15,light));color+=vec3(.07,.3,.7)*rim*smoothstep(-.35,.4,light)*.65;gl_FragColor=vec4(color,1.);}'});
  const earth=new T.Group(),surface=new T.Mesh(new T.SphereGeometry(180,96,64),earthMaterial);earth.add(surface);earth.position.set(0,-180,0);surface.rotation.y=2.1;
  const cloudMaterial=new T.MeshPhongMaterial({map:cloudMap,transparent:true,opacity:.74,depthWrite:false,color:0xffffff});
  const cloudSphere=new T.Mesh(new T.SphereGeometry(181.3,80,48),cloudMaterial);earth.add(cloudSphere);cloudSphere.rotation.y=2.1;
  const atmosphere=new T.Mesh(new T.SphereGeometry(184,80,48),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.BackSide,blending:T.AdditiveBlending,uniforms:{sun:{value:sun}},vertexShader:'varying vec3 n;varying vec3 p;void main(){n=normalize(mat3(modelMatrix)*normal);p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 sun;varying vec3 n;varying vec3 p;void main(){float rim=pow(max(0.,1.-abs(dot(normalize(cameraPosition-p),normalize(n)))),3.);float lit=.15+.85*smoothstep(-.2,.5,dot(normalize(n),sun));gl_FragColor=vec4(vec3(.12,.4,1.)*lit,rim*.7);}'}));earth.add(atmosphere);
  const moonCanvas=canvas(1024,512),mc=moonCanvas.getContext('2d'),mi=mc.createImageData(1024,512);
  for(let y=0;y<512;y++)for(let x=0;x<1024;x++){const i=(y*1024+x)*4,n=fbm(x/46,y/42),maria=fbm(x/130+30,y/100+40),v=110+n*75-Math.max(0,Math.min(1,(maria-.48)*5))*32;mi.data[i]=v;mi.data[i+1]=v*.98;mi.data[i+2]=v*.94;mi.data[i+3]=255;}mc.putImageData(mi,0,0);
  for(let k=0;k<150;k++){const x=hash(k,1)*1024,y=hash(k,2)*512,r=2+Math.pow(hash(k,3),3)*30;const g=mc.createRadialGradient(x-r*.2,y-r*.25,r*.1,x,y,r);g.addColorStop(0,'#31343a55');g.addColorStop(.64,'#33373c77');g.addColorStop(.79,'#eeeeeb66');g.addColorStop(1,'#88888800');mc.fillStyle=g;mc.fillRect(x-r,y-r,r*2,r*2);}
  const moonMap=texture(moonCanvas),moon=new T.Mesh(new T.SphereGeometry(48,96,64),new T.MeshStandardMaterial({map:moonMap,bumpMap:moonMap,bumpScale:.26,roughness:1,metalness:0}));moon.position.set(90,160,-900);moon.rotation.y=-.7;
  const starsG=new T.BufferGeometry(),positions=new Float32Array(2400*3),colors=new Float32Array(2400*3);
  for(let i=0;i<2400;i++){const z=hash(i,9)*2-1,a=hash(i,10)*Math.PI*2,r=Math.sqrt(1-z*z),radius=2400;positions.set([r*Math.cos(a)*radius,z*radius,r*Math.sin(a)*radius],i*3);const warm=hash(i,13);colors.set(warm>.65?[1,.78,.58]:[.65+warm*.35,.78+warm*.22,1],i*3);}
  starsG.setAttribute('position',new T.BufferAttribute(positions,3));starsG.setAttribute('color',new T.BufferAttribute(colors,3));
  const stars=new T.Points(starsG,new T.PointsMaterial({size:1.8,sizeAttenuation:true,vertexColors:true,transparent:true,opacity:1,depthWrite:false}));stars.frustumCulled=false;
  return {earth,surface,cloudSphere,atmosphere,moon,stars,textures,dispose(){for(const t of textures)t.dispose();}};
};
