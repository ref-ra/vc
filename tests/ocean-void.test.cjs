const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "../runtime/deep-ocean.js"), "utf8");
const chatSource = fs.readFileSync(path.join(__dirname, "../runtime/game-features.js"), "utf8");

test("chat help exposes oceanvoid and command dispatch reaches the deep-ocean system", () => {
  assert.match(chatSource, /\/oceanvoid \[locate\|generate\|info\|reset\]/);
  assert.match(chatSource, /if\(cmd==='oceanvoid'\)return DeepOcean\.command\(args\);/);
});

function fixture() {
  const terrain = {
    seed: "ocean-void-test",
    worldType:"infinite",nCont:{},
    trenchRegion(rx, rz) {
      return rx === 0 && rz === 0
        ? { cx: 2048, cz: 2048, angle: 0, a: 620, b: 1500, floor: -1200 }
        : null;
    },
    sample() { return { h: -300, biome: 14, marine: "hadal" }; },
    nDetail: { noise2() { return 0.25; } },
  };
  class Rand {
    constructor(seed) { this.seed = String(seed); this.n = 0; }
    next() { this.n++; return 0.375; }
    chance(p) { return this.next() < p; }
  }
  const sandbox = {
    Terrain: terrain,
    Rand,
    hashString: (s) => String(s),
    floor: Math.floor,
    smoothstep(a, b, x) { const t=Math.max(0,Math.min(1,(x-a)/(b-a))); return t*t*(3-2*t); },
    lerp: (a,b,t) => a+(b-a)*t,
    SEA_LEVEL: 62,
    BIO_TRENCH: 14,
    BIO_DEEP_OCEAN: 9,
    B: { bedrock:1,water:2,basalt:3,marine_sediment:4,silt:5,gravel:6,limestone:7,shale:8,mudstone:9,sand:10,sandstone:11,granite:12,stone:13 },
    Blocks: { byId: Array.from({length:14},(_,id)=>({opaque:id===1})) },
    world: { epoch:1 },
    Inventory: { maxStack:()=>64 },
    Items: { get:()=>true },
    MOB_TYPES: {},
    WorkerProtocol: { buffers:()=>[] },
    PX:1,PY:1,PZ:1,
    pidx:()=>0,
    CHUNK_VOL:32768,
    EngineWorkers: { limit:1 },
    WorkerIntegration: { atlasRevision:0,scope:()=>"test",enqueue:()=>null },
    Mesher:{material:{},waterMaterial:{},glassMaterial:{}},
    Game:{ready:false,scene:{add(){}}},
    player:{x:0,y:0,z:0,vx:0,vy:0,vz:0},
    Avatar:{resetMotion(){}},
    ChunkManager:{renderDistance:1,needsScan:false},

    performance:{now:()=>0},
    VoxelRuntime:{dimensions:{active:"engine:overworld"}},
    Nether:{active:()=>false},
    document:{},
  };
  vm.createContext(sandbox);
  vm.runInContext(source+"\nglobalThis.deepOcean=DeepOcean;",sandbox);
  sandbox.deepOcean.seed=terrain.seed;
  return sandbox;
}

test("ocean void cave is a deterministic negative-Y tunnel into an unbounded same-world water volume", () => {
  const a=fixture(),b=fixture();
  assert.equal(a.deepOcean.siteRegion(0,0),null,"ordinary generation respects the rare-cave probability");
  assert.equal(a.deepOcean.siteRegion(0,0),null,"a seed region's rarity result remains cached and stable");
  const siteA=a.deepOcean.siteRegion(0,0,true),siteB=b.deepOcean.siteRegion(0,0,true);
  assert.ok(siteA && siteB);
  assert.deepEqual([siteA.start.x,siteA.start.y,siteA.start.z,siteA.exitY],[siteB.start.x,siteB.start.y,siteB.start.z,siteB.exitY]);
  a.deepOcean.testSites.set(siteA.key,siteA);a.deepOcean.featureCells.clear();
  const path=a.deepOcean.ensureCave(siteA),distance=Math.hypot(siteA.center.x-siteA.start.x,siteA.center.z-siteA.start.z);
  assert.ok(distance>1000,"the cave is a substantial swim rather than a short portal tunnel");
  assert.ok(path.size>1000,"winding passage occupies a bounded set of local columns");
  assert.ok(a.deepOcean.caveColumn(siteA,siteA.start.x,siteA.start.z,siteA.start.y));
  assert.equal(a.deepOcean.baseBlock(siteA.start.x,siteA.start.y,siteA.start.z),a.B.water);
  assert.ok(a.deepOcean.voidAt(siteA,siteA.center.x,siteA.exitY,siteA.center.z));
  assert.equal(a.deepOcean.baseBlock(siteA.center.x,siteA.exitY,siteA.center.z),a.B.water);
  assert.equal(a.deepOcean.baseBlock(siteA.center.x,a.deepOcean.MIN_Y,siteA.center.z),a.B.bedrock);
  assert.equal(a.deepOcean.MIN_Y,-8192);
  assert.equal(a.deepOcean.enabled(),true);
  a.deepOcean.testSites.set(siteA.key,siteA);a.deepOcean.featureCells.clear();
  Object.assign(a.player,{x:siteA.center.x+.5,y:siteA.exitY,z:siteA.center.z+.5});
  assert.match(a.deepOcean.command(["reset"]),/overlays cleared/);
  assert.equal(a.player.y,65,"reset returns a player from test cave space to above the ordinary sea surface");
  assert.equal(a.deepOcean.testSites.size,0,"test-only site state clears without adding saved block edits");
  assert.equal(a.deepOcean.edits.size,0);
  a.deepOcean.reset();
});
