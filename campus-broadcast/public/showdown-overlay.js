const SHOWDOWN_ROLES = ['对抗路', '打野', '中路', '发育路', '游走'];
function showdownAsset(hero, kind) {
  const asset = overlayHeroes.get(hero);
  const url = asset?.[kind] || asset?.portrait || asset?.poster;
  return url ? `<img src="${esc(url)}" alt="${esc(hero)}">` : `<div class="showdown-missing-art">${esc(hero)}</div>`;
}
function showdownPlayerName(player, side, role) {
  return player?.name && player.name!==`${side==='blue'?'蓝方':'红方'}·${role}` ? player.name : '选手待确认';
}
function showdownDisplayTitle() {
  return '<h1 class="showdown-display-title"><span class="showdown-title-glow" aria-hidden="true">巅峰对决</span><span class="showdown-title-ink">巅峰对决</span></h1>';
}
function showdownIntro(s, stage) {
  const blue=state.teams.blue, red=state.teams.red;
  return `<main class="showdown-preview showdown-screen" data-stage="${stage}"><div class="showdown-lines"></div>
    <header class="showdown-preview-title"><small>ULTIMATE BATTLE</small><div class="showdown-preview-title-art"><div class="showdown-preview-wordmark" aria-hidden="true">SHANGHAITECH</div>${showdownDisplayTitle()}</div></header>
    <div class="showdown-preview-teams"><section class="blue"><h2>${esc(blue.name)}</h2></section><div class="showdown-preview-center">${stage==='countdown'?`<div class="showdown-countdown-orbit"><div class="showdown-countdown-ticks" aria-hidden="true"></div><svg class="showdown-countdown-ring" viewBox="0 0 240 240" aria-hidden="true"><circle class="showdown-countdown-track" cx="120" cy="120" r="108"></circle><circle class="showdown-countdown-progress" cx="120" cy="120" r="108" pathLength="100"></circle></svg><div class="showdown-countdown-shockwave" aria-hidden="true"></div><strong id="showdown-reveal-clock">${s.revealCountdownSec}</strong></div>`:`<strong class="showdown-preview-score"><span>${blue.score}</span><em>:</em><span>${red.score}</span></strong>`}</div><section class="red"><h2>${esc(red.name)}</h2></section></div></main>`;
}
function showdownRoleSlide(s, stage) {
  const index=Number(stage.slice(-1)), role=SHOWDOWN_ROLES[index];
  const side=id=>{
    const team=state.teams[id], pick=s.picks[id][role], player=team.players.find(p=>p.role===role);
    const hero=pick?.hero||'待揭晓';
    const playerName=showdownPlayerName(player,id,role);
    return `<section class="showdown-role-side ${id}"><div class="showdown-role-card"><div class="showdown-role-art">${showdownAsset(hero,'portrait')}<strong>${esc(hero)}</strong></div><div class="showdown-role-player"><small>${esc(team.name)}</small><b>${esc(playerName)}</b></div></div></section>`;
  };
  return `<main class="showdown-role-slide showdown-screen" data-stage="${stage}"><div class="showdown-role-halves">${side('blue')}${side('red')}</div><div class="showdown-role-seal"><img src="/school-logo.png" alt="上海科技大学校徽"></div><div class="showdown-role-center"><small>ULTIMATE BATTLE</small>${showdownDisplayTitle()}</div><div class="showdown-role-lane-icon">${matchupRoleIcon(role)}</div></main>`;
}
function showdownInterlude() {
  return `<main class="showdown-interlude showdown-screen" data-stage="interlude"><div class="showdown-interlude-panel"><div class="showdown-interlude-stripes"></div><small>ULTIMATE BATTLE</small><h1>巅峰对决</h1><p>双方阵容已揭晓</p></div></main>`;
}
function showdownCurtain() {
  return `<main class="showdown-school-curtain brand-transition showdown-screen" data-stage="curtain"><div class="brand-transition-wordmark">SHANGHAITECH</div><div class="brand-transition-mark"><img src="/school-logo.png" alt="上海科技大学校徽"></div></main>`;
}
function showdownLineup(s) {
  const b=state.teams.blue,r=state.teams.red;
  const slots=side=>SHOWDOWN_ROLES.map(role=>{
    const pick=s.picks[side][role],player=state.teams[side].players.find(p=>p.role===role);
    return `<div class="showdown-final-pick">${showdownAsset(pick?.hero||'','portrait')}<div><strong>${esc(pick?.hero||'待选')}</strong><small>${esc(showdownPlayerName(player,side,role))}</small></div></div>`;
  }).join('');
  return `<main class="showdown-final showdown-screen" data-stage="lineup"><div class="showdown-final-art">${showdownDisplayTitle()}<div class="showdown-final-logo"><img src="/school-logo.png" alt="上海科技大学校徽"></div></div><div class="showdown-final-bar"><header><section class="blue"><b>${esc(b.name)}</b></section><div><strong>${b.score}</strong><em>:</em><strong>${r.score}</strong></div><section class="red"><b>${esc(r.name)}</b></section></header><div class="showdown-final-picks"><div class="blue">${slots('blue')}</div><div class="showdown-final-vs">VS</div><div class="red">${slots('red')}</div></div></div></main>`;
}
function showdownScreen() {
  const s=state.showdown;
  if(!s)return '<div class="hold">请重启导播服务</div>';
  const stage=s.publicStage||'preview';
  if(stage==='preview'||stage==='countdown')return showdownIntro(s,stage);
  if(stage.startsWith('role-'))return showdownRoleSlide(s,stage);
  if(stage==='interlude')return showdownInterlude();
  if(stage==='curtain')return showdownCurtain();
  return showdownLineup(s);
}
function updateShowdownCountdown() {
  if(typeof state==='undefined'||state?.phase!=='showdown'||state.showdown?.publicStage!=='countdown')return;
  const screen=document.querySelector('#overlay > .showdown-preview[data-stage="countdown"]');
  const node=screen?.querySelector('#showdown-reveal-clock');
  if(!node)return;
  const s=state.showdown;
  const now=s.sequencePausedAt??Date.now();
  const elapsed=Number.isFinite(s.revealedAt)?Math.max(0,now-s.revealedAt):0;
  const remainingMs=Math.max(0,s.revealCountdownSec*1000-elapsed);
  const seconds=Math.ceil(remainingMs/1000),final=seconds>0&&seconds<=10;
  const changed=node.dataset.seconds!==String(seconds);
  node.textContent=String(seconds);node.dataset.seconds=String(seconds);
  screen.classList.toggle('showdown-countdown-final',final);
  screen.classList.toggle('showdown-countdown-critical',final&&seconds<=3);
  screen.style.setProperty('--showdown-countdown-progress',String(Math.min(1,remainingMs/10000)));
  if(!changed||!final||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  node.animate([
    {transform:`scale(${seconds<=3?1.2:1.12})`,filter:'brightness(1.6)'},
    {transform:'scale(1)',filter:'brightness(1)'}
  ],{duration:720,easing:'cubic-bezier(.16,1,.3,1)'});
  screen.querySelector('.showdown-countdown-shockwave')?.animate([
    {transform:'scale(.8)',opacity:.65},
    {transform:'scale(1.3)',opacity:0}
  ],{duration:850,easing:'cubic-bezier(.2,.6,.3,1)'});
}
setInterval(updateShowdownCountdown,100);
