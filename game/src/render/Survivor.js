import { skins,skinId } from '../config/skins.js';

// Original outfit artwork. All poses share a torso origin and a 35px foot line.
// Hands and guns are composited by Scene, after the costume.
export function survivor(c,id,x,y,flip=false,step=0){
  const k=skinId(id),cloth=skins[k][2],ink='#182122',white='#fffdf2',dark='#36464c',cyan='#79eff7',yellow='#fcdc40',red='#f35136';
  c.save();c.translate(x,y);c.scale(flip?-1:1,1);c.lineJoin='round';c.lineCap='round';
  function paint(fill,line=ink,w=2.2){
    if(fill){c.fillStyle=fill;c.fill()}
    if(line){c.lineWidth=w;c.strokeStyle=line;c.stroke()}
  }
  function rect(x,y,w,h,r,fill,line=ink,weight){
    c.beginPath();c.roundRect(x,y,w,h,r);paint(fill,line,weight);
  }
  function dot(x,y,r,fill,line=ink,w){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);paint(fill,line,w);
  }
  function path(points,fill,line=ink,w){
    c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
    if(fill)c.closePath();paint(fill,line,w);
  }
  function cross(x,y,color){
    rect(x-5,y-1.6,10,3.2,0,color,null);rect(x-1.6,y-5,3.2,10,0,color,null);
  }
  const bob=Math.abs(step)*2;
  for(const s of [-1,1]){
    const foot=s*(7+step*8),lift=Math.max(0,s*step)*7;
    const leg=[[s*4,7-bob],[s*5+4,20-bob],[foot,32-lift]];
    path(leg,null,ink,k?8:3.3);
    if(k){
      path(leg,null,k===11?'#a1bbd4':dark,4);
      rect(foot-3,29-lift,10,6,2,ink);
      rect(foot-2,30-lift,6,2,1,cloth,null);
    }
  }
  c.translate(0,-bob);
  if(!k){
    path([[0,-12],[0,9]],null,ink,3.5);dot(0,-23,12,white);
    path([[0,-5],[-8,4],[1,8]],null,ink,3);c.restore();return;
  }
  // Field bag and jacket.
  if(k===1||k===4||k===5||k===8||k===11){
    rect(-17,-10,13,22,4,k===1?'#bf7037':dark);
    rect(-17,-6,9,5,1,k===4?yellow:cloth);
    if(k===5)path([[-14,-9],[-17,-25]],null,ink,2);
  }
  rect(-10,-13,19,25,7,cloth);
  rect(-9,6,18,5,1,dark);rect(-1,6,6,5,1,'#e3db9d',ink,1.3);
  path([[-5,-8],[-5,4]],null,'#0003',5);
  path([[4,-6],[4,5]],null,ink,1.6);
  if(k===2)cross(-2,0,red);
  if(k===8||k===6)rect(-9,0,18,4,0,yellow,null);
  if(k===3||k===7||k===9||k===10)rect(-9,-7,16,10,3,dark);
  if(k===9||k===10)rect(-6,-4,9,3,1,cyan,null);
  if(k===1||k===5)path([[-7,-9],[7,5]],null,'#443933',4);
  // Helmet silhouette and face.
  const hood=k===4||k===5||k===7||k===11;
  if(hood){
    dot(-1,-23,17,k===11?'#b4cdde':cloth);
    if(k===7||k===5)path([[-16,-26],[-13,-42],[5,-38],[14,-30]],cloth);
  }
  dot(0,-23,13,hood||k===3||k===9?dark:white);
  if(k===1){
    rect(-14,-38,26,12,6,cloth);rect(-15,-31,34,5,2,cloth);
    rect(-2,-36,8,4,1,white,null);
    path([[-10,-16],[11,-17],[5,-8],[-12,-10]],'#c44730');
    path([[-11,-14],[-29,-16],[-24,-10],[-29,-7],[-10,-9]],red);
  }else if(k===2){
    path([[-10,-29],[-14,-39],[1,-42],[14,-38],[12,-29]],white);
    cross(2,-35,red);rect(-1,-21,14,9,3,'#88dfd8',ink,1.6);
    path([[-12,-24],[0,-19]],null,ink,1.5);
  }else if(k===3||k===8||k===6){
    rect(-15,-39,29,14,6,cloth);
    if(k===8){rect(-5,-42,10,13,3,yellow);rect(-19,-29,38,5,2,cloth)}
    if(k===6){rect(-11,-37,23,9,3,dark);for(const j of [-5,6])dot(j,-32,4,cyan,ink,1.5)}
    if(k===3){rect(-17,-31,33,5,2,dark);rect(-17,-26,7,13,3,cloth)}
    if(k!==6)rect(-4,-25,19,8,3,cyan);
    else rect(-3,-25,15,4,2,ink);
    rect(-6,-16,16,6,2,dark);
  }else if(k===4){
    rect(-9,-32,23,15,6,'#213d46');rect(-6,-29,16,4,2,cyan,null);
    dot(5,-14,6,dark);dot(5,-14,3,yellow,ink,1.3);dot(-7,-15,4,'#758889');
  }else if(k===5||k===11){
    rect(-8,-28,23,9,4,k===5?'#b6f779':cyan);
    rect(-11,-19,23,9,4,k===5?'#475729':'#85b9da');
    if(k===11)for(let j=-12;j<=10;j+=5)dot(j,-11,3,white,'#8baabc',1);
    else for(const j of [-10,-2,7])path([[j,-36],[j+3,-32]],null,'#365135',3);
  }else if(k===7){
    path([[-6,-28],[12,-29],[12,-19],[8,-13],[-3,-13],[-7,-21]],white);
    dot(0,-23,3,ink,null);dot(9,-23,2.7,ink,null);
    for(const j of [1,5,9])path([[j,-16],[j,-13]],null,ink,1.6);
  }else if(k===9){
    rect(-15,-40,28,21,10,cloth);
    rect(-6,-38,6,9,2,white,null);rect(-8,-30,24,12,5,'#213842');
    path([[-4,-27],[10,-27]],null,cyan,3);
    dot(-12,-22,6,dark);path([[-12,-19],[-6,-13],[6,-13]],null,ink,2.4);
  }else if(k===10){
    path([[-13,-26],[-20,-40],[-9,-37],[-5,-45],[2,-39],[13,-41],[10,-30]],cloth);
    rect(-10,-28,26,10,3,ink);rect(-5,-25,21,4,2,cyan,null);
    dot(-12,-22,5,cloth);rect(-3,-16,13,4,1,dark);
  }
  if(k===1||k===2)dot(7,-24,2.1,ink,null);
  c.restore();
}
export function portrait(canvas,id){
  const c=canvas.getContext('2d'),size=canvas.width;
  c.clearRect(0,0,size,size);
  c.save();c.scale(size/103,size/103);
  c.fillStyle='#242e2528';c.beginPath();c.ellipse(50,91,23,4,0,0,Math.PI*2);c.fill();
  survivor(c,id,49,56);
  c.beginPath();c.moveTo(44,52);c.lineTo(43,60);c.lineTo(56,60);
  c.lineWidth=5;c.lineCap='round';c.strokeStyle='#191e1a';c.stroke();
  c.fillStyle='#202e32';c.fillRect(54,50,24,7);c.fillRect(55,56,6,8);
  c.fillStyle='#b8ced1';c.fillRect(56,51,17,2);c.restore();
}
