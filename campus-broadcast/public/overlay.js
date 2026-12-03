let state; const root=document.querySelector('#overlay'); const p=s=>state.postgame.players?.find(x=>x.id===s);
const MATCH_START_LOGO_URL='/school-logo.png';
const MATCH_START_EVENT_LOGO_URL='/event-logo.png?rev=20260929-new';
function standby(){if(state.standbyStyle==='arena')return arenaStandby(state);if(['matchup','matchup-light'].includes(state.standbyStyle))return matchupStandby(state);return `<div class="hold"><div><div class="event">${esc(state.meta.eventName)}</div><p>${esc(state.meta.roundName)} · <span class="accent">即将开始</span></p></div></div>`}
function matchStarting(){const blue=state.teams.blue,red=state.teams.red;return `<main class="match-start" aria-label="游戏即将开始"><div class="match-start-texture" aria-hidden="true"></div><div class="match-start-focus-line left" aria-hidden="true"></div><div class="match-start-focus-line right" aria-hidden="true"></div><header class="match-start-header"><strong>${esc(state.meta.eventName)}</strong><small>${esc(state.meta.roundName)}</small></header><div class="match-start-logo-stage"><div class="match-start-orbit" aria-hidden="true"></div><div class="match-start-logo-entry"><div class="match-start-badge"><div class="match-start-badge-face front"><img src="${MATCH_START_LOGO_URL}" alt="上海科技大学校徽"></div><div class="match-start-badge-face back" aria-hidden="true"><img src="${MATCH_START_EVENT_LOGO_URL}" alt=""></div></div></div><div class="match-start-shadow" aria-hidden="true"></div></div><div class="match-start-copy"><h1>游戏即将开始</h1><p>MATCH STARTING</p></div><footer class="match-start-teams"><b class="blue">${esc(blue.name)}</b><span class="match-start-score blue-score">${blue.score}</span><strong>VS</strong><span class="match-start-score red-score">${red.score}</span><b class="red">${esc(red.name)}</b></footer></main>`;}
function intermission(){const b=state.teams.blue,r=state.teams.red;return `<style>.intermission{min-height:100vh;display:grid;place-items:center;text-align:center;color:#f5f8ff;background:radial-gradient(circle at 50% 15%,rgba(47,120,255,.22),transparent 34%),linear-gradient(135deg,#071427,#111b32)}.intermission>div{min-width:min(82vw,1080px);padding:72px 90px;border:1px solid #ffffff26;background:#060e1ec7;box-shadow:0 30px 100px #00000061}.intermission small{font-size:22px;letter-spacing:.16em;opacity:.68}.intermission h1{margin:20px 0 40px;font-size:68px;letter-spacing:.08em}.intermission p{margin:36px 0 0;font-size:26px;color:#a9b9d5}.intermission-score{display:flex;align-items:center;justify-content:center;gap:54px}.intermission-score section{display:flex;align-items:center;gap:30px;min-width:360px}.intermission-score .blue{justify-content:flex-end;color:#6ebcff}.intermission-score .red{justify-content:flex-start;color:#ff8383}.intermission-score b{font-size:32px}.intermission-score strong{font:800 116px/1 system-ui}.intermission-score em{font:700 70px/1 system-ui;color:#fff;font-style:normal}</style><div class="intermission"><div><small>${esc(state.meta.eventName)} · ${esc(state.meta.roundName)}</small><h1>局间准备中</h1><div class="intermission-score"><section class="blue"><b>${esc(b.name)}</b><strong>${b.score}</strong></section><em>:</em><section class="red"><strong>${r.score}</strong><b>${esc(r.name)}</b></section></div><p>下一局即将开始</p></div></div>`}
function pause(){return `<div class="pause"><div><h1>比赛暂停</h1><p>请稍候，导播正在确认比赛信号。</p></div></div>`} function safe(){return `<div class="safe"><div><h1>信号调整中</h1><p>请关注赛事直播，比赛将很快恢复。</p></div></div>`}
function intro(){
  const roles=['对抗路','打野','中路','发育路','游走'];
  const roleName=value=>({'射手':'发育路','辅助':'游走'}[value]||roles[Number(String(value).replace('位置',''))-1]||value);
  const nameSize=name=>[...String(name)].reduce((sum,char)=>sum+(char.charCodeAt(0)>255?1:.56),0);
  const side=(team,color)=>`<section class="intro-team ${color}" aria-label="${esc(team.name)}阵容">
    <header class="intro-team-heading"><small>${color==='blue'?'蓝方':'红方'}</small><h2 class="${nameSize(team.name)>9?'compact':''}">${esc(team.name)}</h2><span class="intro-heading-line" aria-hidden="true"></span></header>
    <div class="intro-roster">${roles.map((role,index)=>{
      const members=(team.players||[]).filter(player=>roleName(player.role)===role);
      const name=members.length===1?members[0].name:members.length?'分路待核对':'选手待定';
      const size=nameSize(name);
      return `<div class="intro-player ${members.length===1?'':'pending'}" style="--row:${index}" aria-label="${esc(role)}：${esc(name)}"><strong class="intro-player-name ${size>18?'extra-long':size>11?'long':''}">${esc(name)}</strong><span class="intro-player-tick" aria-hidden="true"></span></div>`;
    }).join('')}</div>
  </section>`;
  return `<main class="intro intro-arena"><div class="intro-grid-texture" aria-hidden="true"></div><div class="intro-ambient blue" aria-hidden="true"></div><div class="intro-ambient red" aria-hidden="true"></div>
    <header class="intro-masthead"><div class="intro-event"><strong>${esc(state.meta.eventName)}</strong><span>${esc(state.meta.roundName)}</span></div></header>
    <div class="intro-lineup">${side(state.teams.blue,'blue')}<section class="intro-role-spine" aria-label="对位分路"><div class="intro-duel"><strong>VS</strong></div><div class="intro-role-list">${roles.map((role,index)=>`<div class="intro-role" style="--row:${index}">${matchupRoleIcon(role)}<b>${role}</b></div>`).join('')}</div></section>${side(state.teams.red,'red')}</div>
    <footer class="intro-footer"><span>SHANGHAITECH UNIVERSITY</span><span class="intro-footer-rule" aria-hidden="true"></span></footer>
  </main>`;
}
function draft(){
  const d=state.draft,b=state.teams.blue,r=state.teams.red;
  const complete=d.picks.blue.length>=5&&d.picks.red.length>=5&&(!d.sequence||d.history.length>=d.sequence.steps.length);
  const banName=hero=>String(hero).replace(/^元流之子[（(](辅助|坦克|刺客|射手|法师)[）)]$/,(_,role)=>`元流之${role[0]}`);
  const bans=id=>{const empty=Array(Math.max(0,d.banCount-d.bans[id].length)).fill('');const slots=id==='red'?[...empty,...d.bans[id].slice().reverse()]:[...d.bans[id],...empty];return slots.slice(0,d.banCount).map(hero=>`<div class="draft-ban ${hero?'filled':'empty'}">${heroImage(hero,'portrait','')}<span>${hero?esc([...hero][0]):''}</span><small>${hero?esc(banName(hero)):'—'}</small></div>`).join('');};
  const picks=id=>[...d.picks[id],...Array(Math.max(0,5-d.picks[id].length)).fill('')].slice(0,5).map((hero,index)=>{
    const player=state.teams[id].players[index], preview=!hero&&d.previews?.[id]?.slot===index?d.previews[id]:null;
    const shownHero=hero||preview?.hero;
    const rim=preview?'<svg class="draft-preview-rim" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><rect class="preview-rim-track" x="1" y="1" width="98" height="98" pathLength="100"/><rect class="preview-rim-light" x="1" y="1" width="98" height="98" pathLength="100"/></svg>':'';
    return `<div class="draft-pick ${preview?'preview':hero?'filled':'empty'}" data-pick-side="${id}" data-pick-slot="${index}">${heroImage(shownHero,'portrait','hero-portrait')}<strong>${shownHero?esc(shownHero):'待选'}</strong><small>${player?esc(player.name):`选手${index+1}`}</small>${rim}</div>`;
  }).join('');
  const remaining=remainingDraftTime(d);
  const center=complete?`<div class="draft-complete"><div><strong>Shanghaitech University</strong></div></div>`:`<div class="draft-countdown ${remaining<=5?'warning':''}"><strong>${remaining}</strong><small>BP COUNTDOWN</small></div>`;
  return `<div class="draft-stage"><div class="draft-idle-presentation" aria-hidden="true"><img src="/draft-idle-logo.png" alt=""></div>${heroPresentation()}<div class="draft-time-progress" aria-hidden="true"${complete?' hidden':''}><div class="draft-time-progress-fill"></div><div class="draft-time-progress-head"></div></div><div class="draft-broadcast"><header class="draft-scorebar" style="--ban-count:${d.banCount}"><div class="draft-ban-row blue">${bans('blue')}</div><div class="draft-team-label blue"><span>蓝方</span><b>${esc(b.name)}</b></div><div class="draft-series-score"><strong class="blue-score">${b.score}</strong><em>:</em><strong class="red-score">${r.score}</strong></div><div class="draft-team-label red"><b>${esc(r.name)}</b><span>红方</span></div><div class="draft-ban-row red">${bans('red')}</div></header><main class="draft-main"><div class="draft-pick-row blue">${picks('blue')}</div>${center}<div class="draft-pick-row red">${picks('red')}</div></main></div></div>`
}
function result(){
  const winner=['blue','red'].includes(state.postgame.winner)?state.postgame.winner:null,b=state.teams.blue,r=state.teams.red;
  const outcome=side=>winner===side?'胜利':winner?'失败':'赛果待定';
  const echo=winner?(state.teams[winner].name||'队伍待定'):'SHANGHAITECH';
  const units=[...echo].reduce((sum,c)=>sum+(c.charCodeAt(0)>255?1:.6),0);
  const size=Math.min(7.8,86/Math.max(1,units)).toFixed(3);
  const opening=winner?`<div class="result-intro-outline" aria-hidden="true">${esc(echo)}</div><div class="result-intro" aria-hidden="true"><small>VICTORY</small><div class="result-intro-name" style="--result-intro-size:${size}vw"><span>${esc(echo)}</span><span class="result-intro-shine">${esc(echo)}</span></div></div>`:'';
  return `<div class="result result-classic ${winner||'pending'} ${winner?'result-enter':''}" data-winner="${winner||''}"><div class="result-name-echo" aria-hidden="true">${esc(echo)}</div>${opening}<section class="result-strip"><div class="result-side blue ${winner==='blue'?'winner':winner?'loser':''}"><strong>${outcome('blue')}</strong><b data-name="${esc(b.name)}" aria-label="${esc(b.name)}">${esc(b.name)}</b></div><div class="result-series" aria-label="系列赛比分"><b>${esc(b.score??0)}</b><em>:</em><b>${esc(r.score??0)}</b></div><div class="result-side red ${winner==='red'?'winner':winner?'loser':''}"><b data-name="${esc(r.name)}" aria-label="${esc(r.name)}">${esc(r.name)}</b><strong>${outcome('red')}</strong></div></section></div>`;
}
function syncResultEntrance(){
  // Start only after the brand curtain has left, or a prepared OBS scene is committed.
  const held=!!sceneTransition||(typeof preparedOutputPhase!=='undefined'&&preparedOutputPhase==='postgame');
  root.querySelector?.('.result-enter')?.classList.toggle('result-entry-held',held);
}
function patchResultStage(markup){
  const current=root.querySelector('.result-classic');
  if(!current)return false;
  const template=document.createElement('template');template.innerHTML=markup;
  const next=template.content.firstElementChild;
  if(current.dataset.winner!==next.dataset.winner)return false;
  // Keep animated nodes mounted while scores, names or unrelated match data change.
  for(const selector of ['.result-name-echo','.result-intro-outline','.result-intro-name span','.result-side strong','.result-side b','.result-series b']){
    const before=current.querySelectorAll(selector),after=next.querySelectorAll(selector);
    before.forEach((el,i)=>{if(el.textContent!==after[i].textContent)el.textContent=after[i].textContent;});
  }
  const name=current.querySelector('.result-intro-name');
  if(name)name.style.setProperty('--result-intro-size',next.querySelector('.result-intro-name').style.getPropertyValue('--result-intro-size'));
  current.querySelectorAll('.result-side b').forEach(el=>{
    el.dataset.name=el.textContent;el.setAttribute('aria-label',el.textContent);
  });
  return true;
}
function polygon(values,cx,cy,r){return values.map((value,i)=>{const a=-Math.PI/2+i*Math.PI*2/values.length;return `${cx+Math.cos(a)*r*value/100},${cy+Math.sin(a)*r*value/100}`}).join(' ')} function radar(){
  const candidate=p(state.mvp.confirmedId||state.mvp.candidateId);
  if(!candidate)return '<div class="mvp-showcase mvp-pending"><h1>MVP 数据待确认</h1><p>请在导播台确认本局 MVP 后播出。</p></div>';
  const hero=MvpArt.heroKey(candidate.hero,candidate.role);
  return MvpArt.render(candidate,overlayHeroes.get(hero),MvpArt.configFor(state.mvpArtProfiles,hero));
}
let renderedMarkup=null;
function patchDraftStage(markup){
  const stage=root.querySelector('.draft-stage');
  if(!stage)return false;
  const template=document.createElement('template');
  template.innerHTML=markup;
  const incoming=template.content.firstElementChild;
  const existing=[...stage.children];
  const nextChildren=[...incoming.children];
  const keys=new Set(nextChildren.map(node=>node.classList[0]));
  for(const next of nextChildren){
    const current=existing.find(node=>node.classList[0]===next.classList[0]);
    // Unchanged nodes stay connected, preserving images and CSS animation state.
    if(current){
      // Keep the countdown strip connected while slots and backgrounds update.
      if(next.classList[0]==='draft-time-progress')continue;
      if(next.classList[0]==='draft-broadcast'){
        // Move existing cards into the updated slot strip; keep their images/animations mounted.
        for(const side of ['blue','red']){
          const oldRow=current.querySelector(`.draft-ban-row.${side}`),newRow=next.querySelector(`.draft-ban-row.${side}`);
          const card=oldRow?.querySelector('.bp-stat-card');
          if(card&&newRow){newRow.append(card);newRow.classList.toggle('stats-visible',oldRow.classList.contains('stats-visible'));}
        }
      }
      if(current.outerHTML!==next.outerHTML)current.replaceWith(next);
    }
    else stage.append(next);
  }
  for(const current of existing)if(!keys.has(current.classList[0]))current.remove();
  return true;
}
function renderOverlayFrame(){
  if(!state)return;
  // Update only the mask color so brightness edits keep the current image mounted.
  const banBrightness=Number(state.draft?.banBackdropBrightness??85);
  root.style?.setProperty('--draft-ban-shade',String(1-Math.max(0,Math.min(100,banBrightness))/100));
  const markup=state.phase==='showdown'?showdownScreen():{standby,intro,format:()=>tournamentFormatScreen(state),'match-start':matchStarting,game:()=>'<div class="hold"><div><h1>游戏画面播出中</h1><p>实际游戏信号由 OBS 游戏场景提供</p></div></div>',draft,pause,intermission,postgame:result,closing:()=>closingScreen(),mvp:radar,matchups:matchupsScreen,safe}[state.phase]();
  if(root.dataset.phase===state.phase&&renderedMarkup===markup){if(state.phase==='showdown')updateShowdownCountdown();if(state.phase==='draft'&&typeof updateDraftClock==='function')updateDraftClock();if(state.phase==='postgame')syncResultEntrance();if(state.phase==='closing')syncClosingEntrance();return;}
  const previousStage=root.dataset.phase==='showdown'?root.firstElementChild?.dataset.stage:null;
  const nextStage=state.phase==='showdown'?state.showdown?.publicStage:null;
  const stageChanged=!!previousStage&&!!nextStage&&previousStage!==nextStage;
  const outgoing=stageChanged&&!sceneTransition&&document.body&&root.firstElementChild?.cloneNode(true);
  const patched=(root.dataset.phase==='draft'&&state.phase==='draft'&&patchDraftStage(markup)) || (root.dataset.phase==='format'&&state.phase==='format'&&patchTournamentFormat(root,state)) || (root.dataset.phase==='postgame'&&state.phase==='postgame'&&patchResultStage(markup));
  if(!patched)root.innerHTML=markup;
  root.dataset.phase=state.phase;
  renderedMarkup=markup;
  if(state.phase==='closing')syncClosingEntrance();
  if(state.phase==='postgame')syncResultEntrance();
  if(typeof refreshBpStats==='function')refreshBpStats();
  if(state.phase==='draft'&&typeof updateDraftClock==='function')updateDraftClock();
  if(state.phase==='showdown')updateShowdownCountdown();
  if(state.phase==='showdown'&&previousStage===nextStage)root.firstElementChild?.classList.add('showdown-no-enter');
  if(outgoing){outgoing.classList.add('showdown-stage-ghost');document.body.append(outgoing);setTimeout(()=>outgoing.remove(),580);}
}
function render(){if(sceneTransition){sceneTransition.dirty=true;return;}renderOverlayFrame();}
connectBroadcast(acceptOverlayState, 'overlay');
