(() => {
'use strict';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const canvas=$('#game'),ctx=canvas.getContext('2d',{alpha:false}),modelCanvas=$('#models');
const modelRenderer=new NativeModelRenderer(modelCanvas);
const images=new Map();
let W=0,H=0,DPR=1,last=performance.now(),time=0,data=null,screen='title',selectedLevel=0,session=null,toastTimer=0,jukeboxAudio=null,audioContext=null;
const menuMusic=new Audio('assets/original/game/data/audio/music/menu_music.mp3');menuMusic.loop=true;menuMusic.volume=.58;menuMusic.preload='auto';
const butterflyDefs=[
  {id:'butterfly-blue',modelUrl:'assets/original/game/data/compress/butterfly01.bin',texture:'assets/original/game/data/images/textures/models/critters/critters01.png'},
  {id:'butterfly-green',modelUrl:'assets/original/game/data/compress/butterfly02.bin',texture:'assets/original/game/data/images/textures/models/critters/critters01.png'},
  {id:'butterfly-red',modelUrl:'assets/original/game/data/compress/butterfly03.bin',texture:'assets/original/game/data/images/textures/models/critters/critters01.png'}
];
const freshSave=()=>({version:2,unlockedLevel:1,butterflies:{blue:0,green:0,red:0},selectedThumpies:[6],unlockedThumpies:[2,4,6],scores:{},sound:true});
let save=loadSave();
function loadSave(){
  try{
    const old=JSON.parse(localStorage.getItem('thumpies-web-save')||'{}'),next={...freshSave(),...old};
    if(typeof old.butterflies==='number')next.butterflies={blue:old.butterflies,green:0,red:0};
    next.butterflies={...freshSave().butterflies,...next.butterflies};next.unlockedThumpies=[...new Set([2,4,6,...(next.unlockedThumpies||[])])];next.version=2;return next;
  }catch{return freshSave()}
}
function persist(){localStorage.setItem('thumpies-web-save',JSON.stringify(save))}
function resize(){const r=canvas.getBoundingClientRect();DPR=Math.min(devicePixelRatio||1,1.5);W=r.width;H=r.height;canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);ctx.setTransform(DPR,0,0,DPR,0,0);modelRenderer.resize(W,H,DPR)}
addEventListener('resize',resize);resize();
function sceneRect(){const scale=Math.min(W/480,H/320);return{x:(W-480*scale)/2,y:(H-320*scale)/2,w:480*scale,h:320*scale,scale}}
function toast(text){const e=$('#toast');e.textContent=text;e.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.remove('show'),1500)}
function image(path){if(images.has(path))return Promise.resolve(images.get(path));return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>{images.set(path,im);resolve(im)};im.onerror=()=>reject(new Error(`Could not load ${path}`));im.src=path})}
function playOriginal(path,volume=.65){if(!save.sound||!path)return;const a=new Audio(path.startsWith('assets/')?path:`assets/original/game/data/audio/${path}`);a.volume=volume;a.play().catch(()=>{})}
function playSfx(name,volume=.75){playOriginal(`assets/original/game/data/audio/sounds/${name}`,volume)}
function ensureMenuMusic(){if(save.sound&&screen!=='playing'&&!jukeboxAudio){menuMusic.play().catch(()=>{})}}
function pauseMenuMusic(){menuMusic.pause()}
function butterflyTotal(counts=save.butterflies){return Object.values(counts).reduce((sum,value)=>sum+value,0)}
function meetsRequirements(def){return def.requirements.every(req=>(save.butterflies[req.color]||0)>=req.count)}
function syncUnlocks(){if(!data)return;for(const def of data.thumpies)if(meetsRequirements(def)&&!save.unlockedThumpies.includes(def.id)){save.unlockedThumpies.push(def.id);playSfx('unlock_thumpie.wav');toast(`${def.name.toUpperCase()} UNLOCKED`)}persist()}
async function boot(){
  data=await fetch('assets/data/game-data.json').then(r=>{if(!r.ok)throw new Error(`game-data.json: ${r.status}`);return r.json()});syncUnlocks();
  const core=['assets/original/game/data/images/menus/bg_splash.png','assets/original/game/data/images/menus/thumpies_logo.png','assets/original/game/data/images/hud/hud_elements.png','assets/original/game/data/images/particles/particle_hit_swirls.png'];
  await Promise.all(core.map(image));
  $('#loadStatus').textContent=`READY · ${data.stats.levelCount} LEVELS · ${data.stats.phaseCount} AUTHORED PHASES · ${data.thumpies.length} NATIVE MODELS`;
  buildLevels();requestAnimationFrame(frame);
}
function buildLevels(){
  const map=$('#levelGrid');map.innerHTML='';map.style.backgroundImage=`url("${data.levelMap.background}")`;
  data.levels.forEach((level,index)=>{
    const point=data.levelMap.points[index],locked=level.number>save.unlockedLevel,stars=save.scores[level.number]?.stars||0,button=document.createElement('button');
    button.className='level-marker '+(locked?'locked':'');button.style.left=`${point.x-32}px`;button.style.top=`${data.levelMap.height-point.y-32}px`;button.title=`Level ${level.number} · ${level.phases.length} phases`;
    button.innerHTML=`<img class="marker-art" src="${point.marker}" alt=""><span class="level-number">${level.number}</span><img class="level-title" src="${level.titleImage}" alt=""><span class="marker-stars">${'★'.repeat(stars)}${'☆'.repeat(3-stars)}</span>${locked?'<img class="marker-lock" src="assets/generated/ui/lockmark.png" alt="Locked">':''}`;
    button.onclick=()=>{if(locked)return toast('COMPLETE THE PREVIOUS LEVEL');playSfx('menu_select_01.wav');startLevel(index)};map.append(button);
  });
}
function showLevels(){stopSession();$('#title').hidden=true;$('#levelSelect').hidden=false;$('#panel').hidden=true;$('#results').hidden=true;$('#hud').hidden=true;screen='levels';buildLevels();ensureMenuMusic();requestAnimationFrame(()=>{const marker=$$('.level-marker:not(.locked)').at(-1);marker?.scrollIntoView({block:'center',inline:'center'})})}
function showTitle(){stopSession();$('#title').hidden=false;$('#levelSelect').hidden=true;$('#panel').hidden=true;$('#results').hidden=true;$('#hud').hidden=true;screen='title';ensureMenuMusic()}
function showPanel(title,html){$('#panelTitle').textContent=title;$('#panelBody').innerHTML=html;$('#panel').hidden=false}
function showHelp(page=0){
  const paths=['help_pages_background.png','help_pages_background_01.png','help_pages_background_02.png','help_pages_background_03.png','help_pages_background_04.png','help_pages_background_05.png'],path=`assets/original/game/data/images/menus/${paths[page]}`;
  showPanel(`HOW TO PLAY ${page+1}/${paths.length}`,`<img class="help-page" src="${path}" alt="Original Thumpies help page"><button id="prevHelp">PREVIOUS</button><button id="nextHelp">${page===paths.length-1?'DONE':'NEXT'}</button>`);
  $('#prevHelp').onclick=()=>showHelp(page?page-1:paths.length-1);$('#nextHelp').onclick=()=>page===paths.length-1?$('#panel').hidden=true:showHelp(page+1);
}
function requirementHTML(def){
  if(!def.requirements.length)return'ORIGINAL STARTER';
  return def.requirements.filter(req=>req.count>0).map(req=>`<span class="requirement ${req.color}"><img src="assets/generated/ui/butterfly-${req.color}.png" alt="${req.color}">${save.butterflies[req.color]||0}/${req.count}</span>`).join('');
}
function showCollection(){
  showPanel('THUMPIES',`<div class="butterfly-wallet"><span><img src="assets/generated/ui/butterfly-blue.png">${save.butterflies.blue}</span><span><img src="assets/generated/ui/butterfly-green.png">${save.butterflies.green}</span><span><img src="assets/generated/ui/butterfly-red.png">${save.butterflies.red}</span></div><p>These portraits are rendered from the original 1.4 geometry, UVs and texture atlases.</p><div class="thumpie-grid"></div>`);
  const grid=$('.thumpie-grid');for(const thumpie of data.thumpies){const unlocked=save.unlockedThumpies.includes(thumpie.id),active=save.selectedThumpies.includes(thumpie.id),card=document.createElement('button');card.className='thumpie-card '+(!unlocked?'locked ':'')+(active?'active':'');card.innerHTML=`<img src="${thumpie.portrait}" alt="${thumpie.name}"><b>${thumpie.name}</b><small>${unlocked?(active?'ACTIVE · NATIVE MODEL':'AVAILABLE'):requirementHTML(thumpie)}</small>`;card.onclick=()=>{if(!unlocked)return toast('COLLECT THE REQUIRED BUTTERFLIES');if(active&&save.selectedThumpies.length===1)return toast('KEEP AT LEAST ONE THUMPIE');if(active)save.selectedThumpies=save.selectedThumpies.filter(id=>id!==thumpie.id);else save.selectedThumpies.push(thumpie.id);persist();showCollection()};grid.append(card)}
}
function showJukebox(){
  pauseMenuMusic();showPanel('JUKEBOX','<div class="jukebox-list"></div>');const list=$('.jukebox-list');
  data.levels.forEach(level=>{const button=document.createElement('button');button.innerHTML=`<img src="${level.titleImage}" alt=""><small>LEVEL ${level.number} · ORIGINAL SONG ${level.song}</small>`;button.onclick=()=>{if(jukeboxAudio){jukeboxAudio.pause();$$('.jukebox-list button').forEach(x=>x.classList.remove('playing'))}jukeboxAudio=new Audio(level.jukebox);jukeboxAudio.loop=true;jukeboxAudio.volume=.8;jukeboxAudio.play().catch(()=>{});button.classList.add('playing')};list.append(button)});
}
function stopSession(){session=null;$('#countdown').textContent='';modelRenderer.render([],W,H,DPR)}
function decodeAuthoredPhase(phase,layout,levelNumber,phaseIndex){
  const source=phase.authored,tracks=[],allEvents=[];let duration=0,eventNumber=0;
  source.balls.forEach((ball,ballIndex)=>{let base=0;const events=[];ball.phrases.forEach(ref=>{const phrase=source.phraseData[ref.phrase];if(!phrase)return;phrase.keys.forEach(([offsetMs,slot])=>{const target=ref.targets[slot]??-1,targetDef=layout.targets[target],dummy=!targetDef||targetDef.flags!==0||targetDef.x<0,sound=ref.sounds[slot]||'',hash=levelNumber*977+phaseIndex*131+eventNumber*37+ballIndex*17,butterfly=!dummy&&hash%19===0,color=['blue','green','red'][Math.abs(hash)%3];const event={hit:base+offsetMs/1000,target,dummy,sound,slot,ballIndex,judged:dummy,played:false,butterfly,butterflyColor:color,butterflyCollected:false};events.push(event);allEvents.push(event);eventNumber++});base+=phrase.durationMs/1000});duration=Math.max(duration,base);tracks.push({ballIndex,events,duration:base})});
  allEvents.sort((a,b)=>a.hit-b.hit);return{tracks,events:allEvents,duration:Math.max(1,duration)};
}
async function startLevel(index){
  selectedLevel=index;const level=data.levels[index];screen='loading';pauseMenuMusic();if(jukeboxAudio){jukeboxAudio.pause();jukeboxAudio=null}$('#title').hidden=true;$('#levelSelect').hidden=true;$('#panel').hidden=true;$('#hud').hidden=false;$('#results').hidden=true;
  const paths=new Set(['assets/original/game/data/images/hud/hud_elements.png',level.titleImage]);for(const phase of level.phases)data.layouts[phase.layout].images.forEach(path=>paths.add(path));for(const id of save.selectedThumpies){const t=data.thumpies.find(item=>item.id===id);if(t){paths.add(t.texture);paths.add(t.portrait)}}
  await Promise.all([...paths].map(image));await Promise.all([...save.selectedThumpies.map(id=>modelRenderer.load(data.thumpies.find(item=>item.id===id))),...butterflyDefs.map(def=>modelRenderer.load(def))]);
  audioContext=audioContext||new(window.AudioContext||window.webkitAudioContext)();await audioContext.resume();session={level,index,phaseIndex:0,startAt:0,segmentDuration:0,events:[],tracks:[],score:0,combo:0,meter:0,butterflies:{blue:0,green:0,red:0},phaseHits:0,phaseMisses:0,totalHits:0,totalMisses:0,paused:false,electric:false,particles:[],targetFlash:new Map()};updateHud();await beginPhase();
}
async function beginPhase(){
  const S=session;if(!S)return;const phase=S.level.phases[S.phaseIndex],layout=data.layouts[phase.layout],authored=decodeAuthoredPhase(phase,layout,S.level.number,S.phaseIndex);S.tracks=authored.tracks;S.events=authored.events;S.segmentDuration=authored.duration;S.targets=layout.targets;S.phaseHits=0;S.phaseMisses=0;S.combo=0;S.electric=false;S.meter=S.events.some(event=>!event.dummy)?.18:.52;S.particles=[];updateHud();screen='countdown';
  for(const value of ['3','2','1','THUMP!']){if(session!==S)return;$('#countdown').textContent=value;playSfx(value==='THUMP!'?'menu_select_01.wav':'knock.wav',.45);await sleep(value==='THUMP!'?300:520)}
  if(session!==S)return;$('#countdown').textContent='';S.startAt=audioContext.currentTime+.05;screen='playing';
}
function updateHud(){if(!session)return;$('#score').textContent=session.score.toLocaleString();$('#combo').textContent=session.combo;$('#phase').textContent=`${session.phaseIndex+1}/${session.level.phases.length}`;$('#meterBar').style.width=`${clamp(session.meter,0,1)*100}%`;$('#butterflies').textContent=butterflyTotal(save.butterflies)+butterflyTotal(session.butterflies)}
function phaseTime(){return session&&audioContext?audioContext.currentTime-session.startAt:0}
function eventPosition(event){const target=session.targets[event.target];if(!target)return null;const scene=sceneRect();return{x:scene.x+target.x*scene.scale,y:scene.y+target.y*scene.scale}}
function judge(target){
  const S=session;if(!S||screen!=='playing')return;const now=phaseTime(),candidates=S.events.filter(event=>!event.dummy&&!event.judged&&event.target===target).sort((a,b)=>Math.abs(a.hit-now)-Math.abs(b.hit-now)),event=candidates[0],error=event?Math.abs(event.hit-now):99;
  if(!event||error>.28){S.combo=0;S.electric=false;S.meter-=.05;playSfx('button_miss.wav',.55);toast('MISS');return updateHud()}
  event.judged=true;event.played=true;let points,label;if(error<=.075){points=1000;label='PERFECT';S.meter+=.09}else if(error<=.15){points=650;label='GREAT';S.meter+=.065}else{points=350;label='GOOD';S.meter+=.04}S.combo++;S.phaseHits++;S.totalHits++;if(S.combo===8)playSfx('electric.wav',.5);S.electric=S.combo>=8;if(S.electric)points*=2;S.score+=points*(1+Math.floor(S.combo/10));
  if(event.butterfly&&!event.butterflyCollected){event.butterflyCollected=true;S.butterflies[event.butterflyColor]++;playSfx('get_butterfly.wav')}
  if(event.sound)playOriginal(event.sound,.55);const pos=eventPosition(event);if(pos){S.particles.push({x:pos.x,y:pos.y,born:now});S.targetFlash.set(target,now)}toast(`${label}${S.electric?' · ELECTRIC x2':''}`);updateHud();
}
function updatePlay(){
  const S=session;if(!S||screen!=='playing')return;const now=phaseTime();
  for(const event of S.events){if(now>=event.hit&&!event.played&&event.dummy){event.played=true;if(event.sound)playOriginal(event.sound,.35)}if(!event.dummy&&!event.judged&&now>event.hit+.3){event.judged=true;S.phaseMisses++;S.totalMisses++;S.combo=0;S.electric=false;S.meter-=.035}}
  S.meter=clamp(S.meter,0,1);S.particles=S.particles.filter(p=>now-p.born<.7);if(now>=S.segmentDuration+.04)finishPhase();updateHud();
}
function finishPhase(){
  const S=session;if(!S||screen!=='playing')return;screen='phase-end';const hasTargets=S.events.some(event=>!event.dummy);if(hasTargets&&S.meter<.36){playSfx('lose_butterflies.wav');toast('METER EMPTY · RETRY PHASE');setTimeout(()=>{if(session===S)beginPhase()},900);return}playSfx('phase_complete.wav');S.phaseIndex++;if(S.phaseIndex<S.level.phases.length){toast('PHASE COMPLETE!');setTimeout(()=>{if(session===S)beginPhase()},750)}else finishLevel();
}
function finishLevel(){
  const S=session,accuracy=S.totalHits/Math.max(1,S.totalHits+S.totalMisses),stars=accuracy>.9?3:accuracy>.72?2:1;for(const color of ['blue','green','red'])save.butterflies[color]+=S.butterflies[color];save.unlockedLevel=Math.max(save.unlockedLevel,Math.min(data.levels.length,S.level.number+1));const old=save.scores[S.level.number]||{score:0,stars:0};save.scores[S.level.number]={score:Math.max(old.score,S.score),stars:Math.max(old.stars,stars)};syncUnlocks();persist();playSfx('finish_level.wav');$('#hud').hidden=true;$('#resultTitle').textContent='LEVEL COMPLETE!';$('#resultScore').innerHTML=`<div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3-stars)}</div><p>Score: ${S.score.toLocaleString()} · Accuracy: ${Math.round(accuracy*100)}%</p><div class="butterfly-wallet"><span><img src="assets/generated/ui/butterfly-blue.png">${S.butterflies.blue}</span><span><img src="assets/generated/ui/butterfly-green.png">${S.butterflies.green}</span><span><img src="assets/generated/ui/butterfly-red.png">${S.butterflies.red}</span></div>`;$('#results').hidden=false;screen='results';
}
function drawSceneImage(im,scene){if(!im)return;ctx.drawImage(im,0,0,Math.min(480,im.width),Math.min(320,im.height),scene.x,scene.y,scene.w,scene.h)}
function renderTitle(){const scene=sceneRect();ctx.fillStyle='#030806';ctx.fillRect(0,0,W,H);drawSceneImage(images.get('assets/original/game/data/images/menus/bg_splash.png'),scene)}
function targetSprite(kind){return data.hudSprites[`LAYOUT_TYPE_${String(kind).padStart(2,'0')}_${['PURPLE_SHROOM','ORANGE_SHROOM','GREEN_SHROOM','BLUE_SHROOM','DRUM_PAD_X','DRUM_PAD_SPIRAL','DRUM_PAD_TURTLE','DRUM_PAD_STUMP','TILTED_PINK_SHROOM','TILTED_ORANGE_SHROOM','TILTED_PURPLE_SHROOM','TILTED_BLUE_SHROOM','DRUM_PAD_S','DRUM_PAD_SUN'][kind]}`]}
function drawTarget(target,index,scene,now){
  if(target.flags!==0||target.x<0)return;const atlas=images.get('assets/original/game/data/images/hud/hud_elements.png'),sprite=targetSprite(target.kind);if(!atlas||!sprite)return;const flash=session.targetFlash.get(index),pulse=flash!==undefined&&now-flash<.16?1.12:1,w=sprite.width*scene.scale*pulse,h=sprite.height*scene.scale*pulse,x=scene.x+target.x*scene.scale-w/2,y=scene.y+target.y*scene.scale-h*.53;ctx.drawImage(atlas,sprite.x,sprite.y,sprite.width,sprite.height,x,y,w,h);
}
function getTrackPosition(track,now){
  const events=track.events;if(!events.length)return null;let nextIndex=events.findIndex(event=>event.hit>now);if(nextIndex<0)nextIndex=events.length-1;const next=events[nextIndex],prev=events[Math.max(0,nextIndex-1)];const a=session.targets[prev.target],b=session.targets[next.target];if(!a&&!b)return null;const aa=a||b,bb=b||a,span=Math.max(.001,next.hit-prev.hit),p=next===prev?1:clamp((now-prev.hit)/span,0,1),scene=sceneRect(),arc=Math.min(175,58+span*50),x=scene.x+(aa.x+(bb.x-aa.x)*p)*scene.scale,y=scene.y+(aa.y+(bb.y-aa.y)*p-Math.sin(p*Math.PI)*arc)*scene.scale,landing=Math.min(Math.abs(now-prev.hit),Math.abs(now-next.hit)),squash=landing<.11?(1-landing/.11):0;
  return{x,y,next,roll:(track.ballIndex%2?1:-1)*(now*2.2+track.ballIndex*.9),yaw:Math.sin(now*.9+track.ballIndex)*.12,squashX:1+squash*.22,squashY:1-squash*.2};
}
function renderGame(){
  const S=session;if(!S)return[];const phase=S.level.phases[S.phaseIndex]||S.level.phases.at(-1),layout=data.layouts[phase.layout],scene=sceneRect(),now=phaseTime();ctx.fillStyle='#020504';ctx.fillRect(0,0,W,H);drawSceneImage(images.get(layout.images[0]),scene);drawSceneImage(images.get(layout.images[1]),scene);ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=.72;drawSceneImage(images.get(layout.images[2]),scene);ctx.restore();for(let i=0;i<S.targets.length;i++)drawTarget(S.targets[i],i,scene,now);
  const instances=[],ids=save.selectedThumpies.length?save.selectedThumpies:[6];for(const track of S.tracks){const pos=getTrackPosition(track,now);if(!pos)continue;const id=ids[track.ballIndex%ids.length],radius=41*scene.scale;instances.push({id,x:pos.x,y:pos.y,radius,roll:pos.roll,yaw:pos.yaw,squashX:pos.squashX,squashY:pos.squashY,electric:S.electric});if(pos.next.butterfly&&!pos.next.butterflyCollected)instances.push({id:`butterfly-${pos.next.butterflyColor}`,x:pos.x+radius*.72,y:pos.y-radius*.52,radius:radius*.32,roll:-time*2,yaw:Math.sin(time*5)*.5})}
  const particle=images.get('assets/original/game/data/images/particles/particle_hit_swirls.png');if(particle)for(const p of S.particles){const age=(now-p.born)/.7,size=(36+age*80)*scene.scale;ctx.save();ctx.globalAlpha=1-age;ctx.translate(p.x,p.y);ctx.rotate(age*Math.PI*2);ctx.drawImage(particle,-size/2,-size/2,size,size);ctx.restore()}
  const title=images.get(S.level.titleImage);if(title)ctx.drawImage(title,scene.x+scene.w/2-128*scene.scale,scene.y+8*scene.scale,256*scene.scale,64*scene.scale);return instances;
}
function drawFallback(instances){for(const item of instances){if(typeof item.id!=='number')continue;const def=data.thumpies.find(t=>t.id===item.id),im=def&&images.get(def.portrait);if(im)ctx.drawImage(im,item.x-item.radius,item.y-item.radius,item.radius*2,item.radius*2)}}
function frame(now){const dt=Math.min(.05,(now-last)/1000);last=now;time+=dt;ctx.setTransform(DPR,0,0,DPR,0,0);let instances=[],clip=null;if(screen==='playing'||screen==='phase-end'||screen==='countdown'){instances=renderGame();clip=sceneRect()}else renderTitle();if(!modelRenderer.render(instances,W,H,DPR,clip))drawFallback(instances);updatePlay();requestAnimationFrame(frame)}
canvas.addEventListener('pointerdown',event=>{if(screen!=='playing')return;const rect=canvas.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top,scene=sceneRect();let best=-1,distance=58*scene.scale;session.targets.forEach((target,index)=>{if(target.flags!==0||target.x<0)return;const d=Math.hypot(x-(scene.x+target.x*scene.scale),y-(scene.y+target.y*scene.scale));if(d<distance){distance=d;best=index}});if(best>=0)judge(best);else{session.combo=0;session.electric=false;session.meter-=.03;playSfx('button_miss.wav');updateHud()}});
$('#adventureButton').onclick=showLevels;$('#jukeboxButton').onclick=showJukebox;$('#collectionButton').onclick=showCollection;$('#helpButton').onclick=()=>showHelp(0);$$('[data-back]').forEach(button=>button.onclick=showTitle);$$('[data-close]').forEach(button=>button.onclick=()=>{$('#panel').hidden=true;if(jukeboxAudio){jukeboxAudio.pause();jukeboxAudio=null}ensureMenuMusic()});
$('#pauseButton').onclick=()=>{if(!session)return;session.paused=true;audioContext.suspend();showPanel('PAUSED','<button id="resumeGame">RESUME</button><button id="quitGame">QUIT TO LEVELS</button>');$('#resumeGame').onclick=()=>{session.paused=false;audioContext.resume();$('#panel').hidden=true};$('#quitGame').onclick=()=>{audioContext.resume();$('#panel').hidden=true;showLevels()}};
$('#retryButton').onclick=()=>startLevel(selectedLevel);$('#nextButton').onclick=()=>startLevel(Math.min(data.levels.length-1,selectedLevel+1));$('#levelsButton').onclick=()=>{$('#results').hidden=true;showLevels()};
addEventListener('pointerdown',ensureMenuMusic,{once:true});
window.__thumpiesDebug=()=>({screen,levels:data?.levels.length||0,phaseCount:data?.stats.phaseCount||0,nativeModels:data?.thumpies.length||0,session:session&&{level:session.level.number,phase:session.phaseIndex+1,events:session.events.length,authoredDuration:session.segmentDuration,score:session.score,meter:session.meter},save});
boot().catch(error=>{console.error(error);$('#loadStatus').textContent=`LOAD ERROR: ${error.message}`});
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});
})();
