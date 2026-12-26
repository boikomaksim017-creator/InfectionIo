import { GAME } from './rules.js';
export const enemies={
 normal:{hp:3,hitbox:22,space:17,damage:16,reward:10,color:'#c4f438',speed:61},
 runner:{hp:2,hitbox:22,space:17,damage:12,reward:15,color:'#ff8c18',icon:8,size:106,speed:210},
 tank:{hp:22,hitbox:36,space:33,damage:28,reward:40,color:'#cd91de',icon:9,size:104,speed:58},
 bomber:{hp:4,hitbox:29,space:25,reward:25,color:'#ffe21b',icon:10,size:93,windup:.85,radius:132,speed:122,power:9,trigger:82},
 boss:{hp:180,hitbox:58,space:55,reward:500,color:'#c06dd6',icon:11,size:146,windup:.95,radius:166,speed:148,damage:35,trigger:124,cooldown:1.6,recovery:.74},
 spitter:{hp:5,hitbox:24,space:20,reward:25,color:'#13bf87',icon:'spitter',size:102,speed:84,
          range:490,windup:.58,cooldown:2.4,acidSpeed:342,damage:17,reach:690},
 brute:{hp:13,hitbox:37,space:34,reward:38,color:'#ce81ed',icon:'brute',size:118,speed:74,damage:22,children:3},
 small:{hp:1,hitbox:15,space:12,reward:5,color:'#86e56a',icon:'small',size:63,speed:181,damage:8},
 jumper:{hp:5,hitbox:25,space:20,reward:30,color:'#f8685b',icon:'jumper',size:97,speed:92,damage:22,
          range:310,windup:.52,cooldown:2.1,duration:.36,radius:54},
 gold:{hp:6,hitbox:24,space:18,reward:75,color:'#ffcb18',icon:'gold',size:96,speed:179,flee:580}
};
export const INTRO={2:'Бегуны  ·  Держи дистанцию',3:'Плевуны  ·  Уходи с линии огня',4:'Танки  ·  Замани их к бочкам',
 5:'Толстяки  ·  После гибели вылезают малыши',6:'Взрывники  ·  Выходи из круга',7:'Прыгуны  ·  Следи за меткой',8:'Золотой зомби  ·  Догони за редкое оружие'};
const POPULATION=[50,55,60,66,72,78,84,90,96,100];
export function wavePlan(wave,rules){
  const final=rules.bossEvery>0&&wave%rules.bossEvery===0;
  const total=rules.count||POPULATION[wave-1];
  const budget=total-Number(final);
  const desired={
    gold:wave>=8?1:0,jumper:wave>=7?wave-5:0,brute:wave>=5?Math.floor(wave/2):0,
    spitter:wave>=3?Math.ceil(wave/2):0,bomber:wave>=6?wave-1:0,
    tank:wave>=4?Math.min(8,wave):0,runner:wave>=2?Math.min(14,2*wave+1):0
  };
  let remaining=budget;
  for(const key in desired){
    desired[key]=Math.min(remaining,Math.ceil(desired[key]*Math.min(1,total/POPULATION[wave-1])));
    remaining-=desired[key];
  }
  return {total,final,seconds:final?GAME.bossTime:GAME.waveTime,counts:{...desired,normal:remaining}};
}
