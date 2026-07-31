(() => {
'use strict';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const canvas=$('#game'),ctx=canvas.getContext('2d',{alpha:true});
const glcanvas=$('#glcanvas');
let renderer, scene, camera, models = new Map(), currentModel = null;
if (window.THREE) {
  renderer = new THREE.WebGLRenderer({canvas: glcanvas, alpha: true, antialias: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  scene = new THREE.Scene();
  // Key light — warm directional from upper-left
  const keyLight = new THREE.DirectionalLight(0xfff5e0, 1.4);
  keyLight.position.set(-0.5, 1.2, 1);
  scene.add(keyLight);
  // Fill light — cool, softer from the right
  const fillLight = new THREE.DirectionalLight(0xc8d8ff, 0.45);
  fillLight.position.set(1, 0.3, 0.6);
  scene.add(fillLight);
  // Rim light — subtle back-light for silhouette pop
  const rimLight = new THREE.DirectionalLight(0xffffff, 0.35);
  rimLight.position.set(0, -0.5, -1);
  scene.add(rimLight);
  scene.add(new THREE.AmbientLight(0xffffff, 0.35));
  camera = new THREE.OrthographicCamera(0, 1, 1, 0, -1000, 1000);
  camera.position.z = 100;
}

let W=0,H=0,DPR=1,last=performance.now(),time=0,data=null,screen='title',selectedLevel=0,session=null,toastTimer=0,jukeboxAudio=null,audioContext=null;
const images=new Map(),buffers=new Map(),thumpieColors=new Map();
const freshSave=()=>({version:1,unlockedLevel:1,butterflies:0,selectedThumpies:[6],unlockedThumpies:[6],scores:{},sound:true});
let save=loadSave();
function loadSave(){try{return{...freshSave(),...JSON.parse(localStorage.getItem('thumpies-web-save')||'{}')}}catch{return freshSave()}}
function persist(){localStorage.setItem('thumpies-web-save',JSON.stringify(save))}
function resize(){const r=canvas.getBoundingClientRect();DPR=Math.min(devicePixelRatio||1,1.5);W=r.width;H=r.height;canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);ctx.setTransform(DPR,0,0,DPR,0,0);
if(renderer){
  renderer.setSize(W, H, false);
  camera.left = 0;
  camera.right = W;
  camera.top = 0;
  camera.bottom = H;
  camera.updateProjectionMatrix();
}}
addEventListener('resize',resize);resize();
function toast(text){const e=$('#toast');e.textContent=text;e.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.remove('show'),1500)}
function image(path){if(images.has(path))return Promise.resolve(images.get(path));return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>{images.set(path,im);resolve(im)};im.onerror=()=>reject(new Error(`Could not load ${path}`));im.src=path})}
async function buffer(path){if(buffers.has(path))return buffers.get(path);audioContext=audioContext||new(window.AudioContext||window.webkitAudioContext)();const promise=fetch(path).then(r=>{if(!r.ok)throw new Error(`${path}: HTTP ${r.status}`);return r.arrayBuffer()}).then(b=>audioContext.decodeAudioData(b));buffers.set(path,promise);return promise}
function playSfx(name,volume=.75){if(!save.sound)return;const a=new Audio(`assets/original/game/data/audio/sounds/${name}`);a.volume=volume;a.play().catch(()=>{})}
function cover(im,x,y,w,h){const scale=Math.max(w/im.width,h/im.height),sw=w/scale,sh=h/scale;ctx.drawImage(im,(im.width-sw)/2,(im.height-sh)/2,sw,sh,x,y,w,h)}
function load3DModel(def) {
  if (!window.THREE || !def.model) return Promise.resolve();
  return new Promise(resolve => {
    const stem = def.model.replace('.bin','').replace('_detailed01','').replace('01','');
    const objPath = `assets/data/models/${stem}.obj`;
    const texturePath = def.texture;
    const loader = new THREE.OBJLoader();
    loader.load(objPath, obj => {
      // Auto-center the model geometry
      const box = new THREE.Box3().setFromObject(obj);
      const center = box.getCenter(new THREE.Vector3());
      obj.traverse(child => {
        if (child.isMesh) child.geometry.translate(-center.x, -center.y, -center.z);
      });
      const texLoader = new THREE.TextureLoader();
      texLoader.load(texturePath, tex => {
        tex.flipY = false;
        obj.traverse(child => {
          if (child.isMesh) {
            child.material = new THREE.MeshPhongMaterial({
              map: tex,
              specular: 0x333333,
              shininess: 18,
              emissive: 0x000000,
            });
            child.geometry.computeVertexNormals();
          }
        });
        models.set(def.id, obj);
        resolve();
      }, undefined, () => {
        // Texture failed — still set up material without map
        obj.traverse(child => {
          if (child.isMesh) {
            child.material = new THREE.MeshPhongMaterial({
              color: 0x888888,
              specular: 0x222222,
              shininess: 12,
            });
            child.geometry.computeVertexNormals();
          }
        });
        models.set(def.id, obj);
        resolve();
      });
    }, undefined, () => resolve()); // if obj fails, resolve anyway
  });
}
async function boot(){data=await fetch('assets/data/game-data.json').then(r=>r.json());const core=['assets/original/game/data/images/menus/bg_splash.png','assets/original/game/data/images/menus/thumpies_logo.png','assets/original/game/data/images/menus/level_selection/tree.png'];await Promise.all(core.map(image));$('#loadStatus').textContent=`Ready: ${data.stats.levelCount} levels · ${data.stats.phaseCount} original phases · ${data.thumpies.length} Thumpies`;buildLevels();requestAnimationFrame(frame)}
function buildLevels(){const grid=$('#levelGrid');grid.innerHTML='';for(const level of data.levels){const button=document.createElement('button'),locked=level.number>save.unlockedLevel,stars=save.scores[level.number]?.stars||0;button.className='level-card '+(locked?'locked':'');button.innerHTML=`<img src="${level.titleImage}" alt=""><strong>LEVEL ${level.number}</strong><span class="stars">${'★'.repeat(stars)}${'☆'.repeat(3-stars)}</span><small>${level.phases.length} PHASES</small>`;button.onclick=()=>{if(locked)return toast('COMPLETE THE PREVIOUS LEVEL');startLevel(level.number-1)};grid.append(button)}}
function showLevels(){$('#title').hidden=true;$('#levelSelect').hidden=false;screen='levels';buildLevels()}
let titleMusic = null;
function playTitleMusic() {
  if (!save.sound) return;
  if (!titleMusic) {
    titleMusic = new Audio('assets/original/game/data/audio/music/menu_music.mp3');
    titleMusic.loop = true;
    titleMusic.volume = 0.6;
  }
  titleMusic.play().catch(()=>{});
}
function stopTitleMusic() {
  if (titleMusic) titleMusic.pause();
}
function showTitle(){stopSession();playTitleMusic();$('#title').hidden=false;$('#levelSelect').hidden=true;$('#panel').hidden=true;$('#results').hidden=true;$('#hud').hidden=true;screen='title'}
function showPanel(title,html){$('#panelTitle').textContent=title;$('#panelBody').innerHTML=html;$('#panel').hidden=false}
function showHelp(page=0){const paths=['help_pages_background.png','help_pages_background_01.png','help_pages_background_02.png','help_pages_background_03.png','help_pages_background_04.png','help_pages_background_05.png'],path=`assets/original/game/data/images/menus/${paths[page]}`;showPanel(`HOW TO PLAY ${page+1}/${paths.length}`,`<img class="help-page" src="${path}" alt="Help"><p>Tap a target as a Thumpie lands. Good timing fills the Thump-o-Meter; misses empty it. Perfect streaks electrify the Thumpies for double points.</p><button id="prevHelp">PREVIOUS</button><button id="nextHelp">${page===paths.length-1?'DONE':'NEXT'}</button>`);$('#prevHelp').onclick=()=>showHelp(page? page-1:paths.length-1);$('#nextHelp').onclick=()=>page===paths.length-1?$('#panel').hidden=true:showHelp(page+1)}
function showCollection(){showPanel('THUMPIES',`<p>Collect butterflies in levels to unlock more Thumpies. Select any unlocked character for the bouncing ball.</p><div class="thumpie-grid"></div>`);const grid=$('.thumpie-grid');for(const thumpie of data.thumpies){const unlocked=save.unlockedThumpies.includes(thumpie.id),active=save.selectedThumpies.includes(thumpie.id),card=document.createElement('button');card.className='thumpie-card '+(!unlocked?'locked':'');card.innerHTML=`<img src="${thumpie.texture}" alt=""><b>${thumpie.name}</b><small>${unlocked?(active?'✓ ACTIVE':'AVAILABLE'):`🔒 ${thumpie.unlockButterflies} 🦋`}</small>`;card.onclick=()=>{if(!unlocked)return;if(active&&save.selectedThumpies.length===1)return toast('KEEP AT LEAST ONE THUMPIE');if(active)save.selectedThumpies=save.selectedThumpies.filter(id=>id!==thumpie.id);else save.selectedThumpies.push(thumpie.id);persist();showCollection()};grid.append(card)}}
function showJukebox(){showPanel('JUKEBOX','<div class="jukebox-list"></div>');const list=$('.jukebox-list');data.levels.forEach(level=>{const button=document.createElement('button');button.textContent=`LEVEL ${level.number} · SONG ${level.song}`;button.onclick=()=>{if(jukeboxAudio){jukeboxAudio.pause();$$('.jukebox-list button').forEach(x=>x.classList.remove('playing'))}jukeboxAudio=new Audio(level.jukebox);jukeboxAudio.loop=true;jukeboxAudio.play().catch(()=>{});button.classList.add('playing')};list.append(button)})}
function stopSession(){if(session?.source)try{session.source.stop()}catch{}session=null;$('#countdown').textContent=''}
function analyzeOnsets(audio){const samples=audio.getChannelData(0),rate=audio.sampleRate,hop=1024,energy=[];for(let i=0;i+hop<samples.length;i+=hop){let sum=0;for(let j=0;j<hop;j++){const v=samples[i+j];sum+=v*v}energy.push(Math.sqrt(sum/hop))}const flux=energy.map((v,i)=>Math.max(0,v-(energy[i-1]||0))),events=[];for(let i=4;i<flux.length-4;i++){let mean=0;for(let j=i-4;j<=i+4;j++)mean+=flux[j];mean/=9;if(flux[i]>mean*1.75&&flux[i]>.012){const t=i*hop/rate;if(!events.length||t-events.at(-1)>.24)events.push(t)}}return events}
async function startLevel(index){stopTitleMusic();selectedLevel=index;const level=data.levels[index];screen='loading';$('#levelSelect').hidden=true;$('#panel').hidden=true;$('#hud').hidden=false;$('#results').hidden=true;$('#loadStatus').textContent='Loading original song…';const paths=new Set;for(const phase of level.phases){const layout=data.layouts[phase.layout];layout.images.forEach(p=>paths.add(p))}for(const id of save.selectedThumpies){const t=data.thumpies.find(x=>x.id===id);if(t?.texture)paths.add(t.texture)}await Promise.all([...paths].map(image));await Promise.all(save.selectedThumpies.map(id => {const t=data.thumpies.find(x=>x.id===id); return t?load3DModel(t):Promise.resolve()}));audioContext=audioContext||new(window.AudioContext||window.webkitAudioContext)();await audioContext.resume();const audio=await buffer(level.jukebox),onsets=analyzeOnsets(audio);session={level,index,phaseIndex:0,audio,onsets,source:null,startAt:0,segmentStart:0,segmentDuration:0,events:[],score:0,combo:0,meter:0,butterflies:0,hits:0,misses:0,paused:false,electric:false};updateHud();await beginPhase()}
async function beginPhase(){const S=session,level=S.level,phase=level.phases[S.phaseIndex],count=level.phases.length;S.segmentStart=S.audio.duration*S.phaseIndex/count;S.segmentDuration=S.audio.duration/count;const local=S.onsets.filter(t=>t>=S.segmentStart+.3&&t<S.segmentStart+S.segmentDuration-.2).map(t=>t-S.segmentStart);while(local.length<Math.max(8,S.segmentDuration*1.5))local.push(.45+local.length*.55);local.sort((a,b)=>a-b);const layout=data.layouts[phase.layout],targets=layout.targets.filter(t=>t.kind!==0&&t.x>=0);S.events=local.map((hit,i)=>({hit,target:i%Math.max(1,Math.min(targets.length,phase.balls||targets.length)),judged:false,butterfly:Math.random()<.09}));S.targets=targets;S.meter=.18;S.hits=0;S.misses=0;updateHud();screen='countdown';for(const value of ['3','2','1','THUMP!']){$('#countdown').textContent=value;playSfx(value==='THUMP!'?'menu_select_01.wav':'knock.wav',.45);await new Promise(r=>setTimeout(r,value==='THUMP!'?350:600))}$('#countdown').textContent='';S.source=audioContext.createBufferSource();S.source.buffer=S.audio;S.source.connect(audioContext.destination);S.startAt=audioContext.currentTime+.08;S.source.start(S.startAt,S.segmentStart,S.segmentDuration);screen='playing'}
function updateHud(){if(!session)return;$('#score').textContent=session.score;$('#combo').textContent=session.combo;$('#phase').textContent=`${session.phaseIndex+1}/${session.level.phases.length}`;$('#meterBar').style.width=`${clamp(session.meter,0,1)*100}%`;$('#butterflies').textContent=save.butterflies+session.butterflies}
function phaseTime(){return session?audioContext.currentTime-session.startAt:0}
function judge(target){const S=session;if(!S||screen!=='playing')return;const now=phaseTime(),candidates=S.events.filter(e=>!e.judged&&e.target===target).sort((a,b)=>Math.abs(a.hit-now)-Math.abs(b.hit-now)),event=candidates[0],error=event?Math.abs(event.hit-now):99;if(!event||error>.28){S.combo=0;S.meter-=.05;playSfx('button_miss.wav',.55);toast('MISS');return updateHud()}event.judged=true;let points,label;if(error<=.075){points=1000;label='PERFECT';S.meter+=.09}else if(error<=.15){points=650;label='GREAT';S.meter+=.065}else{points=350;label='GOOD';S.meter+=.04}S.combo++;S.hits++;S.electric=S.combo>=8;if(S.electric)points*=2;S.score+=points*(1+Math.floor(S.combo/10));if(event.butterfly){S.butterflies++;playSfx('get_butterfly.wav')}playHitSound(target);toast(`${label}${S.electric?' · ELECTRIC x2':''}`);updateHud()}
function playHitSound(target){const phase=session.level.phases[session.phaseIndex],sound=phase.sounds[target%Math.max(1,phase.sounds.length)];if(sound){const path=`assets/original/game/data/audio/${sound}`;const a=new Audio(path);a.volume=.45;a.play().catch(()=>{})}}
function updatePlay(){const S=session;if(!S||screen!=='playing')return;const now=phaseTime();for(const event of S.events)if(!event.judged&&now>event.hit+.3){event.judged=true;S.misses++;S.combo=0;S.meter-=.035}S.meter=clamp(S.meter,0,1);if(now>=S.segmentDuration-.03)finishPhase();updateHud()}
function finishPhase(){const S=session;if(screen!=='playing')return;screen='phase-end';try{S.source.stop()}catch{}if(S.meter<.36){playSfx('lose_butterflies.wav');S.butterflies=0;toast('METER EMPTY · RETRY PHASE');setTimeout(beginPhase,1000);return}playSfx('phase_complete.wav');S.phaseIndex++;if(S.phaseIndex<S.level.phases.length){toast('PHASE COMPLETE!');setTimeout(beginPhase,900)}else finishLevel()}
function finishLevel(){const S=session,accuracy=S.hits/Math.max(1,S.hits+S.misses),stars=accuracy>.9?3:accuracy>.72?2:1;save.butterflies+=S.butterflies;save.unlockedLevel=Math.max(save.unlockedLevel,Math.min(data.levels.length,S.level.number+1));for(const t of data.thumpies)if(save.butterflies>=t.unlockButterflies&&!save.unlockedThumpies.includes(t.id))save.unlockedThumpies.push(t.id);const old=save.scores[S.level.number]||{score:0,stars:0};save.scores[S.level.number]={score:Math.max(old.score,S.score),stars:Math.max(old.stars,stars)};persist();playSfx('finish_level.wav');$('#hud').hidden=true;$('#resultTitle').textContent='LEVEL COMPLETE!';$('#resultScore').innerHTML=`<div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3-stars)}</div><p>Score: ${S.score.toLocaleString()} · Accuracy: ${Math.round(accuracy*100)}% · Butterflies: ${S.butterflies}</p>`;$('#results').hidden=false;screen='results'}
function renderTitle(){const bg=images.get('assets/original/game/data/images/menus/bg_splash.png');if(bg)cover(bg,0,0,W,H);else{ctx.clearRect(0,0,W,H);ctx.fillStyle='#152b22';ctx.fillRect(0,0,W,H)}}
let modelPool = [];
function renderGame(){const S=session,phase=S.level.phases[S.phaseIndex]||S.level.phases.at(-1),layout=data.layouts[phase.layout],sky=images.get(layout.images[0]),back=images.get(layout.images[1]),hi=images.get(layout.images[2]);if(sky)cover(sky,0,0,W,H);else ctx.clearRect(0,0,W,H);if(back)ctx.drawImage(back,0,0,W,H);if(hi)ctx.drawImage(hi,0,0,W,H);const scaleX=W/500,scaleY=H/400,now=phaseTime();for(let i=0;i<S.targets.length;i++)drawTarget(S.targets[i],i,scaleX,scaleY);
let poolIndex = 0;
for(const event of S.events){if(event.judged)continue;const delta=event.hit-now;if(delta>1.15||delta<-.35)continue;const target=S.targets[event.target]||{x:250,y:270},tx=target.x*scaleX,ty=target.y*scaleY;let p=clamp(1-delta/1.1,0,1),y=ty-(1-p)*(H*.55),x=tx+Math.sin(p*Math.PI)*28*(event.target%2?1:-1);if(delta<0)y=ty-Math.sin(clamp(-delta/.35,0,1)*Math.PI)*90;
const r = Math.min(W,H)*.095;
if (window.THREE) {
  const ids=save.selectedThumpies.length?save.selectedThumpies:[6];
  const id=ids[Math.floor((S.phaseIndex||0)%ids.length)];
  const baseModel = models.get(id);
  if (baseModel) {
    if (poolIndex >= modelPool.length) {
      const clone = baseModel.clone();
      // Clone materials so electric glow can be set per-instance
      clone.traverse(child => {
        if (child.isMesh && child.material) {
          child.material = child.material.clone();
        }
      });
      scene.add(clone);
      modelPool.push(clone);
    }
    const mesh = modelPool[poolIndex++];
    mesh.visible = true;
    mesh.position.set(x, y, 0);
    const squish = delta < 0 ? 1 - Math.sin(clamp(-delta/.35,0,1)*Math.PI)*0.45 : 1;
    // Gentle idle bob
    const idleBob = Math.sin(time * 3.5 + event.hit * 5) * r * 0.08;
    mesh.position.y = y + idleBob;
    mesh.scale.set(r*3.2, r*3.2 * squish, r*3.2);
    mesh.rotation.y = Math.sin(time * 1.8) * 0.35;
    mesh.rotation.x = -delta * Math.PI * 0.8;
    // Electric glow: set emissive cyan on materials
    const emissiveColor = S.electric ? new THREE.Color(0x22ffee) : new THREE.Color(0x000000);
    mesh.traverse(child => {
      if (child.isMesh && child.material && child.material.emissive) {
        child.material.emissive.lerp(emissiveColor, 0.15);
      }
    });
    // Draw a 2D shadow blob beneath the 3D model
    const shadowY = ty + r * 0.6;
    ctx.save();
    ctx.globalAlpha = 0.22 * (1 - idleBob / (r * 0.15 + 0.01));
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(tx, shadowY, r * 0.75, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawThumpie(x,y,r,event.butterfly,S.electric,true);
    continue;
  }
}
drawThumpie(x,y,r,event.butterfly,S.electric)}
for(let i=poolIndex; i<modelPool.length; i++) modelPool[i].visible = false;
if (window.THREE && renderer) {
  renderer.render(scene, camera);
}
ctx.fillStyle='#fff';ctx.font='900 18px Trebuchet MS';ctx.textAlign='center';ctx.fillText(`LEVEL ${S.level.number}`,W/2,34)}
function drawTarget(target,index,sx,sy){const x=target.x*sx,y=target.y*sy,w=Math.max(52,target.width*sx*1.35),h=Math.max(28,target.height*sy*1.2),colors=['#a24386','#d47430','#6e9e35','#3c758e','#a93c37','#7d5dac'];ctx.save();ctx.translate(x,y);ctx.strokeStyle='#ecd28a66';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,0,w*.52,h*.42,0,0,Math.PI*2);ctx.stroke();ctx.restore()}
function thumpieColor(def){if(thumpieColors.has(def.id))return thumpieColors.get(def.id);const texture=images.get(def.texture),sample=document.createElement('canvas');sample.width=32;sample.height=32;const context=sample.getContext('2d');if(texture)context.drawImage(texture,0,0,32,32);const pixels=context.getImageData(0,0,32,32).data;let r=0,g=0,b=0,count=0;for(let i=0;i<pixels.length;i+=4){const max=Math.max(pixels[i],pixels[i+1],pixels[i+2]),min=Math.min(pixels[i],pixels[i+1],pixels[i+2]);if(max<25||min>235||max-min<12)continue;r+=pixels[i];g+=pixels[i+1];b+=pixels[i+2];count++}const color=count?`rgb(${r/count|0},${g/count|0},${b/count|0})`:`hsl(${def.id*47%360} 65% 52%)`;thumpieColors.set(def.id,color);return color}
function drawThumpie(x,y,r,butterfly,electric,skipBody=false){
const ids=save.selectedThumpies.length?save.selectedThumpies:[6],id=ids[Math.floor((session?.phaseIndex||0)%ids.length)],def=data.thumpies.find(t=>t.id===id)||data.thumpies[6],color=thumpieColor(def);ctx.save();ctx.translate(x,y);if(electric){const grd=ctx.createRadialGradient(0,0,r*.8,0,0,r*1.4);grd.addColorStop(0,'#8efaff');grd.addColorStop(1,'#8efaff00');ctx.fillStyle=grd;ctx.beginPath();ctx.arc(0,0,r*1.5,0,Math.PI*2);ctx.fill()}
if(!skipBody){ctx.strokeStyle=color;ctx.lineWidth=Math.max(3,r*.12);for(let i=0;i<28;i++){const a=i/28*Math.PI*2,length=r*(1.02+(i%3)*.05);ctx.beginPath();ctx.moveTo(Math.cos(a)*r*.78,Math.sin(a)*r*.78);ctx.lineTo(Math.cos(a)*length,Math.sin(a)*length);ctx.stroke()}const gradient=ctx.createRadialGradient(-r*.25,-r*.3,r*.08,0,0,r);gradient.addColorStop(0,'#fff8');gradient.addColorStop(.18,color);gradient.addColorStop(1,'#27100e');ctx.fillStyle=gradient;ctx.beginPath();ctx.arc(0,0,r*.9,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#27100e';ctx.lineWidth=4;ctx.stroke();ctx.fillStyle='#f5db47';ctx.beginPath();ctx.arc(-r*.28,-r*.2,r*.19,0,Math.PI*2);ctx.arc(r*.28,-r*.2,r*.19,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#582719';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#111';ctx.beginPath();ctx.arc(-r*.25,-r*.18,r*.075,0,Math.PI*2);ctx.arc(r*.25,-r*.18,r*.075,0,Math.PI*2);ctx.fill();ctx.fillStyle='#25100d';ctx.beginPath();ctx.ellipse(0,r*.3,r*.39,r*.25,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#f2dfaa';for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(i*r*.13-r*.05,r*.12);ctx.lineTo(i*r*.13,r*.27);ctx.lineTo(i*r*.13+r*.05,r*.12);ctx.fill()}}
if(butterfly){ctx.font=`${r*.55}px Arial`;ctx.fillText('🦋',r*.55,-r*.4)}ctx.restore()}
function frame(now){const dt=Math.min(.05,(now-last)/1000);last=now;time+=dt;ctx.setTransform(DPR,0,0,DPR,0,0);if(screen==='playing'||screen==='phase-end'||screen==='countdown')renderGame();else {renderTitle(); if(window.THREE&&renderer)renderer.clear();}updatePlay();requestAnimationFrame(frame)}
document.addEventListener('pointerdown', () => {
  if(screen==='title') playTitleMusic();
}, {once: true});
canvas.addEventListener('pointerdown',event=>{if(screen!=='playing')return;const rect=canvas.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top,layout=data.layouts[session.level.phases[session.phaseIndex].layout],sx=W/500,sy=H/400;let best=-1,distance=90;session.targets.forEach((target,index)=>{const d=Math.hypot(x-target.x*sx,y-target.y*sy);if(d<distance){distance=d;best=index}});if(best>=0)judge(best);else{session.combo=0;session.meter-=.03;playSfx('button_miss.wav');updateHud()}});
$('#adventureButton').onclick=showLevels;$('#jukeboxButton').onclick=showJukebox;$('#collectionButton').onclick=showCollection;$('#helpButton').onclick=()=>showHelp(0);$$('[data-back]').forEach(b=>b.onclick=showTitle);$$('[data-close]').forEach(b=>b.onclick=()=>{$('#panel').hidden=true;if(jukeboxAudio)jukeboxAudio.pause()});$('#pauseButton').onclick=()=>{if(!session)return;session.paused=!session.paused;if(session.paused){audioContext.suspend();showPanel('PAUSED','<button id="resumeGame">RESUME</button><button id="quitGame">QUIT TO LEVELS</button>');$('#resumeGame').onclick=()=>{session.paused=false;audioContext.resume();$('#panel').hidden=true};$('#quitGame').onclick=()=>{stopSession();$('#panel').hidden=true;$('#hud').hidden=true;showLevels()}}};$('#retryButton').onclick=()=>startLevel(selectedLevel);$('#nextButton').onclick=()=>startLevel(Math.min(data.levels.length-1,selectedLevel+1));$('#levelsButton').onclick=()=>{stopSession();$('#results').hidden=true;showLevels()};
window.__thumpiesDebug=()=>({screen,levels:data?.levels.length||0,phaseCount:data?.stats.phaseCount||0,session:session&&{level:session.level.number,phase:session.phaseIndex+1,events:session.events.length,score:session.score,meter:session.meter},save});
boot().catch(error=>{console.error(error);$('#loadStatus').textContent=`LOAD ERROR: ${error.message}`});
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});
})();
