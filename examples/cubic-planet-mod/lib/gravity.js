/* Cartesian capsule versus Cartesian voxels, with a continuously transported frame. */
module.exports=function(E,W){
 const T=E.THREE,p=E.player,V=a=>new T.Vector3(...a),state={up:new T.Vector3(0,1,0),forward:new T.Vector3(0,0,-1),velocity:new T.Vector3(),pitch:0,ground:false,fall:0,initialized:false,jumpBuffer:0,coyote:0,jumpHeld:false};
 const vec=o=>new T.Vector3(o.x,o.y,o.z),solid=(x,y,z)=>E.Blocks.byId[W.block(x,y,z)]?.solid;
 function initialize(data){p.h=1.8;p.eyeHeight=1.62;p.lowPose=p.swimming=false;state.up.copy(V(W.state.kernel.normal([p.x,p.y,p.z])));const candidate=data?.forward;if(Array.isArray(candidate)&&candidate.length===3&&candidate.every(Number.isFinite))state.forward.fromArray(candidate);else state.forward.fromArray(W.state.kernel.frames[W.state.config.start][2]).negate();state.forward.addScaledVector(state.up,-state.forward.dot(state.up));if(state.forward.lengthSq()<.001)state.forward.set(0,0,1).cross(state.up);state.forward.normalize();state.velocity.set(0,0,0);state.pitch=Number.isFinite(data?.pitch)?Math.max(-1.5,Math.min(1.5,data.pitch)):0;state.initialized=true;state.ground=false;state.fall=0;state.jumpBuffer=state.coyote=0;state.jumpHeld=false;}
 function eye(){return vec(p).addScaledVector(state.up,p.eyeHeight||1.62).toArray();}
 function look(){return state.forward.clone().multiplyScalar(Math.cos(state.pitch)).addScaledVector(state.up,Math.sin(state.pitch)).normalize().toArray();}
 function collide(pos,up,velocity,radius=.29,height=1.8){
  let ground=false;const foot=pos.clone();for(let iteration=0;iteration<4;iteration++){
   let moved=false;for(const h of [radius,height*.5,height-radius]){const center=pos.clone().addScaledVector(up,h);
    for(let x=Math.floor(center.x-radius);x<=Math.floor(center.x+radius);x++)for(let y=Math.floor(center.y-radius);y<=Math.floor(center.y+radius);y++)for(let z=Math.floor(center.z-radius);z<=Math.floor(center.z+radius);z++){
     if(!solid(x,y,z))continue;center.copy(pos).addScaledVector(up,h);const closest=new T.Vector3(Math.max(x,Math.min(x+1,center.x)),Math.max(y,Math.min(y+1,center.y)),Math.max(z,Math.min(z+1,center.z))),delta=center.clone().sub(closest),len=delta.length();if(len>=radius)continue;if(len<.00001){const distances=[center.x-x,x+1-center.x,center.y-y,y+1-center.y,center.z-z,z+1-center.z],i=distances.indexOf(Math.min(...distances));delta.set(0,0,0).setComponent(Math.floor(i/2),i%2?1:-1);pos.addScaledVector(delta,radius+distances[i]+.0001);}else{delta.multiplyScalar(1/len);pos.addScaledVector(delta,radius-len+.0001);}const vn=velocity.dot(delta);if(vn<0)velocity.addScaledVector(delta,-vn);if(delta.dot(up)>.45)ground=true;moved=true;
    }
   }if(!moved)break;
  }return {ground,correction:pos.distanceTo(foot)};
 }
 function stepBody(body,velocity,up,dt,height=1.8){const pos=vec(body),steps=Math.max(1,Math.ceil(velocity.length()*dt/.12));let ground=false;
  for(let i=0;i<steps;i++){pos.addScaledVector(velocity,dt/steps);const result=collide(pos,up,velocity,.29,height);ground=ground||result.ground;}
  body.x=pos.x;body.y=pos.y;body.z=pos.z;return ground;
 }
 function update(dt){dt=Math.max(0,Math.min(.05,dt));if(!state.initialized)initialize();if(p.dead)return;const keys=E.Input.keys,controls=E.Input.active(),target=V(W.state.kernel.normal([p.x,p.y,p.z])),rotation=new T.Quaternion().setFromUnitVectors(state.up,target);
  // Transport heading through the frame change; velocity stays Cartesian.
  // Position is never remapped, wrapped or teleported at an edge/corner.
  state.forward.applyQuaternion(rotation).normalize();state.up.copy(target);
  const [dx,dy]=E.Input.consumeMouse();if(controls){state.forward.applyAxisAngle(state.up,-dx*.0022*E.Settings.value.sensitivity);state.pitch=Math.max(-1.5,Math.min(1.5,state.pitch-dy*.0022*E.Settings.value.sensitivity));}
  const right=state.forward.clone().cross(state.up).normalize();let x=controls?(E.TouchControls.moveX||0)+(keys.KeyD?1:0)-(keys.KeyA?1:0):0,z=controls?(E.TouchControls.moveZ||0)+(keys.KeyW?1:0)-(keys.KeyS?1:0):0;
  if(E.Input.wheel&&controls){p.hotbar=((p.hotbar+E.Input.wheel)%9+9)%9;E.HUD.refreshHotbar();}E.Input.wheel=0;
  p.sprinting=controls&&(keys.ControlLeft||keys.ControlRight)&&z>0;p.sneaking=controls&&(keys.ShiftLeft||keys.ShiftRight);const feet=vec(p).addScaledVector(state.up,.35),ey=V(eye());p.inWater=W.block(feet.x,feet.y,feet.z)===W.ids.water;p.headInWater=W.block(ey.x,ey.y,ey.z)===W.ids.water;p.inLava=W.block(feet.x,feet.y,feet.z)===W.ids.lava;
  const desired=state.forward.clone().multiplyScalar(z).addScaledVector(right,x);if(desired.length()>1)desired.normalize();desired.multiplyScalar(p.inWater?3:p.sneaking?2:p.sprinting?7:4.4);
  const radial=state.velocity.dot(state.up),tangent=state.velocity.clone().addScaledVector(state.up,-radial),blend=1-Math.exp(-(state.ground?16:5)*dt);tangent.lerp(desired,blend);state.velocity.copy(tangent).addScaledVector(state.up,radial);
  const jump=!!(controls&&keys.Space);
  if(jump&&!state.jumpHeld)state.jumpBuffer=.14;else state.jumpBuffer=Math.max(0,state.jumpBuffer-dt);
  state.jumpHeld=jump;
  // Probe the tiny contact skin without moving the real body. Coyote time and
  // input buffering prevent a brief edge/contact gap from swallowing a press.
  if(!state.ground&&state.velocity.dot(state.up)<=0){const probe=vec(p).addScaledVector(state.up,-.045);state.ground=collide(probe,state.up,state.velocity.clone()).ground;}
  state.coyote=state.ground ? .10 : Math.max(0,state.coyote-dt);
  const gravity=p.inWater?6:W.state.boots?40:32;if(p.flying&&E.Player.isCreative()){state.velocity.addScaledVector(state.up,((jump?7:0)-(p.sneaking?7:0)-radial)*(1-Math.exp(-12*dt)));}
  else{if((state.jumpBuffer>0&&state.coyote>0)||(jump&&p.inWater)){
   // 1.65-block ballistic apex leaves clearance at both 20 and 60 Hz, even
   // with Heavy Boots. 8.4 at gravity 32 had barely a one-block ideal apex.
   state.velocity.addScaledVector(state.up,(p.inWater?4:Math.sqrt(2*gravity*1.65))-state.velocity.dot(state.up));
   state.ground=false;state.jumpBuffer=state.coyote=0;
  }state.velocity.addScaledVector(state.up,-gravity*dt);}
  const before=state.velocity.dot(state.up),wasGround=state.ground;state.ground=stepBody(p,state.velocity,state.up,dt);p.onGround=state.ground;p.vx=state.velocity.x;p.vy=state.velocity.y;p.vz=state.velocity.z;p.pitch=state.pitch;p.yaw=Math.atan2(-state.forward.x,-state.forward.z);
  if(!state.ground)state.fall=Math.max(state.fall,-before);else{if(!wasGround&&state.fall>14&&!p.inWater&&!p.flying)E.Player.damage(Math.floor((state.fall-14)*.65),'fell on a planetary surface');state.fall=0;}
  if(p.inLava)E.Player.damage(1,'burned in planetary lava');if(vec(p).length()>Math.max(16384,W.state.config.size*16))respawn();
  if(p.inWater)state.velocity.multiplyScalar(Math.exp(-1.7*dt));
 }
 function camera(dt){if(!state.initialized)initialize();const forward=V(look()),right=forward.clone().cross(state.up).normalize(),up=right.clone().cross(forward).normalize(),matrix=new T.Matrix4().makeBasis(right,up,forward.clone().negate()),q=new T.Quaternion().setFromRotationMatrix(matrix),camera=E.Game.camera;
  camera.up.copy(state.up);camera.quaternion.slerp(q,1-Math.exp(-14*Math.min(.1,Math.max(dt,.001))));camera.position.fromArray(eye());if(E.Settings.value.thirdPerson)camera.position.addScaledVector(forward,-4);
  camera.far=Math.max(10000,vec(p).length()+W.state.config.size*2);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  // No upright first-person limb is allowed to remain floating through the view.
  E.Avatar.hand.visible=E.Avatar.offHand.visible=E.Avatar.root.visible=false;
 }
 function spawn(face=W.state.config.start){const k=W.state.kernel,at=k.point(face,0,0,3),up=V(k.normal(at));let pos=V(at);for(let i=0;i<12;i++){const vel=new T.Vector3();if(!collide(pos,up,vel).correction)break;pos.addScaledVector(up,.5);}return pos.toArray();}
 function respawn(){const at=spawn();[p.x,p.y,p.z]=at;[p.vx,p.vy,p.vz]=[0,0,0];p.dead=false;p.health=20;p.hunger=20;p.saturation=5;p.exhaustion=0;p.damageTimer=0;p.air=300;p.fire=0;p.flying=false;p.spawn=at.slice();document.getElementById('death')?.classList.add('hidden');initialize();E.Input.lock();}
 function snapshot(){return {up:state.up.toArray(),forward:state.forward.toArray(),pitch:state.pitch};}
 return {state,initialize,update,camera,eye,look,spawn,respawn,snapshot,stepBody,collide};
};
