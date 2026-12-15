/* Native game features, not imported mods. Embedded by sync-game-features.cjs. */
/* A bow is a held action, not a repeating onUse projectile spawner. */
const BowDraw = {
  stack:null, hand:'main', seconds:0, charge:0, blocked:false,
  heldUse() { return !!(Input.buttons[2] || Input.keys.KeyV); },
  cancel() { if(this.stack)Player.fovTarget=Settings.value.fov;this.stack=null; this.seconds=this.charge=0; this.blocked=true; },
  begin() {
    if(Player.held()?.name!=='bow')return false;
    if (this.stack || this.blocked || !Input.active() || !this.heldUse()) return true;
    if (Interaction.attackCooldown > 0) { this.blocked=true; return true; }
    if (!Player.isCreative() && !player.inventory.some(s=>s?.name==='arrow'&&s.count>0)) {
      HUD.message('No arrows'); this.blocked=true; return true;
    }
    this.stack=Player.held(); this.hand=Player.useHand||'main'; this.control=Input.keys.KeyV?'off':'main'; this.seconds=this.charge=0;
    return true;
  },
  update(dt) {
    const held=this.heldUse();
    if (!this.stack) { if (!held) this.blocked=false; return; }
    const hand=Input.keys.KeyV?'off':'main';
    if (!Input.active() || Player.held(this.hand)!==this.stack || this.stack.name!=='bow' ||
        (held && hand!==this.control)) { this.cancel(); return; }
    if (!held) { this.release(); this.blocked=false; return; }
    this.seconds=Math.min(1.1,this.seconds+dt);this.charge=clamp(this.seconds/1.1,0,1);
    player.sprinting=false;
  },
  release() {
    const stack=this.stack,hand=this.hand,charge=this.charge;
    this.stack=null;this.seconds=this.charge=0;
    if (!stack || charge<.12) return; // Accidental taps spend nothing.
    Player.withHand(hand,()=>{
      if (!Player.isCreative() && !Inventory.removeItem(player.inventory,'arrow',1)) return;
      const eye=Player.eye(),dir=Player.lookDir(),power=(charge*charge+2*charge)/3,speed=10+20*power;
      Entities.spawnArrow(eye[0],eye[1]-.1,eye[2],dir[0]*speed,dir[1]*speed,dir[2]*speed,'player',2+3*power);
      Inventory.damageHeldTool();CombatFeedback.recover(.2);HUD.refreshHotbar();
      Events.emit('bowReleased',charge);
    });
  },
  // Reusable held model: four bending limbs, two string segments and a nocked
  // arrow. Dropped bows and inventory icons keep their resource-pack artwork.
  rig(mesh) {
    if (mesh.userData.bowRig) return mesh.userData.bowRig;
    const root=new THREE.Group(),wood=new THREE.MeshLambertMaterial({color:0x9c7548}),string=new THREE.MeshLambertMaterial({color:0xe8dfbe}),steel=new THREE.MeshLambertMaterial({color:0xb2bbc0});
    const part=(material,width)=>{const p=new THREE.Mesh(new THREE.BoxGeometry(width,1,width),material);root.add(p);return p;};
    const rig={root,limbs:Array.from({length:4},()=>part(wood,.028)),strings:[part(string,.006),part(string,.006)],arrow:part(wood,.012),tip:part(steel,.025),feather:part(string,.035)};
    mesh.add(root);mesh.userData.bowRig=rig;mesh.geometry.setDrawRange(0,0);
    return rig;
  },
  segment(mesh,ay,az,by,bz) {
    const dy=by-ay,dz=bz-az;mesh.position.set(0,(ay+by)/2,(az+bz)/2);mesh.scale.y=Math.hypot(dy,dz);mesh.rotation.x=Math.atan2(dz,dy);
  },
  pose(mesh,amount) {
    const r=mesh.userData.bowRig;if(!r)return;
    const tip=.105-amount*.055,grip=-.025,draw=.12+amount*.23;
    this.segment(r.limbs[0],0,tip,.13,grip);this.segment(r.limbs[1],.13,grip,.26,0);
    this.segment(r.limbs[2],.26,0,.39,grip);this.segment(r.limbs[3],.39,grip,.52,tip);
    this.segment(r.strings[0],0,tip,.26,draw);this.segment(r.strings[1],.26,draw,.52,tip);
    for(const p of [r.arrow,r.tip,r.feather])p.visible=amount>0;
    this.segment(r.arrow,.26,-.30,.26,draw);this.segment(r.tip,.26,-.34,.26,-.30);this.segment(r.feather,.26,draw-.045,.26,draw);
    ActorLighting.sample(r.root,player.x,player.y+player.eyeHeight,player.z);
  }
};

const ActorLighting = {
  states: new WeakMap(), sun:{value:null},
  attach(root) {
    let state = this.states.get(root);
    if (state) return state;
    state = { light: { value: new THREE.Vector3() } };
    this.states.set(root, state);
    root.traverse(o => {
      for (const mat of (Array.isArray(o.material) ? o.material : [o.material])) {
        if (!mat?.isMeshLambertMaterial || mat.userData.voxelLighting) continue;
        mat.userData.voxelLighting = state;
        const previousCompile=mat.onBeforeCompile.bind(mat),previousKey=mat.customProgramCacheKey();
        mat.onBeforeCompile = (shader, renderer) => {
          previousCompile(shader, renderer);
          shader.uniforms.uActorLight = state.light;
          // Keep point/spot light falloff, but do NOT add unoccluded global
          // sky on top of the voxel irradiance. This also keeps actors on the
          // same brightness curve as nearby terrain in dim light.
          let lighting = THREE.ShaderChunk.lights_lambert_vertex;
          lighting = lighting.replaceAll('getAmbientLightIrradiance( ambientLightColor )','vec3(0.0)')
            .replaceAll('getLightProbeIrradiance( lightProbe, geometry )','vec3(0.0)')
            .replaceAll('getLightProbeIrradiance( lightProbe, backGeometry )','vec3(0.0)')
            .replaceAll('getHemisphereLightIrradiance( hemisphereLights[ i ], geometry )','vec3(0.0)')
            .replaceAll('getHemisphereLightIrradiance( hemisphereLights[ i ], backGeometry )','vec3(0.0)')
            .replace('getDirectionalDirectLightIrradiance( directionalLights[ i ], geometry, directLight );','getDirectionalDirectLightIrradiance( directionalLights[ i ], geometry, directLight ); directLight.color = vec3(0.0);');
          lighting += '\nvec3 actorSun=normalize(mat3(viewMatrix)*uActorSun);\nvIndirectFront += vec3(PI * (uActorLight.x+uActorLight.z));\nvLightFront += vec3(PI*uActorLight.y*max(0.0,dot(geometry.normal,actorSun)));\n#ifdef DOUBLE_SIDED\nvIndirectBack += vec3(PI * (uActorLight.x+uActorLight.z));\nvLightBack += vec3(PI*uActorLight.y*max(0.0,dot(backGeometry.normal,actorSun)));\n#endif\n';
          shader.uniforms.uActorSun = ActorLighting.sun;
          shader.vertexShader = 'uniform vec3 uActorLight; uniform vec3 uActorSun;\n' + shader.vertexShader.replace('#include <lights_lambert_vertex>', lighting);
          if(Mesher.advanced&&WorldAtmosphere.fogUniforms){
            Object.assign(shader.uniforms,WorldAtmosphere.fogUniforms);
            shader.vertexShader='varying vec3 vRegionalWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRegionalWorld=(modelMatrix*vec4(position,1.)).xyz;');
            shader.fragmentShader='varying vec3 vRegionalWorld;uniform vec4 uRegionCenter[4];uniform vec4 uRegionColor[4];uniform float uRegionEnabled;uniform float uOceanAbsorb;\n'+WorldAtmosphere.fogSource+shader.fragmentShader.replace('#include <fog_fragment>','#include <fog_fragment>\ngl_FragColor.rgb=regionalFog(gl_FragColor.rgb,vRegionalWorld);');
          }
        };
        mat.customProgramCacheKey = () => previousKey + ':voxel-actor-light-v5';
        mat.needsUpdate = true;
      }
    });
    return state;
  },
  sample(root, x, y, z) {
    if (!root) return;
    const state = this.attach(root), bx = floor(x), by = clamp(floor(y), DeepOcean.enabled()?DeepOcean.MIN_Y:0, CHUNK_H - 1), bz = floor(z);
    const chunk=world.chunkAt(bx,bz),lit=chunk&&chunk.state>=CH_LIT;
    // Unknown/uninitialized lighting is not sunlight. Waiting geometry must
    // not make a player or mob flash fullbright for a frame.
    const sky=lit?world.getSky(bx,by,bz)/15:0,block=lit?world.getBlockLight(bx,by,bz)/15:0;
    const curve=l=>l*l*.55+l*.45;
    const skyLight=curve(sky*clamp(Sky.skyBright,0,1)),blockLight=curve(block);
    const directional=.55*clamp(Sky.dayFactor,0,1);
    state.light.value.set(.002+skyLight*(1-directional),skyLight*directional,Math.max(0,blockLight-skyLight));
    if(!this.sun.value)this.sun.value=new THREE.Vector3();
    this.sun.value.copy(Sky.directional.position).normalize();
    return state.light.value;
  },
  update() {
    if (!Game.running) return;
    this.sample(Avatar.root, player.x, player.y + Math.min(1.2,player.h*.65), player.z);
    this.sample(Avatar.hand, player.x, player.y + player.eyeHeight, player.z);
    for (const m of Mobs.list) if (!m.removed) this.sample(m.mesh, m.x, m.y + (m.h || 1) * .65, m.z);
    for (const e of Entities.list) if (!e.dead && e.mesh) {
      this.sample(e.mesh, e.x, e.y + .2, e.z);
      if (e.kind === 'tnt') {
        const sky=world.getSky(floor(e.x),floor(e.y+.3),floor(e.z)),block=world.getBlockLight(floor(e.x),floor(e.y+.3),floor(e.z)),key=sky*16+block;
        if(e.lightKey!==key){e.lightKey=key;const a=e.mesh.geometry.getAttribute('light');if(a){for(let i=0;i<a.count;i++)a.setXY(i,sky/15,block/15);a.needsUpdate=true;}}
      }
    }
  }
};

const BuiltinPacks = {
  KEY: 'voxelcraft_builtin_packs_v1', initialized: false, style: 'default', explorer: false, ruler: false, coordinates:false,
  waypoints: {}, marks: [], lastWorld: '', elapsed: 0,
  shaders: {
    default: { name:'Original',tag:'CLEAN BASELINE',description:'Unstyled world. Your own graphics and grading settings remain in control.',source:null },
    retro: { name:'Retro dusk',tag:'PIXEL GRID · VIOLET SHADOWS',description:'Low-resolution world, dusty violet shadows, readable outdoor moonlight, limited color steps and static film grain. UI stays sharp. Inspired by your first reference.',source:`vec4 shade(vec2 uv,vec4 color){
      vec2 grid=vec2(floor(uResolution.x/max(uResolution.y,1.)*240.),240.);
      vec2 p=(floor(uv*grid)+.5)/grid;
      vec3 c=texture2D(uScene,clamp(p,.001,.999)).rgb;
      float l=dot(c,vec3(.2126,.7152,.0722));
      c=mix(vec3(l),c,.72);c*=mix(vec3(.94,.77,1.20),vec3(1.06,1.00,.94),smoothstep(.08,.75,l));
      float noise=fract(sin(dot(floor(p*grid),vec2(12.9898,78.233)))*43758.5453)-.5;
      c=floor(clamp(c+noise*.027,0.,1.)*31.+.5)/31.;
      c*=1.-.23*smoothstep(.18,.72,distance(uv,vec2(.5)));
      return vec4(clamp(c,0.,1.),color.a);
    }` },
    nostalgic: { name:'Nostalgic light',tag:'WARM IVORY · SOFT HIGHLIGHTS',description:'Warm wood and ivory snow, cool lavender shade, softer bright edges and gentle outdoor moonlight. Native lighting and shadow quality still matter. Inspired by your second reference.',source:`vec4 shade(vec2 uv,vec4 color){
      vec2 px=1./max(uResolution,vec2(1.));vec3 c=color.rgb;
      vec3 glow=texture2D(uScene,clamp(uv+vec2(2.,0.)*px,.001,.999)).rgb;
      glow+=texture2D(uScene,clamp(uv-vec2(2.,0.)*px,.001,.999)).rgb;
      glow+=texture2D(uScene,clamp(uv+vec2(0.,2.)*px,.001,.999)).rgb;
      glow+=texture2D(uScene,clamp(uv-vec2(0.,2.)*px,.001,.999)).rgb;
      glow=max(glow*.25-.68,0.);c+=glow*.16;
      float l=dot(c,vec3(.2126,.7152,.0722));
      c*=mix(vec3(.91,.92,1.10),vec3(1.13,1.035,.84),smoothstep(.12,.85,l));
      c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,.87);
      c=c/(.96+c*.12);c*=1.-.07*smoothstep(.3,.75,distance(uv,vec2(.5)));
      return vec4(clamp(c,0.,1.),color.a);
    }` },
    graphite: { name:'Graphite',tag:'MONOCHROME · INK EDGES',description:'A deliberately different black-and-white study with dark contour accents. No animated grain or extra render targets.',source:`vec4 shade(vec2 uv,vec4 color){
      vec2 px=1./max(uResolution,vec2(1.));vec3 weights=vec3(.2126,.7152,.0722);
      float l=dot(color.rgb,weights);
      float x=dot(texture2D(uScene,clamp(uv+vec2(1.,0.)*px,.001,.999)).rgb,weights);
      float y=dot(texture2D(uScene,clamp(uv+vec2(0.,1.)*px,.001,.999)).rgb,weights);
      float edge=clamp((abs(l-x)+abs(l-y))*1.5,0.,.45);
      vec3 c=vec3(l)*(1.-edge)*vec3(.98,1.,1.025);
      return vec4(clamp(c,0.,1.),color.a);
    }` }
  },
  init() {
    try { const s = JSON.parse(localStorage.getItem(this.KEY)); if (s) {
      const id=this.resolveStyle(s.style);if(Object.hasOwn(this.shaders,id))this.style=id;
      this.explorer = s.explorer === true; this.ruler = s.ruler === true;this.coordinates=s.coordinates===true;
      if (s.waypoints && typeof s.waypoints === 'object') for (const [id, p] of Object.entries(s.waypoints).slice(-8)) if (id.length <= 128 && p && [p.x,p.y,p.z].every(Number.isFinite) && Math.abs(p.x) < 524288 && Math.abs(p.z) < 524288 && typeof p.dimension === 'string') this.waypoints[id] = p;
    }} catch {}
    this.initialized = true; this.selectShader(this.style, false);
    $('builtin-packs').addEventListener('click', e => {
      const shader = e.target.closest('[data-builtin-shader]'); if (shader) this.selectShader(shader.dataset.builtinShader);
      if(e.target.closest('[data-coordinate-copy]'))Survey.copy();
      const tool = e.target.closest('[data-builtin-tool]'); if (tool) this.toggle(tool.dataset.builtinTool);
    });
    $('chat-pin').onclick = () => {if(!this.explorer)this.toggle('explorer');Chat.run('/waypoint set');};
    $('chat-ruler-a').onclick = () => {if(!this.ruler)this.toggle('ruler');Chat.run('/ruler a');};
    $('chat-ruler-b').onclick = () => {if(!this.ruler)this.toggle('ruler');Chat.run('/ruler b');};
    $('chat-ruler-clear').onclick = () => {if(!this.ruler)this.toggle('ruler');Chat.run('/ruler clear');};
    $('chat-tools-hide').onclick=()=>{this.explorer=this.ruler=false;this.clearRuler();this.persist();this.render();this.update(1);Chat.add('system','Waypoint and ruler overlays hidden.');};
    Events.on('worldReset', () => this.resetWorld());
    this.render();
  },
  persist() { try { localStorage.setItem(this.KEY, JSON.stringify({ style: this.style, explorer: this.explorer, ruler: this.ruler, coordinates:this.coordinates, waypoints: this.waypoints })); } catch {} },
  resolveStyle(id) { const aliases={natural:'default',amber:'nostalgic',slate:'graphite'};return Object.hasOwn(aliases,id)?aliases[id]:id; },
  nightLight() {
    if(VoxelRuntime.dimensions.active!=='engine:overworld')return .025;
    return this.style==='retro'?.19:this.style==='nostalgic'?.14:.025;
  },
  hasShader() { return Object.hasOwn(this.shaders, this.style) && this.style !== 'default'; },
  selectShader(id, save = true) {
    id=this.resolveStyle(id);
    if (!Object.hasOwn(this.shaders, id)) throw Error('Unknown built-in shader style.');
    Graphics.loadGrade(this.shaders[id].source || Graphics.defaultGrade);
    this.style = id; Game.lastRender = 0; if (save) this.persist(); if (this.initialized) this.render();
    Graphics.configure();
  },
  customShader() { this.style = 'custom'; this.persist(); this.render(); },
  toggle(id) {
    if (!['explorer', 'ruler','coordinates'].includes(id)) return;
    this[id] = !this[id]; if (id === 'ruler' && !this.ruler) this.clearRuler();
    this.persist(); this.render(); this.update(1);
  },
  render() {
    const root = $('builtin-packs'); if (!root) return; root.replaceChildren();
    const node = (tag, cls, text) => { const el = document.createElement(tag); el.className = cls; if (text) el.textContent = text; return el; };
    const heading = node('h2', 'pack-section-title', 'Shader styles'); root.append(heading);
    const grid = node('div', 'builtin-grid'); root.append(grid);
    for (const [id, s] of Object.entries(this.shaders)) {
      const card = node('article', 'builtin-card ' + (id === this.style ? 'selected' : ''));
      const swatch = node('div', 'pack-swatch swatch-' + id); swatch.setAttribute('aria-hidden', 'true');
      card.append(swatch, node('small', 'pack-tag', s.tag), node('h3', '', s.name), node('p', '', s.description));
      const button = node('button', 'btn small', id === this.style ? 'Selected' : 'Use style'); button.dataset.builtinShader = id; button.setAttribute('aria-pressed', String(id === this.style)); card.append(button); grid.append(card);
    }
    root.append(node('p','pack-notes','Reference-inspired world styles, not copies of another shader. One composite pass; no new shadow or reflection passes. Retro deliberately lowers world detail; menus stay sharp. Original restores your unchanged quality settings.'));
    root.append(node('p','pack-notes','The old Natural / Amber / Silver styles and compass/ruler pack cards have been retired. Imported mods and saved worlds are untouched. Waypoint and measuring utilities remain in Chat. Engineering is being designed separately; no vehicle or farm pack is advertised as playable.'));
    root.append(node('h2','pack-section-title','Gameplay overlays'));
    const card=node('article','builtin-card coordinate-card'+(this.coordinates?' selected':''));card.append(node('small','pack-tag','POSITION · OPTIONAL HUD'),node('h3','','Coordinates'),node('p','','Show X / Y / Z directly under the day and time while playing. Does not enable waypoint or measuring overlays.'));
    const toggle=node('button','btn small',this.coordinates?'Disable coordinates':'Enable coordinates');toggle.dataset.builtinTool='coordinates';toggle.setAttribute('aria-pressed',String(this.coordinates));card.append(toggle);
    const copy=node('button','btn small','Copy current coordinates');copy.dataset.coordinateCopy='true';card.append(copy);root.append(card);
    $('chat-pin').disabled=false;for(const id of ['chat-ruler-a','chat-ruler-b','chat-ruler-clear'])$(id).disabled=false;
    Viewport.fitPanels();
  },
  resetWorld() { this.clearRuler(); this.lastWorld = ''; },
  clearRuler() { this.marks = []; if (this.outline) { Resources.disposeTree(this.outline); this.outline = null; } },
  mark(which) {
    if (!this.ruler) throw Error('Use a ruler button in Chat first.');
    if (which === 'clear') { this.clearRuler(); return 'Ruler cleared.'; }
    if (!['a','b'].includes(which)) throw Error('Use /ruler a, /ruler b or /ruler clear.');
    const t = Interaction.target; if (!t) throw Error('Aim at a block before opening Chat.');
    this.marks[which === 'a' ? 0 : 1] = {x:t.x,y:t.y,z:t.z}; this.drawRuler();
    return 'Ruler ' + which.toUpperCase() + ': ' + [t.x,t.y,t.z].join(', ');
  },
  drawRuler() {
    if (this.outline) { Resources.disposeTree(this.outline); this.outline = null; }
    const [a,b] = this.marks; if (!a || !b) return;
    const geometry = new THREE.BoxGeometry(1,1,1), edges = new THREE.EdgesGeometry(geometry); geometry.dispose();
    this.outline = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({color:0xa9d871,transparent:true,opacity:.8,depthWrite:false}));
    this.outline.position.set((a.x+b.x+1)/2,(a.y+b.y+1)/2,(a.z+b.z+1)/2);this.outline.scale.set(Math.abs(a.x-b.x)+1,Math.abs(a.y-b.y)+1,Math.abs(a.z-b.z)+1);Game.scene.add(this.outline);
  },
  waypoint(action) {
    if (!this.explorer) throw Error('Use Mark waypoint in Chat first.');
    const id = Game.worldInfo.id;
    if (action === 'clear') { delete this.waypoints[id]; this.persist(); return 'Waypoint cleared.'; }
    if (action !== 'set') throw Error('Use /waypoint set or /waypoint clear.');
    this.waypoints[id] = {x:player.x,y:player.y,z:player.z,dimension:VoxelRuntime.dimensions.active};
    const keys = Object.keys(this.waypoints); while(keys.length>8)delete this.waypoints[keys.shift()];this.persist();return 'Waypoint marked at your current position.';
  },
  update(dt) {
    this.elapsed += dt; if (this.elapsed < .1) return; this.elapsed = 0;
    const visible = Game.running && Game.ready && !player.dead;
    const identity = (Game.worldInfo?.id || '') + ':' + VoxelRuntime.dimensions.active;
    if (identity !== this.lastWorld) { this.clearRuler(); this.lastWorld = identity; }
    const lines = [];
    if (visible && this.explorer) {
      const degrees = ((player.yaw*180/Math.PI)%360+360)%360, facing=['N','W','S','E'][Math.round(degrees/90)%4];
      lines.push('WAYPOINT · facing '+facing);
      const p=this.waypoints[Game.worldInfo?.id]; if(p)lines.push(p.dimension===VoxelRuntime.dimensions.active?'Waypoint · '+Math.hypot(player.x-p.x,player.y-p.y,player.z-p.z).toFixed(1)+' m away':'Waypoint · '+p.dimension);
    }
    if (visible && this.ruler) { const [a,b]=this.marks; if(a&&b){const sizes=[Math.abs(a.x-b.x)+1,Math.abs(a.y-b.y)+1,Math.abs(a.z-b.z)+1];lines.push('RULER · '+Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z).toFixed(2)+' m · '+sizes.join(' × ')+' · '+sizes.reduce((v,n)=>v*n,1).toLocaleString()+' blocks');}else lines.push('RULER · '+(a?'A marked. Aim at B → Chat.':'Aim at a block → Chat → Mark A.')); }
    const showCoordinates=visible&&this.coordinates;$('coordinate-hud').hidden=!showCoordinates;$('coordinate-hud').textContent=showCoordinates?'XYZ  '+Survey.coordinates():'';document.body.classList.toggle('coordinates-enabled',showCoordinates);
    $('builtin-tool-hud').textContent=lines.join('\n');$('builtin-tool-hud').classList.toggle('hidden',!lines.length);
    if(this.outline)this.outline.visible=visible&&this.ruler;
  }
};

const Chat = {
  opened:false,messages:[],history:[],historyIndex:0,resume:false,
  init() {
    $('pause-chat').onclick=$('chat-open').onclick=$('touch-chat').onclick=()=>this.open();$('chat-close').onclick=()=>this.close();
    $('chat-form').onsubmit=e=>{e.preventDefault();this.submit();};
    for(const b of $('chat-quick').querySelectorAll('[data-chat-command]'))b.onclick=()=>this.run(b.dataset.chatCommand);
    window.addEventListener('keydown',e=>{
      if(this.opened){
        if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();this.close();return;}
        if(e.key==='Enter'&&!e.isComposing&&e.target===$('chat-input')){e.preventDefault();this.submit();}
        if(['ArrowUp','ArrowDown'].includes(e.key)&&e.target===$('chat-input')&&this.history.length){e.preventDefault();this.historyIndex=clamp(this.historyIndex+(e.key==='ArrowUp'?-1:1),0,this.history.length);$('chat-input').value=this.history[this.historyIndex]||'';}
        if(e.key==='Tab'){const controls=[...$('chat-panel').querySelectorAll('button:not(:disabled),input,[tabindex="0"]')].filter(x=>x.getClientRects().length);const first=controls[0],last=controls[controls.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
        e.stopImmediatePropagation();return;
      }
      if(e.ctrlKey||e.metaKey||e.altKey||BrowserShell.editable(e.target)||e.target?.tagName==='SELECT'||!Game.running||!Game.ready||Game.paused||player.dead||Screens.isOpen()||ModUI.isOpen()||ControlLayout.editing)return;
      if(['KeyT','Enter','Slash'].includes(e.code)){e.preventDefault();e.stopImmediatePropagation();this.open(e.code==='Slash'?'/':'');}
    },true);
    Events.on('worldReset',()=>{this.close(false);this.messages=[];this.render();});
    this.add('system','Local single-player chat. T / Enter opens chat; / opens commands. Try /help.');
  },
  sync() { $('chat-open').classList.toggle('hidden',TouchControls.enabled||!Game.running||!Game.ready||Game.paused||player.dead||Screens.isOpen()); },
  open(prefill='') {
    if(!Game.running||!Game.ready||player.dead||ModUI.isOpen()||ControlLayout.editing||Screens.isOpen())return;
    this.previousFocus=document.activeElement;this.resume=!Game.paused;$('chat-close').textContent=this.resume?'Back to game':'Back to menu';this.opened=true;Game.paused=true;Game.lastRender=0;
    if(Input.locked)Screens.suppressUnlock=true;Input.unlock();$('chat').classList.remove('hidden');$('chat-input').value=prefill;this.historyIndex=this.history.length;
    this.render();TouchControls.sync();Viewport.fitPanels();$('chat-input').focus({preventScroll:true});
  },
  close(resume=true) {
    if(!this.opened)return;this.opened=false;$('chat').classList.add('hidden');$('chat-input').blur();Input.reset();
    if(resume&&this.resume&&Game.running&&Game.ready&&!player.dead){Game.paused=false;Game.last=performance.now();Input.lock();}
    if(resume&&!this.resume)this.previousFocus?.focus?.({preventScroll:true});
    this.resume=false;TouchControls.sync();this.sync();
  },
  add(kind,text) { this.messages.push({kind,text:String(text).slice(0,1600)});if(this.messages.length>120)this.messages.shift();this.render(); },
  render() {const log=$('chat-log');if(!log)return;log.replaceChildren();for(const m of this.messages){const line=document.createElement('div');line.className='chat-message '+m.kind;line.textContent=(m.kind==='player'?'You › ':'')+m.text;log.append(line);}log.scrollTop=log.scrollHeight;},
  submit(){const input=$('chat-input'),text=input.value.trim().slice(0,256);if(!text)return;input.value='';this.run(text);input.focus();},
  run(text) {
    text=String(text).trim().slice(0,256);if(!text)return;
    if(!Game.running||!Game.ready||player.dead){this.add('error','Start a playable world first.');return;}
    this.history.push(text);if(this.history.length>50)this.history.shift();this.historyIndex=this.history.length;
    if(text[0]!=='/'){this.add('player',text);Events.emit('chat',{text,local:true});return;}
    this.add('command',text);
    try{this.add('system',this.command(text));Game.lastRender=0;Sky.update(0,Game.camera,Game.scene);BuiltinPacks.update(1);}
    catch(e){this.add('error',e.message||String(e));}
  },
  command(text) {
    const [raw,...args]=text.slice(1).toLowerCase().split(/\s+/),cmd=({day:'day',night:'night',rain:'rain',clear:'clear'})[raw]||raw;
    if(cmd==='help')return '/time set day|night|noon|sunrise|0–23999 · /weather rain|thunder|clear · /seed · /coords · /tp x y z (or ~ offsets) · /structures · /locate <name> · /tp structure <name> · /gamemode creative|survival · /waypoint set|clear · /ruler a|b|clear · /shader default|retro|nostalgic|graphite · /oceanvoid [locate|generate|info|reset] · /hiddenhighlands · /antarctic [weather|ice] · /oceanvisual · /environment info. Chat is local only; no server or AI bot.';
    if(cmd==='oceanvoid')return DeepOcean.command(args);
    if(cmd==='hiddenhighlands'){if(args.length)throw Error('Use /hiddenhighlands.');return PolarEnvironment.hiddenHighlands();}
    if(cmd==='antarctic')return PolarEnvironment.command(args);
    if(cmd==='oceanvisual'){if(args.length)throw Error('Use /oceanvisual.');return PolarEnvironment.oceanVisual();}
    if(cmd==='environment'){if(args.length!==1||args[0]!=='info')throw Error('Use /environment info.');return PolarEnvironment.info();}
    if(cmd==='town'){
      if(args.length)throw Error('Use /town for current settlement status.');const t=LifeTowns.nearby;return LifeTowns.title()+' · global reputation '+LifeTowns.reputation+(t?' · '+t.site.name+' · local '+t.local+' · supplies '+t.supplies+(t.event?' · '+WorldEventDirector.labels[t.event.type]+' / '+t.event.phase:''):' · No Life Town nearby.');
    }
    if(cmd==='coords'||cmd==='coordinates'){if(args.length)throw Error('Use /coords.');return 'Coordinates: '+Survey.coordinates()+' · '+VoxelRuntime.dimensions.active;}
    if(cmd==='structures'){if(args.length)throw Error('Use /structures.');return 'Structures: '+Survey.structureNames().join(', ')+'. /locate <name> finds one; /tp structure <name> travels there.';}
    if(cmd==='tp'||cmd==='teleport'){
      if(args[0]==='structure'&&args.length===2)return Survey.teleport(args[1],true);
      if(args.length===1&&Survey.structureNames().includes(args[0]))return Survey.teleport(args[0],true);
      return Survey.teleport(Survey.parse(args));
    }
    if(cmd==='locate'){
      if(args.length!==1)throw Error('Use /locate <structure name>; /structures lists names.');
      if(['life_town','bandit_outpost'].includes(args[0])){const site=LifeSites.locate(args[0]);return site?site.name+': '+site.x+' / '+site.y+' / '+site.z+'. /tp structure '+args[0]:'No suitable settlement in this bounded search.';}
      if(!['dungeon','mineshaft'].includes(args[0]))return Survey.locate(args[0]);
      const site=DungeonWorld.locate(args[0]);if(!site)return 'No dry '+args[0]+' entrance found within the bounded search.';return site.theme+' '+site.kind+' entrance: '+site.entrance.x+' / '+site.entrance.y+' / '+site.entrance.z+'. Follow the stairs down. Existing saved chunks may predate this layout. Use /tp structure '+args[0]+' to travel.';
    }
    if(cmd==='seed'){if(args.length)throw Error('Use /seed.');return 'Seed: '+Game.seed;}
    if(cmd==='time'||cmd==='day'||cmd==='night'){
      let value=cmd==='time'?(args[0]==='set'?args[1]:args[0]):cmd;
      if(cmd==='time'&&(args[0]==='set'?args.length!==2:args.length!==1)||cmd!=='time'&&args.length)throw Error('Use /time set day|night|noon|sunrise|0–23999.');
      const times={day:6000,noon:6000,night:18000,sunrise:0};
      const n=Object.hasOwn(times,value)?times[value]:/^\d{1,5}$/.test(value||'')?Number(value):NaN;
      if(!Number.isInteger(n)||n<0||n>=DAY_LENGTH)throw Error('Time must be day, night, noon, sunrise or an integer from 0 to 23999.');Sky.time=n;return 'Time set to '+value+'.';
    }
    if(cmd==='weather'||cmd==='rain'||cmd==='clear'){
      const value=cmd==='weather'?args[0]:cmd;if((cmd==='weather'?args.length!==1:args.length!==0)||!['rain','thunder','clear'].includes(value))throw Error('Use /weather rain, /weather thunder or /weather clear.');
      if(VoxelRuntime.dimensions.active!=='engine:overworld')throw Error('This dimension has no native weather.');
      WorldAtmosphere.setWeather(value);Weather.timer=6000;return WorldAtmosphere.thunder?'Thunderstorm front approaching. Lightning and delayed thunder follow the cloud front.':Weather.raining?'Storm front approaching. Clouds gather before rain begins.':'Weather clearing. Rain fades before the clouds disperse.';
    }
    if(cmd==='gamemode'){if(args.length!==1||!['creative','survival'].includes(args[0]))throw Error('Use /gamemode creative or /gamemode survival.');Game.mode=args[0];if(Game.mode==='survival')player.flying=false;HUD.refreshHotbar();return 'Game mode: '+Game.mode;}
    if(cmd==='shader'){if(args.length!==1)throw Error('Use /shader default|retro|nostalgic|graphite.');BuiltinPacks.selectShader(args[0]);return 'Shader style: '+BuiltinPacks.shaders[BuiltinPacks.style].name;}
    if(cmd==='ruler'){if(args.length!==1)throw Error('Use /ruler a|b|clear.');return BuiltinPacks.mark(args[0]);}
    if(cmd==='waypoint'){if(args.length!==1)throw Error('Use /waypoint set or /waypoint clear.');return BuiltinPacks.waypoint(args[0]);}
    throw Error('Unknown command. Type /help.');
  }
};
