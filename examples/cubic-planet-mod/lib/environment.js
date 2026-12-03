const atmosphere = require('./atmosphere');
module.exports = function(E,W,G) {
 const T=E.THREE,group=new T.Group();
 group.name='Cubic Planet · atmosphere and celestial sky';
 E.Game.scene.add(group);group.visible=false;
 // A camera-centered dome, not a world-fixed black clear color. Its local
 // horizon follows transported gravity at edges, including the bottom face.
 const uniforms={
  uUp:{value:new T.Vector3(0,1,0)},uEast:{value:new T.Vector3(1,0,0)},
  uNorth:{value:new T.Vector3(0,0,1)},uSun:{value:new T.Vector3(0,1,0)},
  uDensity:{value:1},uDay:{value:1},uHeight:{value:0},uTime:{value:0},uStorm:{value:0}
 };
 const domeMaterial=new T.ShaderMaterial({
  side:T.BackSide,depthTest:false,depthWrite:false,fog:false,uniforms,
  vertexShader:`varying vec3 vDirection;
   void main(){vDirection=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`
   precision highp float;
   varying vec3 vDirection;
   uniform vec3 uUp,uEast,uNorth,uSun;
   uniform float uDensity,uDay,uHeight,uTime,uStorm;
   float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
   float cloud(vec2 p){return noise(p)*.55+noise(p*2.03)*.27+noise(p*4.07)*.13+noise(p*8.13)*.05;}
   void main(){
    vec3 ray=normalize(vDirection);float elevation=dot(ray,uUp);
    float horizon=pow(1.0-max(elevation,0.0),3.0);
    vec3 zenith=mix(vec3(.018,.035,.09),vec3(.075,.32,.72),uDay);
    vec3 haze=mix(vec3(.075,.115,.20),vec3(.66,.82,.96),uDay);
    vec3 sky=mix(zenith,haze,horizon*.88);
    float sunAngle=dot(ray,uSun);
    float twilight=(1.0-abs(uDay*2.0-1.0))*horizon;
    sky+=vec3(.38,.12,.035)*twilight*pow(max(sunAngle,0.0),6.0);
    sky=mix(sky,sky*vec3(.62,.67,.74),uStorm*.6);
    vec3 space=vec3(.001,.002,.007);
    vec3 color=mix(space,sky,uDensity);
    // Soft cumulus field on a high local layer. No gray opaque cards at eye
    // level. Only sample forward intersections, fade gracefully from above.
    float t=(120.0-uHeight)/(abs(elevation)<.015?.015:elevation);
    if(t>0.0&&t<12000.0){
     vec2 p=vec2(dot(ray,uEast),dot(ray,uNorth))*t*.008+vec2(uTime*.0005,uTime*.00018);
     float c=cloud(p),alpha=smoothstep(.49-uStorm*.07,.72,c);
     alpha*=smoothstep(.015,.15,abs(elevation))*uDensity*.88;
     vec3 lit=mix(vec3(.17,.22,.31),vec3(.94,.97,1.0),uDay);
     lit*=.78+.22*smoothstep(.48,.74,c);
     color=mix(color,lit,alpha);
    }
    float halo=pow(max(sunAngle,0.0),32.0)*.15*uDensity;
    float corona=pow(max(sunAngle,0.0),512.0)*.22;
    float disc=smoothstep(.99980,.99988,sunAngle);
    float above=smoothstep(-.06,.02,dot(uSun,uUp));
    color+=vec3(1.0,.72,.38)*(halo+corona+disc*1.6)*above;
    gl_FragColor=vec4(color,1.0);
   }`
 });
 const dome=new T.Mesh(new T.SphereGeometry(1,32,20),domeMaterial);
 dome.scale.setScalar(6000);dome.frustumCulled=false;dome.renderOrder=-1000;group.add(dome);
 const points=[];let seed=7381;
 const rand=()=>{seed=Math.imul(seed,1664525)+1013904223|0;return(seed>>>0)/4294967296;};
 for(let i=0;i<1100;i++){
  const a=rand()*Math.PI*2,z=rand()*2-1,r=Math.sqrt(1-z*z);
  points.push(r*Math.cos(a)*5000,z*5000,r*Math.sin(a)*5000);
 }
 const stars=new T.Points(
  new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points,3)),
  new T.PointsMaterial({color:0xd2e2ff,size:1.35,sizeAttenuation:false,fog:false,
   transparent:true,opacity:0,depthWrite:false,depthTest:false,blending:T.AdditiveBlending})
 );
 stars.frustumCulled=false;stars.renderOrder=-900;group.add(stars);
 const ambient=new T.AmbientLight(0xdce9ff,.94),directional=new T.DirectionalLight(0xfff1d9,1.1);
 group.add(ambient,directional,directional.target);
 const rainData=new Float32Array(128*6),rainGeometry=new T.BufferGeometry();
 rainGeometry.setAttribute('position',new T.BufferAttribute(rainData,3).setUsage(T.DynamicDrawUsage));
 const rain=new T.LineSegments(rainGeometry,new T.LineBasicMaterial({color:0xa8c9e8,transparent:true,opacity:.4,depthWrite:false}));
 rain.frustumCulled=false;group.add(rain);
 const solarUp=new T.Vector3(0,1,0),east=new T.Vector3(1,0,0),north=new T.Vector3(0,0,1),sunDir=new T.Vector3();
 let profile=atmosphere.sample(0);
 function render(next,dt) {
  const game=E.Game,p=E.player,scene=game.scene,sky=E.Sky,renderer=game.renderer;
  const prior={background:scene.background,fog:scene.fog,sky:sky.group.visible,rain:E.Weather.points.visible,
   hemi:sky.hemisphere.visible,dir:sky.directional.visible,color:renderer.getClearColor(new T.Color()).clone(),alpha:renderer.getClearAlpha()};
  const eye=G.eye(),up=new T.Vector3(...W.state.kernel.normal(eye));
  profile=atmosphere.sample(W.state.kernel.sdf(eye),W.state.time,!!W.state.weather&&W.state.config.weather);
  // Synchronized local solar time: walking to another face does not suddenly
  // mean midnight. A transported solar frame also avoids edge snapping.
  east.applyQuaternion(new T.Quaternion().setFromUnitVectors(solarUp,up));
  east.addScaledVector(up,-east.dot(up)).normalize();north.crossVectors(east,up).normalize();solarUp.copy(up);
  const phase=W.state.time/24000*Math.PI*2;
  sunDir.copy(east).multiplyScalar(Math.cos(phase)).addScaledVector(up,Math.sin(phase)).normalize();
  dome.position.fromArray(eye);stars.position.copy(dome.position);
  uniforms.uUp.value.copy(up);uniforms.uEast.value.copy(east);uniforms.uNorth.value.copy(north);uniforms.uSun.value.copy(sunDir);
  uniforms.uDensity.value=profile.density;uniforms.uDay.value=profile.day;uniforms.uHeight.value=profile.height;
  uniforms.uTime.value=W.state.time;uniforms.uStorm.value=profile.storm;
  stars.material.opacity=profile.stars*.85;
  ambient.intensity=profile.ambient;directional.intensity=.18+profile.day;
  directional.target.position.set(0,0,0);directional.position.copy(sunDir).multiplyScalar(100);
  const u=W.material.uniforms;
  u.uSkyBright.value=profile.terrainBrightness;u.uAmbientFloor.value=.25;
  u.uSunDir.value.copy(sunDir);u.uNightTint.value.set(.82,.9,1);
  const fogColor=new T.Color(0x172b48).lerp(new T.Color(0xa8cde9),profile.day)
   .lerp(new T.Color(0x02040a),1-profile.density);
  if(profile.storm)fogColor.multiplyScalar(.8);
  const fog=new T.Fog(p.headInWater?0x143957:fogColor,p.headInWater?1:profile.fogNear,p.headInWater?22:profile.fogFar);
  rain.visible=!!profile.storm&&!p.headInWater&&profile.height<150;
  if(rain.visible){
   const forward=G.state.forward,right=forward.clone().cross(up).normalize();
   for(let i=0;i<128;i++){
    const a=i*6,px=Math.sin(i*19.23)*10,pz=Math.cos(i*17.12)*10,h=((i*.37-W.state.time*.06)%12+12)%12;
    const pos=new T.Vector3(...eye).addScaledVector(right,px).addScaledVector(forward,pz).addScaledVector(up,h);
    rainData.set([pos.x,pos.y,pos.z],a);pos.addScaledVector(up,-.7);rainData.set([pos.x,pos.y,pos.z],a+3);
   }
   rainGeometry.attributes.position.needsUpdate=true;
  }
  try{
   group.visible=true;scene.background=null;scene.fog=fog;sky.group.visible=false;
   sky.hemisphere.visible=false;sky.directional.visible=false;E.Weather.points.visible=false;
   renderer.setClearColor(fogColor);return next(dt);
  } finally {
   group.visible=false;scene.background=prior.background;scene.fog=prior.fog;sky.group.visible=prior.sky;
   sky.hemisphere.visible=prior.hemi;sky.directional.visible=prior.dir;E.Weather.points.visible=prior.rain;
   renderer.setClearColor(prior.color,prior.alpha);
  }
 }
 return {render,dispose(){E.Resources.disposeTree(group);},get profile(){return {...profile};}};
};
