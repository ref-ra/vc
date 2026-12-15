const {test}=require('node:test'),assert=require('node:assert/strict');
const {createServer}=require('node:http'),{readFileSync,mkdirSync}=require('node:fs'),{join}=require('node:path');
const {chromium}=require('playwright-core'),mod=require('@sparticuz/chromium'),binary=mod.default||mod;
test('launcher has one creation entry and separate responsive setup/packs views',{timeout:120000},async t=>{
  const html=readFileSync(join(__dirname,'../index.html'),'utf8');const server=createServer((req,res)=>{if(req.url==='/resourcepack.zip'){res.writeHead(404);res.end();return;}res.setHeader('Content-Type','text/html');res.end(html);});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||await binary.executablePath(),args:binary.args,headless:true});t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:1280,height:900},hasTouch:true,acceptDownloads:true});await context.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>Avatar.root&&Worlds.ready&&ModPackages.ready);await page.evaluate(async()=>{await Worlds.ready;await ModPackages.ready;});
  const visible=async (library,create,packs)=>{assert.equal(await page.locator('#launcher-library').isVisible(),library);assert.equal(await page.locator('#world-create').isVisible(),create);assert.equal(await page.locator('#launcher-pack-view').isVisible(),packs);};
  await t.test('home shows worlds and exactly one New world control, not an inline setup form',async()=>{
    await visible(true,false,false);assert.equal(await page.getByRole('button',{name:'+ New world',exact:true}).count(),1);assert.equal(await page.locator('#btn-play').isVisible(),false);assert.equal(await page.locator('#dropzone').isVisible(),false);assert.equal(await page.locator('#btn-continue').isDisabled(),true);
    assert.equal(await page.locator('#launcher-home').getAttribute('aria-current'),'page');
    const look=await page.evaluate(()=>{const box=s=>{const r=document.querySelector(s).getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height};};return {action:getComputedStyle(document.querySelector('#worlds-new')).backgroundImage,hubRadius:getComputedStyle(document.querySelector('#start>.panel')).borderRadius,nav:getComputedStyle(document.querySelector('.launcher-nav')).flexDirection,buttonRadius:getComputedStyle(document.querySelector('#worlds-new')).borderRadius,buttonCase:getComputedStyle(document.querySelector('#worlds-new')).textTransform,hero:box('.launcher-hero'),library:box('#worlds-search')};});
    assert.match(look.action,/237, 203, 121/);assert.equal(look.hubRadius,'0px');assert.equal(look.nav,'row');assert.equal(look.buttonRadius,'1px');assert.equal(look.buttonCase,'uppercase');assert.ok(look.hero.left>look.library.left);
  });
  await t.test('New world opens setup only; type/mode hints update; cancel/back/Escape do not create worlds',async()=>{
    await page.locator('#worlds-new').click();await visible(false,true,false);await page.locator('#world-name').fill('Unfinished idea');await page.locator('#world-type').selectOption('flat');await page.locator('#mode-select').selectOption('creative');assert.equal(await page.locator('#setup-preview-title').innerText(),'Room to build');assert.match(await page.locator('#setup-mode-hint').innerText(),/Unlimited blocks/);
    mkdirSync(join(__dirname,'../.cache'),{recursive:true});await page.screenshot({path:join(__dirname,'../.cache/launcher-create.png')});
    await page.locator('#world-create-cancel').click();await visible(true,false,false);assert.equal(await page.evaluate(()=>Game.running),false);assert.equal(await page.evaluate(()=>Worlds.items.length),0);
    await page.locator('#worlds-new').click();assert.equal(await page.locator('#world-name').inputValue(),'Unfinished idea');await page.keyboard.press('Escape');await visible(true,false,false);
    await page.locator('#worlds-new').click();await page.locator('#world-create-back').click();await visible(true,false,false);
  });
  await t.test('Packs has its own screen; settings and mods still open/close without losing launcher state',async()=>{
    await page.locator('#launcher-packs').click();await visible(false,false,true);assert.equal(await page.locator('#launcher-packs').getAttribute('aria-current'),'page');assert.equal(await page.locator('#dropzone').isVisible(),false);assert.equal(await page.locator('#builtin-packs .builtin-card').count(),5);
    await page.locator('#launcher-pack-back').click();await visible(true,false,false);
    await page.locator('#btn-title-settings').click();assert.equal(await page.locator('#settings').isVisible(),true);await page.locator('#settings-close').click();await visible(true,false,false);
    await page.locator('#launcher-packs').click();await page.locator('#pack-tab-imported').click();await page.locator('#pack-import-mods').click();assert.equal(await page.locator('#mods').isVisible(),true);assert.equal(await page.locator('#dropzone').isVisible(),true);await page.locator('#mods-close').click();await visible(false,false,true);await page.locator('#launcher-pack-back').click();await visible(true,false,false);
    await page.bringToFront();const picker=page.waitForEvent('filechooser');await page.locator('#world-import-pick').press('Enter');const chooser=await picker;assert.equal(await chooser.element().getAttribute('id'),'world-import');
  });
  await t.test('desktop/phone/landscape launcher and setup fit, controls remain reachable, reduced motion holds',async()=>{
    // Metadata-only fixtures exercise populated-list layout; actual persistent world play is covered by worlds.test.cjs.
    await page.evaluate(()=>{Worlds.items=[{id:'fixture1',name:'The Overworld',type:'infinite',mode:'survival',created:0,updated:0,bytes:524288},{id:'fixture2',name:'Creative playground',type:'flat',mode:'creative',created:0,updated:0,bytes:16384}];Worlds.render();});
    const fits=async()=>{const size=page.viewportSize(),b=await page.locator('#start>.panel').boundingBox();assert.ok(b.x>=-1&&b.y>=-1&&b.x+b.width<=size.width+1&&b.y+b.height<=size.height+1,JSON.stringify({b,size}));};
    for(const size of [{width:1280,height:900},{width:390,height:844},{width:320,height:568},{width:844,height:390}]){
      await page.setViewportSize(size);await page.waitForFunction(s=>Viewport.w===s.width&&Viewport.h===s.height,size);await fits();
      if(size.width===1280||size.width===390)await page.screenshot({path:join(__dirname,`../.cache/launcher-${size.width}.png`)});
      await page.locator('#worlds-new').click();await fits();await page.locator('#btn-play').scrollIntoViewIfNeeded();assert.equal(await page.locator('#btn-play').isVisible(),true);await page.locator('#world-create-cancel').click();
    }
    await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('#start>.panel').evaluate(e=>getComputedStyle(e).animationName),'none');assert.deepEqual(errors,[]);await page.evaluate(()=>EngineWorkers.shutdown());
  });
});
