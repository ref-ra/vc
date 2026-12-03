const K=require('./kernel')();
exports.create=function(physics,world) {
  // Feet + three overlapping spheres: rotation-independent capsule approximation.
  // Native collectBoxes preserves slabs/stairs/custom-solid collision shapes.
  function blocked(pos,up,h=1.8,w=.3) {
    for(let t=w;t<h-w+.001;t+=Math.min(.3,h-2*w)) {
      const c=K.add(pos,K.scale(up,t));
      const boxes=physics.collectBoxes(c[0]-w,c[1]-w,c[2]-w,c[0]+w,c[1]+w,c[2]+w);
      for(let i=0;i<boxes.length;i+=6){let d=0;for(let a=0;a<3;a++){const q=c[a]-Math.max(boxes[i+a],Math.min(boxes[i+a+3],c[a]));d+=q*q;}if(d<(w-.001)**2)return true;}
    }return false;
  }
  function loaded(pos,up) {return [pos,K.add(pos,K.scale(up,1.8))].every(p=>world.isLoaded(Math.floor(p[0]),Math.floor(p[2])));}
  function move(pos,delta,up,step=false) {
    let p=pos.slice(),hit=false;const count=Math.max(1,Math.ceil(Math.hypot(...delta)/.12)),d=K.scale(delta,1/count);
    for(let i=0;i<count;i++) {
      const q=K.add(p,d);if(!loaded(q,up))return {position:p,hit:true};
      if(!blocked(q,up)){p=q;continue;}
      // A voxel planet is a staircase along rounded edges. Step in LOCAL up.
      let climbed=false;if(step)for(let h=.12;h<=1.081;h+=.12){const lift=K.scale(up,h),above=K.add(p,lift),next=K.add(q,lift);if(!blocked(above,up)&&!blocked(next,up)){p=next;climbed=true;break;}}
      if(!climbed){hit=true;break;}
    }return {position:p,hit};
  }
  return {blocked,move};
};
