'use strict';
const fs=require('fs');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const m=html.match(/<script>([\s\S]*)<\/script>/);
if(!m){console.error('NO SCRIPT FOUND');process.exit(1)}
const src=m[1];

// ---------- DOM stubs ----------
function makeEl(id){
 const el={id,children:[],style:{},textContent:'',innerHTML:'',disabled:false,_handlers:{},
  classList:{_s:new Set(),add(c){this._s.add(c)},remove(c){this._s.delete(c)},toggle(c,f){if(f===undefined)f=!this._s.has(c);f?this._s.add(c):this._s.delete(c);return f},contains(c){return this._s.has(c)}},
  addEventListener(t,f){(this._handlers[t]=this._handlers[t]||[]).push(f)},
  getBoundingClientRect(){return{left:0,top:0,width:960,height:540}},
  click(){(this._handlers.click||[]).forEach(f=>f({preventDefault(){}}))}};
 return el;
}
const els={};
const grad={addColorStop(){}};
const ctxStub=new Proxy({},{get(t,p){
 if(p==='createLinearGradient'||p==='createRadialGradient')return()=>grad;
 if(p==='canvas')return{};
 if(typeof p==='string')return(...a)=>{};
 return undefined},set(){return true}});
const canvasEl=makeEl('game');canvasEl.getContext=()=>ctxStub;canvasEl.width=960;canvasEl.height=540;
els['game']=canvasEl;
const docHandlers={};
global.document={getElementById(id){if(!els[id])els[id]=makeEl(id);return els[id]},
 addEventListener(t,f){(docHandlers[t]=docHandlers[t]||[]).push(f)}};
global.window=global;
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb};
const store={templeOfTheSunSave:JSON.stringify({chapter:3,relics:['sun-relic-1','sun-relic-2','sun-relic-3','sun-relic-4','sun-relic-5'],steps:900,wins:2,ch2Best:150,ch2Stars:3,ch3Best:180,ch3Stars:3,ch3Badges:['kit'],kit:{rope:true}})};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]}};

// ---------- load the real game script ----------
eval(src+';global.G={get mode(){return mode},get player(){return player},get boss(){return boss},get pillars(){return pillars},get bridge(){return bridge},get hasRope(){return hasRope},get baitCount(){return baitCount},get hp(){return hp},get objectiveIdx(){return objectiveIdx},get fightStarted(){return fightStarted},get fightWon(){return fightWon},get sealGate(){return sealGate},get checkpoint(){return checkpoint},get relic(){return relic},get exitGate(){return exitGate},get deaths(){return deaths},get runTime(){return runTime},nearAnchor,startPlay}');
const G=global.G;

// ---------- drive ----------
let ts=0,frames=0;
function step(n){for(let i=0;i<n;i++){ts+=33;const cb=rafCb;rafCb=null;if(cb)cb(ts);frames++}}
function key(code,down){(docHandlers[down?'keydown':'keyup']||[]).forEach(f=>f({code,preventDefault(){}}))}
function hold(code,on){key(code,on)}
function press(code){key(code,true);step(2);key(code,false)}
const results=[];
function check(name,cond,extra){results.push((cond?'PASS':'FAIL')+' '+name+(extra?' — '+extra:''));if(!cond)process.exitCode=1}

// shelf carried over from a Ch1-3 save
check('shelf shows 5 of 6 from seeded save',/5 of 6/.test(els['shelfHome'].textContent),els['shelfHome'].textContent.slice(0,60));

// start
els['startBtn'].click();step(5);
check('G.mode is play after start',G.mode==='play');
check('objective 0 shown',/Vine Rope/.test(els['objective'].textContent));

// --- approach: walk right, jump thorns, claim cache, rig rope, gather bait, cross
let guard=0;
while(G.objectiveIdx<3&&guard++<3000){
 hold('ArrowRight',true);
 if(G.player.x>620&&G.player.x<700&&G.player.onGround)press('Space');
 if(G.hasRope&&G.nearAnchor())press('KeyR');
 step(3);
}
hold('ArrowRight',false);
check('rope claimed from cache',G.hasRope===true);
check('G.bridge deployed',G.bridge.deployed===true);
check('bait gathered',G.baitCount>=2,'bait='+G.baitCount);
check('reached objective 3 (enter arena)',G.objectiveIdx===3,'obj='+G.objectiveIdx);

// --- enter arena
guard=0;
while(!G.fightStarted&&guard++<1500){hold('ArrowRight',true);step(3)}
hold('ArrowRight',false);
check('fight started',G.fightStarted===true);
check('seal gate shut or shutting',G.sealGate.shut===true);
check('G.boss bar visible',els['bossWrap'].classList.contains('on'));
check('G.checkpoint moved inside arena',G.checkpoint.x===1700);

// --- the fight: bait charges into G.pillars, strike the stunned core
guard=0;let sawStun=false,sawClang=false;
while(!G.fightWon&&guard++<12000){
 const bcx=G.boss.x+G.boss.w/2,pcx=G.player.x+17;
 if(G.boss.state==='stunned'){
  sawStun=true;
  if(Math.abs(pcx-bcx)>58){hold(bcx>pcx?'ArrowRight':'ArrowLeft',true);hold(bcx>pcx?'ArrowLeft':'ArrowRight',false)}
  else{hold('ArrowRight',false);hold('ArrowLeft',false);press('KeyJ')}
 }else if(G.boss.state==='charging'){
  hold('ArrowRight',false);hold('ArrowLeft',false);
  if(Math.abs(bcx-pcx)<270&&G.player.onGround)press('Space'); // leap the charge line
 }else{
  // stage in front of the nearest intact pillar, on the side facing the G.boss
  const intact=G.pillars.filter(p=>!p.broken);
  let target=G.player.x;
  if(intact.length){
   const pil=intact.reduce((a,p)=>Math.abs(p.x-bcx)<Math.abs(a.x-bcx)?p:a,intact[0]);
   target=bcx<pil.x?pil.x-46:pil.x+pil.w+46;
  }else target=bcx+(bcx<1900?300:-300); // no G.pillars: use the arena walls
  if(Math.abs(pcx-target)>16){hold(target>pcx?'ArrowRight':'ArrowLeft',true);hold(target>pcx?'ArrowLeft':'ArrowRight',false)}
  else{hold('ArrowRight',false);hold('ArrowLeft',false)}
  if(G.boss.state==='telegraph'&&Math.abs(bcx-pcx)<200&&G.player.onGround)press('Space');
 }
 if(G.mode==='lose'){els['retryBtn'].click();step(3)} // G.deaths are allowed; the chapter must still be winnable
 step(3);
 if(G.hp<=0&&G.mode==='play')check('G.hp never negative-deadlocks',false);
}
hold('ArrowRight',false);hold('ArrowLeft',false);
check('G.boss stunned at least once (pillar mechanic fired)',sawStun===true);
check('G.boss defeated',G.fightWon===true,'G.boss.hp='+G.boss.hp+' G.deaths='+G.deaths+' time='+Math.floor(G.runTime)+'s');
check('G.relic risen',G.relic.risen===true);
check('exit gate open',G.exitGate.open===true);

// --- claim G.relic, walk out the Sun Gate
guard=0;
while(G.mode!=='win'&&guard++<3000){
 hold('ArrowRight',true);
 if(G.player.x>3440&&G.player.x<3560&&G.player.onGround)press('Space'); // up onto the altar platform
 step(3);
}
hold('ArrowRight',false);
check('chapter won',G.mode==='win','G.mode='+G.mode);
const finalSave=JSON.parse(store.templeOfTheSunSave);
check('save advanced to chapter 4',finalSave.chapter===4);
check('Guardian Relic on the shelf (6 of 6)',finalSave.relics.includes('sun-relic-6')&&finalSave.relics.length===6);
check('ch4Best recorded',finalSave.ch4Best>0,finalSave.ch4Best+'s');
check('ch4Stars recorded',finalSave.ch4Stars>=1&&finalSave.ch4Stars<=3,'stars='+finalSave.ch4Stars);
check('ape-felled badge earned',finalSave.ch4Badges.includes('ape-felled'),finalSave.ch4Badges.join(','));
check('win screen visible',!els['endScreen'].classList.contains('hidden'));

// --- lose path on a fresh run: stand next to the Ape and take the beating
G.startPlay();step(3);
guard=0;
while(!G.fightStarted&&guard++<2500){hold('ArrowRight',true);if(G.player.x>620&&G.player.x<700&&G.player.onGround)press('Space');if(G.hasRope&&G.nearAnchor())press('KeyR');step(3)}
hold('ArrowRight',false);
guard=0;
while(G.mode!=='lose'&&guard++<6000){
 // hug the G.boss: walk into him and stay
 const bcx=G.boss.x+G.boss.w/2,pcx=G.player.x+17;
 if(Math.abs(pcx-bcx)>40){hold(bcx>pcx?'ArrowRight':'ArrowLeft',true);hold(bcx>pcx?'ArrowLeft':'ArrowRight',false)}
 else{hold('ArrowRight',false);hold('ArrowLeft',false)}
 step(3);
}
hold('ArrowRight',false);hold('ArrowLeft',false);
check('lose screen reached by standing in the Ape',G.mode==='lose','G.mode='+G.mode+' G.hp='+G.hp);
els['retryBtn'].click();step(3);
check('G.checkpoint retry restores play at full HP',G.mode==='play'&&G.hp===100);
check('G.boss reset to full for the rematch',G.boss.hp===G.boss.maxHp&&G.pillars.every(p=>!p.broken));
els['restartBtn']&&G.startPlay();step(3);
check('restart resets the chapter',G.mode==='play'&&G.fightStarted===false&&G.player.x===110);

console.log(results.join('\n'));
console.log('frames simulated: '+frames);
