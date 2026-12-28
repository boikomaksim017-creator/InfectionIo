import { dist,variation } from '../core/math.js';
const shotVoices=[
 // decay length, starting pitch, transient noise, body
 [.19,198,.65,.52],[.135,160,.64,.42],[.4,115,.97,.64],[.105,258,.58,.35],
 [.52,152,.9,.72],[.18,127,.77,.53],[.33,99,.29,.76],[.094,143,.47,.29],
 [.17,80,.51,.08],[.1,126,.23,.55],[.13,368,.28,.41],
 [.27,650,.26,.4],[.16,245,.56,.47],[.46,88,.78,.61],
 [.48,105,.98,.69],[.082,275,.54,.39],[.21,1120,.08,.51],[.39,457,.35,.42],
 [.19,325,.42,.09],[.43,466,.54,.08],[.17,818,.15,.28],[.29,119,.75,.66],
 [.23,178,.66,.57],[.44,314,.16,.68],[.15,375,.43,.19],[.24,137,.73,.6],[.093,313,.55,.44],[.49,94,.53,.73]
];
export function makeSound(audioCtx,key){
 const rate=24000,rnd=variation(10009+String(key).charCodeAt(0)*31);
 const shot=shotVoices[key],boom=key==='boom',wet=key==='splat'||key==='hit';
 const duration=shot?shot[0]:boom?.77:key==='splat'||key==='streak'?.23:.14;
 const buffer=audioCtx.createBuffer(1,Math.ceil(rate*duration),rate);
 const samples=buffer.getChannelData(0);
 let low=0,mid=0,phase=0;
 for(let i=0;i<samples.length;i++){
   const t=i/rate,u=t/duration,n=rnd()*2-1;
   low+=(n-low)*.069;mid+=(n-mid)*.38;
   let v;
   if(shot){
     phase+=6.283*shot[1]*(.47+1.6*Math.exp(-t*58))/rate;
     v=shot[3]*Math.sin(phase)*Math.exp(-u*8)+shot[2]*(
       n*Math.exp(-t*150)+(mid*1.35+low*1.6)*Math.exp(-u*5.8));
     const tail=Math.max(0,t-.021);
     v+=shot[3]*(.55*Math.sin(phase*.51)*Math.exp(-u*5)+
       (t>.021?.45*mid*Math.exp(-tail*42):0));
     if(key===27)v+=.19*Math.sin(6.283*t*670)*Math.exp(-t*14)+.46*(mid-low)*Math.sin(Math.PI*u)*Math.exp(-u*3);
     if(key===11)v+=.28*Math.sin(phase*3.1+n*.45)*Math.exp(-u*4);
   }else if(key==='motor'){
     phase+=6.283*(90+u*100)/rate;
     v=(.27*Math.sin(phase)+mid*.34)*Math.sin(Math.PI*u);
   }else if(key==='brass'||key==='shield'){
     const pitch=key==='shield'?922:3550;
     v=(.24*Math.sin(t*6.283*pitch)+.12*Math.sin(t*6.283*pitch*1.41)+.13*n)*Math.exp(-u*5);
   }else if(key==='streak'){
     v=(.39*Math.sin(6.283*(480*t+1700*t*t))+.23*mid)*Math.exp(-u*3.7);
   }else if(boom){
     phase+=6.283*(43+112*Math.exp(-t*21))/rate;
     v=(.9*Math.sin(phase)+2.5*low)*Math.exp(-u*4.2)+mid*Math.exp(-u*10)+n*.53*Math.exp(-t*57);
   }else if(wet){
     phase+=6.283*((key==='splat'?148:400)+550*Math.exp(-u*17)+130*Math.sin(24*u))/rate;
     const squish=.53+.47*Math.cos(49*u+2*Math.sin(20*u));
     v=((mid-low)*.89*squish+.22*Math.sin(phase)*squish+low)*Math.exp(-3.9*u);
     if(key==='splat')v+=.52*low*Math.exp(-u*3)+.29*Math.sin(phase*.42)*Math.exp(-u*5);
     else v+=.3*n*Math.exp(-u*35);
   }else{
     phase+=6.283*(75+184*Math.exp(-u*9))/rate;
     v=(Math.sin(phase)*.64+low)*Math.exp(-5*u);
   }
   samples[i]=Math.tanh(v)*Math.min(1,t*1900,(1-u)*30);
 }
 return buffer;
}

export class Sound {
  constructor(){
    this.audioCtx=null;this.soundBus=null;this.muted=false;
    this.soundBank=new Map();this.soundStamp=new Map();
    try{this.muted=localStorage.infectionMuted==='1'}catch{}
  }
  audioStart(){
    if(this.muted||typeof AudioContext==='undefined')return;
    try{
      if(!this.audioCtx){
        this.audioCtx=new AudioContext();
        this.soundBus=this.audioCtx.createGain();this.soundBus.gain.value=.54;
        const limiter=this.audioCtx.createDynamicsCompressor();
        limiter.threshold.value=-12;limiter.ratio.value=6;limiter.attack.value=.002;limiter.release.value=.12;
        this.soundBus.connect(limiter);limiter.connect(this.audioCtx.destination);
      }
      if(this.audioCtx.state==='suspended')this.audioCtx.resume().catch(()=>{});
    }catch{this.soundBus=null}
  }
  toggleSound(){
    this.muted=!this.muted;
    try{localStorage.infectionMuted=this.muted?'1':'0'}catch{}
    if(!this.muted)this.audioStart();
    if(this.soundBus)this.soundBus.gain.setTargetAtTime(this.muted?0:.54,this.audioCtx.currentTime,.009);

  }
  soundAt(key,where,p,delay=0){
    if(!this.soundBus||this.muted)return;
    const distance=dist(where,p);
    if(distance>1250)return;
    const now=this.audioCtx.currentTime,gate=typeof key==='number'?.023:key==='brass'?.09:key==='boom'?.07:.048;
    const nearby=distance<80,stamp=String(key)+(nearby?'+':'-');
    if(now-(this.soundStamp.get(stamp)??-1)<gate)return;
    this.soundStamp.set(stamp,now);
    try{
      if(!this.soundBank.has(key))this.soundBank.set(key,makeSound(this.audioCtx,key));
      const src=this.audioCtx.createBufferSource(),gain=this.audioCtx.createGain();
      src.buffer=this.soundBank.get(key);
      src.playbackRate.value=key==='motor'?.65+where.spin:.965+.07*(.5+.5*Math.sin(now*71));
      gain.gain.value=(1-distance/1450)**2*(key==='boom'?.9:key==='splat'?1.18:.82);
      src.connect(gain);gain.connect(this.soundBus);src.start(now+delay);
    }catch{} // A missing audio output must not interrupt a wave.
  }
}
