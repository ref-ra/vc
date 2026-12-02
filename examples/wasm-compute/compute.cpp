// Freestanding C++17. No libc, filesystem, native installation or browser SDK.
// Emscripten can compile the same source; see build.sh and README.md.
using u32 = unsigned int;
using u8 = unsigned char;
#ifndef __EMSCRIPTEN__
extern "C" unsigned char __heap_base;
static u32 top = 0;

// Small LIFO allocator for the example's bounded per-call temporary buffers.
// Production extensions should use their toolchain's allocator.
extern "C" void* malloc(__SIZE_TYPE__ size) {
  if (!top) top = (reinterpret_cast<u32>(&__heap_base) + 15u) & ~15u;
  const u32 base=top, next=(base+16u+static_cast<u32>(size)+15u)&~15u;
  if(next<base) return nullptr;
  const u32 capacity=__builtin_wasm_memory_size(0)*65536u;
  if(next>capacity && __builtin_wasm_memory_grow(0,(next-capacity+65535u)/65536u)==static_cast<__SIZE_TYPE__>(-1))return nullptr;
  *reinterpret_cast<u32*>(base)=base;
  top=next;return reinterpret_cast<void*>(base+16u);
}
extern "C" void free(void* ptr) { if(ptr)top=*reinterpret_cast<u32*>(reinterpret_cast<u32>(ptr)-16u); }

#endif

#ifdef __EMSCRIPTEN__
extern "C" void vc_signal(int code,double value);
extern "C" int vc_command(const char* json,u32 length);
#else
extern "C" __attribute__((import_module("vc"),import_name("signal"))) void vc_signal(int code,double value);
extern "C" __attribute__((import_module("vc"),import_name("command"))) int vc_command(const char* json,u32 length);

#endif

extern "C" int add(int a,int b){return a+b;}

// Count block IDs from an immutable snapshot. Does not mutate the actual world.
extern "C" u32 histogram(const u8* blocks,u32 length,u32* counts){
  for(u32 i=0;i<256;i++)counts[i]=0;
  for(u32 i=0;i<length;i++)++counts[blocks[i]];
  vc_signal(1,static_cast<double>(length));return length;
}

// CPU workload for off-thread execution; never invoke huge values on main.
extern "C" u32 checksum(u32 rounds){
  u32 hash=2166136261u;for(u32 i=0;i<rounds;i++)hash=(hash^i)*16777619u;return hash;
}

// Explicit asynchronous API command. Main applies the command after this export
// returns. Its structured result is returned to the JavaScript coordinator.
extern "C" int inspect_world(){
  static const char request[]="{\"method\":\"core.world.read\",\"params\":{\"positions\":[[0,63,0]]}}";
  return vc_command(request,sizeof(request)-1);
}
extern "C" int grow(u32 pages){return __builtin_wasm_memory_grow(0,pages);}
extern "C" void trap(){__builtin_trap();}
extern "C" void vc_shutdown(){}
