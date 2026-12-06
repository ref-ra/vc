/* Conservative demand planning around the existing Three/WebGL renderer.
   No new render backend, scene owner, timer loop, save data or GPU pass. */
const RenderPipeline = {
  frame:0, started:0, cursor:0, samples:0,
  times:new Float32Array(120),
  passes:{shadow:0,refraction:0,scene:0,bloom:0,composite:0},
  refractionReason:'not rendered', checked:0, draws:0, triangles:0,
  init() {
    this.frustum=new THREE.Frustum();this.projection=new THREE.Matrix4();
    // Reused visitor: no scene-sized arrays, candidate registries or geometry
    // allocations. Traverse current visibility, not last frame's render list.
    this.visit=object=>{
      if(this.captureNeeded)return;
      if(object.userData?.requiresSceneCapture===true){this.captureNeeded=true;this.refractionReason='explicit scene consumer';return;}
      if(!object.isMesh || !object.layers.test(Game.camera.layers))return;
      const materials=object.material;
      if(Array.isArray(materials)){
        if(!materials.some(this.isConsumer))return;
      }else if(!this.isConsumer(materials))return;
      const geometry=object.geometry;
      if(!geometry || geometry.drawRange.count===0)return;
      this.checked++;
      // Mirrors/portals/held items are not required to live in world.chunks.
      // Update the consumer's ancestor chain before testing this exact camera.
      object.updateWorldMatrix(true,false);
      if(!object.frustumCulled || object.isInstancedMesh || object.isSkinnedMesh || this.frustum.intersectsObject(object)){
        this.captureNeeded=true;this.refractionReason='visible refractive surface';
      }
    };
    this.isConsumer=material=>material?.visible!==false && (material===Mesher.glassMaterial ||
      (material===Mesher.waterMaterial && Settings.value.water && Settings.value.waterQuality>0));
  },
  begin() {
    this.frame++;this.started=performance.now();
    for(const name in this.passes)this.passes[name]=0;
    this.refractionReason='disabled';this.checked=0;
  },
  needsRefraction() {
    const s=Settings.value;
    if(!s.refraction || !Mesher.advanced){this.refractionReason='disabled';return false;}
    if(!this.visit)this.init();
    const camera=Game.camera;
    camera.updateWorldMatrix(true,false);
    this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projection);
    this.captureNeeded=false;this.refractionReason='no visible consumer';this.checked=0;
    Game.scene.traverseVisible(this.visit);
    return this.captureNeeded;
  },
  note(name) { this.passes[name]++; },
  end() {
    this.times[this.cursor]=performance.now()-this.started;
    this.cursor=(this.cursor+1)%this.times.length;this.samples=Math.min(this.samples+1,this.times.length);
    this.draws=Game.renderer.info.render.calls;this.triangles=Game.renderer.info.render.triangles;
  },
  snapshot() {
    const renderer=Game.renderer,sorted=Array.from(this.times.subarray(0,this.samples)).sort((a,b)=>a-b);
    const percentile=p=>sorted.length?sorted[Math.ceil(sorted.length*p)-1]:0;
    return {
      backend:renderer?.capabilities.isWebGL2?'WebGL2':'WebGL1',library:'Three.js',revision:String(THREE.REVISION),
      // Exposure alone does not establish adapter/device support. Never label
      // the current renderer as WebGPU because navigator.gpu happens to exist.
      webgpuExposed:!!navigator.gpu,webgpuActive:false,
      frame:this.frame,passes:{...this.passes},refraction:this.refractionReason,candidatesChecked:this.checked,
      draws:this.draws,triangles:this.triangles,
      width:renderer?.domElement.width||0,height:renderer?.domElement.height||0,
      geometries:renderer?.info.memory.geometries||0,textures:renderer?.info.memory.textures||0,
      renderCallMs:{median:percentile(.5),p95:percentile(.95),samples:this.samples}
    };
  }
};
