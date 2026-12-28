// The first packet is always complete. Packed v1 is negotiated per socket and
// changes only the wire encoding. Preserve precision, order and optional fields.
const columns=['id','x','y','step','heading','hp','type','maxHp','target','hit','windup','flight','aim','burn'];
function pack(foes){
  return foes.map(z=>{
    const row=columns.map(k=>z[k]);
    if(z.target)row[8]=z.target.x;
    while(row.length&&row.at(-1)===undefined)row.pop();
    return row;
  });
}
function unpack(rows){
  return rows.map(row=>{
    const z={};
    for(let i=0;i<row.length;i++){
      if(row[i]==null)continue;
      z[columns[i]]=i===8?{x:row[i]}:row[i];
    }
    return z;
  });
}

// Decode into detached objects because Motion mutates player, foe and camera positions.
export class Delta {
  encode(packet,compact=false){
    const previous=this.last;
    this.last=packet;
    if(!previous)return {packet};
    const changes={frame:{}};
    const out={base:previous.tick,changes};
    for(const key of Object.keys(packet)){
      if(key==='frame')continue;
      if(key==='units'){
        const rows=packet.units,old=previous.units;
        if(rows.length!==old.length||rows.some((a,i)=>a[0]!==old[i][0]))changes.units=rows;
        else{
          const diff=rows.filter((a,i)=>a!==old[i]);
          if(diff.length)out.moved=diff;
        }
        continue;
      }
      if(packet.units&&['players','tick','ack'].includes(key)){changes[key]=packet[key];continue}
      if(compact&&key==='foes'){
        out.horde=pack(packet.foes);
        continue;
      }
      if(key==='events'||JSON.stringify(previous[key])!==JSON.stringify(packet[key]))changes[key]=packet[key];
    }
    for(const key of Object.keys(packet.frame)){
      if(previous.frame[key]===packet.frame[key])continue;
      if(packet.units&&(key==='fx'||key==='roster')){changes.frame[key]=packet.frame[key];continue}
      if(JSON.stringify(previous.frame[key])!==JSON.stringify(packet.frame[key]))changes.frame[key]=packet.frame[key];
    }
    return out;
  }
  decode(message){
    if(message.packet)this.last=message.packet;
    else{
      if(!this.last||this.last.tick!==message.base||!message.changes)throw Error('Потерян кадр арены');
      const d=message.changes;
      this.last={...this.last,...d,frame:{...this.last.frame,...d.frame}};
      if(message.moved){
        const byId=new Map(message.moved.map(a=>[a[0],a]));
        this.last.units=this.last.units.map(a=>byId.get(a[0])||a);
      }
      if(message.horde)this.last.foes=unpack(message.horde);
    }
    return structuredClone(this.last);
  }
}
