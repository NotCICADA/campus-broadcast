const PRESENTATION_DURATION_MS = 30000, FINAL_PICK_PRESENTATION_DURATION_MS = 10000;
const SOUNDTRACK_FADE_OUT_MS = 650, SOUNDTRACK_FADE_IN_MS = 950;
let overlayHeroes = new Map(), seenPresentation = null, heroAudio = null, soundtrack = null, soundtrackKey = null, soundtrackTracks = {}, matchupTimer = null, matchupStartedAt = 0, displayedPhase = null;
let soundtrackPhase = null, soundtrackRequestedPhase = null, soundtrackRevision = 0, soundtrackFade = null, soundtrackTransition = null;
const heroAssetsReady = fetch('/api/heroes').then(r=>r.json()).then(data=>{overlayHeroes=new Map((data.heroes||[]).map(h=>[h.name,h]));setTimeout(()=>{try{if(state)render();}catch{}},0);}).catch(()=>{});
const soundtrackReady = fetch('/api/audio').then(r=>r.json()).then(data=>{soundtrackTracks=data.music||{};if(state)void syncSoundtrack(state.phase);}).catch(()=>{});
function soundtrackFor(phase){if(phase==='format')return {key:'format',tracks:[soundtrackTracks.format].filter(Boolean)};if(phase==='draft')return {key:'bp',tracks:soundtrackTracks.bp||[],playlist:true};if(phase==='showdown')return {key:'showdown',tracks:[soundtrackTracks.showdown].filter(Boolean)};if(phase==='intro')return {key:'intro',tracks:[soundtrackTracks.intro].filter(Boolean)};if(phase==='matchups')return {key:'matchups',tracks:[soundtrackTracks.matchups].filter(Boolean)};if(phase==='mvp')return {key:'mvp',tracks:[soundtrackTracks.mvp].filter(Boolean)};if(phase==='intermission')return {key:'intermission',tracks:[soundtrackTracks.intermission].filter(Boolean)};if(phase==='postgame')return {key:'postgame',tracks:[soundtrackTracks.winner].filter(Boolean)};return null;}
function soundtrackVolume(phase) {
  const value=Number(state?.musicVolumes?.[phase]??30);
  return Math.max(0,Math.min(100,Number.isFinite(value)?value:30))/100;
}
function cancelSoundtrackFade(){soundtrackFade?.cancel();}
function fadeSoundtrackVolume(audio,target,duration,mode) {
  cancelSoundtrackFade();
  if(audio.volume===target){return Promise.resolve(true);}
  return new Promise(resolve=>{
    const fade={audio,target,from:audio.volume,start:Date.now(),duration,mode,frame:null};
    fade.cancel=()=>{
      cancelAnimationFrame(fade.frame);
      if(soundtrackFade===fade)soundtrackFade=null;
      resolve(false);
    };
    // A volume edit keeps the current level, then approaches the new setting.
    fade.retarget=value=>{
      fade.duration=Math.max(150,fade.duration-(Date.now()-fade.start));
      fade.from=audio.volume;
      fade.target=value;
      fade.start=Date.now();
    };
    const tick=()=>{
      if(soundtrackFade!==fade)return;
      const progress=Math.max(0,Math.min(1,(Date.now()-fade.start)/fade.duration));
      const eased=progress*progress*(3-2*progress);
      audio.volume=fade.from+(fade.target-fade.from)*eased;
      if(progress===1){soundtrackFade=null;resolve(true);}
      else fade.frame=requestAnimationFrame(tick);
    };
    soundtrackFade=fade;
    fade.frame=requestAnimationFrame(tick);
  });
}
function stopSoundtrack() {
  cancelSoundtrackFade();
  if(soundtrack){soundtrack.pause();soundtrack.currentTime=0;}
  soundtrack=null;soundtrackKey=null;soundtrackPhase=null;
}
function applySoundtrackVolume() {
  if(!soundtrack||soundtrackPhase!==state?.phase)return;
  if(['out','loading'].includes(soundtrackTransition?.stage))return;
  const target=soundtrackVolume(soundtrackPhase);
  if(soundtrackFade?.audio===soundtrack){
    if(soundtrackFade.mode==='in')soundtrackFade.retarget(target);
  } else soundtrack.volume=target;
}
async function syncSoundtrack(phase) {
  await soundtrackReady;
  if(state?.phase!==phase)return;
  if(soundtrackRequestedPhase===phase){applySoundtrackVolume();return;}
  soundtrackRequestedPhase=phase;
  const revision=++soundtrackRevision;
  cancelSoundtrackFade();
  const config=soundtrackFor(phase);
  const key=config?.tracks.length?config.key:null;
  const transition={stage:'out'};
  soundtrackTransition=transition;
  try {
    // A new showdown always starts at the opening cue, even on a quick return.
    if(soundtrack&&soundtrackKey===key){
      if (phase === 'showdown') stopSoundtrack();
      else {
        soundtrackPhase=phase;
        transition.stage='in';
        await fadeSoundtrackVolume(soundtrack,soundtrackVolume(phase),SOUNDTRACK_FADE_IN_MS,'in');
        return;
      }
    }
    if(soundtrack){
      const faded=await fadeSoundtrackVolume(soundtrack,0,SOUNDTRACK_FADE_OUT_MS,'out');
      if(!faded||revision!==soundtrackRevision)return;
      stopSoundtrack();
    }
    if(revision!==soundtrackRevision||state?.phase!==phase||!key)return;
    const audio=new Audio();
    audio.preload='auto';audio.volume=0;audio.loop=!config.playlist;
    soundtrack=audio;soundtrackKey=key;soundtrackPhase=phase;
    transition.stage='loading';
    let index=0;
    const playNext=async()=>{
      if(soundtrack!==audio||soundtrackRequestedPhase!==phase)return;
      audio.src=config.tracks[index%config.tracks.length];index+=1;
      try{await audio.play();}
      catch(error){console.warn('背景音乐无法自动播放，请检查 OBS 浏览器源的音频自动播放权限。',error);}
    };
    if(config.playlist)audio.addEventListener('ended',()=>{void playNext();});
    await playNext();
    if(revision!==soundtrackRevision||soundtrack!==audio||state?.phase!==phase)return;
    transition.stage='in';
    await fadeSoundtrackVolume(audio,soundtrackVolume(phase),SOUNDTRACK_FADE_IN_MS,'in');
  } finally {
    if(soundtrackTransition===transition)soundtrackTransition=null;
  }
}

const showdownMusicSource = Math.random().toString(36).slice(2);
let showdownMusicReportPending = false;
async function reportShowdownMusic() {
  const audio = soundtrack;
  if (showdownMusicReportPending || displayedPhase !== 'showdown' || state?.phase !== 'showdown' ||
      soundtrackPhase !== 'showdown' || soundtrackRequestedPhase !== 'showdown' ||
      !Number.isFinite(audio?.duration) || audio.duration <= 0) return;
  showdownMusicReportPending = true;
  try {
    await fetch('/api/showdown/music-clock', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        source: showdownMusicSource,
        obs: new URLSearchParams(location.search).get('output') === 'obs',
        revision: state.revision || 0,
        position: audio.currentTime,
        duration: audio.duration,
        playing: !audio.paused && !audio.seeking && audio.readyState >= 3
      })
    });
  } catch {} finally { showdownMusicReportPending = false; }
}
setInterval(reportShowdownMusic, 100);

function heroAssetName(name,role='') {
  const normalized=String(name||'').normalize('NFKC').trim();
  if(!normalized.startsWith('元流之子'))return name;
  // An explicit profession belongs to the selected hero, not the player's lane.
  if(normalized!=='元流之子')return normalized;
  const type={对抗路:'坦克',打野:'刺客',中路:'法师',发育路:'射手',游走:'辅助',坦克:'坦克',刺客:'刺客',法师:'法师',射手:'射手',辅助:'辅助'}[role];
  return `元流之子(${type||'辅助'})`;
}
function heroImage(name,kind,cls,role='') {
  const url=overlayHeroes.get(heroAssetName(name,role))?.[kind];
  return url?`<img class="${cls}" src="${esc(url)}" alt="${esc(name)}">`:'';
}
function heroPresentation() {
  return draftBackdropPresentation()+(state.draft.showHistory?draftHistoryPresentation():'');
}
function draftBackdropPresentation() {
  const complete=state.draft.picks.blue.length>=5&&state.draft.picks.red.length>=5&&(!state.draft.sequence||state.draft.history.length>=state.draft.sequence.steps.length);
  const event=state.draft.presentation;
  const duration=event?.final?FINAL_PICK_PRESENTATION_DURATION_MS:PRESENTATION_DURATION_MS;
  if(complete&&(!event||Date.now()-event.at>=duration)){const background=state.draft.backdrop?` style="background-image:url('${esc(state.draft.backdrop)}')"`:'';return `<div class="draft-complete-presentation"${background}></div>`;}
  if(!event||Date.now()-event.at>duration){
    const background=state.draft.backdrop;
    return state.draft.showHistory&&background?`<div class="draft-history-backdrop" style="background-image:url('${esc(background)}')"></div>`:'';
  }
  if(event.type==='backdrop'){
    const background=event.backdrop?` style="background-image:url('${esc(event.backdrop)}')"`:'';
    return `<div class="draft-opening-presentation"${background}></div>`;
  }
  if(event.type==='ban'){
    const background=event.backdrop?` style="background-image:url('${esc(event.backdrop)}')"`:'';
    return `<div class="draft-ban-presentation ${event.side}"${background}><div class="draft-ban-caption"><strong>${esc(state.teams[event.side].name)} 禁用</strong><span>${esc(event.hero)}</span></div></div>`;
  }
  const image=heroImage(event.hero,'poster','');
  if(!image)return '';
  return `<div class="hero-presentation ${event.side}">${image}<div class="hero-caption"><strong>${esc(event.hero)}</strong><span>${esc(state.teams[event.side].name)} · 已选用</span></div></div>`;
}
function draftHistoryPresentation() {
  const archive=state.draftArchive||[], page=state.draft.historyPage||0;
  const records=archive.slice(page*5,page*5+5);
  const roles=['对抗路','打野','中路','发育路','游走'];
  const row=record=>{
    const side=id=>{
      const team=record.teams.find(team=>team.id===state.teams[id].historyId);
      return `<div class="history-heroes ${id}">${roles.map(role=>{
        const pick=team?.picks.find(pick=>pick.role===role);
        return `<div class="history-hero ${pick?'':'empty'}" title="${esc(pick?.hero||'未选')}">${pick?heroImage(pick.hero,'portrait','',role):''}</div>`;
      }).join('')}</div>`;
    };
    const outcome = side => {
      const team = record.teams.find(t => t.id === state.teams[side].historyId);
      const known = team && record.teams.some(t => t.id === record.winnerTeamId);
      const won = known && team.id === record.winnerTeamId;
      return `<span class="history-outcome ${known ? won ? 'won' : 'lost' : ''}">${known ? won ? '胜利' : '失败' : ''}</span>`;
    };
    return `<div class="history-round">${side('blue')}<div class="history-round-result">${outcome('blue')}<div class="history-round-label">ROUND ${record.number}</div>${outcome('red')}</div>${side('red')}</div>`;
  };
  return `<section class="draft-history-panel" aria-label="历史选人"><header class="history-role-header"><div class="history-team-heading"><b>${esc(state.teams.blue.name)}</b><em>VS</em><b>${esc(state.teams.red.name)}</b></div></header><div class="history-rounds">${records.map(row).join('')}</div></section>`;
}
function updateDraftHistoryLayer() {
  const stage=root.querySelector('.draft-stage');
  if(!stage)return render();
  const existing=stage.querySelector('.draft-history-panel');
  if(state.draft.showHistory){
    const markup=draftHistoryPresentation();
    if(!existing)stage.insertAdjacentHTML('beforeend',markup);
    else if(existing.outerHTML!==markup)existing.outerHTML=markup;
    if(!stage.querySelector('.hero-presentation,.draft-ban-presentation,.draft-opening-presentation,.draft-complete-presentation,.draft-history-backdrop')){
      const backdrop=draftBackdropPresentation();
      if(backdrop)stage.insertAdjacentHTML('afterbegin',backdrop);
    }
  } else {
    existing?.remove();
    stage.querySelector('.draft-history-backdrop')?.remove();
  }
  renderedMarkup=draft();
}
const DRAFT_PROGRESS_REFILL_MS=160,DRAFT_PROGRESS_HANDOFF_MS=120;
const draftProgressMotions=new WeakMap();
const draftProgressClamp=value=>Math.max(0,Math.min(1,value));
const draftProgressEnd=(side,fraction)=>side==='red'?1-fraction:fraction;
function paintDraftProgress(progress,motion,now=Date.now(),tick=performance.now(),advance=false) {
  let phase=motion.deadline==null?'paused':'countdown';
  if(motion.deadline!=null&&now>=motion.deadline){
    motion.animation=null;motion.side=motion.targetSide;motion.fraction=0;motion.head=draftProgressEnd(motion.side,0);phase='expired';
  }else{
    const a=motion.animation,elapsed=a?Math.max(0,tick-a.at):0;
    if(a?.phase==='refill'){
      const t=draftProgressClamp(elapsed/a.refillMs),eased=1-Math.pow(1-t,3);
      motion.side=a.fromSide;
      motion.fraction=a.fromFraction+(1-a.fromFraction)*eased;
      motion.head=a.fromHead+(draftProgressEnd(a.fromSide,1)-a.fromHead)*eased;
      phase='refill';
      if(advance&&t===1){a.phase=a.handoffMs?'handoff':'ready';a.at=tick;}
    }else if(a?.phase==='handoff'){
      const t=draftProgressClamp(elapsed/a.handoffMs);
      const eased=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
      const from=draftProgressEnd(a.fromSide,1),to=draftProgressEnd(motion.targetSide,1);
      motion.side=a.fromSide;motion.fraction=1;motion.head=from+(to-from)*eased;phase='handoff';
      if(advance&&t===1){a.phase='ready';a.at=tick;}
    }else if(a?.phase==='ready'){
      motion.side=a.fromSide;motion.fraction=1;motion.head=draftProgressEnd(motion.targetSide,1);phase='handoff';
      if(advance){
        // Change anchors only after a full-width frame has actually been shown.
        motion.animation=null;motion.side=motion.targetSide;phase='countdown';
        motion.spanMs=Math.max(1,motion.deadline-now);
      }
    }else{
      motion.animation=null;motion.side=motion.targetSide;
      motion.fraction=motion.deadline==null?motion.pausedFraction:draftProgressClamp((motion.deadline-now)/motion.spanMs);
      motion.head=draftProgressEnd(motion.side,motion.fraction);
    }
  }
  // Both positions are painted in one frame, with no trailing CSS transition.
  progress.style.setProperty('--draft-time-progress',String(motion.fraction));
  progress.style.setProperty('--draft-progress-head',String(motion.head));
  progress.dataset.side=motion.side;
  progress.dataset.phase=phase;
  progress.dataset.empty=String(motion.fraction===0&&phase!=='refill');
}
function queueDraftProgressFrame(progress,motion) {
  if(motion.frame!=null||motion.deadline==null||motion.deadline<=Date.now())return;
  motion.frame=requestAnimationFrame(()=>{
    motion.frame=null;
    if(!progress.isConnected||progress.hidden||state?.phase!=='draft')return;
    paintDraftProgress(progress,motion,Date.now(),performance.now(),true);
    queueDraftProgressFrame(progress,motion);
  });
}
function updateDraftProgress() {
  const progress=root.querySelector('.draft-time-progress');
  if(!progress)return;
  const d=state.draft,step=d.sequence?.steps[d.history.length];
  const side=(step?.side||d.activeTeam)==='red'?'red':'blue';
  const durationMs=(Number(d.timerDurationSec??step?.durationSec)||30)*1000;
  let motion=draftProgressMotions.get(progress);
  if(!motion){
    motion={clockKey:null,side,targetSide:side,fraction:0,head:draftProgressEnd(side,0),deadline:null,spanMs:durationMs,pausedFraction:0,animation:null,frame:null};
    draftProgressMotions.set(progress,motion);
  }
  const complete=d.picks.blue.length>=5&&d.picks.red.length>=5&&(!d.sequence||!step);
  progress.hidden=complete;
  if(complete){
    if(motion.frame!=null)cancelAnimationFrame(motion.frame);
    Object.assign(motion,{clockKey:null,deadline:null,animation:null,frame:null,pausedFraction:0});
    paintDraftProgress(progress,motion);
    return;
  }
  const now=Date.now(),tick=performance.now(),deadline=d.deadline==null?null:Number(d.deadline);
  const remainingMs=deadline==null?Math.max(0,Number(d.timer)||0)*1000:Math.max(0,deadline-now);
  const clockKey=`${deadline==null?`paused:${d.timer}`:deadline}:${durationMs}`;
  const initialized=motion.clockKey!=null,wasPaused=initialized&&motion.deadline==null;
  const sideChanged=initialized&&motion.targetSide!==side;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const changed=motion.clockKey!==clockKey||sideChanged;
  if(initialized&&changed)paintDraftProgress(progress,motion,now,tick);
  if(changed){
    const previousFraction=motion.fraction;
    motion.targetSide=side;motion.deadline=deadline;
    const fresh=remainingMs/durationMs>=.95;
    if(!reduced&&deadline!=null&&remainingMs>0&&(sideChanged||fresh)){
      const refillMs=DRAFT_PROGRESS_REFILL_MS,handoffMs=motion.side===side?0:DRAFT_PROGRESS_HANDOFF_MS;
      motion.animation={phase:'refill',at:tick,fromSide:motion.side,fromFraction:motion.fraction,fromHead:motion.head,refillMs,handoffMs};
    }else{
      motion.animation=null;motion.side=side;
      if(deadline==null)motion.pausedFraction=initialized?previousFraction:draftProgressClamp(remainingMs/durationMs);
      else motion.spanMs=wasPaused&&previousFraction>0&&!sideChanged?remainingMs/previousFraction:durationMs;
    }
    motion.clockKey=clockKey;
  }
  if(reduced&&motion.animation)motion.animation=null;
  paintDraftProgress(progress,motion,now,tick);
  if(deadline==null&&motion.frame!=null){cancelAnimationFrame(motion.frame);motion.frame=null;}
  queueDraftProgressFrame(progress,motion);
}
function updateDraftClock() {
  updateDraftProgress();
  if(sceneTransition)return;
  const clock=document.querySelector('.draft-countdown');
  const remaining=remainingDraftTime(state.draft);
  if(clock){const text=clock.querySelector('strong');if(text.textContent!==String(remaining))text.textContent=remaining;clock.classList.toggle('warning',remaining<=5);}
  const complete=state.draft.picks.blue.length>=5&&state.draft.picks.red.length>=5&&(!state.draft.sequence||state.draft.history.length>=state.draft.sequence.steps.length);
  if(complete&&state.draft.presentation?.final&&Date.now()-state.draft.presentation.at>=FINAL_PICK_PRESENTATION_DURATION_MS&&document.querySelector('.hero-presentation')){render();return;}
  if(!complete&&(!state.draft.presentation||Date.now()-state.draft.presentation.at>PRESENTATION_DURATION_MS)){
    const presentation=document.querySelector('.hero-presentation,.draft-ban-presentation,.draft-opening-presentation');
    if(presentation){if(state.draft.showHistory)render();else presentation.remove();}
  }
}
async function playPick(event) {
  if(heroAudio){heroAudio.pause();heroAudio=null;}
  document.querySelector('.audio-unlock')?.remove();
  await heroAssetsReady;
  if(state.phase!=='draft'||state.draft.presentation?.id!==event.id||Date.now()-event.at>PRESENTATION_DURATION_MS)return;
  const voice=overlayHeroes.get(heroAssetName(event.hero))?.voice;
  if(!voice)return;
  heroAudio=new Audio(voice);heroAudio.volume=.8;
  try {await heroAudio.play();}
  catch {
    const button=document.createElement('button');button.className='audio-unlock';button.textContent='点击启用英雄语音';
    button.onclick=async()=>{try{await heroAudio?.play();button.remove();}catch{button.textContent='语音播放失败，请检查音频设备';}};
    document.body.append(button);
  }
}
function stopMatchupCarousel(){if(matchupTimer){clearTimeout(matchupTimer);matchupTimer=null;}}
function queueNextMatchup(){
  matchupTimer=setTimeout(()=>{
    matchupTimer=null;
    if(state?.phase!=='matchups')return;
    render(); queueNextMatchup();
  },Math.max(50,10000-((Date.now()-matchupStartedAt)%10000)+10));
}
function startMatchupCarousel(){
  stopMatchupCarousel(); matchupStartedAt=Date.now();
  queueNextMatchup();
}
let sceneTransition=null;
let draftResetGhost=null;
function clearDraftResetGhost(){draftResetGhost?.remove();draftResetGhost=null;}
function animateDraftReset(){
  if(sceneTransition||root.dataset.phase!=='draft'||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return false;
  const outgoing=[...root.querySelectorAll('.draft-pick.filled,.draft-ban.filled,.hero-presentation,.draft-ban-presentation,.draft-opening-presentation,.draft-complete-presentation')];
  if(!outgoing.length)return false;
  clearDraftResetGhost();
  const layer=document.createElement('div');
  layer.className='draft-reset-ghost';
  for(const element of outgoing){
    const bounds=element.getBoundingClientRect();
    const copy=element.cloneNode(true);
    copy.classList.add('draft-reset-item');
    if(element.closest('.red'))copy.classList.add('red');
    Object.assign(copy.style,{
      position:'fixed',left:`${bounds.left}px`,top:`${bounds.top}px`,
      right:'auto',bottom:'auto',width:`${bounds.width}px`,height:`${bounds.height}px`,
      margin:'0',background:getComputedStyle(element).background
    });
    layer.append(copy);
  }
  document.body.append(layer);
  draftResetGhost=layer;
  render();
  setTimeout(()=>{if(draftResetGhost===layer)clearDraftResetGhost();else layer.remove();},720);
  return true;
}
const transitionFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
async function prepareSceneImages() {
  const urls=new Set([...root.querySelectorAll('img')].map(img=>img.src));
  for(const element of root.querySelectorAll('[style]')){
    const match=element.style.backgroundImage.match(/url\(["']?(.*?)["']?\)/);
    if(match)urls.add(match[1]);
  }
  // Keep the curtain closed while the next scene's pictures decode, but do not
  // let a missing asset block the broadcast indefinitely.
  let timeout;
  await Promise.race([
    Promise.allSettled([...urls].map(src=>{const img=new Image();img.src=src;return img.decode();})),
    new Promise(resolve=>{timeout=setTimeout(resolve,1500);})
  ]);
  clearTimeout(timeout);
}
async function renderSceneTransition() {
  if(sceneTransition){sceneTransition.dirty=true;return;}
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){render();return;}
  const transition={dirty:false};
  sceneTransition=transition;
  const brand=document.createElement('div');
  brand.className='brand-transition';
  brand.setAttribute('aria-hidden','true');
  brand.innerHTML='<div class="brand-transition-wordmark">SHANGHAITECH</div><div class="brand-transition-mark"><img src="/school-logo.png" alt=""></div>';
  // Outside #overlay: websocket/asset updates must never destroy the curtain.
  document.body.append(brand);
  try {
    await brand.animate([{transform:'translateX(100%)'},{transform:'translateX(0)'}],{duration:420,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'}).finished;
    await new Promise(resolve=>setTimeout(resolve,420));
    do {
      transition.dirty=false;
      renderOverlayFrame();
      await prepareSceneImages();
    } while(transition.dirty);
    root.querySelector('.mvp-showcase:not(.mvp-pending)')?.classList.add('mvp-enter');
    await transitionFrame();await transitionFrame();
    await brand.animate([{transform:'translateX(0)'},{transform:'translateX(-100%)'}],{duration:560,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'}).finished;
  } catch(error) {
    console.warn('转场播放失败，直接显示当前场景。',error);
    renderOverlayFrame();
  } finally {
    sceneTransition=null;
    // If a further cut was requested during reveal, start from the visible scene.
    const changedPhase=root.dataset.phase!==state.phase;
    brand.remove();
    if(changedPhase)void renderSceneTransition();
    else if(transition.dirty)render();
    if(typeof syncResultEntrance==='function')syncResultEntrance();
    if(typeof syncClosingEntrance==='function')syncClosingEntrance();
  }
}
let preparedOutputPhase = null;
function acceptOverlayState(next,reason) {
  root.style?.setProperty('--standby-left-offset', `${-(next.standbyTeamGaps?.left ?? 0)}vw`);
  root.style?.setProperty('--standby-right-offset', `${next.standbyTeamGaps?.right ?? 0}vw`);
  if(reason==='output-prepare') {
    // Hidden OBS browser source: prepare pixels only, without playing incoming music.
    state=next; preparedOutputPhase=next.phase; renderOverlayFrame(); return;
  }
  const wasPrepared = preparedOutputPhase === next.phase;
  preparedOutputPhase = null;
  const phaseChanged=displayedPhase!==next.phase;
  const standbyStyleChanged=!phaseChanged&&next.phase==='standby'&&(state?.standbyStyle||'classic')!==(next.standbyStyle||'classic');
  if(reason!=='draft-reset')clearDraftResetGhost();
  state=next;
  displayedPhase=state.phase;
  if(state.phase!=='draft'){heroAudio?.pause();document.querySelector('.audio-unlock')?.remove();}
  if(phaseChanged||reason==='scene'||reason==='output-cancel')void syncSoundtrack(state.phase);
  else if(reason==='music-volume')applySoundtrackVolume();
  if(reason==='music-volume')return;
  if(reason==='standby-team-gap'&&!phaseChanged&&!standbyStyleChanged)return;
  if(reason==='standby-style'&&!phaseChanged&&state.phase!=='standby')return;
  if(reason==='bp-stats'&&!phaseChanged){refreshBpStats();return;}
  if(state.phase!=='matchups')stopMatchupCarousel();
  if(reason==='draft-history'&&!phaseChanged&&state.phase==='draft'){updateDraftHistoryLayer();return;}
  if(state.phase==='matchups'&&phaseChanged)startMatchupCarousel();
  const resetAnimated=reason==='draft-reset'&&state.phase==='draft'&&animateDraftReset();
  if(!resetAnimated){
    if((phaseChanged||standbyStyleChanged)&&!wasPrepared&&root.childNodes.length&&displayedPhase)renderSceneTransition();
    else render();
  }
  if(state.phase==='mvp'&&(phaseChanged||reason==='initial'||reason==='connected'))root.querySelector('.mvp-showcase:not(.mvp-pending)')?.classList.add('mvp-enter');
  if(reason==='team-side-swap'&&['intro','intermission'].includes(state.phase))root.querySelector(state.phase==='intro'?'.intro':'.intermission')?.classList.add('team-swap-motion');
  const event=state.draft.presentation;
  if(reason==='initial'||reason==='connected'){seenPresentation=event?.id||null;return;}
  if(reason==='draft-reset'||reason==='draft-undo'){heroAudio?.pause();document.querySelector('.audio-unlock')?.remove();}
  if(reason==='draft'&&state.phase==='draft'&&event&&event.id!==seenPresentation){seenPresentation=event.id;if(event.type!=='ban')void playPick(event);}
}
function matchupsScreen(){
  const index=Math.floor(Math.max(0,Date.now()-matchupStartedAt)/10000)%5;
  const winner=state.postgame.winner;
  const team=side=>{
    const outcome=`<strong class="matchup-outcome ${winner===side?'won':winner?'lost':'pending'}">${winner===side?'WIN':winner?'LOSE':'VS'}</strong>`;
    const name=`<b>${esc(state.teams[side].name)}</b>`;
    return `<div class="matchup-team-heading ${side}">${side==='blue'?outcome+name:name+outcome}</div>`;
  };
  return `<div class="matchup-carousel-screen matchup-broadcast"><header class="matchup-scoreboard">${team('blue')}<div class="matchup-series"><b>${state.teams.blue.score}</b><strong>${esc(state.meta.roundName||'当前轮次')}</strong><b>${state.teams.red.score}</b></div>${team('red')}</header>${matchupSlide(state,index)}</div>`;
}
setInterval(()=>{if(typeof state!=='undefined'&&state?.phase==='draft')updateDraftClock();},100);
