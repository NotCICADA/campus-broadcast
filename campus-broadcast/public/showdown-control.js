const showdownRoles = ['对抗路','打野','中路','发育路','游走'];
const showdownSpells = ['闪现','惩击','终结','狂暴','疾跑','治疗术','干扰','眩晕','净化','弱化'];
let showdownSide='blue', showdownRole='对抗路', showdownSearch='', showdownBusy=false;
let showdownMusicClock = null;

function receiveShowdownMusic(message) {
  if (message.type !== 'showdown-music' || state?.phase !== 'showdown') return;
  showdownMusicClock = { ...message, receivedAt: performance.now() };
  updateShowdownMusicClock();
}

function updateShowdownMusicClock() {
  const onAir = state?.phase === 'showdown';
  if (!onAir) showdownMusicClock = null;
  const position = document.querySelector('#showdown-music-position');
  if (!position) return;
  const sample = showdownMusicClock && performance.now() - showdownMusicClock.receivedAt < 1500
    ? showdownMusicClock : null;
  const tenths = Math.floor((sample?.position ?? 0) * 10);
  position.textContent = `${clock(Math.floor(tenths / 10))}.${tenths % 10}`;
  document.querySelector('#showdown-music-duration').textContent = sample
    ? `/ ${clock(Math.floor(sample.duration))}` : '';
  document.querySelector('#showdown-music-progress').value = sample ? sample.position / sample.duration : 0;
  document.querySelector('#showdown-music-status').textContent = !onAir ? '播出巅峰对决后开始计时'
    : !sample ? '等待图文层播放音乐' : sample.playing ? '循环播放中' : '音乐暂停或缓冲中';
}
function showdownAction(label,action,extra={},disabled=false,style='') {
  return `<button type="button" class="${style}" data-showdown='${esc(JSON.stringify({action,...extra}))}' ${disabled||showdownBusy?'disabled':''}>${label}</button>`;
}
function showdownView() {
  const s=state.showdown;
  if(!s)return '<article class="card"><h2>请重启导播服务，以启用巅峰对决。</h2></article>';
  const ready=s.locked.blue&&s.locked.red;
  const stage=s.publicStage||'preview';
  const stageLabel=stage==='preview'?'比分预告 · 等待双方确认':stage==='countdown'?`揭晓倒计时 · ${Math.max(0,Math.ceil((s.revealCountdownSec*1000-(Date.now()-s.revealedAt))/1000))} 秒`:stage.startsWith('role-')?`对位揭晓 · ${showdownRoles[Number(stage.slice(-1))]}`:stage==='interlude'?'巅峰过渡页':stage==='curtain'?'校徽过渡页':'双方阵容总览';
  const slot=(side,role)=>{
    const pick=s.picks[side][role], player=state.teams[side].players.find(p=>p.role===role);
    const image=heroCatalog.find(h=>h.name===pick?.hero);
    return `<button class="showdown-slot ${side===showdownSide&&role===showdownRole?'selected':''}" data-showdown-slot="${side}" data-role="${role}" ${s.revealed||s.locked[side]?'disabled':''}><span>${role}</span>${image?`<img src="${esc(image.portrait||image.poster)}" alt="">`:'<i>待选</i>'}<b>${esc(pick?.hero||'选择英雄')}</b><small>${esc(player?.name||'名单缺少此分路')}</small><small>${esc(pick?.spell||'技能待确认')}</small></button>`;
  };
  const chosen=s.picks[showdownSide][showdownRole];
  return `<div class="grid"><article class="card span-12 showdown-console-head"><div><div class="eyebrow">ULTIMATE BATTLE · 盲选模式</div><h2>巅峰对决</h2><p>无禁用 · 历史英雄解禁 · 双方可同英雄 · 同队五名不同英雄</p></div><div class="showdown-status">${stageLabel}</div><div class="button-row">${actionButton('播出巅峰对决','/api/scene',{phase:'showdown'},'primary')}${showdownAction('开始揭晓倒计时','reveal',{},!ready||s.revealed||state.phase!=='showdown','primary')}${showdownAction('重新播放完整揭晓','replay',{},stage!=='lineup'||state.phase!=='showdown')}${showdownAction('撤回揭晓 / 返回比分预告','conceal',{},!s.revealed)}${actionButton('游戏即将开始','/api/scene',{phase:'match-start'})}${showdownAction('清空巅峰阵容','reset',{},false,'danger')}</div><p class="quality">先播出巅峰页，观众看到双方比分。两队分别确认阵容后自动开始倒计时；随后每路展示6秒，依次播放专属过渡、校徽过渡，最终停在双方阵容页。选人期间不会提前显示英雄。</p></article>
  <article class="card span-12"><div class="card-title"><h2>播出揭晓倒计时</h2><small>双方阵容确认后自动开始</small></div><form id="showdown-countdown-form" class="button-row"><label>倒计时 <input name="seconds" type="number" min="5" max="60" value="${s.revealCountdownSec}" aria-label="揭晓倒计时秒数" ${s.revealed?'disabled':''}> 秒</label><button ${s.revealed?'disabled':''}>应用时长</button></form><p class="quality">默认20秒。请在两队锁定前调整时长；撤回揭晓可返回比分预告，之后可重新开始。</p></article>
  <article class="card span-12 showdown-music-card">
    <div class="card-title"><h2>巅峰音乐进度</h2><small id="showdown-music-status"></small></div>
    <div class="showdown-music-readout">
      <strong id="showdown-music-position">00:00.0</strong>
      <span id="showdown-music-duration"></span>
    </div>
    <progress id="showdown-music-progress" max="1" value="0" aria-label="巅峰对决背景音乐播放进度"></progress>
  </article>
  <article class="card span-12"><div class="showdown-rosters">${['blue','red'].map(side=>`<section class="showdown-roster ${side}"><header><h2>${esc(state.teams[side].name)}</h2><span>${s.locked[side]?'已锁定':'待确认'}</span></header><div class="showdown-slots">${showdownRoles.map(role=>slot(side,role)).join('')}</div><div class="button-row">${showdownAction(s.locked[side]?'解锁并修正':'确认并锁定该队',s.locked[side]?'unlock':'lock',{side},s.revealed,s.locked[side]?'':'primary')}</div></section>`).join('')}</div>${scoreEditor()}${actionButton('交换红蓝方队伍','/api/teams/swap-sides',{},'swap')}<p class="quality">交换时队伍、比分、普通BP、巅峰阵容和锁定状态一同换边，历史记录仍归属原队伍。重新导入赛前名单会重置巅峰阵容。</p></article>
  <article class="card span-12"><div class="card-title"><h2>选英雄 · ${showdownSide==='blue'?'蓝方':'红方'} ${showdownRole}</h2><small>先点上方分路卡，再点英雄头像</small></div><form id="showdown-spell-form" class="button-row"><label>召唤师技能 <select name="spell" ${s.locked[showdownSide]||s.revealed?'disabled':''}>${showdownSpells.map(spell=>`<option ${spell===(chosen?.spell||(showdownRole==='打野'?'惩击':'闪现'))?'selected':''}>${spell}</option>`).join('')}</select></label><button ${!chosen||s.locked[showdownSide]||s.revealed?'disabled':''}>保存技能</button>${showdownAction('清除此位置','pick',{side:showdownSide,role:showdownRole,hero:''},!chosen||s.locked[showdownSide]||s.revealed)}</form><input id="showdown-search" placeholder="搜索英雄（支持跨分路选择）" value="${esc(showdownSearch)}" aria-label="巅峰英雄搜索"><div id="showdown-gallery" class="hero-gallery">${showdownChoices()}</div></article>
  <article class="card span-12"><details><summary>规则依据与校赛适配</summary><p class="quality">参考 KPL 2026 赛事规则第6.3节转载：无禁用、盲选、历史英雄解禁；一方只可选择元流之子的一个职业；确认表包括英雄与召唤师技能。职业赛确认表环节限180秒。系统只辅助播出，超时处置由校赛裁判决定，不自动套用职业赛判罚。</p><p class="quality">常见职业赛场景为BO7的3:3决胜局。本校赛可手动使用，不强制比分门槛，不自动修改比分或局数。</p><a href="https://www.wangyoushe.com/info/Ejzlq" target="_blank" rel="noopener">规则来源（转载）</a></details></article></div>`;
}
function showdownChoices() {
  const s=state.showdown, blocked=s.revealed||s.locked[showdownSide];
  return heroCatalog.filter(h=>h.name.includes(showdownSearch)).map(h=>`<button class="hero-choice" data-showdown-hero="${esc(h.name)}" ${blocked||showdownBusy?'disabled':''}><img loading="lazy" src="${esc(h.portrait||h.poster)}" alt=""><span>${esc(h.name)}</span></button>`).join('')||'<p>暂无匹配素材，请检查素材目录。</p>';
}
async function submitShowdown(body) {
  if(showdownBusy)return;
  if(['reset','conceal','unlock','reveal','replay'].includes(body.action)) {
    const message={reset:'清空本次巅峰阵容？普通BP和历史选人不会被清除。',conceal:'撤回当前揭晓并返回比分预告？已经播出的英雄无法从观众记忆中收回。',unlock:'确认已获得裁判许可，解锁此队阵容进行修正？',reveal:'现在开始倒计时，随后自动逐路揭晓双方阵容？',replay:'从倒计时重新播放完整的巅峰揭晓？'}[body.action];
    if(!confirm(message))return;
  }
  showdownBusy=true;
  try { await send('/api/showdown',body); } finally {showdownBusy=false;render();}
}
function bindShowdown() {
  updateShowdownMusicClock();
  document.querySelectorAll('[data-showdown]').forEach(button=>button.onclick=()=>submitShowdown(JSON.parse(button.dataset.showdown)));
  document.querySelectorAll('[data-showdown-slot]').forEach(button=>button.onclick=()=>{showdownSide=button.dataset.showdownSlot;showdownRole=button.dataset.role;render();});
  const gallery=document.querySelector('#showdown-gallery');
  if(gallery)gallery.onclick=event=>{
    const button=event.target.closest('[data-showdown-hero]');if(!button||button.disabled)return;
    submitShowdown({action:'pick',side:showdownSide,role:showdownRole,hero:button.dataset.showdownHero,spell:document.querySelector('#showdown-spell-form select').value});
  };
  const search=document.querySelector('#showdown-search');
  if(search)search.oninput=()=>{showdownSearch=search.value;gallery.innerHTML=showdownChoices();};
  const countdown=document.querySelector('#showdown-countdown-form');
  if(countdown)countdown.onsubmit=event=>{event.preventDefault();submitShowdown({action:'countdown',seconds:Number(new FormData(countdown).get('seconds'))});};
  const spell=document.querySelector('#showdown-spell-form');
  if(spell)spell.onsubmit=event=>{event.preventDefault();submitShowdown({action:'pick',side:showdownSide,role:showdownRole,hero:state.showdown.picks[showdownSide][showdownRole]?.hero,spell:new FormData(spell).get('spell')});};
}
setInterval(()=>{
  if(typeof state==='undefined'||!state?.showdown)return;
  updateShowdownMusicClock();
  if(state.showdown.publicStage==='countdown'){
    const status=document.querySelector('#showdown .showdown-status');
    if(status)status.textContent=`揭晓倒计时 · ${Math.max(0,Math.ceil((state.showdown.revealCountdownSec*1000-(Date.now()-state.showdown.revealedAt))/1000))} 秒`;
  }
},250);
