// Stream v1 wraps unchanged protocol snapshots. Only ordered sockets may use this baseline.
// Decode into detached objects because Motion mutates player, foe and camera positions.
export class Delta {
  encode(packet){
    const previous=this.last;
    this.last=packet;
    if(!previous)return {packet};
    const changes={frame:{}};
    for(const key of Object.keys(packet)){
      if(key==='frame')continue;
      if(key==='events'||JSON.stringify(previous[key])!==JSON.stringify(packet[key]))changes[key]=packet[key];
    }
    for(const key of Object.keys(packet.frame)){
      if(JSON.stringify(previous.frame[key])!==JSON.stringify(packet.frame[key]))changes.frame[key]=packet.frame[key];
    }
    return {base:previous.tick,changes};
  }
  decode(message){
    if(message.packet)this.last=message.packet;
    else{
      if(!this.last||this.last.tick!==message.base||!message.changes)throw Error('Потерян кадр арены');
      const d=message.changes;
      this.last={...this.last,...d,frame:{...this.last.frame,...d.frame}};
    }
    return structuredClone(this.last);
  }
}
