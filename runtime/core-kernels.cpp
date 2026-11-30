// Built-in game compute kernels. No mod loader, libc, imports or threads.
// Precompiled bytes are embedded in index.html and used by native workers.
using u32 = unsigned int;
using u8 = unsigned char;
extern "C" unsigned char __heap_base;
extern "C" u32 scratch(){return (reinterpret_cast<u32>(&__heap_base)+15u)&~15u;}

extern "C" u32 encode_rle(const u8* input,u32 length,u32* output){
  if(!length)return 0;
  u32 value=input[0],count=0,n=0;
  for(u32 i=0;i<length;i++){
    if(input[i]==value&&count<65535u)++count;
    else{output[n++]=value;output[n++]=count;value=input[i];count=1;}
  }
  output[n++]=value;output[n++]=count;return n;
}

extern "C" int mesh_normals(const float* p,u32 vertices,const u32* idx,u32 indices,float* out,double* bounds){
  if(!vertices||indices%3u)return 0;
  for(u32 i=0;i<vertices*3u;i++)out[i]=0;
  for(u32 i=0;i<indices;i+=3){
    if(idx[i]>=vertices||idx[i+1]>=vertices||idx[i+2]>=vertices)return 0;
    const u32 a=idx[i]*3u,c=idx[i+1]*3u,d=idx[i+2]*3u;
    const double ax=double(p[d])-p[c],ay=double(p[d+1])-p[c+1],az=double(p[d+2])-p[c+2];
    const double bx=double(p[a])-p[c],by=double(p[a+1])-p[c+1],bz=double(p[a+2])-p[c+2];
    const double nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
    const u32 offsets[3]={a,c,d};
    for(u32 j=0;j<3;j++){const u32 k=offsets[j];out[k]=float(double(out[k])+nx);out[k+1]=float(double(out[k+1])+ny);out[k+2]=float(double(out[k+2])+nz);}
  }
  for(u32 j=0;j<3;j++){bounds[j]=__builtin_inf();bounds[j+3]=-__builtin_inf();}
  for(u32 i=0;i<vertices*3u;i+=3){
    const double nx=out[i],ny=out[i+1],nz=out[i+2];
    // Voxel faces are overwhelmingly axis-aligned: exact unit normalization
    // without sqrt/divides. Non-axis plant/liquid/custom faces keep full math.
    if(nx==0&&ny==0){out[i+2]=nz<0?-1.0f:nz>0?1.0f:0.0f;}
    else if(nx==0&&nz==0){out[i+1]=ny<0?-1.0f:1.0f;}
    else if(ny==0&&nz==0){out[i]=nx<0?-1.0f:1.0f;}
    else{double length=__builtin_sqrt(nx*nx+ny*ny+nz*nz);if(!length)length=1;for(u32 j=0;j<3;j++)out[i+j]=float(double(out[i+j])/length);}
    for(u32 j=0;j<3;j++){
      const double v=p[i+j];if(v<bounds[j])bounds[j]=v;if(v>bounds[j+3])bounds[j+3]=v;
    }
  }
  return 1;
}
