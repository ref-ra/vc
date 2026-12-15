// Optional browser regression suite; see README.md for setup. No game build step.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { chromium } = require('playwright-core');
const chromiumModule = require('@sparticuz/chromium');
const binary = chromiumModule.default || chromiumModule;

const html = readFileSync(require('node:path').join(__dirname, '../index.html'), 'utf8');
const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
test('inline JavaScript parses', () => { new Function(script); });

test('mobile layout, multi-touch input, inventory, adaptive quality and desktop regression', { timeout: 180000 }, async (t) => {
  const server = createServer((req, res) => {
    if (req.url === '/resourcepack.zip') { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', 'text/html'); res.end(html);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || await binary.executablePath(), args: binary.args, headless: true });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // Use exact same library versions locally: tests do not require CDN access.
  await context.route('https://cdnjs.cloudflare.com/**', route => route.fulfill({
    path: require.resolve(route.request().url().includes('three.js') ? 'three/build/three.min.js' : 'jszip/dist/jszip.min.js'),
    contentType: 'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }
  }));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.waitForFunction(() => Game.renderer && Viewport.w);
  assert.deepEqual(errors, []);
  assert.equal(await page.evaluate(() => TouchControls.enabled), true);
  assert.equal(await page.locator('#rd-input').inputValue(), '3');
  assert.equal(await page.evaluate(() => Game.renderer.getPixelRatio()), 1);

  const fits = async selector => {
    const box = await page.locator(selector).boundingBox();
    const viewport = page.viewportSize();
    assert.ok(box.x >= -1 && box.y >= -1 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1, `${selector} overflows: ${JSON.stringify(box)}`);
  };
  for (const size of [{ width: 320, height: 568 }, { width: 844, height: 390 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await page.waitForFunction(({ width, height }) => Viewport.w === width && Viewport.h === height, size);
    await fits('#start > .panel');
  }
  await page.locator('#worlds-new').click();
  await page.locator('#rd-input').fill('2');
  await page.locator('#seed-input').fill('mobile-regression');
  await page.locator('#mode-select').selectOption('creative');
  await page.locator('#btn-play').tap();
  await page.waitForFunction(() => Game.ready, null, { timeout: 120000 });
  await page.waitForFunction(() => document.body.classList.contains('playing'));
  await fits('#hotbar'); await fits('#touch-stick'); await fits('#touch-actions');
  assert.equal(await page.evaluate(() => {
    const cx = (Math.floor(player.x) >> 4) + 3, cz = Math.floor(player.z) >> 4;
    const c = world.getChunk(cx, cz);
    c.mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    c.waterMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    ChunkManager.scan();
    const hidden = !c.mesh.visible && !c.waterMesh.visible;
    ChunkManager.setRenderDistance(3); ChunkManager.scan();
    const shown = c.mesh.visible && c.waterMesh.visible;
    ChunkManager.setRenderDistance(2); ChunkManager.scan();
    return hidden && shown && !c.mesh.visible && !c.waterMesh.visible;
  }), true, 'chunks outside view distance must hide, and reappear when distance grows');

  // Freeze streaming/simulation after exercising actual world startup; input
  // state assertions then remain deterministic on software-rendered CI machines.
  await page.evaluate(() => {
    ChunkManager.update = () => {};
    Game.tick = () => {};
    RenderQuality.auto = false;
  });
  const cdp = await context.newCDPSession(page);
  const stick = await page.locator('#touch-stick').boundingBox();
  const sx = stick.x + stick.width / 2, sy = stick.y + stick.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx, y: sy - 32, id: 1 }] });
  assert.ok(await page.evaluate(() => TouchControls.moveZ > 0.5));
  const yaw = await page.evaluate(() => player.yaw);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy - 32, id: 1 }, { x: 240, y: 250, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx, y: sy - 32, id: 1 }, { x: 290, y: 270, id: 2 }] });
  await page.waitForFunction(y => player.yaw !== y, yaw);
  assert.ok(await page.evaluate(() => TouchControls.moveZ > 0.5));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await page.waitForFunction(() => TouchControls.moveZ === 0); // CDP dispatch is asynchronous.
  assert.equal(await page.evaluate(() => TouchControls.moveZ), 0);

  const mine = await page.locator('[data-mouse="0"]').boundingBox();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mine.x + 20, y: mine.y + 20, id: 3 }] });
  assert.equal(await page.evaluate(() => Input.buttons[0]), true);
  await page.evaluate(() => Game.pause());
  assert.equal(await page.evaluate(() => Input.buttons[0]), false);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await fits('#pause > .panel');
  await page.setViewportSize({ width: 568, height: 320 });
  await page.waitForFunction(() => Viewport.w === 568);
  await fits('#pause > .panel');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => Viewport.w === 390);
  await page.locator('#btn-resume').tap();
  await page.locator('.hslot').nth(2).tap();
  assert.equal(await page.evaluate(() => player.hotbar), 2);

  await page.locator('#touch-inventory').tap();
  await fits('#screen-panel');
  await page.locator('[data-c="inv"][data-i="0"]').tap();
  assert.equal(await page.evaluate(() => Screens.cursor.name), 'stone');
  await page.locator('#touch-split').check();
  await page.locator('[data-c="inv"][data-i="5"]').tap();
  assert.equal(await page.evaluate(() => player.inventory[5].count), 1);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForFunction(() => Viewport.w === 320);
  await fits('#screen-panel');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(() => Viewport.w === 844);
  await fits('#screen-panel');
  await page.locator('#screen-close').tap();
  assert.equal(await page.evaluate(() => Screens.isOpen()), false);

  const quality = await page.evaluate(() => {
    RenderQuality.auto = true; RenderQuality.scale = 1; RenderQuality.reset(); RenderQuality.warmup = 0;
    for (let i = 0; i < 50; i++) RenderQuality.update(34);
    const reduced = RenderQuality.scale;
    for (let i = 0; i < 1000; i++) RenderQuality.update(100);
    const minimum = RenderQuality.scale;
    for (let i = 0; i < 2000; i++) RenderQuality.update(16);
    const recovered = RenderQuality.scale;
    RenderQuality.auto = false;
    for (let i = 0; i < 100; i++) RenderQuality.update(100);
    return { reduced, minimum, recovered, fixed: RenderQuality.scale };
  });
  assert.equal(quality.reduced, 0.9); assert.equal(quality.minimum, 0.5);
  assert.ok(quality.recovered > 0.5 && quality.recovered <= 1);
  assert.equal(quality.fixed, quality.recovered);
  await page.evaluate(() => { Input.keys.Space = true; Input.buttons[2] = true; window.dispatchEvent(new Event('blur')); });
  assert.equal(await page.evaluate(() => Game.paused && !Input.keys.Space && !Input.buttons[2] && !TouchControls.moveZ), true);
  assert.deepEqual(errors, []);
  // This context is finished. Release its world/WebGL resources before starting
  // the independent desktop check (important with software-GPU test runners).
  await context.close();

  const desktop = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await desktop.route('https://cdnjs.cloudflare.com/**', route => route.fulfill({ path: require.resolve(route.request().url().includes('three.js') ? 'three/build/three.min.js' : 'jszip/dist/jszip.min.js'), contentType: 'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' } }));
  const dp = await desktop.newPage();
  dp.on('pageerror', e => errors.push(e.message));
  await dp.goto(`http://127.0.0.1:${server.address().port}`);
  await dp.waitForFunction(() => Game.renderer && Viewport.w);
  assert.equal(await dp.evaluate(() => TouchControls.enabled), false);
  assert.equal(await dp.locator('#touch-controls').isVisible(), false);
  await dp.evaluate(() => { $('start').classList.add('hidden'); Game.running = Game.ready = Game.paused = true; Screens.open('inventory'); player.inventory[0] = { name: 'stone', count: 8 }; Screens.refresh(); });
  await dp.locator('[data-c="inv"][data-i="0"]').click({ button: 'right' });
  assert.equal(await dp.evaluate(() => Screens.cursor.count), 4);
  assert.deepEqual(errors, []);
});
