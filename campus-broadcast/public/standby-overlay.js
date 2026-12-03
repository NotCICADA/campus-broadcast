// A photo-free matchup screen, driven by the console's current team names.
function arenaStandby(current){
  const team=side=>{
    const name=current.teams[side].name||'队伍待定';
    const units=[...name].reduce((sum,c)=>sum+(c.charCodeAt(0)>255?1:.58),0);
    // Long names wrap rather than being clipped; ordinary names occupy one bold line.
    const size=Math.min(5.25,Math.max(2.1,34/Math.max(1,units)));
    return `<section class="arena-team ${side}" aria-label="${esc(name)}" style="--arena-name-size:${size.toFixed(3)}vw">
      <div class="arena-echo" aria-hidden="true">${esc(name)}</div>
      <div class="arena-name-wrap"><h2><span>${esc(name)}</span><span class="arena-name-glint" aria-hidden="true">${esc(name)}</span></h2></div>
      <div class="arena-reflection" aria-hidden="true">${esc(name)}</div>
    </section>`;
  };
  return `<main class="standby-arena" aria-label="大字对阵等待界面">
    <div class="arena-atmosphere" aria-hidden="true"></div><div class="arena-floor" aria-hidden="true"></div>
    <header class="arena-header"><strong>${esc(current.meta.eventName)}</strong><span>${esc(current.meta.roundName||'赛事直播')}</span></header>
    <div class="arena-crest"><img src="/draft-idle-logo.png" alt="上海科技大学校徽"></div>
    <div class="arena-board">${team('blue')}<div class="arena-center"><span class="arena-vs-echo" aria-hidden="true">VS</span><div class="arena-vs">VS</div><span class="arena-vs-reflection" aria-hidden="true">VS</span></div>${team('red')}</div>
    <div class="arena-school" aria-hidden="true">SHANGHAITECH</div>
    <footer class="arena-footer">SHANGHAITECH UNIVERSITY</footer>
  </main>`;
}

function matchupStandby(current){
  const isLight=current.standbyStyle==='matchup-light';
  const units=value=>[...String(value||'')].reduce((n,c)=>n+(c.charCodeAt(0)>255?1:.58),0);
  const teamPanel=side=>{
    const team=current.teams[side],name=team.name||'队伍待定';
    const nameSize=Math.min(3.35,Math.max(1.4,42/Math.max(1,units(name))));
    return `<section class="waiting-team ${side}" aria-label="${esc(name)}">
      <div class="waiting-team-emblem" aria-hidden="true"></div>
      <h2 style="--waiting-name-size:${nameSize.toFixed(3)}vw">${esc(name)}</h2>
      <span class="waiting-team-rule" aria-hidden="true"></span>
      ${isLight?'':'<span class="waiting-team-sheen" aria-hidden="true"></span>'}
    </section>`;
  };
  return `<main class="standby-matchup ${isLight?'waiting-light':'waiting-dark'}" aria-label="对阵等待界面">
    <div class="waiting-watermark" aria-hidden="true">SHANGHAITECH</div>
    <header class="waiting-header"><div class="waiting-event"><strong>${esc(current.meta.eventName)}</strong></div><div class="waiting-round"><strong>${esc(current.meta.roundName||'赛事直播')}</strong></div></header>
    <div class="waiting-matchup-board">${teamPanel('blue')}<section class="waiting-center" aria-label="双方对阵"><div class="waiting-crest"><img src="/draft-idle-logo.png" alt="上海科技大学校徽"></div><span class="waiting-versus-label">THE NEXT MATCH</span><div class="waiting-vs">VS</div><span class="waiting-center-diamond" aria-hidden="true"></span></section>${teamPanel('red')}</div>
    <footer class="waiting-footer"><span class="waiting-footer-university">SHANGHAITECH<br><b>UNIVERSITY</b></span><span class="waiting-footer-mark" aria-hidden="true">READY TO<br><b>COMPETE.</b></span></footer>
  </main>`;
}
