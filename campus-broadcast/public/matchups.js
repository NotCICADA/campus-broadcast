function matchupCards(state) {
  const cards = state.postgame.matchups || [];
  const roles = ['对抗路','打野','中路','发育路','游走'];
  const points = values => values.map((v,i)=>{const a=-Math.PI/2+i*Math.PI*2/5;return `${180+Math.cos(a)*100*v/100},${160+Math.sin(a)*100*v/100}`;}).join(' ');
  return `<div class="matchup-grid">${roles.map(role=>{
    const pair=cards.find(c=>c.role===role);
    if (!pair?.blue || !pair?.red) return `<article class="matchup-card"><h3>${role}</h3><p class="matchup-missing">分路待确认</p></article>`;
    const axes=pair.axes;
    const valid=axes.map(a=>a.label!=='分均经济'||state.postgame.durationSec>0);
    const labels=axes.map((a,i)=>{const angle=-Math.PI/2+i*Math.PI*2/5;return `<text x="${180+Math.cos(angle)*137}" y="${165+Math.sin(angle)*128}" text-anchor="middle">${esc(a.label)}</text>`;}).join('');
    return `<article class="matchup-card"><h3>${role}</h3><div class="matchup-names"><span>${esc(pair.blue.name)}<small>${esc(pair.blue.hero)}</small></span><span>${esc(pair.red.name)}<small>${esc(pair.red.hero)}</small></span></div><svg viewBox="0 0 360 300" aria-label="${role}对位雷达图" role="img">${[20,40,60,80,100].map(n=>`<polygon class="radar-grid" points="${points(Array(5).fill(n))}"/>`).join('')}${labels}<polygon class="radar-red" points="${points(axes.map((a,i)=>valid[i]?a.rivalNormalized:0))}"/><polygon class="radar-blue" points="${points(axes.map((a,i)=>valid[i]?a.normalized:0))}"/></svg><div class="matchup-values">${axes.map((a,i)=>`<div><b>${valid[i]?formatAxis(a.label,a.value):'—'}</b><span>${esc(a.label)}</span><b>${valid[i]?formatAxis(a.label,a.rivalValue):'—'}</b></div>`).join('')}</div></article>`;
  }).join('')}</div><p class="matchup-note">蓝色：${esc(state.teams.blue.name)}　红色：${esc(state.teams.red.name)} · 各维度按本局同分路双方较高值归一化；全零显示为零。${state.postgame.durationSec?'':'时长待补，分均经济暂不展示。'}</p>`;
}
function formatAxis(label,value) { return label.includes('占比')||label==='参团率' ? `${(value*100).toFixed(1)}%` : Number(value).toFixed(label==='分均经济'?0:2); }

function matchupHeroPortrait(player, side) {
  const image = typeof heroImage === 'function' ? heroImage(player.hero, 'portrait', 'matchup-hero-image', player.role) : '';
  return image || `<div class="matchup-hero-fallback">${esc(player.hero || '待定')}</div>`;
}

function matchupRoleIcon(role) {
  const positions={'对抗路':['33.61%','9.75%'],'打野':['47.96%','24.08%'],'中路':['78.52%','24.08%'],'发育路':['62.78%','9.75%'],'游走':['17.96%','24.08%']};
  const [x,y]=positions[role]||positions['游走'];
  return `<span class="matchup-role-icon" role="img" aria-label="${esc(role)}图标" style="background-position:${x} ${y}"></span>`;
}

function matchupSlide(state, index) {
  const roles = ['对抗路','打野','中路','发育路','游走'];
  const role = roles[index % roles.length];
  const pair = (state.postgame.matchups || []).find(item => item.role === role);
  if (!pair?.blue || !pair?.red) return `<article class="matchup-slide matchup-slide-missing"><h2>${role}</h2><p>该分路数据待确认</p></article>`;
  const axes = pair.axes || [];
  const valid = axes.map(axis => axis.label !== '分均经济' || state.postgame.durationSec > 0);
  const points = values => values.map((value, i) => {
    const angle = -Math.PI / 2 + i * Math.PI * 2 / 5;
    return `${250 + Math.cos(angle) * 152 * value / 100},${220 + Math.sin(angle) * 152 * value / 100}`;
  }).join(' ');
  const labels = axes.map((axis, i) => {
    const angle = -Math.PI / 2 + i * Math.PI * 2 / 5;
    return `<text x="${250 + Math.cos(angle) * 204}" y="${225 + Math.sin(angle) * 182}" text-anchor="middle">${esc(axis.label)}</text>`;
  }).join('');
  const side = (player, team) => `<section class="matchup-side-poster ${team}"><div class="matchup-portrait">${matchupHeroPortrait(player, team)}</div><p class="matchup-hero-label">${esc(player.hero)}</p></section>`;
  const identity=(player,team)=>`<section class="matchup-player-identity ${team}">${matchupRoleIcon(role)}<div><h2>${esc(player.name)}</h2><b class="matchup-kda">KDA　${player.kills}/${player.deaths}/${player.assists}</b></div><i class="matchup-color-key" aria-label="${team==='blue'?'蓝方':'红方'}雷达颜色"></i></section>`;
  return `<article class="matchup-slide" data-role="${role}">${side(pair.blue,'blue')}<section class="matchup-slide-center"><svg viewBox="0 0 500 440" aria-label="${role}对位雷达图" role="img">${[20,40,60,80,100].map(n => `<polygon class="radar-grid" points="${points(Array(5).fill(n))}"/>`).join('')}${labels}<polygon class="radar-red" points="${points(axes.map((axis, i) => valid[i] ? axis.rivalNormalized : 0))}"/><polygon class="radar-blue" points="${points(axes.map((axis, i) => valid[i] ? axis.normalized : 0))}"/></svg><div class="matchup-slide-values">${axes.map((axis, i) => `<div><b>${valid[i] ? formatAxis(axis.label,axis.value) : '—'}</b><span>${esc(axis.label)}</span><b>${valid[i] ? formatAxis(axis.label,axis.rivalValue) : '—'}</b></div>`).join('')}</div></section>${side(pair.red,'red')}</article><footer class="matchup-player-strip">${identity(pair.blue,'blue')}<div class="matchup-footer-title"><strong>${role}</strong></div>${identity(pair.red,'red')}</footer>`;
}
