// Distances are world pixels. Durations are seconds. Size is districts per side.
export const WORLD = Object.freeze({
  districtW:1400, districtH:840, cell:70, sizes:[2,3,4,20,40,80], standard:3,
  marginX:35, marginTop:48, marginBottom:45, clearance:14, corner:19,
  maxObjects:600, maxWalls:96, maxBytes:550000, grid:20,
  scales:[0.75,1,1.25,1.5], history:80, maxName:28, classicVersion:3, version:4
});
// A region district spans 100 m. Gameplay continues in native world pixels.
export const REGION=Object.freeze({
  sizes:[20,40,80],district:4200,metre:42,maxZoom:640,detailZoom:.8,
  maxObjects:2400,maxWalls:640,maxPaint:12000,bucket:1050,routeRange:1500,
  nearSites:1750,spawnRadius:1850,retireRadius:3400,coarseRadius:2520,coarseStep:6,radar:4900
});
export function regional(size){return REGION.sizes.includes(size)}
export function sector(x,y){
  const k=REGION.metre*1000;
  return String.fromCharCode(65+Math.floor(x/k))+(1+Math.floor(y/k));
}
export const GAME = Object.freeze({
  hz:60, maxFrame:0.1, speed:230, health:100, armor:50, immunity:0.65,
  pickup:44, exchange:64, itemPreview:103, restore:35,
  ammoFraction:0.375, boost:1.3, boostTime:8, dropTime:6, dropLife:26, dropInterval:100,
  waveTime:30, bossTime:60, rest:10, maxWaves:10, minCount:5, maxCount:120,
  safeSpawn:820, maxChildren:30,
  barrelRadius:174, barrelPower:10, chainDelay:0.16, comboBonus:10,
  blastDamage:40, spinDecay:3, recoilDecay:85, projectileSpeed:810, pelletSpread:0.067,
  boltSpeed:1170, rocketSpeed:680, knockback:270, limitLoot:72
});
export const SUPPLY=Object.freeze({
  med:120,ammo:60,armor:90,energy:75,
  starterRadius:200,scatter:.75,spacing:98,playerGap:220,localRange:1050,clearance:74,attempts:96,retry:3
});
export const FRONT=Object.freeze({
  distance:1080,band:210,spread:780,depth:700,spacing:50,offset:6,
  carry:20,approach:26,margin:65,minAdvance:540,fronts:5,stagger:.5
});
export const SCREEN = Object.freeze({width:1400,height:840,top:80,viewport:720});
export const STANDARD = Object.freeze({waves:10,count:0,bossEvery:10,bossHp:180});
export const SURFACES = Object.freeze({road:'Асфальт',grass:'Трава',sand:'Песок',water:'Вода',pier:'Настил',rails:'Пути',snow:'Снег',clay:'Глина',moss:'Мох',mosaic:'Мозаика',clear:'Стереть'});
export const DISTRICTS = Object.freeze({block:'Квартал',park:'Парк',parking:'Парковка',road:'Дорога'});
export const AI = Object.freeze({
  detect:345, detectPerWave:15, track:610, forgetDistance:1250,
  alertSeconds:4, soundMemory:9, pathRefresh:.55, wanderSpeed:24,
  contactPadding:15, stopDistance:22, rageSpeed:1.26,
  bossClearance:65,
  separationRate:6, pairDistance:92, recoilDecay:12, minPush:5, maxPush:520,
  tankResistance:.31, acidHit:25, acidPadding:4, childOffset:27
});
export const COMBAT = Object.freeze({
  headChance:.15, meleeHeadChance:.10, headMultiplier:2,
  allyRadius:17, allyCooldown:.45,
  // Per direct hit on a survivor, indexed by gun. Explosions use GAME.blastDamage.
  allyDamage:Object.freeze([6,6,12,4,18,8,0,6,4,9,16,10,6,0,14,4,12,15,12,6,0,14,10,7,0,9,4,20]),
  barrelHitbox:25, noiseRadius:1030, shakeRange:720, shakeDuration:.15, bonusDuration:1.8,
  coneSamples:13, pelletForce:171, sniperForce:465, rapidForce:125, lightForce:145,
  explosionForce:480, flameForce:24, sawForce:90, slowLimit:.29, slowTail:.065
});
export const HEAVY=Object.freeze({hp:150,extraRadius:10,axe:27,windup:.35,force:450});
export const EDITOR = Object.freeze({
  minZoom:1,maxZoom:8,zoomStep:1.25,clickTolerance:4,hitTolerance:30,
  gap:40,clearance:36,decorClearance:20,spacing:48,
  messageMs:2600,minBossHp:20,maxBossHp:1000
});
