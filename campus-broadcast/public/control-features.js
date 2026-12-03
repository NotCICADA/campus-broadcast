let heroCatalog = [], heroSide = 'blue', heroKind = 'pick', heroSearch = '', heroCategory = '', heroBusy = false, heroPickMode = 'preview';
function scoreEditor() {
  return `<form class="score-editor"><label>${esc(state.teams.blue.name)} · 系列赛比分<input name="blue" type="number" min="0" step="1" value="${state.teams.blue.score}"></label><label>${esc(state.teams.red.name)} · 系列赛比分<input name="red" type="number" min="0" step="1" value="${state.teams.red.score}"></label><button>修改两队比分</button></form>`;
}
const musicScenes=[['intro','队伍介绍'],['format','赛制介绍'],['draft','BP'],['showdown','巅峰对决'],['intermission','局间'],['postgame','赛果'],['matchups','五路雷达图'],['mvp','MVP']];
function musicVolumeEditor(){
  const rows=musicScenes.map(([phase,label])=>{const volume=state.musicVolumes?.[phase]??30;return `<label class="music-volume-row"><span>${label}</span><input type="range" min="0" max="100" step="1" value="${volume}" data-music-phase="${phase}" aria-label="${label}背景音乐音量"><output>${volume}%</output></label>`;}).join('');
  return `<article class="card span-12 music-volume-card"><div class="card-title"><h2>图文层背景音乐音量</h2><small>调整后同步到 OBS 图文层；不影响英雄登场语音</small></div><div class="music-volume-grid">${rows}</div><form class="music-volume-all"><label>全部界面统一设为 <input name="volume" type="number" min="0" max="100" step="1" value="30"> %</label><button class="primary">一键应用全部</button></form></article>`;
}
function enhanceProductionControls() {
  const productionRoot=document.querySelector('#production');
  if(!productionRoot)return;
  const sceneCard=productionRoot.querySelector('.card');
  if(!sceneCard||productionRoot.querySelector('.production-quick-controls'))return;
  const panel=document.createElement('article');panel.className='card span-12 production-quick-controls';
  panel.innerHTML=`<div class="card-title"><h2>赛事快捷控制</h2><small>集中管理队伍、BP 与赛果显示</small></div><div class="button-row"><button type="button" class="swap" data-api="/api/teams/swap-sides" data-body="{}">交换红蓝方队伍</button><button type="button" class="danger" data-api="/api/draft/reset" data-body="{}">清空本局 BP</button><button type="button" class="warning" data-api="/api/teams/swap-names" data-body="{}">交换两队队名</button></div>${scoreEditor()}<div class="button-row"><button type="button" class="primary" data-api="/api/postgame/winner" data-body='{"winner":"blue"}'>蓝方胜利</button><button type="button" class="warning" data-api="/api/postgame/winner" data-body='{"winner":"red"}'>红方胜利</button></div>`;
  sceneCard.after(panel);
  panel.insertAdjacentHTML('afterend',musicVolumeEditor());
  const musicCard=productionRoot.querySelector('.music-volume-card');
  musicCard.insertAdjacentHTML('afterend',standbyStyleEditor()+standbyTeamGapEditor());
  for(const heading of ['数据复核','MVP推荐']){
    const source=[...document.querySelectorAll('#postgame .card-title h2')].find(node=>node.textContent.trim()===heading)?.closest('.card');
    if(!source)continue;
    const copy=source.cloneNode(true);
    copy.querySelectorAll('[id]').forEach(node=>{node.id=`production-${node.id}`;});
    musicCard.before(copy);
  }
}
function standbyStyleEditor(){
  const options=[['arena','大字对阵','大字登场 · 金属 VS · 流光舞台'],['matchup','深色对阵','红蓝氛围 · 金色微光 · 双方队名'],['matchup-light','浅金对阵','浅金背景 · 校徽与 VS · 备用主题'],['classic','经典等待','原版深色背景，突出赛事名称']];
  const selected=options.some(([style])=>style===state.standbyStyle)?state.standbyStyle:'classic';
  const selectedTitle=options.find(([style])=>style===selected)[1];
  return `<article class="card span-12 standby-style-card"><div class="card-title"><h2>等待界面样式</h2><small>当前：${selectedTitle}</small></div><div class="standby-style-options">${options.map(([style,title,description])=>`<button type="button" class="standby-style-option ${style}" aria-pressed="${selected===style}" data-api="/api/standby/style" data-body='{"style":"${style}"}'><span class="standby-style-thumbnail" aria-hidden="true">${style==='classic'?'<span>赛事即将开始</span>':'<span>队名</span><em>VS</em><span>队名</span>'}</span><span class="standby-style-description"><strong>${title}</strong><small>${description}</small></span><span class="standby-style-check">${selected===style?'使用中':'选择'}</span></button>`).join('')}</div><p class="quality">选择自动保存；当前正在播出等待页时通过转场切换。其他页面保持当前播出，下次点击“等待”时使用所选样式。</p></article>`;
}
function standbyTeamGapEditor() {
  const rows = [['left', '左侧队名'], ['right', '右侧队名']].map(([side, label]) => {
    const gap = state.standbyTeamGaps?.[side] ?? 0;
    return `<label class="music-volume-row"><span>${label}</span><input type="range" min="-5" max="3" step="0.5" value="${gap}" data-standby-gap="${side}" aria-label="${label}与 VS 的间距"><output>${gap}</output></label>`;
  }).join('');
  return `<article class="card span-12 standby-team-gap-card">
    <div class="card-title"><h2>等待页队名间距</h2><button type="button" data-api="/api/standby/team-gap" data-body='{"left":0,"right":0}'>恢复默认</button></div>
    <div class="music-volume-grid">${rows}</div>
    <p class="quality">数值越大，队名离 VS 越远。松手后自动保存，适用于三种对阵样式。</p>
  </article>`;
}
function enhanceDraftControls() {
  const draftRoot=document.querySelector('#draft'), header=draftRoot?.querySelector('.card');
  const manualControls=draftRoot?.querySelector('.draft-manual-controls');
  if(!header||!manualControls||manualControls.querySelector('.ban-count-editor'))return;
  const archive=state.draftArchive||[], showing=state.draft.showHistory, page=state.draft.historyPage||0, pages=Math.ceil(archive.length/5);
  header.querySelector('.button-row')?.insertAdjacentHTML('beforeend',`${actionButton(showing?'返回当前BP':`历史BP（${archive.length}局）`,'/api/draft/history',{show:!showing},showing?'active':'primary')}${actionButton('清除全局BP','/api/draft/history/clear',{},'danger')}`);
  header.insertAdjacentHTML('beforeend',`<p class="quality">清空本局BP时自动保存两队选人；清除全局BP仅删除历史记录。${archive.length?`已保存 ${archive.length} 局。`:'暂无历史记录。'}</p>${showing&&pages>1?`<div class="button-row">${actionButton('上一页','/api/draft/history',{show:true,page:Math.max(0,page-1)})}<span>历史BP ${page+1} / ${pages}</span>${actionButton('下一页','/api/draft/history',{show:true,page:Math.min(pages-1,page+1)})}</div>`:''}`);
  const form=document.createElement('form');form.className='ban-count-editor score-editor';
  form.innerHTML=`<label>每方禁用英雄数量<input name="banCount" type="number" min="1" max="5" step="1" value="${state.draft.banCount}" ${state.draft.sequence?'disabled':''}></label><button ${state.draft.sequence?'disabled':''}>应用禁用数量</button>${state.draft.sequence?'<small class="quality">由 BP 顺序表决定</small>':''}`;
  form.addEventListener('submit',async event=>{event.preventDefault();const result=await send('/api/draft/config',{banCount:new FormData(form).get('banCount')});if(result)toast(`每方禁用英雄数量已设为 ${result.state.draft.banCount}`);});
  manualControls.append(form);
  const appearance=document.createElement('div');appearance.className='card span-12 draft-appearance-editor';
  const brightness=state.draft.banBackdropBrightness??85;
  appearance.innerHTML=`<label for="draft-ban-brightness">Ban 时空镜亮度</label><input id="draft-ban-brightness" type="range" min="0" max="100" step="1" value="${brightness}"><output for="draft-ban-brightness">${brightness}%</output><button type="button">恢复默认</button><p class="quality">数值越大越亮；100% 为原图亮度。松开滑块后应用并自动保存，仅影响禁用英雄时的空镜背景。</p>`;
  const slider=appearance.querySelector('input');
  slider.addEventListener('input',()=>{appearance.querySelector('output').textContent=`${slider.value}%`;});
  slider.addEventListener('change',()=>send('/api/draft/appearance',{banBackdropBrightness:Number(slider.value)}));
  appearance.querySelector('button').addEventListener('click',()=>send('/api/draft/appearance',{banBackdropBrightness:85}));
  manualControls.after(appearance);
  draftRoot.querySelectorAll('.draft-side').forEach(side=>{
    const banSlots=side.querySelector('.slots');
    [...banSlots.querySelectorAll('.slot')].slice(state.draft.banCount).forEach(slot=>slot.remove());
  });
}
function heroPicker() {
  const step=getDraftStep(); if(step){heroSide=step.side;heroKind=step.kind;}
  const locked=state.draft.sequence?'disabled':'';
  return `<section class="hero-picker"><h2>头像选英雄</h2><div class="hero-picker-tools"><select id="hero-side" aria-label="操作队伍" ${locked}><option value="blue" ${heroSide==='blue'?'selected':''}>蓝方 · ${esc(state.teams.blue.name)}</option><option value="red" ${heroSide==='red'?'selected':''}>红方 · ${esc(state.teams.red.name)}</option></select><select id="hero-kind" aria-label="操作类型" ${locked}><option value="pick" ${heroKind==='pick'?'selected':''}>选用英雄</option><option value="ban" ${heroKind==='ban'?'selected':''}>禁用英雄</option></select><input id="hero-search" placeholder="搜索英雄" value="${esc(heroSearch)}"><select id="hero-category" aria-label="英雄分类"><option value="">全部分类</option>${[...new Set(heroCatalog.map(h=>h.category))].map(c=>`<option ${heroCategory===c?'selected':''}>${esc(c)}</option>`).join('')}</select></div><label class="hero-pick-mode">选用时点击头像：<select id="hero-pick-mode" aria-label="选用提交方式" ${heroKind==='ban'?'disabled':''}><option value="preview" ${heroPickMode==='preview'?'selected':''}>先预选，再确认锁定</option><option value="direct" ${heroPickMode==='direct'?'selected':''}>直接锁定（原方式）</option></select></label><p class="quality">${locked?'红蓝方与禁选类型仍由原 BP 顺序确定。':'先选择队伍和操作类型。'}选用默认先预选，可连续点击替换；确认锁定才推进步骤、重置倒计时、展示海报和语音。禁用仍直接提交。元流之子各职业独立禁选，每队最多选用一个职业。</p><div class="draft-preview-controls">${draftPreviewControls('blue')}${draftPreviewControls('red')}</div><div class="hero-gallery" id="hero-gallery">${heroChoices()}</div></section>`;
}
function heroChoices() {
  return heroCatalog.filter(h=>(!heroCategory||h.category===heroCategory)&&h.name.includes(heroSearch)).map(h=>{const reason=draftHeroReason(h.name);return `<button class="hero-choice" data-hero="${esc(h.name)}" ${heroBusy||reason||(state.draft.sequence&&!getDraftStep())?'disabled':''} title="${esc(h.name)}${reason?`（${reason}）`:h.voice?'':'（暂无语音）'}"><img loading="lazy" src="${esc(h.portrait||h.poster)}" alt="${esc(h.name)}"><span>${esc(h.name)}</span>${reason?`<small>${reason}</small>`:''}</button>`;}).join('') || '<p>没有匹配的英雄素材</p>';
}
function roleEditor() {
  const rows=state.postgame.players||[], roles=['对抗路','打野','中路','发育路','游走'];
  return `<article class="card span-12"><div class="card-title"><h2>分路核对与交换</h2><button type="button" class="warning" data-api="/api/teams/swap-names" data-body="{}">交换两队队名</button></div><p class="quality">按队内队员ID匹配赛前名单。若队名与当前队员分组不匹配，可使用“交换两队队名”；该操作不会交换队员、分路或系列赛比分。选择队友已有的分路会交换两人的分路；仅影响本局赛后数据。修正后需要重新确认MVP。</p>${rows.some(p=>p.role==='待确认')?'<p class="role-notice">存在未匹配赛前名单的队员，请核对ID并指定分路。</p>':''}<div class="role-editor">${['blue','red'].map(side=>`<section class="role-team ${side}"><h3>${esc(state.teams[side].name)}</h3>${rows.filter(p=>p.team===side).map(p=>`<form class="role-row" data-player="${esc(p.id)}"><span>${esc(p.name)}<small>${esc(p.hero)} · ${p.roleSource==='roster'?'赛前名单':p.roleSource==='manual'?'手动修正':'待复核'}</small></span><select name="role" aria-label="${esc(p.name)}分路">${roles.includes(p.role)?'':'<option value="">待确认</option>'}${roles.map(r=>`<option ${p.role===r?'selected':''}>${r}</option>`).join('')}</select><button>应用</button></form>`).join('')}</section>`).join('')}</div></article>`;
}
function enhancePostgameControls() {
  const postgameRoot=document.querySelector('#postgame');
  const scoreCard=postgameRoot?.querySelector('.score-editor')?.closest('.card');
  if(scoreCard&&!postgameRoot.querySelector('.result-winner-editor')){
    const panel=document.createElement('article');panel.className='card span-12 result-winner-editor';
    panel.innerHTML=`<div class="card-title"><h2>赛果图文层</h2><small>仅调整胜负显示，不修改系列赛比分</small></div><div class="button-row"><button type="button" class="primary" data-api="/api/postgame/winner" data-body='{"winner":"blue"}'>蓝方胜利</button><button type="button" class="warning" data-api="/api/postgame/winner" data-body='{"winner":"red"}'>红方胜利</button></div>`;
    scoreCard.after(panel);
  }
  const postgameGrid=postgameRoot?.querySelector('.grid');
  if(postgameGrid){
    const byHeading=heading=>[...postgameGrid.children].find(card=>card.querySelector('.card-title h2')?.textContent.trim()===heading);
    const ordered=[scoreCard,postgameGrid.querySelector('.result-winner-editor'),postgameGrid.querySelector('.postgame-import'),byHeading('分路核对与交换'),byHeading('数据复核'),byHeading('MVP推荐'),byHeading('五路对位雷达图'),postgameGrid.querySelector('.postgame-head')?.closest('.card')];
    ordered.filter(Boolean).forEach(card=>postgameGrid.append(card));
  }
  for(const postgameForm of document.querySelectorAll('#postgame-form,#production-postgame-form')){
  const original=postgameForm?.querySelector('input[name="durationSec"]');
  if(original&&!postgameForm.querySelector('.duration-min-sec')) {
    const total=Math.max(0,Number(original.value)||0), originalLabel=original.closest('label');
    original.type='hidden'; originalLabel.hidden=true; originalLabel.classList.add('hidden');
    const label=document.createElement('label'); label.className='duration-min-sec';
    label.innerHTML=`对局时长 <span><input name="durationMin" type="number" min="0" value="${Math.floor(total/60)}" aria-label="对局分钟"> 分 <input name="durationSecond" type="number" min="0" max="59" value="${total%60}" aria-label="对局秒数"> 秒</span>`;
    originalLabel.before(label);
    const sync=()=>{original.value=Math.max(0,Number(label.querySelector('[name="durationMin"]').value)||0)*60+Math.min(59,Math.max(0,Number(label.querySelector('[name="durationSecond"]').value)||0));};
    label.querySelectorAll('input').forEach(input=>input.addEventListener('input',sync));
  }
  }
  for(const mvpTitle of [...document.querySelectorAll('.card-title h2')].filter(node=>node.textContent==='MVP推荐')){
  const mvpCard=mvpTitle.closest('.card');
  if(mvpCard&&!mvpCard.querySelector('.mvp-manual')&&(state.postgame.players||[]).length){
    const eligible=state.postgame.players.filter(player=>player.team===state.postgame.winner);
    const form=document.createElement('form'); form.className='mvp-manual';
    form.innerHTML=`<label>手动选择 MVP（仅胜方）<select name="playerId" ${eligible.length?'':'disabled'}>${eligible.length?eligible.map(player=>`<option value="${esc(player.id)}" ${(state.mvp.confirmedId||state.mvp.candidateId)===player.id?'selected':''}>${esc(player.name)} · ${esc(player.hero)} · ${esc(player.role)}</option>`).join(''):'<option value="">请先确认胜方并导入赛后数据</option>'}</select></label><button class="primary" ${eligible.length?'':'disabled'}>确认手动MVP</button>`;
    form.addEventListener('submit',async event=>{event.preventDefault();const result=await send('/api/mvp/confirm',{playerId:new FormData(form).get('playerId')});if(result)toast('已确认手动选择的 MVP');});
    const axisList=mvpCard.querySelector('.axis-list');
    if(axisList)axisList.before(form);else mvpCard.append(form);
  }
  }
}
function bindFeatures() {
  enhanceProductionControls();
  document.querySelectorAll('[data-standby-gap]').forEach(slider => {
    slider.addEventListener('input', () => { slider.nextElementSibling.textContent = slider.value; });
    slider.addEventListener('change', () => send('/api/standby/team-gap', { [slider.dataset.standbyGap]: Number(slider.value) }));
  });
  document.querySelectorAll('[data-music-phase]').forEach(slider=>{
    slider.addEventListener('input',()=>{slider.nextElementSibling.textContent=`${slider.value}%`;});
    slider.addEventListener('change',()=>send('/api/music/volume',{phase:slider.dataset.musicPhase,volume:Number(slider.value)}));
  });
  document.querySelector('.music-volume-all')?.addEventListener('submit',async event=>{
    event.preventDefault();const volume=Number(new FormData(event.currentTarget).get('volume'));
    if(!Number.isInteger(volume)||volume<0||volume>100){toast('请输入 0–100 的音量',true);return;}
    const result=await send('/api/music/volume',{all:volume});if(result)toast(`所有界面背景音乐已设为 ${volume}%`);
  });
  enhanceDraftControls();
  document.querySelectorAll('.score-editor:not(.ban-count-editor)').forEach(form=>form.addEventListener('submit',async e=>{
    e.preventDefault();const f=new FormData(form);const result=await send('/api/teams',{blue:{score:f.get('blue')},red:{score:f.get('red')}});if(result)toast('系列赛比分已更新');
  }));
  document.querySelectorAll('.role-row').forEach(form=>form.addEventListener('submit',async e=>{
    e.preventDefault();const result=await send('/api/postgame/role',{playerId:form.dataset.player,role:new FormData(form).get('role')});if(result)toast('分路已更新，对位雷达已重算');
  }));
  const updateGallery=()=>{const box=document.querySelector('#hero-gallery');if(box)box.innerHTML=heroChoices();};
  document.querySelector('#hero-side')?.addEventListener('change',e=>{heroSide=e.target.value;updateGallery();});
  document.querySelector('#hero-kind')?.addEventListener('change',e=>{heroKind=e.target.value;const mode=document.querySelector('#hero-pick-mode');if(mode)mode.disabled=heroKind==='ban';updateGallery();});
  document.querySelector('#hero-pick-mode')?.addEventListener('change',e=>{heroPickMode=e.target.value;});
  document.querySelector('#hero-search')?.addEventListener('input',e=>{heroSearch=e.target.value;updateGallery();});
  document.querySelector('#hero-category')?.addEventListener('change',e=>{heroCategory=e.target.value;updateGallery();});
  document.querySelector('#hero-gallery')?.addEventListener('click',async e=>{
    const button=e.target.closest('[data-hero]');if(!button||button.disabled||heroBusy)return;
    heroBusy=true;updateGallery();
    try { const payload=draftActionPayload(button.dataset.hero,heroSide,heroKind);await send(payload.kind==='pick'&&heroPickMode==='preview'?'/api/draft/preview':'/api/draft',payload); }
    finally {heroBusy=false;updateGallery();}
  });
  enhancePostgameControls();
  mountMvpArtControls();
}
fetch('/api/heroes').then(r=>r.json()).then(data=>{heroCatalog=data.heroes||[];setTimeout(()=>{try{if(state)render();}catch{}},0);}).catch(()=>toast('英雄素材加载失败，请重新启动导播服务',true));
