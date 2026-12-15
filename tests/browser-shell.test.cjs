// Browser-shell defaults must not steal gameplay gestures or break forms/menus.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createServer}=require('node:http'),{readFileSync}=require('node:fs'),{join}=require('node:path');
const {chromium}=require('playwright-core'),mod=require('@sparticuz/chromium'),binary=mod.default||mod;
test('game shell suppresses browser gestures while preserving forms and scrolling',{timeout:120000},async t=>{
  const html=readFileSync(join(__dirname,'../index.html'),'utf8');
  const server=createServer((req,res)=>{if(req.url==='/resourcepack.zip'){res.writeHead(404);res.end();return;}res.setHeader('Content-Type','text/html');res.end(html);});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||await binary.executablePath(),args:binary.args,headless:true});t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:700},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await context.route('https://cdnjs.cloudflare.com/**',r=>r.fulfill({path:require.resolve(r.request().url().includes('three.js')?'three/build/three.min.js':'jszip/dist/jszip.min.js'),contentType:'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>Avatar.root&&Worlds.ready);await page.evaluate(()=>Worlds.ready);
  await t.test('selection, copying, long-press context menus and native element drag are cancelled',async()=>{
    const r=await page.evaluate(()=>{
      const title=document.getElementById('title-logo'),input=document.getElementById('world-name');
      const fire=(el,type)=>{const e=new Event(type,{bubbles:true,cancelable:true});el.dispatchEvent(e);return e.defaultPrevented;};
      const source=document.createElement('pre');source.className='mod-source';document.body.append(source);const sourceSelect=getComputedStyle(source).userSelect;source.remove();
      return {select:fire(title,'selectstart'),copy:fire(title,'copy'),cut:fire(title,'cut'),context:fire(title,'contextmenu'),double:fire(title,'dblclick'),drag:fire(title,'dragstart'),drop:fire(title,'drop'),inputSelect:fire(input,'selectstart'),inputCopy:fire(input,'copy'),body:getComputedStyle(title).userSelect,sourceSelect,callout:getComputedStyle(title).getPropertyValue('-webkit-touch-callout')};
    });
    for(const key of ['select','copy','cut','context','double','drag'])assert.equal(r[key],true,key);
    assert.equal(r.drop,true); // Existing resource-pack drop handler receives and cancels navigation.
    for(const key of ['inputSelect','inputCopy'])assert.equal(r[key],false,key);
    assert.equal(r.body,'none');assert.equal(r.sourceSelect,'none');
  });
  await t.test('world hub uses live Nether messaging, game-native framing, and no browser branding',async()=>{
    const r=await page.evaluate(()=>{
      const badge=document.querySelector('#launcher-feature-copy');
      const initial=badge?.textContent;
      Worlds.items=[{id:'spotlight-test',name:'Test world',type:'flat',mode:'survival',created:0,updated:0,bytes:1024}];Worlds.render();
      const refreshed=badge?.textContent;Worlds.items=[];Worlds.render();
      return {
      title:document.title,badge:initial,refreshed,
      browserTag:document.querySelector('.edition-tag')?.textContent,
      tabSurface:getComputedStyle(document.querySelector('#pack-tab-builtin')).backgroundImage,
      tabSelected:document.querySelector('#pack-tab-builtin').getAttribute('aria-selected'),
      launcherDirection:getComputedStyle(document.querySelector('.launcher-rail')).gridTemplateColumns,
      buttonShape:getComputedStyle(document.querySelector('.launcher-nav .btn')).borderRadius,
      buttonCase:getComputedStyle(document.querySelector('.launcher-nav .btn')).textTransform,
      animation:getComputedStyle(document.querySelector('#launcher-feature-badge')).animationName,
      hubRadius:getComputedStyle(document.querySelector('#start>.world-hub')).borderRadius,
      inventoryRadius:getComputedStyle(document.querySelector('#screen-panel')).borderRadius,
      pauseRadius:getComputedStyle(document.querySelector('#pause>.panel')).borderRadius,
      settingsRadius:getComputedStyle(document.querySelector('#settings-panel')).borderRadius,
      shell:getComputedStyle(document.querySelector('#app')).touchAction,
      canvas:getComputedStyle(document.querySelector('#gl')).touchAction,
      panel:getComputedStyle(document.querySelector('.panel')).touchAction
      };
    });
    assert.equal(r.badge,'THE NETHER · PLAYABLE NOW');assert.equal(r.refreshed,'NETHER READY · 1 SAVED WORLD');assert.match(r.browserTag,/WORLD HUB/);assert.doesNotMatch(r.browserTag,/BROWSER/i);
    assert.equal(r.tabSelected,'true');assert.match(r.tabSurface,/linear-gradient/);assert.equal(r.buttonShape,'0px');assert.equal(r.buttonCase,'uppercase');assert.equal(r.animation,'feature-breathe');
    assert.deepEqual([r.hubRadius,r.inventoryRadius,r.pauseRadius,r.settingsRadius],['0px','2px','2px','2px']);
    assert.equal(r.shell,'pan-x pan-y');assert.equal(r.canvas,'none');assert.equal(r.panel,'pan-y');
  });
  await t.test('keyboard zoom, trackpad pinch and Safari gestures are blocked without consuming ordinary wheel',async()=>{
    const r=await page.evaluate(()=>{
      const out={},input=document.getElementById('world-name');
      for(const [name,options]of Object.entries({plus:{key:'+',code:'Equal',ctrlKey:true},minus:{key:'-',code:'Minus',metaKey:true},zero:{key:'0',code:'Digit0',ctrlKey:true},numpad:{key:'Add',code:'NumpadAdd',ctrlKey:true},select:{key:'a',code:'KeyA',ctrlKey:true},ordinary:{key:'g',code:'KeyG'}})){
        const e=new KeyboardEvent('keydown',{...options,bubbles:true,cancelable:true});document.body.dispatchEvent(e);out[name]=e.defaultPrevented;
      }
      const edit=new KeyboardEvent('keydown',{key:'a',code:'KeyA',ctrlKey:true,bubbles:true,cancelable:true});input.dispatchEvent(edit);out.edit=edit.defaultPrevented;
      for(const ctrl of [true,false]){const e=new WheelEvent('wheel',{deltaY:100,ctrlKey:ctrl,bubbles:true,cancelable:true});input.dispatchEvent(e);out[ctrl?'pinch':'wheel']=e.defaultPrevented;}
      for(const type of ['gesturestart','gesturechange','gestureend']){const e=new Event(type,{bubbles:true,cancelable:true});input.dispatchEvent(e);out[type]=e.defaultPrevented;}
      const viewport=document.querySelector('meta[name=viewport]').content;out.viewport=viewport.includes('maximum-scale=1')&&viewport.includes('user-scalable=no');
      return out;
    });
    for(const key of ['plus','minus','zero','numpad','select','pinch','gesturestart','gesturechange','gestureend','viewport'])assert.equal(r[key],true,key);
    for(const key of ['ordinary','edit','wheel'])assert.equal(r[key],false,key);
  });
  await t.test('real input selection/editing, native mobile menu scroll and fixed page scale still work',async()=>{
    await page.locator('#worlds-new').click();
    await page.locator('#world-name').fill('Editable world');await page.locator('#world-name').press('Control+a');
    assert.equal(await page.locator('#world-name').evaluate(e=>e.selectionEnd-e.selectionStart),'Editable world'.length);
    await page.keyboard.type('New name');assert.equal(await page.locator('#world-name').inputValue(),'New name');await page.locator('#world-name').evaluate(e=>e.blur());
    const style=await page.locator('#world-name').evaluate(e=>({font:parseFloat(getComputedStyle(e).fontSize),select:getComputedStyle(e).userSelect}));assert.ok(style.font>=16);assert.equal(style.select,'text');
    const session=await context.newCDPSession(page);
    await page.evaluate(()=>{const p=document.querySelector('.launcher-main');p.scrollTop=0;});
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:25,y:550,id:1}]});
    for(let y=530;y>=290;y-=20)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:25,y,id:1}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForFunction(()=>document.querySelector('.launcher-main').scrollTop>0,null,{timeout:10000});
    const scale=await page.evaluate(()=>visualViewport.scale);
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:150,y:250,id:2},{x:230,y:250,id:3}]});
    for(let d=0;d<=60;d+=15)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:150-d,y:250,id:2},{x:230+d,y:250,id:3}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.equal(await page.evaluate(()=>visualViewport.scale),scale);
    assert.equal(await page.evaluate(()=>window.scrollY),0);
    assert.deepEqual(errors,[]);await page.evaluate(()=>EngineWorkers.shutdown());
  });
});
