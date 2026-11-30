/** Language-neutral extension contract v1. Trusted code, not a sandbox. */
import type {
  Capability,
  Json,
  ModContext,
  ModPackageAssets,
  RuntimeHost,
  Cleanup,
} from "./runtime";
export interface ExtensionManifest {
  format: "voxelcraft-extension";
  formatVersion: 1;
  id: string;
  version: string;
  api: string;
  runtime: string;
  entry: string;
  modules?: string[];
  /** Raw WASM import namespaces; associated package files belong in modules. */
  requiredModules?: string[];
  capabilities: Capability[];
  dependencies?: Record<string, string>;
  requiredFeatures?: ("wasm" | "workers" | "sharedMemory" | "pthreads")[];
  resources?: {
    memoryPages?: number;
    bufferBytes?: number;
    moduleBytes?: number;
  };
  execution?: {
    thread?: "auto" | "worker" | "main";
    fallback?: "reject" | "main";
    timeoutMs?: number;
  };
  /** Adapter-specific, validated by adapter.validate(). WASM options below. */
  runtimeOptions?: { [key: string]: Json };
}
export interface WasmOptions {
  format?: "raw" | "emscripten";
  initialPages?: number;
  factory?: string;
  binary?: string;
}
export interface ResolvedExtensionManifest extends Omit<
  ExtensionManifest,
  | "modules"
  | "requiredModules"
  | "dependencies"
  | "requiredFeatures"
  | "resources"
  | "execution"
  | "runtimeOptions"
> {
  modules: string[];
  requiredModules: string[];
  dependencies: Record<string, string>;
  requiredFeatures: NonNullable<ExtensionManifest["requiredFeatures"]>;
  resources: Required<NonNullable<ExtensionManifest["resources"]>>;
  execution: Required<NonNullable<ExtensionManifest["execution"]>>;
  runtimeOptions: { [key: string]: Json };
}
export interface BridgeRequest {
  method: string;
  params?: Json;
}
export type BridgeResult =
  { ok: true; value: Json } | { ok: false; error: string };
export interface ExtensionBridgeSession {
  readonly version: 1;
  request(message: BridgeRequest): Promise<Json>;
  batch(messages: BridgeRequest[]): Promise<BridgeResult[]>;
  close(): void;
}
export interface ExtensionBuffers {
  /** Copies input into a new owned buffer. shared requires cross-origin isolation. */
  create(
    value: number | ArrayBuffer | ArrayBufferView,
    options?: { shared?: boolean },
  ): string;
  retain(id: string): string;
  copy(id: string): Uint8Array;
  shared(id: string): SharedArrayBuffer;
  release(id: string): void;
  snapshot(): { bytes: number; peak: number; count: number };
}
export type WorkloadBuffer = (
  | { resource: string }
  | { data: ArrayBuffer | ArrayBufferView }
  | { byteLength: number }
) & { output?: boolean };
export interface ExtensionWorkload {
  export: string;
  /** Raw WASM: finite numbers or {buffer:index}. Other adapters may use JSON DTOs. */
  args?: Json[];
  buffers?: WorkloadBuffer[];
}
export interface ExtensionResult {
  value: number | bigint | null;
  buffers: (Uint8Array | null)[];
  signals: { code: number; value: number }[];
  bridge: BridgeResult[];
  memoryBytes: number;
}
export type ExtensionPriority =
  "critical" | "high" | "normal" | "low" | "background" | 0 | 1 | 2 | 3 | 4;
export interface ExtensionTask<T> {
  promise: Promise<T>;
  cancel(): boolean;
  setPriority(priority: ExtensionPriority, distance?: number): void;
}
export interface ExtensionTaskOptions {
  priority?: ExtensionPriority;
  timeout?: number;
}
export interface ExtensionSession {
  readonly id: string;
  readonly version: string;
  readonly execution: "main" | "worker";
  readonly exports: readonly string[];
  readonly bridge: ExtensionBridgeSession;
  readonly buffers: ExtensionBuffers;
  submit<T = ExtensionResult>(
    request: ExtensionWorkload,
    options?: ExtensionTaskOptions,
  ): ExtensionTask<T>;
  call<T = ExtensionResult>(
    name: string,
    args?: Json[],
    options?: ExtensionTaskOptions,
  ): Promise<T>;
  snapshot(): ExtensionInfo;
  unload(): Promise<boolean>;
}
export interface ExtensionInfo {
  id: string;
  version: string;
  runtime: string;
  execution: string;
  status: string;
  pending: number;
  completed: number;
  failed: number;
  memoryBytes: number;
  lastMs: number | null;
  lastError: string | null;
  resources: { bytes: number; peak: number; count: number } | null;
  worker: any;
}
export interface ExtensionAdapterSession {
  exports?: string[];
  memoryBytes?: number;
  execute(
    request: {
      op: "call";
      export: string;
      args: Json[];
      buffers: { data: Uint8Array; output: boolean }[];
    },
    options: {
      priority?: ExtensionPriority;
      timeout?: number;
      transfer: ArrayBuffer[];
      signal: AbortSignal;
    },
  ): any;
  dispose(): void | Promise<void>;
}
export interface ExtensionLoadOptions {
  trusted: true;
  grants: Capability[];
  assets?:
    Record<string, string | ArrayBuffer | ArrayBufferView> | ModPackageAssets;
  packageAPI?: ModPackageAssets;
  /** Main-thread raw WASM only; worker imports are the fixed vc ABI. */
  imports?: WebAssembly.Imports;
  /** JavaScript adapter entrypoint, not a source-code compiler. */
  factory?: (
    environment: ExtensionAdapterEnvironment,
  ) => ExtensionAdapterSession | Promise<ExtensionAdapterSession>;
}
export interface ExtensionAdapterEnvironment {
  manifest: ResolvedExtensionManifest;
  assets: Record<string, Uint8Array>;
  ctx: ModContext;
  bridge: ExtensionBridgeSession;
  resources: ExtensionBuffers;
  execution: "main" | "worker";
  options: ExtensionLoadOptions;
  signal: AbortSignal;
  /** Register emergency cleanup before initialization awaits. */
  own(cleanup: Cleanup): void;
}
export interface LanguageRuntimeAdapter {
  detect(): {
    supported: boolean;
    worker?: boolean;
    defaultThread?: "main" | "worker";
    [feature: string]: unknown;
  };
  validate?(manifest: ResolvedExtensionManifest): void;
  create(
    environment: ExtensionAdapterEnvironment,
  ): ExtensionAdapterSession | Promise<ExtensionAdapterSession>;
}
export interface ExtensionRuntimeManager {
  readonly runtime: RuntimeHost;
  readonly limits: Readonly<{
    extensions: number;
    workers: number;
    memoryPages: number;
    moduleBytes: number;
    bufferBytes: number;
  }>;
  readonly diagnostics: readonly {
    id: string;
    phase: string;
    message: string;
    time: number;
  }[];
  registerAdapter(id: string, adapter: LanguageRuntimeAdapter): () => void;
  capabilities(): any;
  validate(manifest: ExtensionManifest): ResolvedExtensionManifest;
  load(
    manifest: ExtensionManifest,
    options: ExtensionLoadOptions,
  ): Promise<ExtensionSession>;
  unload(
    id: string,
    options?: { cascade?: boolean; discardState?: boolean },
  ): Promise<boolean>;
  snapshot(): {
    version: 1;
    builtInCompute: unknown;
    limits: ExtensionRuntimeManager["limits"];
    capabilities: any;
    extensions: ExtensionInfo[];
    resources: { owners: number; resources: number; bytes: number };
    diagnostics: any[];
  };
  suspend(): void;
  readonly resources: {
    snapshot(): { owners: number; resources: number; bytes: number };
  };
  readonly bridge: {
    register(
      name: string,
      permissions: Capability[],
      handler: (
        state: { ctx: ModContext; manifest: ResolvedExtensionManifest },
        params: Json,
      ) => Json | void | Promise<Json | void>,
    ): () => void;
  };
}
