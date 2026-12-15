const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright-core');
const mod=require('@sparticuz/chromium'),binary=mod.default||mod;
const JSZip=require('jszip');
const manifest=(id,extra={})=>({format:'voxelcraft-mod',formatVersion:1,id,name:'Test '+id,version:'1.0.0',engine:'^1.0.0',main:'main.js',permissions:['systems'],dependencies:{},optionalDependencies:{},...extra});
async function pack(id,source,extra={},files={}){const z=new JSZip();z.file('mod.json',JSON.stringify(manifest(id,extra)));z.file('main.js',source);for(const [name,value]of Object.entries(files))z.file(name,value);return z.generateAsync({type:'nodebuffer',compression:'DEFLATE'});}
const upload=(page,buffer,name='test.zip')=>page.locator('#mods-file').setInputFiles({name,mimeType:'application/zip',buffer});
async function waitIdle(page){await page.waitForFunction(()=>ModPackages.ready&&!ModUI.busy);}
async function approve(page,remember=false){await page.locator('#mods-confirm-trust').check();if(remember)await page.locator('#mods-remember').check();await page.locator('#mods-approve').click();await waitIdle(page);}

test('ZIP mod packages: real UI, code loading, storage, dependency and archive safety',{timeout:240000},async t=>{
  const html=readFileSync(join(__dirname,'../index.html'),'utf8');
  const server=createServer((req,res)=>{if(req.url==='/resourcepack.zip'){res.writeHead(404);res.end();return;}res.setHeader('Content-Type','text/html');res.end(html);});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||await binary.executablePath(),args:binary.args.filter(arg=>arg!=='--disable-web-security'),headless:true});t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:1000,height:760},hasTouch:true,acceptDownloads:true});
  const route=c=>c.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));await route(context);
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));const url=`http://127.0.0.1:${server.address().port}`;
  await page.goto(url);await page.waitForFunction(()=>VoxelRuntime.systems['engine:modPackages']&&ModPackages.ready);await page.evaluate(()=>ModPackages.ready);
  t.after(async()=>{if(!page.isClosed())await page.evaluate(()=>EngineWorkers.shutdown()).catch(()=>{});});

  await t.test('trusted runtime inspector compatibility, inert ZIP import, accessible review and multi-file execution',async()=>{
    await page.evaluate(()=>ModUI.open('runtime'));await page.waitForSelector('#mods:not(.hidden)');
    const bytes=await pack('imported',"window.zipTopLevel=(window.zipTopLevel||0)+1;const value=require('./lib/value');const data=require('./data.json');exports.activate=ctx=>{window.zipContext=ctx;ctx.systems.register('imported:answer',{value:value(data.n),asset:ctx.package.text('hello.txt')});};",{}, {'lib/value.js':'module.exports=n=>n*2;','data.json':'{"n":21}','hello.txt':'Packaged assets work','README.md':'Player guide: aim and tap Use. <img src=x onerror=window.guideExecuted=true>'});
    await upload(page,bytes);await waitIdle(page);
    assert.equal(await page.evaluate(()=>window.zipTopLevel||0),0);
    const card=page.locator('[data-mod-id="imported"]');assert.equal(await card.locator('h3').innerText(),'Test imported');
    await card.getByRole('button',{name:'Read guide',exact:true}).click();await waitIdle(page);assert.match(await page.locator('#mods-help-body').innerText(),/aim and tap Use/);assert.equal(await page.locator('#mods-help-body img').count(),0);assert.equal(await page.evaluate(()=>!!window.guideExecuted||(window.zipTopLevel||0)>0),false);await page.locator('#mods-help-close').click();
    await card.getByRole('button',{name:'Review & enable'}).click();await waitIdle(page);
    assert.equal(await page.locator('#mods-approve').isDisabled(),true);assert.equal(await page.evaluate(()=>window.zipTopLevel||0),0);
    await approve(page);
    const result=await page.evaluate(()=>({runs:zipTopLevel,value:VoxelRuntime.systems['imported:answer'],hasPackage:!!zipContext.package,active:VoxelRuntime.mods.records.has('imported'),stored:ModPackages.store.records.get('imported').persistent}));
    assert.deepEqual(result,{runs:1,value:{value:42,asset:'Packaged assets work'},hasPackage:true,active:true,stored:true});
    await page.locator('#mods-close').click();assert.equal(await page.locator('#mods').isVisible(),false);
    await page.evaluate(()=>{Settings.value.distance=2;Game.start('mod-package-test');Game.ready=true;$('loading').classList.add('hidden');Game.pause();});
    await page.evaluate(()=>ModUI.open('runtime'));assert.equal(await page.evaluate(()=>Game.paused&&!Input.active()),true);
    await page.keyboard.press('KeyG');assert.equal(await page.evaluate(()=>Game.mode),'survival');
    await page.keyboard.press('Escape');assert.equal(await page.locator('#mods').isVisible(),false);assert.equal(await page.evaluate(()=>Game.paused),true);
    await page.evaluate(()=>ModUI.open('runtime'));
  });

  await t.test('asset bytes/URLs and CommonJS cycles/aliases are real; unload releases ownership',async()=>{
    const bytes=await pack('assets',"const a=require('cycle');const b=require('./b');const fs=require('@voxelcraft/package');exports.activate=async ctx=>{window.assetCtx=ctx;window.assetURL=fs.url('shader.glsl');const wasm=await WebAssembly.instantiate(fs.bytes('math.wasm'));const bundle=await import(fs.url('bundle.mjs'));ctx.systems.register('assets:info',{cycle:a.name+b.sees,wasm:wasm.instance.exports.add(20,22),bundle:bundle.value,source:fs.text('shader.glsl'),list:fs.list()});ctx.defer(()=>{window.assetCleaned=true;});};",{permissions:['systems'],imports:{cycle:'a.js'}},{'a.js':"exports.name='A';exports.other=require('./b');",'b.js':"exports.sees=require('./a').name;",'shader.glsl':'vec4 shade(vec2 uv, vec4 c) { return c; }','bundle.mjs':'export const value=18;','math.wasm':Buffer.from([0,97,115,109,1,0,0,0,1,7,1,96,2,127,127,1,127,3,2,1,0,7,7,1,3,97,100,100,0,0,10,9,1,7,0,32,0,32,1,106,11])});
    await upload(page,bytes);await waitIdle(page);await page.locator('[data-mod-id="assets"]').getByRole('button',{name:'Review & enable'}).click();await waitIdle(page);await approve(page);
    const value=await page.evaluate(async()=>({wasm:VoxelRuntime.systems['assets:info'].wasm,bundle:VoxelRuntime.systems['assets:info'].bundle,cycle:VoxelRuntime.systems['assets:info'].cycle,text:await (await fetch(assetURL)).text()}));assert.equal(value.cycle,'AA');assert.equal(value.wasm,42);assert.equal(value.bundle,18);assert.ok(value.text.includes('vec4 shade'));
    await page.locator('[data-mod-id="assets"]').getByRole('button',{name:'Disable',exact:true}).click();await waitIdle(page);await page.locator('#mods-approve').click();await waitIdle(page);
    const cleaned=await page.evaluate(async()=>({cleanup:assetCleaned,removed:!VoxelRuntime.systems['assets:info'],revoked:await fetch(assetURL).then(()=>false,()=>true),apiReleased:(()=>{try{assetCtx.package.text('shader.glsl');return false;}catch(e){return true;}})()}));assert.deepEqual(cleaned,{cleanup:true,removed:true,revoked:true,apiReleased:true});
  });

  await t.test('dependency order/permissions review, missing/cyclic/incompatible dependencies and rollback',async()=>{
    await upload(page,await pack('consumer',"exports.activate=ctx=>{ctx.systems.register('consumer:state',{ok:ctx.systems.get('provider:value').ok});};",{dependencies:{provider:'^1.0.0'}}));await waitIdle(page);
    await page.locator('[data-mod-id="consumer"]').getByRole('button',{name:'Review & enable'}).click();await waitIdle(page);assert.match(await page.locator('#mods-status').innerText(),/provider/);
    await upload(page,await pack('provider',"exports.activate=ctx=>{ctx.systems.register('provider:value',{ok:true});};"));await waitIdle(page);
    await page.locator('[data-mod-id="consumer"]').getByRole('button',{name:'Review & enable'}).click();await waitIdle(page);assert.equal(await page.locator('.mod-review-item').count(),2);await approve(page);
    assert.equal(await page.evaluate(()=>VoxelRuntime.systems['consumer:state'].ok),true);
    await page.locator('[data-mod-id="provider"]').getByRole('button',{name:'Disable',exact:true}).click();await waitIdle(page);assert.equal(await page.locator('.mod-review-item').count(),2);await page.locator('#mods-approve').click();await waitIdle(page);
    assert.equal(await page.evaluate(()=>VoxelRuntime.mods.records.has('consumer')||VoxelRuntime.mods.records.has('provider')),false);
    await upload(page,await pack('broken',"exports.activate=ctx=>{ctx.systems.register('broken:partial',{});throw new Error('Expected ZIP activation failure');};",{dependencies:{provider:'^1.0.0'}}));await waitIdle(page);
    await page.locator('[data-mod-id="broken"]').getByRole('button',{name:'Review & enable'}).click();await waitIdle(page);await approve(page);
    assert.equal(await page.evaluate(()=>VoxelRuntime.mods.records.has('provider')||VoxelRuntime.mods.records.has('broken')||!!VoxelRuntime.systems['broken:partial']),false);
    assert.match(await page.locator('#mods-status').innerText(),/Expected ZIP activation failure/);
    const result=await page.evaluate(async()=>{
      const install=async(id,deps)=>{const z=new JSZip();z.file('mod.json',JSON.stringify({format:'voxelcraft-mod',formatVersion:1,id,name:id,version:'1.0.0',engine:'^1.0.0',permissions:[],dependencies:deps}));z.file('main.js','exports.activate=()=>{};');await ModPackages.install(await z.generateAsync({type:'blob'}),{session:true});};
      await install('cyclea',{cycleb:'*'});await install('cycleb',{cyclea:'*'});let cycle=false,incompatible=false;try{await ModPackages.prepare('cyclea');}catch(e){cycle=/cycle/.test(e.message);}
      await install('wrongver',{provider:'^2.0.0'});try{await ModPackages.prepare('wrongver');}catch(e){incompatible=/provider/.test(e.message);}return {cycle,incompatible};
    });assert.deepEqual(result,{cycle:true,incompatible:true});
  });

  await t.test('archive checks reject traversal, duplicates, encryption, symlinks, oversized entries and corrupt data before code',async()=>{
    const valid=await pack('hostile','window.shouldNeverRun=true;exports.activate=()=>{};');
    const bad=[];
    const traversal=new JSZip();traversal.file('mod.json',JSON.stringify(manifest('hostile')));traversal.file('main.js','exports.activate=()=>{};');traversal.file('../escape.txt','bad');bad.push(await traversal.generateAsync({type:'nodebuffer'}));
    const mutate=fn=>{const b=Buffer.from(valid),end=b.length-22,central=b.readUInt32LE(end+16);fn(b,central);bad.push(b);};
    mutate((b,p)=>b.writeUInt16LE(b.readUInt16LE(p+8)|1,p+8)); // encrypted
    mutate((b,p)=>b.writeUInt32LE((0xa000<<16)>>>0,p+38)); // symlink
    mutate((b,p)=>b.writeUInt32LE(17*1024*1024,p+24));
    mutate((b,p)=>b.writeUInt32LE((b.readUInt32LE(p+16)^1)>>>0,p+16)); // CRC
    const duplicate=Buffer.from(valid);let e=duplicate.length-22,c=duplicate.readUInt32LE(e+16);const len=46+duplicate.readUInt16LE(c+28)+duplicate.readUInt16LE(c+30)+duplicate.readUInt16LE(c+32),record=duplicate.subarray(c,c+len);const doubled=Buffer.concat([duplicate.subarray(0,e),record,duplicate.subarray(e)]);e+=len;doubled.writeUInt16LE(doubled.readUInt16LE(e+8)+1,e+8);doubled.writeUInt16LE(doubled.readUInt16LE(e+10)+1,e+10);doubled.writeUInt32LE(doubled.readUInt32LE(e+12)+len,e+12);bad.push(doubled);
    for(const bytes of bad){const result=await page.evaluate(async a=>{try{await ModArchive.read(new Blob([new Uint8Array(a)]));return {rejected:false};}catch(e){return {rejected:true,message:e.message};}},[...bytes]);assert.equal(result.rejected,true,result.message);}
    const result=await page.evaluate(async()=>{
      let cancelled=false;const controller=new AbortController();controller.abort();try{await ModArchive.read(new Blob(['no zip']),undefined,controller.signal);}catch(e){cancelled=e.name==='AbortError';}
      return {cancelled,executed:!!window.shouldNeverRun};
    });assert.deepEqual(result,{cancelled:true,executed:false});
  });

  await t.test('manifest/entry errors, source-view escaping, wrapped ZIPs, wildcard and package update policy',async()=>{
    const bad=await pack('wrongformat','window.shouldNeverRun=true;', {formatVersion:9});await upload(page,bad);await waitIdle(page);assert.match(await page.locator('#mods-status').innerText(),/formatVersion/);
    const z=new JSZip();z.file('wrapper/mod.json',JSON.stringify(manifest('wrapped',{name:'<img src=x onerror="window.nameExecuted=true">',permissions:['*']})));z.file('wrapper/main.js',"exports.activate=ctx=>ctx.systems.register('wrapped:ok',{});");await upload(page,await z.generateAsync({type:'nodebuffer'}));await waitIdle(page);
    const r=await page.evaluate(()=>({nameExecuted:!!window.nameExecuted,images:document.querySelectorAll('[data-mod-id="wrapped"] img').length,permissions:ModPackages.store.records.get('wrapped').manifest.permissions.length}));assert.equal(r.nameExecuted,false);assert.equal(r.images,0);assert.ok(r.permissions>10);
    const replacement=await pack('wrapped','exports.activate=()=>{};', {version:'1.1.0'});await upload(page,replacement);await waitIdle(page);assert.match(await page.locator('#mods-status').innerText(),/already installed/);
    await page.locator('#mods-replace').check();await upload(page,replacement);await waitIdle(page);await page.locator('#mods-replace').uncheck();assert.equal(await page.evaluate(()=>ModPackages.store.records.get('wrapped').manifest.version),'1.1.0');
    await upload(page,await pack('noactivate','module.exports={notActivate:true};'));await waitIdle(page);await page.locator('[data-mod-id="noactivate"]').getByRole('button',{name:'Review & enable'}).click();await waitIdle(page);await approve(page);assert.match(await page.locator('#mods-status').innerText(),/activate/);assert.equal(await page.evaluate(()=>VoxelRuntime.mods.records.has('noactivate')),false);
  });

  await t.test('cancelling active inflation and quota failures preserve installations and preexisting providers',async()=>{
    const r=await page.evaluate(async()=>{
      const make=async(id,version='1.0.0')=>{const z=new JSZip();z.file('mod.json',JSON.stringify({format:'voxelcraft-mod',formatVersion:1,id,name:id,version,engine:'^1.0.0',permissions:['systems']}));z.file('main.js','exports.activate=ctx=>ctx.systems.register("'+id+':state",{});');z.file('asset.bin',new Uint8Array(1024*1024));return z.generateAsync({type:'blob',compression:'DEFLATE'});};
      const blob=await make('cancelled'),controller=new AbortController();let cancelled=false;
      try{await ModArchive.read(blob,()=>controller.abort(),controller.signal);}catch(e){cancelled=e.name==='AbortError';}
      const original=ModPackages.store.transaction.bind(ModPackages.store);ModPackages.store.transaction=(mode,fn)=>mode==='readwrite'?Promise.reject(new DOMException('Test quota full','QuotaExceededError')):original(mode,fn);
      let quota=false;try{await ModPackages.install(await make('wrapped','2.0.0'),{replace:true});}catch(e){quota=/quota/i.test(e.message);}ModPackages.store.transaction=original;
      const oldVersion=ModPackages.store.records.get('wrapped').manifest.version;
      const stalePlan=await ModPackages.prepare('provider');await ModPackages.store.put({...ModPackages.store.records.get('provider')});let stalePlanRejected=false;try{await ModPackages.enable(stalePlan,{trusted:true});}catch(e){stalePlanRejected=!VoxelRuntime.mods.records.has('provider');}
      const base=await ModPackages.prepare('provider');await ModPackages.enable(base,{trusted:true});
      let failed=false;try{await ModPackages.enable(await ModPackages.prepare('broken'),{trusted:true});}catch(e){failed=true;}
      const providerPreserved=VoxelRuntime.mods.records.has('provider');await ModPackages.disable('provider');
      const putMany=ModPackages.store.putMany.bind(ModPackages.store);ModPackages.store.putMany=()=>Promise.reject(new Error('Test approval quota'));
      let activationRolledBack=false;try{await ModPackages.enable(await ModPackages.prepare('provider'),{trusted:true,remember:true});}catch(e){activationRolledBack=!VoxelRuntime.mods.records.has('provider');}ModPackages.store.putMany=putMany;
      return {cancelled,quota,oldVersion,failed,providerPreserved,activationRolledBack,stalePlanRejected};
    });assert.deepEqual(r,{cancelled:true,quota:true,oldVersion:'1.1.0',failed:true,providerPreserved:true,activationRolledBack:true,stalePlanRejected:true});
  });

  await t.test('downloaded starter is self-contained, identical to source and uses actual terrain/portal/entity lifecycle',async()=>{
    const downloading=page.waitForEvent('download');await page.locator('#mods-template').click();const download=await downloading;await waitIdle(page);const source=readFileSync(await download.path()),zip=await JSZip.loadAsync(source);
    function files(dir,base=''){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(dir,e.name),base+e.name+'/'):[base+e.name]);}
    for(const name of files(join(__dirname,'../examples/starter-mod')))assert.equal(await zip.file(name).async('string'),readFileSync(join(__dirname,'../examples/starter-mod',name),'utf8'));
    assert.equal(await zip.file('FORMAT.md').async('string'),readFileSync(join(__dirname,'../docs/MOD-FORMAT.md'),'utf8'));assert.equal(await zip.file('mod.schema.json').async('string'),readFileSync(join(__dirname,'../docs/mod.schema.json'),'utf8'));
    await upload(page,source,'starter.zip');await waitIdle(page);
    assert.match(await page.locator('#mods-starter-guide').innerText(),/No obsidian frame or flint & steel/);
    await page.locator('[data-mod-id="starter"]').getByRole('button',{name:'Read guide',exact:true}).click();await waitIdle(page);
    assert.match(await page.locator('#mods-help-body').innerText(),/NOT a Minecraft Nether mod/);assert.match(await page.locator('#mods-help-body').innerText(),/RIGHT-CLICK/);await page.locator('#mods-help-close').click();
    await page.locator('[data-mod-id="starter"]').getByRole('button',{name:'Review & enable'}).click();await waitIdle(page);await approve(page);
    assert.equal(await page.evaluate(()=>VoxelRuntime.mods.records.has('starter')),true,await page.locator('#mods-status').innerText());
    assert.match(await page.locator('.realm-note').innerText(),/NOT THE NETHER/);assert.match(await page.locator('.realm-note').innerText(),/Ring .* X .* Y .* Z /);
    const r=await page.evaluate(async()=>{
      const rt=VoxelRuntime,ctx=rt.mods.records.get('starter').context;const initial=ctx.entities.list().map(o=>rt.classes.instances.get(o).id);const portal=ctx.entities.list().find(o=>rt.classes.isA(o,'starter:Portal'));rt.objects.interact({instance:portal},'use');await new Promise(r=>setTimeout(r,0));Game.paused=true;
      const dimension=rt.dimensions.active;const block=ctx.systems.get('engine:Blocks').byName.stone.id,grass=ctx.systems.get('engine:Blocks').byName.grass_block.id;
      const generated=await ctx.workers.submit('starter.terrain',{payload:{seed:'test',cx:0,cz:0,stone:block,grass}}).promise;
      return {initial,dimension,terrain:generated.blocks[69]===grass&&generated.blocks[70]===0};
    });assert.deepEqual(r,{initial:['starter:Beacon','starter:Portal'],dimension:'starter:pocket',terrain:true});
    await page.locator('[data-mod-id="starter"]').getByRole('button',{name:'Disable',exact:true}).click();await waitIdle(page);await page.locator('#mods-approve').click();await waitIdle(page);assert.match(await page.locator('#mods-status').innerText(),/Leave active/);
    await page.locator('#mods-return').click();await waitIdle(page);await page.locator('#mods-approve').click();await waitIdle(page);assert.match(await page.locator('#mods-status').innerText(),/saved edits/);
    await page.locator('#mods-discard').check();await page.locator('#mods-approve').click();await waitIdle(page);
    assert.equal(await page.evaluate(()=>VoxelRuntime.mods.records.has('starter')),false);assert.equal(await page.evaluate(()=>EngineWorkers.registry.has('starter.terrain')),false);
  });

  await t.test('persistent ZIP approvals never auto-run globally; integrity, safe mode, export and removal survive reload',async()=>{
    await page.locator('[data-mod-id="provider"]').getByRole('button',{name:'Review & enable'}).click();await waitIdle(page);await approve(page,true);
    await page.reload();await page.waitForFunction(()=>ModPackages.ready);await page.evaluate(()=>ModPackages.ready);
    const r=await page.evaluate(()=>({auto:VoxelRuntime.mods.records.has('provider'),inert:!VoxelRuntime.mods.records.has('imported'),installed:ModPackages.store.records.has('imported')}));assert.deepEqual(r,{auto:false,inert:true,installed:true});
    await page.evaluate(async()=>{const record=ModPackages.store.records.get('provider');await ModPackages.store.put({...record,hash:'0'.repeat(64)});});
    await page.reload();await page.waitForFunction(()=>ModPackages.ready);await page.evaluate(()=>ModPackages.ready);
    assert.equal(await page.evaluate(()=>VoxelRuntime.mods.records.has('provider')),false);assert.match(await page.evaluate(async()=>{try{await ModPackages.prepare('provider');return '';}catch(e){return e.message;}}),/integrity/);
    await page.goto(url+'/?mods-off');await page.waitForFunction(()=>ModPackages.ready);await page.evaluate(()=>ModPackages.ready);assert.equal(await page.evaluate(()=>VoxelRuntime.mods.records.size),0);
    await page.evaluate(()=>ModUI.open('runtime'));const downloading=page.waitForEvent('download');await page.locator('[data-mod-id="imported"]').getByRole('button',{name:'Export ZIP'}).click();const download=await downloading;const exported=await JSZip.loadAsync(readFileSync(await download.path()));assert.ok(exported.file('lib/value.js'));
    await page.locator('#mods-forget').click();await waitIdle(page);await page.locator('[data-mod-id="assets"]').getByRole('button',{name:'Remove',exact:true}).click();await waitIdle(page);await page.locator('#mods-approve').click();await waitIdle(page);assert.equal(await page.evaluate(()=>ModPackages.store.records.has('assets')),false);
    await page.goto(url);await page.waitForFunction(()=>ModPackages.ready);await page.evaluate(()=>ModPackages.ready);assert.equal(await page.evaluate(()=>VoxelRuntime.mods.records.size),0);assert.equal(await page.evaluate(()=>ModPackages.store.records.has('assets')),false);
  });

  await t.test('touch layout, focus trap and mod drop do not invoke resource-pack loader',async()=>{
    await page.setViewportSize({width:390,height:844});await page.evaluate(()=>ModUI.open('runtime'));
    const result=await page.evaluate(async()=>{
      const panel=$('mods-panel').getBoundingClientRect();window.packCalls=0;const original=ResourcePack.load;ResourcePack.load=async()=>{packCalls++;};
      const z=new JSZip();z.file('mod.json',JSON.stringify({format:'voxelcraft-mod',formatVersion:1,id:'dropped',name:'Dropped',version:'1.0.0',engine:'^1.0.0',permissions:[]}));z.file('main.js','exports.activate=()=>{};');const file=new File([await z.generateAsync({type:'blob'})],'dropped.zip',{type:'application/zip'}),transfer=new DataTransfer();transfer.items.add(file);$('mods-drop').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));
      return {fits:panel.left>=-1&&panel.right<=innerWidth+1,resourceOriginal:typeof original==='function'};
    });await waitIdle(page);assert.equal(result.fits,true);assert.equal(await page.evaluate(()=>packCalls),0);assert.equal(await page.evaluate(()=>ModPackages.store.records.has('dropped')),true);
    const last=page.locator('#mods-panel summary').last();await last.focus();await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.activeElement.id),'mods-close');await page.evaluate(()=>$('seed-input').focus());assert.equal(await page.evaluate(()=>document.activeElement.id),'mods-close');await page.screenshot({path:'.cache/mod-manager-mobile.png'});
  });

  await t.test('IndexedDB/WebCrypto denial has explicit functional session-only import',async()=>{
    const session=await browser.newContext({viewport:{width:390,height:844}});await route(session);await session.addInitScript(()=>{Object.defineProperty(window,'indexedDB',{get(){throw new Error('Storage denied for test');}});Object.defineProperty(window,'crypto',{value:{}});});
    const p=await session.newPage();await p.goto(url);await p.waitForFunction(()=>ModPackages.ready);await p.evaluate(()=>ModPackages.ready);await p.evaluate(()=>ModUI.open('runtime'));assert.match(await p.locator('#mods-storage').innerText(),/Session-only/);assert.equal(await p.locator('#mods-session').isChecked(),true);
    await upload(p,await pack('sessionmod','exports.activate=ctx=>ctx.systems.register("sessionmod:value",{ok:true});'));await waitIdle(p);await p.locator('[data-mod-id="sessionmod"]').getByRole('button',{name:'Review & enable'}).click();await waitIdle(p);assert.equal(await p.locator('#mods-remember').isDisabled(),true);await approve(p);assert.equal(await p.evaluate(()=>VoxelRuntime.systems['sessionmod:value'].ok),true);
    await p.reload();await p.waitForFunction(()=>ModPackages.ready);await p.evaluate(()=>ModPackages.ready);assert.equal(await p.evaluate(()=>ModPackages.store.records.size),0);await p.evaluate(()=>EngineWorkers.shutdown());await session.close();
  });
  assert.deepEqual(errors,[]);
});
