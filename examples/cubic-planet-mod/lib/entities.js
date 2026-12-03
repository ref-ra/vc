module.exports=function(ctx,E,active,get){
 const T=E.THREE,Base=ctx.classes.get('engine:RuntimeEntity');
 ctx.classes.register('cubic_planet:Traveler',class Traveler extends Base{
  constructor(d={}){super(d);this.kind=['grazer','sentinel','drop','projectile'].includes(d.kind)?d.kind:'grazer';this.health=Number.isFinite(d.health)?Math.max(1,Math.min(20,d.health)):8;this.stack=d.stack||null;this.age=Number.isFinite(d.age)?d.age:0;this.heading=Number.isFinite(d.heading)?d.heading:1;this.w=.45;this.h=.9;this.solid=false;this.velocity=new T.Vector3(d.vx||0,d.vy||0,d.vz||0);this.mesh=new T.Group();
   const color=this.kind==='sentinel'?0x94597b:this.kind==='grazer'?0xd2d8bb:this.kind==='projectile'?0xffdf75:0xe1bc62;
   const g=new T.BoxGeometry(this.kind==='drop'?.25:.7,this.kind==='drop'?.25:.6,this.kind==='drop'?.25:1),m=new T.MeshLambertMaterial({color});const body=new T.Mesh(g,m);body.position.y=.45;this.mesh.add(body);if(this.kind==='grazer'||this.kind==='sentinel')for(const side of [-1,1]){const eye=new T.Mesh(new T.BoxGeometry(.12,.12,.12),new T.MeshBasicMaterial({color:0x161c18}));eye.position.set(side*.22,.7,-.52);this.mesh.add(eye);}
  }
  bounds(){return [this.x-.55,this.y-.55,this.z-.55,this.x+.55,this.y+1,this.z+.55];}
  update(dt){if(!active())return;const {W,G}=get(),p=E.player;dt=Math.min(.05,Math.max(0,dt));this.age+=dt;const n=new T.Vector3(...W.state.kernel.normal([this.x,this.y,this.z])),to=new T.Vector3(p.x-this.x,p.y-this.y,p.z-this.z),distance=to.length();if(this.kind==='drop'&&distance<1.8&&this.age>1&&this.stack){const left=E.Inventory.add(p.inventory,this.stack);if(!left){ctx.entities.destroy(this);E.HUD.refreshHotbar();return;}this.stack.count=left;}
   if(this.kind==='projectile'){const old=new T.Vector3(this.x,this.y,this.z);this.velocity.addScaledVector(n,-12*dt);this.x+=this.velocity.x*dt;this.y+=this.velocity.y*dt;this.z+=this.velocity.z*dt;if(W.block(this.x,this.y,this.z)||this.age>8){ctx.entities.destroy(this);return;}for(const e of ctx.entities.list())if(e!==this&&e.kind==='sentinel'&&Math.hypot(e.x-this.x,e.y-this.y,e.z-this.z)<1)e.hurt(4);return;}
   if(distance<90&&(this.kind==='grazer'||this.kind==='sentinel')){let tangent=this.kind==='sentinel'&&distance<22?to:new T.Vector3(Math.sin(this.heading+this.age*.12),.2,Math.cos(this.heading+this.age*.12));tangent.addScaledVector(n,-tangent.dot(n)).normalize();const radial=this.velocity.dot(n);this.velocity.lerp(tangent.multiplyScalar(this.kind==='sentinel'?2.4:1),1-Math.exp(-4*dt));this.velocity.addScaledVector(n,radial-this.velocity.dot(n));if(this.kind==='sentinel'&&distance<1.8&&Math.floor(this.age*2)!==this.lastAttack){this.lastAttack=Math.floor(this.age*2);E.Player.damage(2,'was caught by a planetary sentinel');}}
   this.velocity.addScaledVector(n,-32*dt);const grounded=G.stepBody(this,this.velocity,n,dt,.9);if(grounded&&(this.kind==='grazer'||this.kind==='sentinel')&&this.velocity.length()<.3)this.velocity.addScaledVector(n,4);
   this.mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),n);if(this.age>300&&this.kind==='drop')ctx.entities.destroy(this);
  }
  hurt(amount){this.health-=Number.isFinite(amount)?Math.max(0,amount):1;if(this.health<=0){ctx.entities.destroy(this);}}
  interact({action}){if(action==='attack'){const item=E.Player.held(),def=item&&E.Items.get(item.name);this.hurt(def?.damage||1);if(def?.tool)E.Inventory.damageHeldTool();}}
  serialize(){return {...super.serialize(),kind:this.kind,health:this.health,stack:this.stack,age:this.age,heading:this.heading,vx:this.velocity.x,vy:this.velocity.y,vz:this.velocity.z};}
 });
 function drop(x,y,z,stack,vx=0,vy=0,vz=0){if(!stack||!E.Items.get(stack.name)||ctx.entities.list().length>=120)return null;return ctx.entities.spawn('cubic_planet:Traveler',{kind:'drop',x,y,z,stack:{...stack},vx,vy,vz});}
 return {drop,spawn(kind,pos){return ctx.entities.spawn('cubic_planet:Traveler',{kind,x:pos[0],y:pos[1],z:pos[2],heading:Math.random()*6.28});}};
};
