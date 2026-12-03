function refreshBpStats(){
  if(typeof state==='undefined'||state?.phase!=='draft')return;
  const data=BpStats.normalize(state.bpStats);
  for(const side of ['blue','red']){
    const row=document.querySelector(`.draft-stage .draft-ban-row.${side}`);if(!row)continue;
    let card=row.querySelector('.bp-stat-card');
    if(!card){card=document.createElement('div');card.className='bp-stat-card';row.append(card);}
    const choice=BpStats.active(data,state.teams[side].name);
    if(!choice){row.classList.remove('stats-visible');continue;}
    const info=BpStats.describe(data,state.teams[side].name,side,choice);
    const images=info.heroes.map(name=>{const hero=[...overlayHeroes.values()].find(h=>BpStats.key(h.name)===name);return hero?.portrait?`<img src="${esc(hero.portrait)}" alt="">`:'';}).join('');
    const label=info.heroes.length?`${info.heroes.join(' + ')} 胜率`:info.label;
    const games=info.games===null?'':`<small>${esc(info.games)}局</small>`;
    const valueClass=info.value.endsWith('%')?'bp-stat-value':'bp-stat-value no-rate';
    const markup=`
      ${images?`<div class="bp-stat-heroes">${images}</div>`:''}
      <div class="bp-stat-main">
        <span>${esc(label)}</span>
        <div class="bp-stat-values">
          <div class="${valueClass}"><strong>${esc(info.value)}</strong></div>
          ${games}
        </div>
      </div>`;
    if(card.innerHTML!==markup)card.innerHTML=markup;
    // Separate creation from reveal so opacity interpolates without rebuilding the BP stage.
    requestAnimationFrame(()=>{if(card.isConnected&&BpStats.active(BpStats.normalize(state.bpStats),state.teams[side].name))row.classList.add('stats-visible');});
  }
}
setInterval(refreshBpStats,250);
