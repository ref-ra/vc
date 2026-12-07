import type {ExtensionRuntimeManager} from './extensions';
/** VoxelRuntime 1.0 public trusted-mod surface. Native engine objects remain
 * engine-specific; inspect them at runtime. This file adds no runtime dependency. */
export type RuntimeId = `${string}:${string}`;
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type Constructor<T = any> = new (...args: any[]) => T;
export type Cleanup = () => void | Promise<void>;
export type Capability = 'classes' | 'systems' | 'events' | 'entities' | 'physics' |
  'render' | 'dimensions' | 'workers' | 'resources' | 'audio' | 'input' | 'ui' |
  'network' | 'bindings' | 'patch';
export type HookPhase = 'update' | 'tick' | 'beforeRender' | 'afterRender' |
  'input' | 'start' | 'stop' | 'ready';
export interface ModManifest {
  id: string;
  version: string;
  engine?: string;
  permissions?: Capability[];
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}
export interface ClassOptions {
  version?: string;
  base?: RuntimeId;
  abstract?: boolean;
  kind?: 'class' | 'interface' | 'component';
  interfaces?: RuntimeId[];
  components?: RuntimeId[];
  metadata?: { [key: string]: Json };
  bindings?: { create?: boolean; methods?: string[] };
}
export interface ClassDefinition extends Omit<ClassOptions, 'base'> {
  extends?: RuntimeId;
  initialize?: (this: any, ...args: any[]) => void;
  methods?: Record<string, any>;
  properties?: Record<string, Json>;
  statics?: Record<string, any>;
}
export interface MemberInfo {
  name: string; kind: string; writable: boolean; level: number;
}
export interface ClassInfo {
  id: RuntimeId; owner: string; version: string; base: RuntimeId | null;
  interfaces: RuntimeId[]; components: RuntimeId[]; kind: string;
  abstract: boolean; metadata: Json; instances: number; members: MemberInfo[];
}
export interface ClassRegistry {
  get<T = any>(id: RuntimeId, range?: string): Constructor<T>;
  register<T>(id: RuntimeId, ctor: Constructor<T>, options?: ClassOptions): Constructor<T>;
  define<T = any>(id: RuntimeId, definition?: ClassDefinition): Constructor<T>;
  interface(id: RuntimeId, methods: string[], options?: ClassOptions): Constructor;
  component(id: RuntimeId, methods: Record<string, any>, options?: ClassOptions): Constructor;
  create<T = any>(id: RuntimeId, ...args: any[]): T;
  release(instance: object): boolean;
  unregister(id: RuntimeId): void;
  list(filter?: { owner?: string; kind?: string; extends?: RuntimeId }): ClassInfo[];
  isA(instanceOrClassId: object | RuntimeId, classId: RuntimeId): boolean;
}
export interface RuntimeEntityValue {
  readonly runtimeId: RuntimeId;
  x: number; y: number; z: number; w: number; h: number;
  vx: number; vy: number; vz: number; onGround: boolean; stepHeight: number;
  solid: boolean; persistent: boolean; mesh: any; ownMesh: boolean;
  bounds(): [number, number, number, number, number, number];
  onSpawn(runtime: RuntimeHost): void;
  update(dt: number): void; tick(dt: number): void; animate(dt: number): void;
  interact(event: { action: 'use' | 'attack'; player: any; runtime: RuntimeHost; hit: any }): void;
  serialize(): Json; restore(data: Json): void;
  onDestroy(): void; dispose(): void;
  on(name: string, fn: (...args: any[]) => void): () => void;
  emit(name: string, ...args: any[]): void;
}
export interface WorkerTaskSpec {
  category: 'world' | 'chunk' | 'entity' | 'physics' | 'environment' | 'storage' | 'asset';
  handler: (payload: any, context: { cooperate(): Promise<void>; progress(value: any): void }) => any;
  fallback?: WorkerTaskSpec['handler'];
  validate?: (payload: any) => boolean;
  validateResult?: (result: any) => boolean;
}
export interface TaskHandle<T = any> {
  id: string; requestId: string; promise: Promise<T>;
  cancel(): boolean; setPriority(priority: string | number, distance?: number): void;
}
export type BindingRequest =
  | { op: 'discover' }
  | { op: 'create'; classId: RuntimeId; args?: Json[] }
  | { op: 'call'; handle: number; method: string; args?: Json[] }
  | { op: 'release'; handle: number }
  | { op: 'emit'; event: string; data: Json };
export interface BindingSession { request(message: BindingRequest): Json; close(): void }
export interface DataTransport {
  send(data: Json): void;
  subscribe(handler: (data: Json) => void): () => void;
  close(): void;
  readonly bufferedAmount?: number;
}
export interface ModPackageManifest extends Omit<ModManifest, 'permissions'> {
  format: 'voxelcraft-mod';
  formatVersion: 1;
  engine: string;
  name: string;
  main?: string;
  description?: string;
  author?: string;
  license?: string;
  permissions: (Capability | '*')[];
  imports?: Record<string, string>;
}
export interface ModPackageAssets {
  readonly manifest: ModPackageManifest;
  list(): string[];
  bytes(path: string): Uint8Array;
  text(path: string): string;
  json(path: string): Json;
  blob(path: string, mimeType?: string): Blob;
  url(path: string, mimeType?: string): string;
}
export interface ModContext {
  readonly id: string; readonly version: string;
  /** Non-null for ZIP mods, null for normal runtime activation unless supplied by the host. */
  readonly package: ModPackageAssets | null;
  discover(): RuntimeDiscovery;
  inspect(id: RuntimeId): any;
  readonly classes: ClassRegistry;
  readonly systems: {
    register<T>(id: RuntimeId, value: T, options?: { version?: string; metadata?: Json;
      save?: (value: T) => Json; load?: (data: Json, value: T) => void }): () => void;
    get<T = any>(id: RuntimeId, range?: string): T;
  };
  readonly events: {
    on(name: string, fn: (...args: any[]) => void): () => void;
    emit(name: RuntimeId, ...args: any[]): void;
    onEngine(name: string, fn: (...args: any[]) => void): () => void;
  };
  hook(phase: HookPhase, fn: (...args: any[]) => void, options?: { priority?: number }): () => void;
  patch(systemId: RuntimeId, method: string, wrap: (next: (...args: any[]) => any, ...args: any[]) => any): () => void;
  defer(cleanup: Cleanup): Cleanup;
  readonly entities: {
    list<T extends RuntimeEntityValue = RuntimeEntityValue>(): T[];
    spawn<T extends RuntimeEntityValue = RuntimeEntityValue>(classId: RuntimeId, data?: any): T;
    destroy(instance: RuntimeEntityValue): boolean;
  };
  readonly physics: {
    move(entity: RuntimeEntityValue, dx: number, dy: number, dz: number): void;
    intersects(entity: any): boolean;
  };
  readonly dimensions: {
    create(id: RuntimeId, classId: RuntimeId, options?: Json): any;
    transition(id: RuntimeId, position?: [number, number, number]): Promise<RuntimeId>;
    current(): RuntimeId;
  };
  readonly workers: {
    register(name: string, spec: WorkerTaskSpec): string;
    submit<T = any>(type: string, options?: Record<string, any>): TaskHandle<T>;
    snapshot(): any;
  };
  readonly resources: { register<T>(id: RuntimeId, value: T, dispose: (value: T) => void): T; get<T = any>(id: RuntimeId): T };
  readonly audio: { play(kind: string, position?: number[] | null, definition?: any): void };
  readonly ui: { mount(element: HTMLElement, css?: string): ShadowRoot };
  readonly network: { register(id: RuntimeId, transport: DataTransport): { send(data: Json): void } };
  readonly bindings: { open(): BindingSession; connect(port: MessagePort): () => void };
}
/** CommonJS ZIP entrypoints receive this narrowed context. */
export interface PackagedModContext extends ModContext { readonly package: ModPackageAssets }
export interface RuntimeDiscovery {
  version: string;
  classes: ClassInfo[];
  systems: { id: RuntimeId; owner: string; version: string; metadata: Json }[];
  mods: { id: string; version: string; status: string; permissions: Capability[]; faults: number }[];
  dimensions: { id: RuntimeId; classId: RuntimeId | null; active: boolean }[];
  objects: { id: RuntimeId; classId: RuntimeId; owner: string }[];
  resources: RuntimeId[];
  hooks: HookPhase[];
}
export interface RuntimeHost {
  readonly extensions: ExtensionRuntimeManager;
  readonly version: string;
  readonly capabilities: readonly Capability[];
  readonly systems: Readonly<Record<RuntimeId, any>>;
  readonly diagnostics: { owner: string; phase: string; message: string; time: number }[];
  readonly classes: Omit<ClassRegistry, 'get' | 'release' | 'unregister'> & {
    get<T = any>(id: RuntimeId): Constructor<T> | undefined;
    describe(id: RuntimeId): ClassInfo;
    require<T = any>(id: RuntimeId, range?: string): Constructor<T>;
    release(instance: object, dispose?: boolean): boolean;
    unregister(id: RuntimeId, owner?: string): void;
  };
  readonly mods: {
    load(manifest: ModManifest, activate: (context: ModContext) => void | Cleanup | Promise<void | Cleanup>,
      approval: { trusted: boolean; grants?: Capability[]; packageAPI?: ModPackageAssets | null }): Promise<ModContext>;
    unload(id: string, options?: { cascade?: boolean; discardState?: boolean }): Promise<boolean>;
  };
  discover(): RuntimeDiscovery;
  inspect(id: RuntimeId): any;
}
declare global {
  const VoxelRuntime: RuntimeHost;
  interface Window { readonly VoxelRuntime: RuntimeHost }
}

/** Concrete shared traits; persist values, not just a profile name. */
export interface LifePersonality {
  label: string;
  aggression: number; courage: number; social: number; caution: number; loyalty: number;
}
export interface LifePersonalitySystem {
  profiles: Record<string, [number, number, number, number, number]>;
  register(id: string, values: [number, number, number, number, number]): void;
  create(seed: string | number, label?: string): LifePersonality;
  valid(value: unknown): boolean;
}
export type LifeActorKind = 'civilian' | 'guard' | 'trader' | 'golem' | 'bandit' | 'merchant' | 'threat' | 'rager';
export type LifeEventType = 'bandit_raid' | 'merchant_arrival' | 'celebration' | 'creature_threat' | 'guard_patrol' | 'special_trading_day';
export interface LifePoint { x: number; y: number; z: number }
export interface LifeSite extends LifePoint {
  id: string; kind: 'life_town' | 'bandit_outpost'; variant: number; seed: number; name: string;
}
export interface LifeActorSnapshot extends LifePoint {
  key: string; kind: LifeActorKind; town: string; home: LifePoint; personality: LifePersonality;
  health?: number; yaw?: number; equipment?: 'melee' | 'ranged' | 'leader'; event?: string;
  naturalFriendly?: boolean; tamed?: boolean; trust?: number; nextTrust?: number;
  ownerId?: string; mode?: 'follow' | 'stay'; angryUntil?: number; born?: number; expires?: number;
}
export interface LifeEvent {
  id: string; type: LifeEventType;
  phase: 'detection' | 'warning' | 'preparation' | 'attack' | 'active' | 'aftermath';
  remaining: number; duration: number; contribution: number; actors: LifeActorSnapshot[];
  focusKey?: string; success?: boolean;
}
export interface LifeTown {
  site: LifeSite; local: number; strictness: number; alarmUntil: number; supplies: number;
  aidDay: number; gift: string; cooldown: number; posts: LifePoint[];
  incidents: { at: number; delta: number; reason: string }[];
  members: (LifeActorSnapshot & { dead?: boolean; respawnAt?: number })[];
  event: LifeEvent | null;
}
export interface LifeTownsSystem {
  towns: Map<string, LifeTown>; readonly playerId: string; reputation: number; clock: number;
  activeMajor: string | null; nearby: LifeTown | null;
  title(): 'Traveler' | 'Heroic Knight' | 'Black Knight';
  hostile(townId: string): boolean;
  change(townId: string, delta: number, reason: string): void;
  actors(townId: string): LifeActorValue[];
}
export interface LifeEventDirectorSystem {
  labels: Record<LifeEventType, string>;
  start(townId: string, type: LifeEventType): boolean;
  cancel(town: LifeTown): void;
}

export type LifeActorValue = RuntimeEntityValue & LifeActorSnapshot & {
  health: number; maxHealth: number; dead?: boolean;
  hurt(amount: number, source: 'player' | string | object): void;
};
export interface LifeSitesSystem {
  locate(kind: LifeSite['kind']): LifeSite | null;
}
export interface RagerMountSystem {
  readonly riding: LifeActorValue | null;
  owns(actor: LifeActorValue): boolean;
  interact(actor: LifeActorValue): void;
  leave(safe?: boolean): boolean;
}
export interface LifeCombatSystem {
  list(): LifeActorValue[];
  faction(actor: object): 'player' | 'raider' | 'town' | 'wild' | 'neutral';
  valid(actor: unknown): boolean;
  enemy(actor: object, target: object): boolean;
}


export interface WorldModRequirement { id: string; version: string; hash?: string | null }
export interface WorldModProfile {
  version: 1;
  mods: WorldModRequirement[];
  builtins: { style: 'default' | 'retro' | 'nostalgic' | 'graphite' | 'custom';
    coordinates: boolean; explorer: boolean; ruler: boolean; shader?: string };
}
export interface WorldTemplateSummary {
  id: string; name: string; requirements: WorldModRequirement[]; created: number;
}
export interface WorldPacksSystem {
  readonly templates: WorldTemplateSummary[];
  defaults(): WorldModProfile;
  profile(data: any): WorldModProfile;
  validateProfile(profile: unknown): void;
  launch(data?: any, options?: {seed?: string; name?: string; type?: 'flat' | 'infinite';
    mode?: 'survival' | 'creative'; reload?: boolean; rules?: {structures: boolean; hostiles: boolean}}): Promise<boolean>;
  importFile(file: File): Promise<boolean>;
  createTemplate(id: string): Promise<string | false>;
  bundle(data: any): Promise<{blob: Blob; missing: string[]}>;
  exportData(data: any): Promise<boolean>;
  edit(worldId: string): Promise<void>;
  saveEdit(): Promise<void>;
}
