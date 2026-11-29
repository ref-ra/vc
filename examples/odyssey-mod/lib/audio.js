// Uses the game's gesture-unlocked context and FX bus; never owns/closes them.
module.exports=function(audio){
  let bus=null,noise=null,low=null,tone=null,toneGain=null;const beeps=new Set();
  function stop(){
    for(const voice of beeps){try{voice.osc.stop();}catch(_){}voice.osc.disconnect();voice.gain.disconnect();}beeps.clear();
    for(const source of [noise,tone])if(source){try{source.stop();}catch(_){}source.disconnect();}
    for(const node of [bus,low,toneGain])if(node)node.disconnect();bus=noise=low=tone=toneGain=null;
  }
  function start(){
    if(bus||!audio.ctx||!audio.fx||!audio.noise)return;
    try{const c=audio.ctx;bus=c.createGain();bus.gain.value=0;bus.connect(audio.fx);low=c.createBiquadFilter();low.type='lowpass';low.frequency.value=350;low.connect(bus);noise=c.createBufferSource();noise.buffer=audio.noise;noise.loop=true;noise.connect(low);noise.start();tone=c.createOscillator();tone.type='sine';tone.frequency.value=48;toneGain=c.createGain();toneGain.gain.value=.04;tone.connect(toneGain);toneGain.connect(bus);tone.start();}catch(_){stop();}
  }
  function update(power,density,paused){
    if(!bus)return;const c=audio.ctx,t=c.currentTime;if(paused)for(const voice of beeps)voice.gain.gain.setTargetAtTime(0,t,.01);bus.gain.setTargetAtTime(paused?0:power*(.06+.3*density),t,.08);low.frequency.setTargetAtTime(160+density*1000,t,.12);tone.frequency.setTargetAtTime(42+power*24,t,.12);
  }
  function beep(final=false){
    const c=audio.ctx;if(!c||c.state!=='running'||!audio.fx||beeps.size>=3)return;
    const osc=c.createOscillator(),gain=c.createGain(),voice={osc,gain},t=c.currentTime;osc.type='sine';osc.frequency.value=final?1046:660;gain.gain.setValueAtTime(.07,t);gain.gain.exponentialRampToValueAtTime(.001,t+(final?.5:.1));osc.connect(gain);gain.connect(audio.fx);beeps.add(voice);osc.onended=()=>{osc.disconnect();gain.disconnect();beeps.delete(voice);};osc.start(t);osc.stop(t+(final?.55:.13));
  }
  return {start,stop,update,beep,get live(){return !!bus;},get voices(){return (bus?2:0)+beeps.size;}};
};
