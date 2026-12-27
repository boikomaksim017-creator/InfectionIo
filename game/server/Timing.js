import { MONITOR } from '../src/config/coop.js';

// Per command. Workers may only advance their clocks across I/O boundaries.
export class Timing {
  constructor(){
    this.start=Date.now();
    this.parts={};
  }
  async measure(key,operation){
    const from=Date.now();
    try{return await operation()}
    finally{this.parts[key]=(this.parts[key]||0)+Math.max(0,Date.now()-from)}
  }
  finish(){
    return {serverMs:Math.max(0,Date.now()-this.start),
      timing:Object.keys(this.parts).length?this.parts:undefined};
  }
}

// One bounded, server-measured slow-operation log per socket per second.
// Command sequence and durations only. Never log the request or the seat.
export function slowLog(route,print=console.log){
  let next=0,skipped=0;
  return (elapsed,seq,mode,reason=0)=>{
    if(elapsed.serverMs<=MONITOR.spikeMs)return;
    const now=Date.now();
    if(now<next){skipped++;return}
    print(JSON.stringify({event:'arena.slow',game:route?.slice(-4),seq,mode,reason,...elapsed,skipped}));
    skipped=0;next=now+MONITOR.logIntervalMs;
  };
}
