/* Pure block frame; embedded verbatim in worker jobs. Geometry stays Cartesian.
   Canonical block +Y follows local gravity, +X follows the face's U axis.
   Texture coordinates are transformed too, not just the top/bottom tile IDs. */
module.exports = function blockFrame(frames, face) {
 const [up, right] = frames[face];
 const back = [right[1]*up[2]-right[2]*up[1],right[2]*up[0]-right[0]*up[2],right[0]*up[1]-right[1]*up[0]];
 const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 return {
  face(normal) {
   const n=[dot(normal,right),dot(normal,up),dot(normal,back)];
   const axis=n.findIndex(v=>Math.abs(v)>.5);
   return axis*2+(n[axis]<0?1:0);
  },
  uv(vertex, face) {
   const p=vertex.map(v=>v-.5),x=dot(p,right)+.5,y=dot(p,up)+.5,z=dot(p,back)+.5;
   return face===0?[1-z,y]:face===1?[z,y]:face===2?[x,1-z]:face===3?[x,z]:face===4?[x,y]:[1-x,y];
  }
 };
};
