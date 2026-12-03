/* Unbounded-Y voxel DDA. The native raycaster stops at its flat chunk height. */
module.exports=function(block,defs,origin,direction,reach,hitLiquid=false){
 if(!origin.concat(direction,[reach]).every(Number.isFinite)||reach<0)return null;
 const cell=origin.map(Math.floor),step=direction.map(Math.sign),delta=direction.map(n=>n?Math.abs(1/n):Infinity),next=direction.map((n,i)=>n?((step[i]>0?cell[i]+1-origin[i]:origin[i]-cell[i])*delta[i]):Infinity);let dist=0,face=2;
 for(let i=0;i<512&&dist<=reach;i++){
  const id=block(...cell),def=defs[id];if(id&&def&&(!def.liquid||hitLiquid))return {x:cell[0],y:cell[1],z:cell[2],face,dist,px:origin[0]+direction[0]*dist,py:origin[1]+direction[1]*dist,pz:origin[2]+direction[2]*dist};
  const axis=next[0]<next[1]&&next[0]<next[2]?0:next[1]<next[2]?1:2;if(!Number.isFinite(next[axis]))break;cell[axis]+=step[axis];dist=next[axis];next[axis]+=delta[axis];face=axis*2+(step[axis]>0?1:0);
 }return null;
};
