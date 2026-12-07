/* World-owned mod profiles and an inert, reusable map-template library.
   ZIP execution remains in the existing reviewed ModPackageManager. */
const WorldPacks={
  version:1,category:'builtin',draft:null,editing:null,templates:[],templateMemory:new Map(),approvals:new Map(),busy:false,pendingReview:null,
  node(tag,cls,text){return ModUI.node(tag,cls,text);},
  defaults(){return {version:1,mods:[],builtins:{style:'default',coordinates:false,explorer:false,ruler:false}};},
  profile(data){const p=data?.worldInfo?.modProfile;if(p){this.validateProfile(p);return structuredClone(p);}const p0=this.defaults();p0.mods=(data?.runtime?.mods||[]).map(m=>({id:m.id,version:m.version}));return p0;},
  validateProfile(p){
    if(!p||p.version!==1||!Array.isArray(p.mods)||p.mods.length>64||!p.builtins||!['default','retro','nostalgic','graphite','custom'].includes(p.builtins.style)||['coordinates','explorer','ruler'].some(k=>typeof p.builtins[k]!=='boolean')||p.builtins.shader!==undefined&&(typeof p.builtins.shader!=='string'||p.builtins.shader.length>65536))throw Error('Invalid world mod profile');
    const ids=new Set();for(const m of p.mods){if(!m||typeof m.id!=='string'||!/^[a-z][a-z0-9_.-]{0,63}$/.test(m.id)||m.id==='engine'||ids.has(m.id)||!/^\d+\.\d+\.\d+$/.test(m.version)||m.hash!==undefined&&m.hash!==null&&!/^[a-f0-9]{64}$/.test(m.hash))throw Error('Invalid world mod requirement');ids.add(m.id);}
  },
  capture(){
    const profile=this.defaults();profile.builtins={style:BuiltinPacks.style,coordinates:BuiltinPacks.coordinates,explorer:BuiltinPacks.explorer,ruler:BuiltinPacks.ruler,...(BuiltinPacks.style==='custom'?{shader:Graphics.gradeSource||Graphics.defaultGrade}:{})};
    profile.mods=[...VoxelRuntime.mods.records.values()].filter(m=>m.status==='active'&&!VoxelRuntime.extensions?.isSessionOnly(m.id)).map(m=>{const r=ModPackages.store.records.get(m.id);return {id:m.id,version:m.version,...(r?.hash?{hash:r.hash}:{})};});
    Game.worldInfo.modProfile=profile;return profile;
  },
  applyBuiltins(profile){const b=profile.builtins;BuiltinPacks.coordinates=b.coordinates;BuiltinPacks.explorer=b.explorer;BuiltinPacks.ruler=b.ruler;if(b.style==='custom'){Graphics.loadGrade(b.shader||Graphics.defaultGrade);BuiltinPacks.customShader();}else BuiltinPacks.selectShader(b.style,false);BuiltinPacks.persist();BuiltinPacks.render();BuiltinPacks.update(1);},
  refs(records){return records.map(r=>({id:r.id,version:r.manifest.version,...(r.hash?{hash:r.hash}:{})}));},
  ordered(refs){
    const out=[],seen=new Set(),visiting=new Set(),exact=new Map(refs.map(m=>[m.id,m]));
    const visit=(id,range='*')=>{const r=ModPackages.store.records.get(id),ref=exact.get(id);if(!r)throw Error('Missing mod '+id+'. Import its ZIP in Packs → Imported.');if(ref&&(r.manifest.version!==ref.version||ref.hash&&r.hash!==ref.hash))throw Error('This map requires the exact ZIP: '+id+' '+ref.version);if(!RuntimeUtil.satisfies(r.manifest.version,range))throw Error('Incompatible dependency '+id+' '+range);if(visiting.has(id))throw Error('Dependency cycle at '+id);if(seen.has(id))return;
      visiting.add(id);for(const [dep,required]of Object.entries(r.manifest.dependencies))visit(dep,required);for(const [dep,required]of Object.entries(r.manifest.optionalDependencies))if(exact.has(dep))visit(dep,required);visiting.delete(id);seen.add(id);out.push(r);
    };for(const m of refs)visit(m.id);return out;
  },
  async plan(refs){const records=this.ordered(refs),plan=[];try{for(const record of records){const archive=await ModArchive.read(record.blob);if(archive.manifest.id!==record.id||archive.manifest.version!==record.manifest.version||record.hash&&archive.hash!==record.hash)throw Error('Stored ZIP integrity changed: '+record.id);plan.push({record,archive});}return plan;}catch(e){for(const p of plan)p.archive.files.clear();throw e;}},
  approved(p){return this.approvals.get(p.record.id)===p.record.blob||ModPackages.approved(p.record,p.archive);},
  async trust(plan,remember){
    if(remember)await ModPackages.store.putMany(plan.map(({record,archive})=>({...record,autoStart:false,approval:record.persistent&&archive.hash?{hash:archive.hash,permissions:[...archive.manifest.permissions]}:null})));
    for(const p of plan)this.approvals.set(p.record.id,p.record.blob);
  },
  async unload(){
    if(Game.running)throw Error('Save and leave the current world before switching its mods.');
    VoxelRuntime.objects.clear();VoxelRuntime.dimensions.reset();
    for(const id of [...VoxelRuntime.mods.records.keys()].reverse())if(VoxelRuntime.mods.records.has(id))await VoxelRuntime.mods.unload(id,{cascade:true,discardState:true});
  },
  requiredOwners(data){const owners=new Set();const idOwner=id=>{if(typeof id==='string'&&id.includes(':')&&!id.startsWith('engine:'))owners.add(id.split(':')[0]);};
    const walk=d=>{const r=d?.runtime;if(!r)return;for(const o of r.objects||[])idOwner(o.classId);for(const s of r.systems||[])idOwner(s.id);for(const dim of r.dimensions||[]){if(dim.owner!=='engine')owners.add(dim.owner);idOwner(dim.classId);for(const o of dim.objects||[])idOwner(o.classId);if(dim.save)walk(dim.save);}};walk(data);return owners;
  },
  trimRequirements(data,profile){
    const selected=new Set(profile.mods.map(m=>m.id));for(const id of this.requiredOwners(data))if(!selected.has(id))throw Error('Keep '+id+': this world contains its saved entities, systems or dimensions. Remove that content using the mod first; export a backup.');
    if(data.runtime)data.runtime.mods=data.runtime.mods.filter(m=>selected.has(m.id));
  },
  async launch(data=null,options={}){
    if(this.busy)return false;this.busy=true;let plan=[];
    try{
      await ModPackages.ready;const profile=data?this.profile(data):structuredClone(this.draft||this.defaults());this.validateProfile(profile);if(data)this.trimRequirements(data,profile);
      if(new URLSearchParams(location.search).has('mods-off')&&profile.mods.length)throw Error('Safe mode blocks world mods. Reload without ?mods-off to review and play this map.');
      plan=await this.plan(profile.mods);
      if(plan.some(p=>!this.approved(p))){
        this.draft=profile;this.pendingReview=profile.mods;ModUI.open('select');await ModUI.review(profile.mods[0].id);this.message('Review required world mods. Approval only selects code; press Play again afterwards.');return false;
      }
      if(Game.running){if(!options.reload&&!await Save.save(true))throw Error('Current world could not be saved. Export a backup before switching.');Game.stop();}
      await this.unload();
      // Dependencies are included explicitly in the saved world profile.
      profile.mods=this.refs(plan.map(p=>p.record));
      for(const p of plan){await ModPackages.enable([{record:ModPackages.store.records.get(p.record.id),archive:p.archive}],{trusted:true,remember:!!p.record.approval});p.active=true;}
      if(data){data.worldInfo={...data.worldInfo,modProfile:profile};Save.validate(data);if(!Save.apply(data))throw Error('World restore was rejected. Its disk save is unchanged.');}
      else{Game.mode=options.mode||'survival';Game.start(options.seed,null,{...options,modProfile:profile});}
      this.applyBuiltins(profile);return true;
    }catch(e){this.message(e.message,true);Worlds.status(e.message,true);if(!Game.running)try{await this.unload();}catch(cleanup){VoxelRuntime.report('engine','world-mod-cleanup',cleanup);}return false;}
    finally{for(const p of plan)if(!p.active)p.archive.files.clear();this.busy=false;this.render();}
  },
  message(text,error=false){$('world-mod-status').textContent=text;$('world-mod-status').dataset.error=String(error);$('pack-library-status').textContent=text;},
  newWorld(){this.editing=null;this.draft=this.defaults();this.renderEditor();Worlds.view('create');},
  async edit(id){try{await Worlds.ready;if(Game.running){if(!await Save.save(true))throw Error('Save failed. Export before editing mods.');Game.stop();}const raw=await Worlds.raw(id);if(!raw)throw Error('World data is missing');const data=await WorkerIntegration.storage('storage.decode',{raw});const meta=Worlds.items.find(w=>w.id===id);data.worldInfo={...data.worldInfo,...meta};this.editing={id,data};this.draft=this.profile(data);this.renderEditor();Worlds.view('create');}catch(e){this.message(e.message,true);Worlds.status(e.message,true);}},
  renderEditor(){
    const p=this.draft||this.defaults(),edit=!!this.editing;$('world-create-title').textContent=edit?'Your world. Your mods.':'A fresh adventure.';$('world-mod-save').hidden=!edit;$('btn-play').hidden=edit;
    for(const el of document.querySelectorAll('#world-create .create-grid input,#world-create .create-grid select,#world-create .world-rules input'))el.disabled=edit;
    $('world-mod-style').value=p.builtins.style;for(const k of ['coordinates','explorer','ruler'])$('world-mod-'+k).checked=p.builtins[k];
    const list=$('world-mod-list');list.replaceChildren();
    if(!p.mods.length)list.append(this.node('p','pack-notes','No imported mods selected. This world uses native gameplay.'));
    for(const m of p.mods){const row=this.node('div','world-mod-row'),r=ModPackages.store.records.get(m.id);row.append(this.node('span','',(r?.manifest.name||m.id)+' · '+m.version+(r?'':' · Missing ZIP')));const b=this.node('button','btn small','Remove from world');b.onclick=()=>{const remove=new Set([m.id]);let changed=true;while(changed){changed=false;for(const ref of p.mods){const deps=ModPackages.store.records.get(ref.id)?.manifest.dependencies||{};if(!remove.has(ref.id)&&Object.keys(deps).some(id=>remove.has(id))){remove.add(ref.id);changed=true;}}}p.mods=p.mods.filter(m=>!remove.has(m.id));this.renderEditor();};row.append(b);list.append(row);}
    $('world-mod-target').textContent=edit?'Changes apply only to '+(this.editing.data.worldInfo.name||'this world')+'. Saved mod content is protected.':'Choose imported mods for this world only. Code runs when you launch, after review.';Viewport.fitPanels();
  },
  async saveEdit(){if(!this.editing||this.busy)return;this.busy=true;try{const data=structuredClone(this.editing.data),profile=structuredClone(this.draft);this.validateProfile(profile);this.trimRequirements(data,profile);data.worldInfo.modProfile=profile;Save.validate(data,true);await Worlds.put(data.worldInfo,JSON.stringify(data),data.mode);this.editing=null;this.message('World mod selection saved. Review any new code before Play.');Worlds.view('library');await Worlds.refresh();}catch(e){this.message(e.message,true);}finally{this.busy=false;this.render();}},
  async add(id){this.pendingReview=null;ModUI.open('select');await ModUI.review(id);},
  async selected(plan,remember){await this.trust(plan,remember);const refs=this.refs(plan.map(p=>p.record));this.draft||=this.defaults();const all=new Map(this.draft.mods.map(r=>[r.id,r]));for(const r of refs)all.set(r.id,r);this.draft.mods=[...all.values()];this.pendingReview=null;this.renderEditor();},
  openPacks(category='builtin'){if(Game.running)Game.pause();$('start').classList.remove('hidden');Worlds.view('packs');this.tab(category);},
  tab(category){this.category=category;for(const key of ['builtin','imported','templates']){$('pack-tab-'+key).setAttribute('aria-selected',String(key===category));$('pack-shelf-'+key).hidden=key!==category;}this.render();Viewport.fitPanels();},
  openLibrary(){ModUI.open('library');},
  render(){
    const root=$('imported-pack-cards');if(!root)return;root.replaceChildren();
    const card=(name,description)=>{const a=this.node('article','builtin-card');a.append(this.node('h3','',name),this.node('p','',description));return a;},button=(a,text,fn)=>{const b=this.node('button','btn small',text);b.disabled=this.busy;b.onclick=fn;a.append(b);};
    for(const r of ModPackages.store.records.values()){const a=card(r.manifest.name,r.manifest.version+' · '+(r.persistent?'On device':'Session only')+' · Executable mod');a.dataset.packId=r.id;button(a,'Read / manage',()=>{this.openLibrary();});button(a,'Choose for a world',()=>{this.newWorld();void this.add(r.id);});button(a,'Delete',()=>{this.openLibrary();void ModUI.review(r.id,'remove');});root.append(a);}
    if(!root.children.length)root.append(this.node('p','pack-notes','Your imported shelf is empty. Import mod ZIPs to build your library. Nothing runs on import.'));
    const templates=$('template-cards');templates.replaceChildren();for(const t of this.templates){const a=card(t.name,(t.requirements.length?t.requirements.map(m=>m.id+' '+m.version).join(' · '):'Native map')+' · Reusable template');a.dataset.templateId=t.id;button(a,'Create',()=>this.createTemplate(t.id));button(a,'Export',()=>this.exportTemplate(t.id));button(a,'Delete',()=>this.deleteTemplate(t.id));templates.append(a);}if(!templates.children.length)templates.append(this.node('p','pack-notes','Import a world JSON or map ZIP. Create makes an independent world copy; the template stays here.'));
  },
  async templatePut(t){if(Worlds.db)await Worlds.request('templates','put',t);else this.templateMemory.set(t.id,t);this.templates=this.templates.filter(x=>x.id!==t.id);this.templates.push({id:t.id,name:t.name,requirements:t.requirements,created:t.created});this.render();},
  async templateGet(id){return Worlds.db?Worlds.request('templates','get',id):this.templateMemory.get(id);},
  async refreshTemplates(){const list=Worlds.db?await Worlds.request('templates','getAll'):[...this.templateMemory.values()];this.templates=list.map(({id,name,requirements,created})=>({id,name,requirements,created}));this.render();},
  async importFile(file){
    if(this.busy)return false;this.busy=true;try{
      await Worlds.ready;await ModPackages.ready;if(file.size>64*1024*1024)throw Error('Map import exceeds 64 MiB');let data,packages=[];
      if(/\.zip$/i.test(file.name)){
        const bytes=new Uint8Array(await file.arrayBuffer()),directory=MapBundle.directory(bytes),zip=await JSZip.loadAsync(bytes);
        const read=entry=>ModArchive.inflate.call({...ModArchive,limits:{...ModArchive.limits,...MapBundle.limits}},zip.file(entry.name),entry);
        data=JSON.parse(ModArchive.utf8.decode(await read(directory.entries.get('world.json'))));
        for(const entry of directory.entries.values())if(!entry.dir&&entry.name!=='world.json'){const blob=new Blob([await read(entry)]),archive=await ModArchive.read(blob);packages.push({id:archive.manifest.id,version:archive.manifest.version,hash:archive.hash,blob});archive.files.clear();}
      }else data=await WorkerIntegration.storage('storage.decode',{raw:await file.text()});
      Save.validate(data,true);const profile=this.profile(data);this.validateProfile(profile);
      for(const p of packages){const ref=profile.mods.find(m=>m.id===p.id);if(!ref||ref.version!==p.version||ref.hash&&ref.hash!==p.hash)throw Error('Bundled ZIP does not match map requirement: '+p.id);}
      if(new Set(packages.map(p=>p.id)).size!==packages.length)throw Error('Duplicate bundled mod ID');
      if(this.templates.length>=64)throw Error('64-template library limit reached. Delete a template first.');
      // Keep embedded ZIPs with this template, never replace installed packages.
      const t={id:Worlds.id(),name:data.worldInfo?.name||file.name.replace(/\.(json|zip)$/i,''),created:Date.now(),requirements:profile.mods,data,packages};
      await this.templatePut(t);this.openPacks('templates');this.message('Template imported. Choose Create to make a separate world copy. Mod code has not run.'+(!Worlds.db?' Session only: export before closing.':''));return true;
    }catch(e){this.message('Template import failed: '+e.message,true);Worlds.status('Template import failed: '+e.message,true);HUD.message('Template import failed: '+e.message);return false;}finally{this.busy=false;this.render();}
  },
  async createTemplate(id){if(this.busy)return false;this.busy=true;try{
    const t=await this.templateGet(id);if(!t)throw Error('Template is missing');const data=structuredClone(t.data),profile=this.profile(data);
    // Install absent bundled code inertly; never overwrite a different installed ZIP.
    for(const p of t.packages){if(!ModPackages.store.records.has(p.id))await ModPackages.install(new File([p.blob],p.id+'.zip'),{session:!ModPackages.store.db});}
    data.worldInfo={...(data.worldInfo||{type:'infinite',seed:String(data.seed)}),id:Worlds.id(),name:t.name+' · Copy',created:Date.now(),modProfile:profile};data.worldInfo.name=data.worldInfo.name.slice(0,80);delete data.worldInfo.updated;
    Save.validate(data,true);await Worlds.put(data.worldInfo,JSON.stringify(data),data.mode);await Worlds.refresh();this.message('Created '+data.worldInfo.name+'. The template is unchanged. Review required mods before Play.'+(!Worlds.db?' Session only: export before closing.':''));Worlds.view('library');return data.worldInfo.id;
  }catch(e){this.message(e.message,true);return false;}finally{this.busy=false;this.render();}},
  async deleteTemplate(id){if(this.busy)return;const t=this.templates.find(t=>t.id===id);if(!t)return;if(!confirm('Delete template “'+t.name+'”? Created worlds are kept.'))return;try{if(Worlds.db)await Worlds.request('templates','delete',id);else this.templateMemory.delete(id);await this.refreshTemplates();this.message('Template deleted. Created worlds were not changed.');}catch(e){this.message(e.message,true);}},
  async bundle(data,embedded=[]){
    const zip=new JSZip(),profile=this.profile(data);data=structuredClone(data);data.worldInfo||={id:Worlds.id(),name:'Exported world',type:'infinite',seed:String(data.seed),created:Date.now()};data.worldInfo.modProfile=profile;const missing=[];
    for(const ref of profile.mods){const stored=ModPackages.store.records.get(ref.id),entry=embedded.find(p=>p.id===ref.id&&p.version===ref.version&&(!ref.hash||p.hash===ref.hash));const p=entry||(stored&&stored.manifest.version===ref.version&&(!ref.hash||ref.hash===stored.hash)?stored:null);if(p)zip.file('mods/'+ref.id+'.zip',p.blob);else missing.push(ref.id+' '+ref.version);}
    zip.file('world.json',JSON.stringify(data));const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE'});if(blob.size>64*1024*1024)throw Error('Export exceeds the 64 MiB map ZIP budget');MapBundle.directory(new Uint8Array(await blob.arrayBuffer()));return {blob,missing};
  },
  async exportData(data,embedded=[]){try{const {blob,missing}=await this.bundle(data,embedded);ModUI.download(blob,'voxelcraft-map.zip');this.message(missing.length?'Map exported; matching ZIPs unavailable: '+missing.join(', '):'Map ZIP exported with available matching mods. Import as a reusable template.');return true;}catch(e){this.message('Export failed: '+e.message,true);HUD.message('Export failed: '+e.message);return false;}},
  async exportTemplate(id){const t=await this.templateGet(id);if(t)return this.exportData(t.data,t.packages);},
  init(){
    VoxelRuntime.registerSystem('engine:WorldPacks',this,{metadata:{version:1,native:true}});this.draft=this.defaults();
    $('worlds-new').onclick=()=>this.newWorld();$('launcher-packs').onclick=()=>this.openPacks();
    $('launcher-pack-back').onclick=()=>{if(Game.running){$('start').classList.add('hidden');Game.pause();}else Worlds.view('library');};
    $('world-mod-add').onclick=()=>{ModUI.open('select');};$('world-mod-library').onclick=()=>this.openLibrary();$('world-mod-save').onclick=()=>this.saveEdit();
    $('world-mod-style').onchange=e=>{this.draft.builtins.style=e.target.value;if(e.target.value==='custom')this.draft.builtins.shader=Graphics.gradeSource||Graphics.defaultGrade;};for(const k of ['coordinates','explorer','ruler'])$('world-mod-'+k).onchange=e=>{this.draft.builtins[k]=e.target.checked;};
    $('btn-mods').onclick=()=>this.edit(Game.worldInfo.id);$('pause-textures').onclick=()=>{this.openPacks('imported');};
    for(const k of ['builtin','imported','templates'])$('pack-tab-'+k).onclick=()=>this.tab(k);
    $('pack-import-mods').onclick=()=>this.openLibrary();$('template-import-pick').onclick=()=>$('world-import').click();
    ModPackages.listeners.add(()=>{this.render();if(Worlds.currentView==='create')this.renderEditor();});
    Worlds.ready.then(()=>this.refreshTemplates()).catch(e=>this.message(e.message,true));this.renderEditor();this.render();
  }
};
// Reuse the hardened native ZIP directory/CRC validator with map-specific caps,
// not an unchecked JSZip inflate or a second executable loader.
const MapBundle={
  limits:{compressed:64*1024*1024,expanded:128*1024*1024,file:64*1024*1024,files:130},
  directory(bytes){return ModArchive.directory.call({...ModArchive,limits:{...ModArchive.limits,...this.limits},mapBundle:true},bytes);}
};
