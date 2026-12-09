/* Shared native land-actor swimming. Bounded shoreline search; no teleport,
   no global pathfinder, no second physics world and no aquatic-AI replacement. */
const LandWater={
  wet(o){return Physics.inFluid(o.x,o.y+Math.min(.2,o.h*.3),o.z,B.water);},
  clear(o,x,y,z){
    for(const xx of [floor(x-o.w),floor(x+o.w)])for(const zz of [floor(z-o.w),floor(z+o.w)])if(!world.isLoaded(xx,zz))return false;
    return !Physics.intersects({x,y,z,w:o.w,h:o.h});
  },
  surface(o){
    if(o.y<0&&DeepOcean.enabled())return SEA_LEVEL+Physics.fluidHeight(floor(o.x),SEA_LEVEL,floor(o.z),B.water);
    let y=floor(o.y+Math.min(.2,o.h*.3));for(let i=0;i<128&&y<127&&world.getBlock(floor(o.x),y+1,floor(o.z))===B.water;i++)y++;
    return y+Physics.fluidHeight(floor(o.x),y,floor(o.z),B.water);
  },
  shore(o,surface){
    const sx=floor(o.x),sz=floor(o.z),fy=surface-Math.min(.75,o.h*.65),queue=[{x:sx,z:sz,first:null}],seen=new Set([sx+','+sz]);
    for(let at=0;at<queue.length&&at<192;at++){
      const a=queue[at];
      for(const [dx,dz]of [[1,0],[0,1],[-1,0],[0,-1]]){
        const x=a.x+dx,z=a.z+dz,key=x+','+z;if(seen.has(key)||Math.abs(x-sx)>10||Math.abs(z-sz)>10||!world.isLoaded(x,z))continue;seen.add(key);
        const first=a.first||{x:x+.5,z:z+.5};
        if(Physics.inFluid(x+.5,surface-.2,z+.5,B.water)){
          if(this.clear(o,x+.5,fy,z+.5))queue.push({x,z,first});continue;
        }
        for(let y=floor(surface)-1;y<=Math.ceil(surface)+1;y++){
          const below=world.getDef(x,y-1,z),feet=world.getBlock(x,y,z);
          if(!below.solid||below.liquid||[B.lava,B.fire,B.cactus,B.water].includes(feet)||[B.lava,B.fire,B.cactus].includes(below.id)||y-fy>1.85||!this.clear(o,x+.5,y,z+.5))continue;
          return {...first,bank:a.first?null:{x:x+.5,y,z:z+.5}};
        }
      }
    }
    return null;
  },
  move(o,dt,speed,dx=0,dz=0,controlled=false){
    dt=clamp(dt,0,.05);
    // A bank kick can carry the actor above the water sample while it is
    // still below the bank top. Keep swimming until it actually lands dry;
    // switching to dry physics mid-kick drops it back into the water.
    if(o.onGround&&!this.wet(o)){this.dry(o);return;}
    const surface=this.surface(o);o.waterPlanTimer=(o.waterPlanTimer||0)-dt;
    if(!controlled&&o.waterPlanTimer<=0){o.waterPlanTimer=.8;o.waterRoute=this.shore(o,surface);}
    const route=!controlled&&o.waterRoute;
    if(route){dx=route.x-o.x;dz=route.z-o.z;}
    else if(!controlled&&Math.hypot(dx,dz)<.1){dx=-Math.sin(o.yaw||0);dz=-Math.cos(o.yaw||0);}
    const len=Math.hypot(dx,dz);if(len>.05){dx/=len;dz/=len;}
    const swimSpeed=Math.min(3,speed*.7),k=1-Math.exp(-7*dt);o.vx=lerp(o.vx||0,dx*swimSpeed,k);o.vz=lerp(o.vz||0,dz*swimSpeed,k);
    const targetY=surface-Math.min(.75,o.h*.65);
    o.waterLift=Math.max(0,(o.waterLift||0)-dt);o.waterJumpCooldown=Math.max(0,(o.waterJumpCooldown||0)-dt);
    const bank=route?.bank;
    // A swimmer is not onGround: requiring that flag to jump locks it against
    // an ordinary bank forever. Kick only toward verified, clear dry footing.
    if(o.waterJumpCooldown<=0&&len>.05){
      const candidate=bank||((o.hitX||o.hitZ)?this.shore(o,surface)?.bank:null);
      if(candidate&&Math.hypot(candidate.x-o.x,candidate.z-o.z)<1.9&&this.clear(o,o.x,candidate.y,o.z)){
        o.waterLift=.55;o.waterJumpCooldown=.7;o.vy=6;
      }
    }
    if(o.waterLift<=0)o.vy=Motion.damp(o.vy||0,clamp((targetY-o.y)*5,-1.8,3.2),7,dt);
    else o.vy=Math.max(1.5,o.vy-8*dt);
    o.noStep=true;Physics.move(o,o.vx*dt,o.vy*dt,o.vz*dt);o.fallStart=o.y;
    if(Math.hypot(o.vx,o.vz)>.05)o.yaw=Motion.angle(o.yaw||0,Math.atan2(-o.vx,-o.vz),7,dt);
    if((o.hitX||o.hitZ)&&!route&&!controlled){o.yaw=(o.yaw||0)+dt*2;o.waterPlanTimer=Math.min(o.waterPlanTimer,.15);}
  },
  dry(o){o.noStep=false;o.waterRoute=null;o.waterPlanTimer=0;o.waterLift=0;}
};
