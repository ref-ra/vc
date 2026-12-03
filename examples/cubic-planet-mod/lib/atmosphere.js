/* Presentation scale, deliberately independent of tiny planet size. A one-block
   tower is not a trip to space. Flight remains possible beyond the meshing band. */
const clamp=n=>Math.max(0,Math.min(1,n));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const SPACE_HEIGHT=2400;
function sample(altitude,time=6000,storm=false){
 const height=Math.max(0,Number.isFinite(altitude)?altitude:0);
 const solar=Math.sin(time/24000*Math.PI*2);
 const day=smooth(-.25,.35,solar);
 const density=Math.exp(-height/1100)*(1-smooth(1400,SPACE_HEIGHT,height));
 return {height,solar,day,density,space:1-density,
  stars:Math.max(1-density,(1-day)*.8),
  terrainBrightness:.58+.42*day,
  ambient:.62+.32*day,
  fogNear:40+height*.7,
  fogFar:Math.min(18000,240+height*6),
  storm:storm?1:0};
}
module.exports={sample,SPACE_HEIGHT};
