// IDs are persisted as gunN. Append only.
export const guns=[
 {name:'Пистолет',icon:16,tier:0,cap:Infinity,delay:.25,power:2,range:850,noise:480,kick:5,
  perk:'Бесконечные патроны'},
 {name:'Автомат',icon:19,tier:2,cap:120,delay:.09,power:2,range:950,noise:730,kick:5,
  perk:'Точный автоматический огонь'},
 {name:'Дробовик',icon:18,tier:1,cap:32,delay:.64,power:2,range:375,noise:890,kick:12,pellets:9,
  perk:'9 дробин веером'},
 {name:'Пистолет-пулемёт',short:'ПП',icon:17,tier:1,cap:120,delay:.065,power:1,range:555,noise:630,kick:4,spread:.077,
  perk:'Высокий темп на малой дистанции'},
 {name:'Снайперская винтовка',short:'Снайперская',icon:20,tier:3,cap:20,delay:.91,power:6,range:1450,noise:980,kick:13,pierce:5,
  perk:'Прошивает до 5 зомби'},
 {name:'Пулемёт',icon:21,tier:3,cap:200,delay:.095,power:3,range:900,noise:930,kick:7,spread:.04,mobility:.72,
  perk:'Тяжёлый огонь  ·  скорость −28%'},
 {name:'Гранатомёт',icon:22,tier:4,cap:10,delay:1.04,power:10,range:790,noise:670,kick:14,radius:182,mobility:.8,
  perk:'Взрыв у цели  ·  береги дистанцию'},
 {name:'Миниган',icon:23,tier:5,cap:300,delay:.04,power:2,range:860,noise:1100,kick:6,spread:.085,mobility:.52,spin:.6,
  perk:'Раскрутка 0,6 с  ·  скорость −48%'},
 {name:'Огнемёт',icon:'fire',tier:3,cap:135,delay:.085,power:1,range:255,noise:430,kick:3,
  cone:.34,burn:1.2,interval:.35,perk:'Поджигает всех в конусе'},
 {name:'Бензопила',icon:'saw',tier:2,cap:180,delay:.07,power:3,range:119,noise:810,kick:2,
  cone:.87,perk:'Режет сразу несколько целей'},
 {name:'Арбалет',icon:'bow',tier:3,cap:36,delay:.54,power:7,range:1160,noise:190,kick:6,
  pierce:4,perk:'Тихий болт пробивает до 4 целей'},
 {name:'Электропушка',short:'Тесла',icon:'arc',tier:4,cap:44,delay:.43,power:4,range:635,noise:580,kick:7,
  links:5,jump:220,perk:'Молния на 5 целей'},
 {name:'Два пистолета',short:'Парные',icon:'twin',tier:2,cap:90,delay:.115,power:2,range:820,noise:535,kick:6,
  offset:13,perk:'Стреляют по очереди'},
 {name:'Ракетница',icon:'rocket',tier:5,cap:9,delay:1.1,power:18,range:1180,noise:1140,kick:16,
  radius:224,perk:'Взрыв при столкновении'}
];
export function aimedShot(gun){
  return !!gun&&!gun.cone&&!gun.links&&!gun.radius;
}
export const rareDrops=guns.flatMap((g,i)=>g.tier>=4?[i]:[]);
