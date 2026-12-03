function closingScreen(){
  const s=state.closingSession;
  if(!s)return '<main class="closing-screen"><h1>请在导播台配置本场谢幕</h1></main>';
  return `<main class="closing-screen" data-session="${esc(s.id)}" data-mode="${s.mode}">
    <header class="closing-header"><img src="/draft-idle-logo.png" alt="上海科技大学"><div><b>${esc(s.meta.eventName)}</b><small>${esc(s.meta.roundName)}</small></div></header>
    <section class="closing-credits"><div class="closing-heading"><small>WITH THANKS</small><h1>感谢每一份热爱与支持</h1></div><div class="closing-window"><div class="closing-track">${s.groups.map(g=>`<section><h2>${esc(g.title)}</h2>${g.names.map(n=>`<p>${esc(n)}</p>`).join('')}</section>`).join('')}<section><h2>感谢所有选手与观众</h2><p>因为有你，比赛更加精彩</p></section></div></div></section>
    ${s.showFormat?`<section class="closing-format">${tournamentFormatScreen(s)}</section>`:''}
    <section class="closing-final"><div class="closing-final-echo" aria-hidden="true">SHANGHAITECH</div><div class="closing-final-content"><small>${esc(s.meta.roundName)}</small><div class="closing-score"><b>${esc(s.teams.blue.name)}</b><strong><span>${esc(s.teams.blue.score)}</span><em>:</em><span>${esc(s.teams.red.score)}</span></strong><b>${esc(s.teams.red.name)}</b></div></div></section>
    <footer class="closing-footer">SHANGHAITECH UNIVERSITY</footer></main>`;
}
function syncClosingEntrance(){
  const el=root.querySelector?.('.closing-screen[data-session]');
  if(!el)return;
  const s=state.closingSession;
  if(!el.closingAnimations){
    const credits=el.querySelector('.closing-credits'),final=el.querySelector('.closing-final'),format=el.querySelector('.closing-format');
    if(s.mode==='result'){credits.hidden=true;if(format)format.hidden=true;final.style.opacity='1';return;}
    const duration=s.seconds*1000;
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Reduced motion still exposes every credit, using a slow stepped roll.
    const roll=el.querySelector('.closing-track').animate([{transform:'translateY(64vh)'},{transform:'translateY(-100%)'}],{duration,easing:reduce?`steps(${Math.max(1,s.groups.reduce((n,g)=>n+g.names.length+2,0))})`:'linear',fill:'both'});
    const fade=credits.animate([{opacity:1},{opacity:0}],{duration:600,delay:duration-600,fill:'both'});
    const end=duration+(s.showFormat?s.formatSeconds*1000:0);
    const reveal=final.animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'translateY(0)'}],{duration:reduce?1:800,delay:end,fill:'both'});
    el.closingAnimations=[roll,fade,reveal];
    if(format)el.closingAnimations.push(format.animate([{opacity:0,offset:0},{opacity:1,offset:.1},{opacity:1,offset:.9},{opacity:0,offset:1}],{duration:s.formatSeconds*1000,delay:duration,fill:'both'}));
  }
  const held=!!sceneTransition||(typeof preparedOutputPhase!=='undefined'&&preparedOutputPhase==='closing');
  for(const a of el.closingAnimations||[]){if(held&&a.playState!=='paused')a.pause();else if(!held&&a.playState==='paused')a.play();}
}
