/* Right-handed face frames, shared Cartesian space; no teleport seams. */
const faces=[
 {name:'Top',n:[0,1,0],u:[1,0,0],v:[0,0,-1]},
 {name:'Bottom',n:[0,-1,0],u:[1,0,0],v:[0,0,1]},
 {name:'Front',n:[0,0,1],u:[1,0,0],v:[0,1,0]},
 {name:'Back',n:[0,0,-1],u:[-1,0,0],v:[0,1,0]},
 {name:'Left',n:[-1,0,0],u:[0,0,1],v:[0,1,0]},
 {name:'Right',n:[1,0,0],u:[0,0,-1],v:[0,1,0]}
];
const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0),add=(a,b)=>a.map((n,i)=>n+b[i]),mul=(a,s)=>a.map(n=>n*s),norm=a=>mul(a,1/(Math.hypot(...a)||1));
function local(face,u,v,h){const f=faces[typeof face==='string'?faces.findIndex(f=>f.name===face):face];if(!f)throw Error('Unknown planet face');return add(mul(f.n,h),add(mul(f.u,u),mul(f.v,v)));}
function faceAt(p){const a=p.map(Math.abs),m=Math.max(...a);return a[1]===m?(p[1]>=0?0:1):a[2]===m?(p[2]>=0?2:3):(p[0]>=0?5:4);}
function project(p){const face=faceAt(p),f=faces[face];return {face,u:dot(p,f.u),v:dot(p,f.v),h:dot(p,f.n),normal:f.n.slice()};}
function rounded(face,u,v,r,round=0){const p=local(face,u,v,r),b=r-round,q=p.map(n=>Math.max(-b,Math.min(b,n))),d=p.map((n,i)=>n-q[i]);return add(q,mul(norm(d),round));}
// Fold a point beyond a face edge while preserving distance and heading.
// Useful for navigation/preview; physics never teleports through this mapping.
function fold(face,u,v,r){let p=local(face,u,v,r);for(let i=0;i<6;i++){const f=project(p);if(Math.abs(f.u)<=r&&Math.abs(f.v)<=r)return f;const over=Math.max(Math.abs(f.u),Math.abs(f.v))-r,n=faces[f.face].n;p=add(p,mul(n,-over));}return project(p);}
module.exports={faces,dot,add,mul,norm,local,project,faceAt,rounded,fold};
