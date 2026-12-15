const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { readFileSync, mkdirSync } = require("node:fs");
const { join } = require("node:path");
const { chromium } = require("playwright-core");
const mod = require("@sparticuz/chromium"),
  binary = mod.default || mod;

test(
  "streaming visibility, first-person framing and physical weather presentation",
  { timeout: 180000 },
  async (t) => {
    const html = readFileSync(join(__dirname, "../index.html"), "utf8");
    const server = createServer((q, r) => {
      r.setHeader("Content-Type", "text/html");
      r.end(q.url === "/" ? html : "");
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    t.after(() => new Promise((r) => server.close(r)));
    const browser = await chromium.launch({
      executablePath:
        process.env.CHROME_PATH || (await binary.executablePath()),
      args: binary.args,
      headless: true,
    });
    t.after(() => browser.close());
    const page = await browser.newPage({
        viewport: { width: 640, height: 360 },
        hasTouch: true,
      }),
      errors = [];
    await page.route("https://cdnjs.cloudflare.com/**", (r) =>
      r.fulfill({
        path: require.resolve(
          r.request().url().includes("three.js")
            ? "three/build/three.min.js"
            : "jszip/dist/jszip.min.js",
        ),
        contentType: "application/javascript", headers: { 'Access-Control-Allow-Origin': '*' },
      }),
    );
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (e.type() === "error" && /shader|WebGL|THREE\./i.test(e.text()))
        errors.push(e.text());
    });
    await page.goto("http://127.0.0.1:" + server.address().port);
    await page.waitForFunction(() => Avatar.root && Weather.rain);
    await page.evaluate(() => {
      Game.loop = () => {};
      Game.paused = true;
    });
    await t.test(
      "initial-light optimization preserves exact light buffers across caves, glass, water, roofs and chunk-border emitters",
      async () => {
        const r = await page.evaluate(
          (source) => {
            const reference = new Function(
              "return (\n" + source.trim().replace(/;$/, "") + "\n)",
            )();
            const setup = () => {
              world.reset("light-parity");
              for (let cx = -2; cx <= 2; cx++)
                for (let cz = -2; cz <= 2; cz++) {
                  const c = new Chunk(cx, cz);
                  c.state = CH_GENERATED;
                  world.chunks.set(c.key, c);
                  for (let x = 0; x < 16; x++)
                    for (let z = 0; z < 16; z++)
                      for (let y = 0; y < 65; y++)
                        c.blocks[bidx(x, y, z)] =
                          y < 58 || y > 62 ? B.stone : AIR;
                  for (let x = 0; x < 16; x++)
                    for (let z = 0; z < 16; z++)
                      if ((x + cx * 16 + z + cz * 16) % 17 === 0)
                        for (let y = 58; y < 65; y++)
                          c.blocks[bidx(x, y, z)] = AIR;
                  c.blocks[bidx(15, 61, 8)] = B.glowstone;
                  c.blocks[bidx(0, 63, 8)] = B.glass;
                  c.blocks[bidx(1, 63, 8)] = B.water;
                  c.recomputeHeights();
                }
            };
            const run = (fn) => {
              setup();
              const start = performance.now();
              for (const c of world.chunks.values()) fn.call(Lighting, c);
              return {
                ms: performance.now() - start,
                buffers: [...world.chunks.values()].map((c) => ({
                  sky: c.sky.slice(),
                  blk: c.blk.slice(),
                  revision: c.revision,
                })),
              };
            };
            const a = run(reference),
              b = run(Lighting.initChunk);
            let different = 0;
            for (let i = 0; i < a.buffers.length; i++)
              for (const key of ["sky", "blk"])
                for (let j = 0; j < 32768; j++)
                  if (a.buffers[i][key][j] !== b.buffers[i][key][j])
                    different++;
            return {
              different,
              referenceMs: a.ms,
              optimizedMs: b.ms,
              batchCleared:
                !ChunkManager.invalidationBatch && !Lighting.initialChunk,
              maxRevision: Math.max(...b.buffers.map((c) => c.revision)),
            };
          },
          readFileSync(
            join(__dirname, "fixtures/lighting-initial-reference.js"),
            "utf8",
          ),
        );
        assert.equal(r.different, 0);
        assert.equal(r.batchCleared, true);
        assert.ok(r.maxRevision < 500);
        t.diagnostic(JSON.stringify(r));
      },
    );
    await t.test(
      "a completed visible mesh publishes even with zero generation budget; stale results still cannot publish",
      async () => {
        const r = await page.evaluate(async () => {
          world.reset("publish-now");
          Game.ready = false;
          Game.paused = true;
          player.x = player.z = 0.5;
          ChunkManager.pcx = ChunkManager.pcz = 0;
          ChunkManager.needsScan = false;
          ChunkManager.genQueue = [];
          ChunkManager.genHead = 0;
          for (let cx = -1; cx <= 1; cx++)
            for (let cz = -1; cz <= 1; cz++) {
              const c = new Chunk(cx, cz);
              c.state = CH_LIT;
              c.sky.fill(15);
              c.blocks[bidx(2, 63, 2)] = B.stone;
              c.recomputeHeights();
              world.chunks.set(c.key, c);
            }
          const c = world.getChunk(0, 0);
          WorkerIntegration.mesh(c, 0);
          await c.meshTask.promise;
          const cold = c.meshReady.data.compute.status;
          const loadedButInvisible = !c.meshed && !!c.meshReady;
          ChunkManager.update(0.5, 0.5, 0);
          const visible =
            c.meshed && c.mesh?.visible && c.meshRevision === c.revision;
          const neighbor = world.getChunk(1, 0);
          WorkerIntegration.mesh(neighbor, 1);
          await neighbor.meshTask.promise;
          neighbor.revision++;
          ChunkManager.update(0.5, 0.5, 0);
          return {
            loadedButInvisible,
            visible,
            cold,
            rejected: !neighbor.meshed,
          };
        });
        assert.equal(r.loadedButInvisible, true);
        assert.equal(r.visible, true);
        assert.equal(r.cold, "waiting-for-work");
        assert.equal(r.rejected, true);
      },
    );
    await t.test(
      "seeded normal streaming reaches near-ready and fills every visible chunk without worker restart thrash",
      async () => {
        const r = await page.evaluate(async () => {
          Settings.preset("Low");
          Settings.value.distance = 3;
          ChunkManager.setRenderDistance(3);
          Game.mode = "creative";
          const start = performance.now(),
            preemptions = EngineWorkers.metrics.preemptions;
          Game.start("stream-speed-regression", null, {
            rules: { structures: false, hostiles: false },
          });
          let readyMs = 0;
          while (performance.now() - start < 20000) {
            ChunkManager.update(player.x, player.z, 4);
            if (!readyMs && ChunkManager.isReady(player.x, player.z))
              readyMs = performance.now() - start;
            if (ChunkManager.progress() === 1) break;
            await new Promise((r) => setTimeout(r, 8));
          }
          Game.ready = true;
          Game.paused = true;
          Game.settleSpawn();
          $("loading").classList.add("hidden");
          return {
            readyMs,
            fullMs: performance.now() - start,
            progress: ChunkManager.progress(),
            holes: [...world.chunks.values()].filter(
              (c) =>
                Math.max(
                  Math.abs(c.cx - ChunkManager.pcx),
                  Math.abs(c.cz - ChunkManager.pcz),
                ) <= 3 &&
                (!c.meshed || c.dirty),
            ).length,
            workers: EngineWorkers.snapshot(),
            preemptions: EngineWorkers.metrics.preemptions - preemptions,
          };
        });
        assert.ok(r.readyMs > 0);
        assert.equal(r.progress, 1);
        assert.equal(r.holes, 0);
        assert.equal(r.workers.metrics.initializationFailures, 0);
        assert.equal(r.workers.metrics.restarts, 0);
        t.diagnostic(
          `Near-ready ${r.readyMs.toFixed(0)} ms, full radius 3 ${r.fullMs.toFixed(0)} ms, preemptions ${r.preemptions}; isolated CPU streaming, not phone FPS.`,
        );
      },
    );
    await t.test('prefetched geometry is hidden outside radius and becomes visible in the same boundary-crossing update',async()=>{
      const r=await page.evaluate(async()=>{
        const rd=ChunkManager.renderDistance,cx=ChunkManager.pcx,cz=ChunkManager.pcz,start=performance.now();
        const ring=()=>[...world.chunks.values()].filter(c=>Math.max(Math.abs(c.cx-cx),Math.abs(c.cz-cz))<=rd+1);
        while(performance.now()-start<15000){ChunkManager.update(player.x,player.z,4);if(ring().every(c=>c.meshed&&!c.dirty)&&ring().length===(2*rd+3)**2)break;await new Promise(r=>setTimeout(r,8));}
        const edge=ring().filter(c=>c.cx===cx+rd+1&&Math.abs(c.cz-cz)<=rd),before=edge.map(c=>c.mesh);
        const warmed=edge.length===rd*2+1&&edge.every(c=>c.meshed&&c.mesh&&!c.mesh.visible);
        player.x=(cx+1)*16+.5;player.z=cz*16+.5;
        const t=performance.now();ChunkManager.update(player.x,player.z,0);const ms=performance.now()-t;
        return {warmed,instant:edge.every((c,i)=>c.mesh===before[i]&&c.mesh.visible),ms,edge:edge.length};
      });assert.equal(r.warmed,true,JSON.stringify(r));assert.equal(r.instant,true,JSON.stringify(r));t.diagnostic(JSON.stringify(r));
    });
    await t.test(
      "moving into new chunks refills the visible area without permanently invisible loaded chunks",
      async () => {
        const r = await page.evaluate(async () => {
          player.x += 48;
          const start = performance.now();
          let updates = 0;
          while (performance.now() - start < 18000) {
            ChunkManager.update(player.x, player.z, 3);
            updates++;
            if (ChunkManager.progress() === 1) break;
            await new Promise((r) => setTimeout(r, 8));
          }
          const visible = [...world.chunks.values()].filter(
            (c) =>
              Math.max(
                Math.abs(c.cx - ChunkManager.pcx),
                Math.abs(c.cz - ChunkManager.pcz),
              ) <= ChunkManager.renderDistance,
          );
          return {
            updates,
            near: ChunkManager.isReady(player.x, player.z),
            progress: ChunkManager.progress(),
            spawn: ChunkManager.spawnProgress(player.x, player.z),
            invisible: visible.filter(
              (c) => !c.meshed || (c.mesh && !c.mesh.visible),
            ).length,
            failed: EngineWorkers.metrics.failed,
          };
        });
        assert.ok(r.updates > 1);
        assert.equal(r.near, true);
        assert.equal(r.progress, 1);
        assert.equal(r.spawn, 1);
        assert.equal(r.invisible, 0);
        assert.equal(r.failed, 0);
      },
    );
    await t.test(
      "hands and held flower/tool are compact, laterally framed, independent and finite at phone aspect ratios/FOVs",
      async () => {
        const r = await page.evaluate(() => {
          const results = [];
          Game.running = Game.ready = true;
          Game.paused = false;
          Settings.value.thirdPerson = false;
          Input.buttons = {};
          player.vx = player.vz = 0;
          player.pitch = 0;
          player.yaw = 0;
          player.hotbar = 0;
          const bounds = (mesh) => {
            mesh.geometry.computeBoundingBox();
            const b = mesh.geometry.boundingBox,
              points = [];
            for (const x of [b.min.x, b.max.x])
              for (const y of [b.min.y, b.max.y])
                for (const z of [b.min.z, b.max.z])
                  points.push(
                    mesh
                      .localToWorld(new THREE.Vector3(x, y, z))
                      .project(Game.camera),
                  );
            return {
              minY: Math.min(...points.map((p) => p.y)),
              maxY: Math.max(...points.map((p) => p.y)),
              minX: Math.min(...points.map((p) => p.x)),
              maxX: Math.max(...points.map((p) => p.x)),
            };
          };
          for (const aspect of [1567 / 775, 390 / 844])
            for (const fov of [55, 70, 95]) {
              Game.camera.aspect = aspect;
              Game.camera.fov = fov;
              Game.camera.updateProjectionMatrix();
              player.inventory[0] = { name: "diamond_pickaxe", count: 1 };
              player.offhand[0] = { name: "poppy", count: 1 };
              Avatar.update(0);
              Game.scene.updateMatrixWorld(true);
              results.push({
                aspect,
                fov,
                arm: bounds(Avatar.firstArm),
                offArm: bounds(Avatar.firstOffArm),
                item: bounds(Avatar.firstOffItem),
              });
            }
          Game.camera.aspect = 640 / 360;
          Game.camera.fov = 70;
          Game.camera.updateProjectionMatrix();
          Avatar.update(0);
          return results;
        });
        for (const b of r) {
          for (const key of ["arm", "offArm", "item"]) {
            const p = b[key];
            assert.ok(Object.values(p).every(Number.isFinite));
            assert.ok(p.maxY - p.minY < 1.15, JSON.stringify(b));
            assert.ok(p.maxY < 0.5, JSON.stringify(b));
          }
          assert.ok(b.arm.minX > 0, JSON.stringify(b));
          assert.ok(b.offArm.maxX < 0, JSON.stringify(b));
        }
      },
    );
    await t.test(
      "storm clouds build before drops, clearing rain fades before cloud cover and pause freezes both",
      async () => {
        const r = await page.evaluate(() => {
          const original = world.getBiome;
          world.getBiome = () => BIO_PLAINS;
          Game.paused = false;
          Weather.raining = true;
          Weather.amount = Weather.coverage = 0;
          for (let i = 0; i < 20; i++) Weather.update(1);
          const before = { coverage: Weather.coverage, rain: Weather.amount };
          for (let i = 0; i < 40; i++) Weather.update(1);
          const storm = { coverage: Weather.coverage, rain: Weather.amount };
          Weather.raining = false;
          for (let i = 0; i < 10; i++) Weather.update(1);
          const clearing = { coverage: Weather.coverage, rain: Weather.amount };
          Game.paused = true;
          Weather.update(10);
          const paused =
            Weather.coverage === clearing.coverage &&
            Weather.amount === clearing.rain;
          Game.paused = false;
          world.getBiome = () => BIO_DESERT;
          Weather.raining = true;
          for (let i = 0; i < 50; i++) Weather.update(1);
          const desert = Weather.amount;
          world.getBiome = original;
          return { before, storm, clearing, paused, desert };
        });
        assert.ok(r.before.coverage > 0.4);
        assert.equal(r.before.rain, 0);
        assert.ok(r.storm.rain > 0.7);
        assert.ok(r.clearing.rain < r.storm.rain * 0.25);
        assert.ok(r.clearing.coverage > 0.8);
        assert.equal(r.paused, true);
        assert.ok(r.desert < 0.001);
      },
    );
    await t.test(
      "rain is a wind-aligned streak, not falling dots; snow, roof collision and player-relative recycling stay bounded",
      async () => {
        const r = await page.evaluate(() => {
          const original = world.getBiome;
          world.getBiome = () => BIO_PLAINS;
          Game.paused = false;
          player.y = 110;
          Weather.raining = true;
          Weather.amount = Weather.coverage = 1;
          Weather.wasVisible = true;
          Environment.wind.set(1, -0.5);
          Weather.pos.set([player.x, player.y + 8, player.z], 0);
          const before = Array.from(Weather.pos.slice(0, 3));
          Weather.update(0.01);
          const after = Array.from(Weather.pos.slice(0, 3)),
            trail = Array.from(Weather.streaks.slice(0, 6));
          const rain =
            Weather.rain.visible &&
            !Weather.snowMat.visible &&
            Weather.rain.isLineSegments &&
            !Weather.rainMat.depthWrite;
          const moved =
            after[0] > before[0] &&
            after[1] < before[1] &&
            after[2] < before[2];
          const slanted =
            trail[3] < trail[0] && trail[4] > trail[1] && trail[5] > trail[2];
          Weather.pos.set([player.x + 200, player.y - 100, player.z + 200], 0);
          Weather.update(0.01);
          const recycled =
            Math.abs(Weather.pos[0] - player.x) < 17 &&
            Math.abs(Weather.pos[2] - player.z) < 17 &&
            Weather.pos[1] > player.y;
          world.getBiome = () => BIO_SNOWY;
          Weather.update(0.01);
          const snow =
            Weather.points.visible &&
            Weather.snowMat.visible &&
            !Weather.rain.visible;
          world.getBiome = original;
          Weather.snowMode = false;
          Weather.snowMat.visible = false;
          Weather.rain.visible = true;
          Weather.points.visible = false;
          let leaked = false;
          Game.scene.traverseVisible((o) => {
            if (o === Weather.rain) leaked = true;
          });
          Weather.points.visible = true;
          return {
            legacyGate: Weather.rain.parent === Weather.points && !leaked,
            rain,
            moved,
            slanted,
            recycled,
            snow,
            finite: Weather.streaks.every(Number.isFinite),
          };
        });
        for (const key in r) assert.equal(r[key], true, key);
      },
    );
    await t.test(
      "Ultra cloud bands and rain compile/render on real WebGL, including below/inside/above the altitude bands",
      async () => {
        mkdirSync(join(__dirname, "../.cache/weather-shots"), {
          recursive: true,
        });
        await page.evaluate(() => {
          Settings.preset("Ultra");
          Settings.value.pixelCap = 0.75;
          Settings.value.autoScale = false;
          Settings.value.bloom = 0;
          Viewport.update();
          Game.paused = false;
          player.offhand[0] = { name: "poppy", count: 1 };
          player.inventory[0] = null;
          player.y = world.getHeight(floor(player.x), floor(player.z));
          player.pitch = 0.12;
          Avatar.update(0);
          Sky.time = 6000;
          Weather.coverage = Weather.amount = 0;
          Weather.raining = false;
          Sky.update(0, Game.camera, Game.scene);
          Environment.update(0);
          Graphics.render(0.1);
        });
        await page.screenshot({
          path: join(__dirname, "../.cache/weather-shots/clear-hands.png"),
        });
        const r = await page.evaluate(() => {
          const result = [];
          for (const altitude of [80, 172, 250, 370]) {
            player.y = altitude;
            player.pitch = altitude > 300 ? -0.6 : 0.5;
            Avatar.update(0);
            Sky.update(0, Game.camera, Game.scene);
            Environment.update(0);
            Graphics.render(0.01);
            result.push(Game.renderer.info.render.calls > 0);
          }
          player.y = world.getHeight(floor(player.x), floor(player.z));
          player.pitch = 0.25;
          Weather.coverage = 0.95;
          Weather.amount = 0.75;
          Weather.wasVisible = true;
          Weather.raining = true;
          Environment.wind.set(1, 0.6);
          Weather.update(0.01);
          Avatar.update(0);
          Sky.update(0, Game.camera, Game.scene);
          Environment.update(0.1);
          for (let i = 0; i < 120; i++) Weather.update(1 / 60);
          Graphics.render(0.01);
          return {
            rendered: result.every(Boolean),
            quality: Sky.dome.material.uniforms.uClouds.value,
            cover: Sky.dome.material.uniforms.uRain.value,
            range: Weather.rain.geometry.drawRange.count,
            finite: Weather.streaks.every(Number.isFinite),
          };
        });
        await page.screenshot({
          path: join(__dirname, "../.cache/weather-shots/storm.png"),
        });
        assert.equal(r.rendered, true);
        assert.equal(r.quality, 3);
        assert.ok(r.cover > 0.9);
        assert.ok(r.range > 0);
        assert.equal(r.finite, true);
        assert.deepEqual(errors, []);
      },
    );
    await t.test('cloud pixels darken at night in clear and stormy weather, including highlights at every cloud quality',async()=>{
      const r=await page.evaluate(()=>{
        const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(80,1,.1,300),dome=Sky.dome,parent=dome.parent;
        camera.lookAt(0,.55,-1);scene.add(dome);
        const target=new THREE.WebGLRenderTarget(48,48),pixels=new Uint8Array(48*48*4),renderer=Game.renderer,results=[];
        const sample=(time,rain,quality)=>{
          Sky.time=time;Weather.amount=Weather.coverage=rain;Sky.update(0,Game.camera,Game.scene);
          const u=dome.material.uniforms;u.uRain.value=rain;u.uClouds.value=quality;u.uCloudCamera.value.set(0,65,0);
          renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,48,48,pixels);renderer.setRenderTarget(null);
          let max=0,sum=0;for(let i=0;i<pixels.length;i+=4){const l=(pixels[i]+pixels[i+1]+pixels[i+2])/3;sum+=l;max=Math.max(max,l);}return {mean:sum/(48*48),max};
        };
        try{for(const rain of [0,1])for(const quality of [1,2,3])results.push({rain,quality,day:sample(6000,rain,quality),night:sample(18000,rain,quality)});return results;}
        finally{parent.add(dome);target.dispose();}
      });
      for(const x of r){assert.ok(x.day.mean>40,JSON.stringify(x));assert.ok(x.night.mean<x.day.mean*.2,JSON.stringify(x));assert.ok(x.night.max<35,JSON.stringify(x));}
      t.diagnostic(JSON.stringify(r));
    });
    await t.test('shadow receiver has no flat-ground stripes and the light-space origin stays texel-snapped',async()=>{
      const r=await page.evaluate(()=>{
        Game.stop();Game.running=Game.ready=true;Game.paused=true;world.reset('shadow-receiver');ChunkManager.urgent.clear();
        ChunkManager.pcx=ChunkManager.pcz=0;ChunkManager.needsScan=false;ChunkManager.genQueue=[];
        for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){const c=new Chunk(x,z);c.state=CH_LIT;c.sky.fill(15);world.chunks.set(c.key,c);}
        const c=world.getChunk(0,0);for(let x=0;x<16;x++)for(let z=0;z<16;z++)c.blocks[bidx(x,63,z)]=B.stone;c.recomputeHeights();Mesher.buildChunk(c);
        player.x=player.z=8;player.y=64;Avatar.root.visible=Avatar.hand.visible=false;Sky.group.visible=false;
        Game.camera.position.set(8,84,8.01);Game.camera.lookAt(8,64,8);Game.camera.updateMatrixWorld();
        Settings.value.shadow=512;Settings.value.post=false;Settings.value.bloom=0;Settings.value.water=false;Settings.value.effects=false;Weather.amount=Weather.coverage=0;Graphics.configure();
        const renderer=Game.renderer,target=new THREE.WebGLRenderTarget(64,64),a=new Uint8Array(64*64*4),b=new Uint8Array(a.length),results=[];
        const sample=(strength,out)=>{Mesher.material.uniforms.uShadowStrength.value=strength;renderer.setRenderTarget(target);renderer.render(Game.scene,Game.camera);renderer.readRenderTargetPixels(target,0,0,64,64,out);renderer.setRenderTarget(null);};
        try{
          for(const time of [1200,3000,6000,9000,10800]){
            Sky.time=time;Mesher.setSkyBrightness(1);Graphics.shadowDirty=true;Graphics.elapsed=1;Graphics.render(0);
            sample(0,a);sample(1,b);let diff=0,max=0;for(let i=0;i<a.length;i+=4){const d=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);diff+=d;max=Math.max(max,d);}
            const origin=new THREE.Vector3().applyMatrix4(Graphics.shadowMatrix),fraction=v=>Math.abs(v-Math.round(v));
            results.push({time,mean:diff/(64*64*3),max,snap:Math.max(fraction(origin.x*512),fraction(origin.y*512))});
          }
          for(let y=64;y<68;y++)c.blocks[bidx(8,y,8)]=B.stone;c.recomputeHeights();ChunkManager.invalidate(c);Mesher.buildChunk(c);
          Sky.time=3000;Graphics.shadowDirty=true;Graphics.elapsed=1;Graphics.render(0);sample(0,a);sample(1,b);
          let cast=0;for(let i=0;i<a.length;i+=4)cast+=Math.max(0,a[i]-b[i])+Math.max(0,a[i+1]-b[i+1])+Math.max(0,a[i+2]-b[i+2]);
          return {flat:results,cast:cast/(64*64*3)};
        }finally{target.dispose();}
      });for(const x of r.flat){assert.ok(x.mean<1.5,JSON.stringify(x));assert.ok(x.snap<.0001,JSON.stringify(x));}assert.ok(r.cast>.1,JSON.stringify(r));t.diagnostic(JSON.stringify(r));
      assert.deepEqual(errors,[]);
    });
    await page.evaluate(() => EngineWorkers.shutdown());
  },
);
