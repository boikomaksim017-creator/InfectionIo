// Display-only settings. No effect on health, score or the match RNG.
export const FEEL=Object.freeze({
  warnHealth:.5,lowHealth:.3,criticalHealth:.15,scoreGroup:.45,scoreNotice:1.05,
  streakSeconds:3,markerSeconds:.16,deathSeconds:.24,tiltSeconds:.14,
  limit:{pools:180,spray:420,parts:150},light:{pools:90,spray:145,parts:60},
  crowdSize:12,crowdShotInterval:.04,poseLimit:192,poseDirections:32,
  slowFrame:.029,slowLimit:32,pulseMs:110
});
export const milestones=Object.freeze({3:'ОТЛИЧНО!',5:'РЕЗНЯ!',10:'БЕЗУМИЕ!',20:'НЕУДЕРЖИМ!',30:'МАШИНА СМЕРТИ!',50:'ИСТРЕБИТЕЛЬ!'});
// Outline, base, deep fill, rim light.
export const inks=Object.freeze({
  normal:['#216819','#62df14','#46b609','#c7ff60'],
  small:['#20964c','#81ef76','#54ca52','#d2ff90'],
  runner:['#48770d','#a0e316','#75bc02','#edff65'],
  tank:['#11442a','#198e49','#0d7437','#7ce57b'],
  brute:['#174921','#34951e','#266f18','#93dd45'],
  bomber:['#72710e','#c1ef14','#9aca05','#ffff75'],
  spitter:['#0a6642','#0cda82','#00ae67','#8bffd2'],
  jumper:['#137329','#28e536','#0cbf30','#bcff79'],
  gold:['#717005','#d6e933','#b8c20e','#fff98e'],
  boss:['#04382b','#138566','#03604b','#64ecc2'],
  cut:['#7c131e','#fc3944','#d81f37','#ff9d80'],
  heavy:['#620f2d','#d32249','#ac1035','#ff838b'],
  acid:['#85283e','#ed4953','#bd2436','#ffb963'],
  blast:['#781318','#fa3520','#c92214','#ff956a'],
  armor:['#155a98','#55ddff','#309fe7','#edffff']
});
