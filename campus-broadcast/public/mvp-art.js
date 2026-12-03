(function(root,factory){
  const model=factory();
  if(typeof module==='object'&&module.exports)module.exports=model;
  else root.MvpArt=model;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'})[c]);
  function heroKey(name,role=''){
    const normalized=String(name||'').normalize('NFKC').trim();
    if(normalized!=='元流之子')return normalized;
    const type={对抗路:'坦克',打野:'刺客',中路:'法师',发育路:'射手',游走:'辅助'}[role]||'辅助';
    return `元流之子(${type})`;
  }
  function defaults(hero){return {source:'poster',fit:'cover',x:hero==='镜'?100:50,y:0,zoom:100};}
  function validate(input){
    if(!input||!['poster','portrait'].includes(input.source)||!['cover','contain'].includes(input.fit))throw Error('请选择海报或半身像，以及有效的显示模式');
    const result={source:input.source,fit:input.fit};
    for(const [key,min,max,label] of [['x',0,100,'左右取景'],['y',0,100,'上下取景'],['zoom',50,200,'缩放']]){
      const value=input[key];
      if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max)throw Error(`${label}必须在 ${min}–${max} 之间`);
      result[key]=Math.round(value*100)/100;
    }
    return result;
  }
  function normalizeProfiles(input){
    const result={};
    if(!input||typeof input!=='object'||Array.isArray(input))return result;
    for(const [hero,value] of Object.entries(input)){
      if(['__proto__','constructor','prototype'].includes(hero))continue;
      try{result[hero]=validate(value);}catch{}
    }
    return result;
  }
  function configFor(profiles,hero){
    try{return validate(profiles?.[hero]);}catch{return defaults(hero);}
  }
  function imageUrl(asset,config){return asset?.[config.source]||asset?.poster||asset?.portrait||'';}
  function artwork(hero,asset,input){
    const config=configFor({[hero]:input},hero),url=imageUrl(asset,config);
    if(!url)return `<div class="mvp-hero-fallback">${esc(hero)}</div>`;
    const full=config.fit==='contain',x=full?50:config.x,y=full?50:config.y,zoom=full?1:config.zoom/100;
    return `<div class="mvp-art-image" style="--mvp-art-x:${x}%;--mvp-art-y:${y}%;--mvp-art-zoom:${zoom}"><img class="mvp-art-backdrop" src="${esc(url)}" alt="" aria-hidden="true"><img class="mvp-hero-poster" src="${esc(url)}" alt="${esc(hero)}" style="object-fit:${config.fit}"></div>`;
  }
  function render(candidate,asset,config){
    const compact=value=>`${((Number(value)||0)/1000).toFixed(1)}k`,pct=value=>`${Math.round((Number(value)||0)*100)}%`;
    return `<main class="mvp-showcase"><section class="mvp-copy"><small>本局最佳选手</small><h1>MVP</h1><h2>${esc(candidate.name)}</h2><p>${esc(candidate.role)} · ${esc(candidate.hero)}</p><div class="mvp-kda"><span>K</span><b>${esc(candidate.kills)}</b><i>/</i><span>D</span><b>${esc(candidate.deaths)}</b><i>/</i><span>A</span><b>${esc(candidate.assists)}</b></div><div class="mvp-stats"><div><span>输出伤害</span><b>${compact(candidate.damage)}</b><small>${pct(candidate.damageShare)}</small></div><div><span>承受伤害</span><b>${compact(candidate.damageTaken)}</b><small>${pct(candidate.takenShare)}</small></div><div><span>总经济</span><b>${compact(candidate.gold)}</b><small>参团 ${pct(candidate.participation)}</small></div></div></section><section class="mvp-art">${artwork(candidate.hero,asset,config)}<div class="mvp-art-shade"></div><div class="mvp-hero-name">${esc(candidate.hero)}</div></section></main>`;
  }
  return {heroKey,defaults,validate,normalizeProfiles,configFor,imageUrl,artwork,render};
});
