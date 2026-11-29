// Seconds and display telemetry are cinematic, NOT an orbital simulation.
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,t)=>{const x=clamp((t-a)/(b-a));return x*x*(3-2*x);};
const mix=(a,b,t)=>a+(b-a)*t;
const chapters=[
  [0,'LIFTOFF','Liftoff. Odyssey has cleared the tower.'],
  [7,'MAX Q','Maximum aerodynamic pressure. Hold steady.'],
  [14,'UPPER ATMOSPHERE','Blue fades to black. Your home is beneath you.'],
  [30,'EARTH REVEAL','Look back. Every adventure began on that pale blue world.'],
  [38,'STAGE SEPARATION','First stage released. Upper-stage ignition confirmed.'],
  [50,'TRANSLUNAR COAST','Earth departure burn complete. Next stop: the Moon.'],
  [80,'LUNAR APPROACH','Lunar terrain acquired. Beginning approach burn.'],
  [110,'ARRIVAL','Welcome to lunar orbit. Take a moment. You made it.']
];
function sample(seconds){
  const t=Math.max(0,Math.min(110,Number.isFinite(seconds)?seconds:0));
  const orbit=smooth(14,50,t),coast=smooth(50,80,t),approach=smooth(80,110,t);
  let position;
  if(t<14)position=[0,.38*t*t+.025*t*t*t,0];
  else if(t<50)position=[mix(0,12,orbit),mix(4,112,orbit),mix(0,-95,orbit)];
  else if(t<80)position=[mix(12,65,coast),mix(112,150,coast),mix(-95,-620,coast)];
  else position=[mix(65,86,approach),mix(150,160,approach),mix(-620,-824,approach)];
  const chapter=[...chapters].reverse().find(c=>t>=c[0]);
  return {t,position,space:t>=14,phase:chapter[1],caption:chapter[2],stage:t>=38?2:1,
    cloud:smooth(10,14,t)*(1-smooth(14,19,t)),density:1-smooth(4,30,t),stars:smooth(18,34,t),
    altitude:t<14?position[1]/1000:mix(.145,2100,smooth(14,80,t)),
    speed:t<14?(.76*t+.075*t*t):mix(60,10800,smooth(14,55,t))*(1-.92*smooth(80,110,t)),
    throttle:t<50?1:t<80?.07:mix(.8,.06,smooth(88,110,t)),progress:t/110,arrived:t===110};
}
module.exports={sample,smooth,mix,clamp,chapters,duration:110,countdown:10};
