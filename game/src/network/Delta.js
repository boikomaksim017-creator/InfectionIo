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

// Regional rows already contain integer coordinates. The tail (pose/weapon)
// can be reused while a player only moves or changes aim.
function movement(a,old,i){
  const row=[i,a[1]-old[1],a[2]-old[2],a[3]];
  if(a.length!==old.length||a.some((n,k)=>k>=4&&n!==old[k]))row.push(...a.slice(4));
  return row;
}
function compactEvent(e){
  if(e.kind!=='sound'||typeof e.key!=='number')return e;
  return [e.tick,e.key,Math.round(e.x),Math.round(e.y),Math.round(e.angle*1000),e.owner,e.spin];
}
function expandEvent(a){
  return Array.isArray(a)?{kind:'sound',tick:a[0],key:a[1],x:a[2],y:a[3],angle:a[4]/1000,owner:a[5],spin:a[6]}:a;
}
function compactFx(f){
  if(f.dx==null||f.total!==.09)return f;
  return [Math.round(f.x),Math.round(f.y),Math.round(f.dx),Math.round(f.dy),Math.round(f.time*1000),+f.laser|(+f.sniper<<1)];
}
function expandFx(a){
  return Array.isArray(a)?{x:a[0],y:a[1],dx:a[2],dy:a[3],time:a[4]/1000,total:.09,laser:!!(a[5]&1),sniper:!!(a[5]&2)}:a;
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
          const diff=[];
          for(let i=0;i<rows.length;i++)if(rows[i]!==old[i])diff.push(movement(rows[i],old[i],i));
          if(diff.length)out.moved=diff;
        }
        continue;
      }
      if(packet.units&&key==='events'){changes.events=packet.events.map(compactEvent);continue}
      if(packet.units&&key==='players'){
        const self=packet.players[0],prev=previous.players[0];
        out.self={};
        for(const k of Object.keys(self))if(self[k]!==prev[k])out.self[k]=self[k]??null;
        for(const k of Object.keys(prev))if(!(k in self))out.self[k]=null;
        continue;
      }
      if(packet.units&&(key==='tick'||key==='ack')){changes[key]=packet[key];continue}
      if(compact&&key==='foes'){
        if(packet.units&&packet.foes.length===previous.foes.length&&
          packet.foes.every((z,i)=>z.id===previous.foes[i].id)){
          // Keep the identity, type and max HP from the stable roster.
          const updates=[];
          for(let i=0;i<packet.foes.length;i++){
            const z=packet.foes[i],old=previous.foes[i];
            if(z===old)continue;
            const row=[i,z.x-old.x,z.y-old.y,z.step,z.heading];
            if(z.hp!==old.hp||z.hit||old.hit||z.windup||old.windup||z.flight||old.flight||
              z.burn||old.burn||z.aim!==old.aim||z.target?.x!==old.target?.x)
              row.push(z.hp,z.target?.x,z.hit,z.windup,z.flight,z.aim,z.burn);
            updates.push(row);
          }
          if(updates.length)out.swarm=updates;
        }else out.horde=pack(packet.foes);
        continue;
      }
      if(key==='events'||JSON.stringify(previous[key])!==JSON.stringify(packet[key]))changes[key]=packet[key];
    }
    for(const key of Object.keys(packet.frame)){
      if(previous.frame[key]===packet.frame[key])continue;
      if(packet.units&&key==='fx'){changes.frame.fx=packet.frame.fx.map(compactFx);continue}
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
      if(message.self)this.last.players=[{...this.last.players[0],...message.self}];
      if(message.swarm){
        const foes=this.last.foes.slice();
        for(const row of message.swarm){
          const [i,dx,dy,step,heading,hp,x,hit,windup,flight,aim,burn]=row,old=foes[i];
          const z=foes[i]={...old,x:old.x+dx,y:old.y+dy,step,heading};
          if(row.length>5)Object.assign(z,{hp,target:x==null?undefined:{x},hit,windup,flight,aim,burn});
        }
        this.last.foes=foes;
      }
      if(message.moved){
        const units=this.last.units.slice();
        for(const row of message.moved){
          const i=row[0],a=units[i];
          units[i]=[a[0],a[1]+row[1],a[2]+row[2],row[3],...(row.length>4?row.slice(4):a.slice(4))];
        }
        this.last.units=units;
      }
      if(this.last.units){
        if(d.events)this.last.events=d.events.map(expandEvent);
        if(d.frame.fx)this.last.frame.fx=d.frame.fx.map(expandFx);
      }
      if(message.horde)this.last.foes=unpack(message.horde);
    }
    return structuredClone(this.last);
  }
}
