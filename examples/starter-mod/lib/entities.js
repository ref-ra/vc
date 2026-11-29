module.exports = function(ctx) {
  const THREE = ctx.systems.get('engine:THREE');
  const Entity = ctx.classes.get('engine:RuntimeEntity');
  ctx.classes.register('starter:Beacon',class Beacon extends Entity {
    constructor(data={}) {
      super(data); this.solid=true; this.color=Number.isInteger(data.color)?((data.color%3)+3)%3:0;
      this.mesh=new THREE.Group();
      const column=new THREE.Mesh(new THREE.BoxGeometry(.6,1,.6),new THREE.MeshBasicMaterial({color:[0x6fe6d0,0xffce75,0xbca5ff][this.color%3]}));
      column.position.y=.5; this.mesh.add(column); this.column=column;
    }
    animate(dt) { this.column.rotation.y+=dt; }
    interact({action}) { if(action==='use') { this.color=(this.color+1)%3; this.column.material.color.setHex([0x6fe6d0,0xffce75,0xbca5ff][this.color]); this.emit('color',this.color); } }
    serialize() { return {...super.serialize(),color:this.color}; }
    restore(data) { super.restore(data); if(Number.isInteger(data.color))this.color=((data.color%3)+3)%3; }
  });
  ctx.classes.register('starter:Portal',class Portal extends Entity {
    constructor(data={}) {
      super(data); this.destination=typeof data.destination==='string'?data.destination:'starter:pocket'; this.w=1; this.h=3;
      this.mesh=new THREE.Group();
      const ring=new THREE.Mesh(new THREE.TorusGeometry(.85,.12,8,24),new THREE.MeshBasicMaterial({color:0xc29cff}));
      ring.position.y=1.3; ring.scale.y=1.4; this.mesh.add(ring);
    }
    interact({action}) { if(action==='use') void ctx.dimensions.transition(this.destination).catch(e=>ctx.systems.get('engine:HUD').message('Portal: '+e.message)); }
    serialize() { return {...super.serialize(),destination:this.destination}; }
  });
};
