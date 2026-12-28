import { localFrame } from './Frame.js';
import { Match } from '../simulation/Match.js';
import { GAME } from '../config/rules.js';
import { command,snapshot,PROTOCOL } from './protocol.js';

export class LocalSession {
  constructor(layout,seed,first){
    this.match=new Match(layout,seed,first);
    this.ack=0;
    this.accumulator=0;
  }
  submit(packet,second){
    if(packet.version!==PROTOCOL||packet.seq!==this.ack+1)throw new Error('Unexpected input');
    const input=command(packet.seq,packet);
    const events=this.simulate(input,second);
    this.ack=input.seq;
    return events;
  }
  simulate(input){return this.match.step(input)}
  advance(elapsed,readInput,onEvents){
    this.accumulator+=Math.min(GAME.maxFrame,Math.max(0,elapsed));
    const dt=1/GAME.hz;
    while(this.accumulator+1e-10>=dt&&(this.match.p.hp||this.match.survival)){
      const raw=readInput();
      const events=this.submit(command(this.ack+1,raw),raw.second);
      onEvents(events,this.match.clock);
      this.accumulator-=dt;
    }
  }
  frame(){return localFrame(this.match)}
  snapshot(){return snapshot(this.match,this.ack)}
}
