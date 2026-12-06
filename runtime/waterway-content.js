/* Append-only native items. Hooks resolve after the engine finishes booting. */
const WaterwayContent = {
  woods:['oak','birch','spruce'],
  recipes(R){
    R.addShaped('clock',1,[' G ','GRG',' G '],{G:'gold_ingot',R:'redstone'});
    R.addShaped('fishing_rod',1,['  S',' ST','S T'],{S:'stick',T:'string'});
    for(const wood of this.woods)R.addShaped(wood+'_boat',1,['P P','PPP'],{P:wood+'_planks'});
    R.addSmelting('raw_fish','cooked_fish');
  },
  textures(G){
    G.clock=p=>{p.rect(4,1,8,14,C('#bca254'));p.rect(1,4,14,8,C('#bca254'));p.rect(3,3,10,10,C('#283e58'));p.rect(5,4,3,3,C('#f4d478'));p.rect(4,10,8,2,C('#758a65'));return p.outline();};
    G.fishing_rod=p=>{p.line(3,14,10,2,C('#b28c55'));p.line(4,14,11,2,C('#e0ba78'));p.line(11,2,13,11,C('#d8dbc6'));p.rect(11,11,3,2,C('#c05840'));p.rect(5,10,3,2,C('#606c72'));return p.outline();};
    for(const [i,wood]of this.woods.entries())G[wood+'_boat']=p=>{const color=['#a67c49','#cebd83','#66513c'][i];p.rect(2,7,12,5,C(color));p.rect(4,11,8,3,C(color));p.rect(4,7,8,3,C('#423c2c'));p.line(2,3,12,14,C('#d2b77e'));p.line(13,3,3,14,C('#d2b77e'));return p.outline();};
    G.raw_fish=p=>{p.rect(4,5,9,6,C('#95bcc0'));p.rect(1,4,3,8,C('#ce8066'));p.rect(7,3,3,2,C('#678b96'));p.set(11,6,C('#202b2d'));return p.outline();};
    G.cooked_fish=p=>{p.rect(4,5,9,6,C('#bc8c52'));p.rect(1,4,3,8,C('#795337'));for(const x of [6,9])p.line(x,6,x-1,9,C('#e0bb7a'));return p.outline();};
  }
};
Items.define('clock',{type:'tool',stack:1,creativeTab:'tools',onUse:()=>{HUD.message(Survey.timeText());return true;}});
Items.define('fishing_rod',{type:'tool',stack:1,creativeTab:'tools',tool:{kind:'fishing_rod',tier:'wooden',level:0,speed:1,durability:96},onUse:()=>Fishing.use()});
for(const wood of WaterwayContent.woods)Items.define(wood+'_boat',{type:'tool',stack:1,creativeTab:'tools',onUse:t=>Watercraft.place(wood,t)});
food('raw_fish',2,1.2);food('cooked_fish',6,7.2);
