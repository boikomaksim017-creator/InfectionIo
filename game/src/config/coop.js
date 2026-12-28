// Match distances in world pixels, durations in seconds. Transport deadlines in ms.
export const COVER=Object.freeze({reach:70,health:36,attackRange:39,attackDelay:.75,damage:2,bossDamage:9});
export const REGION_NET=Object.freeze({
  capacity:100,size:80,metres:[30,60,100],ticks:[2,4,12],rosterTicks:60,spawnRings:16,
  crowdAt:40,crowdTicks:3,socketWindow:3
});
export function regionCode(code){return typeof code==='string'&&/^[RS][A-F0-9]{5}$/.test(code)}
const palette=['#46deff','#ffbf44','#ce97ff','#ff8699','#8bed8a','#ffad75'];
export const COOP=Object.freeze({
  capacity:6,privateCapacity:4,nickLength:12,respawn:5,protection:2,spacing:66,screenPadding:100,
  colors:Array.from({length:REGION_NET.capacity},(_,i)=>palette[i%palette.length])
});
export const NET=Object.freeze({
  reconnectMs:800,reconnectMaxMs:12800,stableReplies:3,
  port:8080,socketWindow:6,streamCheckpoint:12,openMs:1500,streamTimeoutMs:1600,streamMs:33,heartbeatMs:100,pushIdleMs:400,saveMs:125,leaseMs:850,waitMs:20,claimWait:30,contactMs:1100,retryMs:1600,
  warmMs:2200,actorRetryMs:80,actorWaitMs:5,actorClaimWait:60,
  storageRetries:10,cloudPollMs:50,rooms:12,codeLength:6,tokenBytes:24,pollMs:33,lobbyMs:350,
  publicDisconnectMs:5000,awayMs:1800,profileLifetime:86400000,extraPlayerMs:9,
  journalLimit:64,checkpointEvery:4,inFlight:3,catchupMs:500,predictMs:450,correctionMs:85,blendMs:100,coastMs:90,coastSpeed:360,coastStep:6,lateCorrectionMs:120,snapDistance:110,timeoutMs:4500,disconnectMs:15000,idleMs:300,eventLimit:240,bodyExtra:2048,telemetryBytes:49152
});

export const MONITOR=Object.freeze({
  windowMs:5000,sceneMs:250,maxFrames:2400,maxPending:4,localRows:120,
  spikeMs:100,spikeLimit:320,logIntervalMs:1000,
  bucketMs:1000,keepMs:7*86400000,maxRows:30000
});
