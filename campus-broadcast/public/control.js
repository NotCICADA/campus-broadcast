let state; let activeView = 'production'; let radarSwitchPending = false;
const $ = selector => document.querySelector(selector);
function toast(message, error = false) { const node = $('#toast'); node.textContent = message; node.style.background = error ? '#522a37' : '#203d34'; node.classList.add('show'); setTimeout(() => node.classList.remove('show'), 2600); }
function confirmRadarScene() {
  let dialog = $('#radar-scene-confirm');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'radar-scene-confirm';
    dialog.className = 'radar-scene-confirm';
    dialog.setAttribute('aria-labelledby', 'radar-scene-confirm-title');
    dialog.setAttribute('aria-describedby', 'radar-scene-confirm-description');
    dialog.innerHTML = `<form method="dialog"><div class="eyebrow">播出确认</div><h2 id="radar-scene-confirm-title">是否已经切换直播页面？</h2><p id="radar-scene-confirm-description">分路和对局时长检查已通过。请先在 OBS 中切换好直播页面，再确认播出五路雷达图；导播台不会自动切换 OBS 场景。</p><div class="radar-confirm-actions"><button value="cancel" autofocus>暂不切换</button><button value="confirm" class="primary">已切换，播出雷达图</button></div></form>`;
    document.body.append(dialog);
  }
  dialog.returnValue = 'cancel';
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true });
    dialog.showModal();
  });
}
async function send(url, body) {
  const radar = url === '/api/scene' && body.phase === 'matchups';
  if (radar && radarSwitchPending) return;
  if (radar) radarSwitchPending = true;
  try {
    if (radar) {
      const form = document.querySelector(`#${activeView} [name="durationMin"]`)?.closest('form');
      if (form) {
        const minutes = Number(form.querySelector('[name="durationMin"]').value) || 0;
        const seconds = Number(form.querySelector('[name="durationSecond"]').value) || 0;
        if (minutes * 60 + seconds <= 0) throw new Error('请填写并保存对局时长，不能为0分0秒');
      }
      const validation = await api('/api/scene/validate', { phase: 'matchups' });
      if (!validation.outputLinked && !await confirmRadarScene()) return;
      if (validation.outputLinked) body = { ...body, expectOutputLinked: true };
    }
    if (url === '/api/scene' && typeof outputLinked === 'function' && outputLinked()) body = { ...body, expectOutputLinked: true };
    const result = await api(url, body); if (result.state) state = result.state; render(); return result;
  } catch (error) { toast(error.message, true); }
  finally { if (radar) radarSwitchPending = false; }
}
function sideName(side){ return side === 'blue' ? state.teams.blue.name : state.teams.red.name; }
function actionButton(label, url, body, className=''){ return `<button type="button" class="${className}" data-api="${url}" data-body='${esc(JSON.stringify(body))}'>${esc(label)}</button>`; }
function productionView() {
  const scenes = [
    ['standby', '等待'],
    ['intro', '队伍介绍'],
    ['draft', 'BP'],
    ['match-start', '游戏即将开始'],
    ['postgame', '赛果'],
    ['matchups', '雷达图'],
    ['mvp', 'MVP'],
    ['intermission', '局间'],
    ['showdown', '巅峰对决'],
    ['format', '赛制介绍'],
    ['pause', '暂停'],
    ['safe', '安全页'],
    ['game', '进入游戏'],
    ['closing', '本场谢幕']
  ];
  const buttons = scenes.map(([phase, label]) =>
    `<button class="${state.phase === phase ? 'active' : ''}" data-scene="${phase}" ${phase === 'game' ? 'disabled' : ''}>${label}</button>`
  ).join('');
  return `<div class="grid"><article class="card span-12"><div class="card-title"><h2>当前播出场景</h2><small>手动模式：只改变图文层，需自行切换直播软件</small></div><div class="scene">${buttons}</div></article></div>`;
}
function draftView() {
  const d=state.draft, step=getDraftStep(), complete=d.picks.blue.length>=5&&d.picks.red.length>=5&&(!d.sequence||!step), last=d.history?.at(-1);
  const side=id=>{
    const allowed=kind=>!d.sequence || (step?.side===id&&step?.kind===kind);
    return `<div class="draft-side ${id==='red'?'red':''}"><div class="card-title"><h2>${esc(sideName(id))}</h2><small>${complete?'BP 已完成':d.activeTeam===id?'当前操作方':''}</small></div>
      <p class="quality">禁用</p><div class="slots ${id==='red'?'reverse':''}">${[...d.bans[id],...Array(Math.max(0,d.banCount-d.bans[id].length)).fill('')].map(x=>`<span class="slot ${x?'':'empty'}">${x?esc(x):'空位'}</span>`).join('')}</div>
      <p class="quality" style="margin-top:12px">选用</p><div class="slots ${id==='red'?'reverse':''}">${[...d.picks[id],...Array(Math.max(0,5-d.picks[id].length)).fill('')].map((x,i)=>{const preview=!x&&d.previews?.[id]?.slot===i?d.previews[id]:null;return `<span class="slot ${preview?'preview':x?'':'empty'}">${preview?`${esc(preview.hero)} · 预选`:x?esc(x):'空位'}</span>`;}).join('')}</div>
      <form class="draft-form" data-side="${id}" style="margin-top:13px"><div class="input-row"><label style="grid-column:span 2">英雄名<input name="hero" placeholder="输入英雄名" required ${d.sequence&&step?.side!==id?'disabled':''}></label></div><div class="button-row"><button name="kind" value="ban" ${allowed('ban')?'':'disabled'}>加入禁用</button><button name="kind" value="preview" ${allowed('pick')?'':'disabled'}>预选英雄</button><button class="primary" name="kind" value="pick" ${allowed('pick')?'':'disabled'}>锁定选用</button></div></form></div>`;
  };
  return `<div class="grid">
    <article class="card span-12"><div class="card-title"><h2>当前局 BP</h2><small>${complete?'BP 已完成：播出页将显示 Shanghaitech University。':`当前操作：${esc(sideName(d.activeTeam))}${step?` · ${step.kind==='ban'?'禁用':'选用'}`:''} · 倒计时 <span id="draft-timer">${remainingDraftTime(d)}</span> 秒`}</small></div><div class="button-row">${actionButton('切到BP播出页','/api/scene',{phase:'draft'},'primary')}${actionButton(`撤回上一步${last?`：${last.hero}`:''}`,'/api/draft/undo',{},'warning')}${actionButton('交换红蓝方队伍','/api/teams/swap-sides',{},'swap')}${actionButton('清空本局BP','/api/draft/reset',{},'danger')}</div><p class="quality" style="margin-top:10px">${d.sequence?'同方连续选用共用一轮倒计时，完成整轮后再开始下一轮；撤回和重新进入 BP 按当前整轮时长重新计时。':'每次正式禁选或撤回后倒计时重置为30秒。'}预选不重置倒计时，全部步骤完成后停止。已禁用或选用的英雄不能再次操作。</p></article>
    <article class="card span-12">${scoreEditor()}${heroPicker()}</article>
    <article class="card span-12 draft-manual-controls">
      <div class="draft-columns">${side('blue')}${side('red')}</div>
    </article>
    ${draftSequenceView()}
  </div>`;
}
function percent(value){return `${Math.round((Number(value)||0)*100)}%`;}
function compact(value){return `${((Number(value)||0)/1000).toFixed(1)}k`;}
function postgameView(){
  const players=state.postgame.players||[]; const candidate=players.find(p=>p.id===state.mvp.candidateId); const winner=state.postgame.winner;
  const rows=players.map((p,index)=>`<div class="result-data-row ${p.team}"><span><b>${esc(p.name)}</b><small>${esc(p.hero)} · ${esc(p.role)}</small></span><span>${Number(p.rating||0).toFixed(1)}</span><span>${p.kills}/${p.deaths}/${p.assists}</span><span>${compact(p.gold)}</span><span>${compact(p.damage)}<small>${percent(p.damageShare)}</small></span><span>${compact(p.damageTaken)}<small>${percent(p.takenShare)}</small></span><span>${percent(p.participation)}</span></div>`).join('');
  return `<div class="grid"><article class="card span-12">${scoreEditor()}</article>${roleEditor()}<article class="card span-12"><div class="card-title"><h2>五路对位雷达图</h2>${actionButton('播出五路雷达图','/api/scene',{phase:'matchups'},'primary')}</div>${matchupCards(state)}</article><article class="card span-12 postgame-import"><div><div class="card-title"><h2>导入赛后 Excel</h2><small>合并战绩页与数据页</small></div><p class="quality">选择按赛后模板生成的 .xlsx，系统会一次载入双方人头、10名选手数据、胜方和MVP候选。导入后仍需人工确认。</p></div><label class="file-button">选择赛后 Excel<input id="postgame-excel-file" type="file" accept=".xlsx"></label><div id="postgame-import-result" class="import-result"></div></article><article class="card span-12"><div class="postgame-head"><div><small>本局赛果</small><b>${winner?esc(state.teams[winner].name):'等待导入'}</b></div><div class="postgame-kills"><span>${state.live.blueKills}</span><em>:</em><span>${state.live.redKills}</span></div><div><small>MVP状态</small><b>${state.mvp.confirmedId?'已确认':'待工作人员确认'}</b></div></div>${players.length?`<div class="result-data-table"><div class="result-data-row header"><span>选手 / 英雄</span><span>评分</span><span>K / D / A</span><span>经济</span><span>输出 / 占比</span><span>承伤 / 占比</span><span>参团</span></div>${rows}</div>`:'<p class="quality">尚未导入赛后数据。</p>'}</article><article class="card span-8"><div class="card-title"><h2>数据复核</h2><small>导入后可在此人工更正核心字段</small></div><form id="postgame-form"><div class="input-row" style="max-width:520px"><label>对局时长（秒）<input name="durationSec" type="number" min="0" value="${state.postgame.durationSec||state.live.timeSec}"></label><label>胜方<select name="winner"><option value="blue" ${winner==='blue'?'selected':''}>${esc(state.teams.blue.name)}</option><option value="red" ${winner==='red'?'selected':''}>${esc(state.teams.red.name)}</option></select></label></div><details style="margin-top:12px"><summary class="quality">展开10人核心数据</summary><div class="roster" style="margin-top:10px">${players.map((p,index)=>`<div class="player-row"><span>${esc(p.name)}<small class="quality"> ${esc(p.role)}</small></span><input name="hero-${index}" value="${esc(p.hero)}" aria-label="${esc(p.name)}英雄"><input name="kda-${index}" value="${p.kills}/${p.deaths}/${p.assists}" aria-label="${esc(p.name)} KDA"><input name="gold-${index}" type="number" value="${p.gold}" aria-label="${esc(p.name)}经济"><input class="hidden" name="damage-${index}" value="${p.damage}"><input class="hidden" name="taken-${index}" value="${p.damageTaken}"></div>`).join('')}</div><div class="roster" style="margin-top:10px">${players.map((p,index)=>`<div class="player-row"><span>${esc(p.name)}</span><span class="quality">伤害 / 承伤</span><input name="damage2-${index}" type="number" value="${p.damage}" aria-label="${esc(p.name)}输出伤害"><input name="taken2-${index}" type="number" value="${p.damageTaken}" aria-label="${esc(p.name)}承受伤害"></div>`).join('')}</div></details><div class="button-row"><button class="primary">保存更正并重算</button>${actionButton('切到赛果页','/api/scene',{phase:'postgame'},'primary')}</div></form></article><article class="card span-4"><div class="card-title"><h2>MVP推荐</h2><small>必须人工确认</small></div>${candidate?`<div class="mvp-candidate"><div class="avatar">${initials(candidate.name)}</div><div><b>${esc(candidate.name)}</b><p class="quality">${esc(candidate.hero)} · 推荐分 <span class="score">${state.mvp.score}</span> / 100${state.mvp.confirmedId===candidate.id?' · 已确认':''}</p></div></div><div class="button-row">${actionButton(`确认 MVP：${candidate.name}`,'/api/mvp/confirm',{playerId:candidate.id},'primary')}${state.mvp.confirmedId?actionButton('切到MVP页','/api/scene',{phase:'mvp'},'primary'):''}</div>`:'<p class="quality">导入或录入结算数据后生成候选。</p>'}${state.mvp.axes?.length?`<div class="axis-list">${state.mvp.axes.map(axis=>`<div><span>${esc(axis.label)}</span><b>${axis.normalized} : ${axis.rivalNormalized}</b></div>`).join('')}</div>`:''}</article></div>`;
}
function assetView(){ return `<div class="grid"><article class="card span-6"><div class="card-title"><h2>Excel资料导入</h2><small>读取 B1 赛事名称、B2 轮次及队伍名单</small></div><p class="quality">导入后会更新赛事名称、轮次，并将前两支识别到的队伍设为当前蓝红方；B1 或 B2 为空时保留现有值。不会修改原Excel文件。</p><input id="excel-file" type="file" accept=".xlsx" style="margin-top:12px"><div id="import-result" class="import-result"></div></article><article class="card span-6"><div class="card-title"><h2>赛事与队名</h2><small>中性模板</small></div><form id="meta-form" class="input-row"><label>赛事名称<input name="eventName" value="${esc(state.meta.eventName)}"></label><label>轮次<input name="roundName" value="${esc(state.meta.roundName)}"></label><label>蓝方队名<input name="blueName" value="${esc(state.teams.blue.name)}"></label><label>红方队名<input name="redName" value="${esc(state.teams.red.name)}"></label><button class="primary">保存资料</button></form></article><article class="card span-12"><div class="card-title"><h2>播出恢复</h2></div><div class="button-row">${actionButton('安全页（信号异常）','/api/scene',{phase:'safe'},'danger')}${actionButton('恢复等待页','/api/scene',{phase:'standby'})}${actionButton('恢复演示数据','/api/reset',{},'danger')}</div></article></div>`; }
function updateBroadcastReminder(){
  let reminder=$('#broadcast-reminder');
  if(!reminder){
    reminder=document.createElement('div');
    reminder.id='broadcast-reminder';
    reminder.className='broadcast-reminder';
    reminder.setAttribute('role','status');
    reminder.setAttribute('aria-live','polite');
    document.body.append(reminder);
  }
  const linked=typeof outputLinked==='function'&&outputLinked();
  const text=state.phase==='match-start'&&!linked?'切换直播页面':state.phase==='postgame'?'填写对局时长':'';
  const visible=!!text;
  reminder.hidden=!visible;
  if(reminder.textContent!==text)reminder.textContent=text;
}
function render(){ if(!state)return; updateBroadcastReminder(); $('#production').innerHTML=productionView(); $('#draft').innerHTML=draftView(); $('#showdown').innerHTML=showdownView(); $('#postgame').innerHTML=postgameView(); $('#format').innerHTML=tournamentFormatControl(); $('#assets').innerHTML=assetView(); $('#closing').innerHTML=closingControlView(); document.querySelectorAll('.view').forEach(view=>view.classList.toggle('hidden',view.id!==activeView)); document.querySelectorAll('.tabs button').forEach(button=>button.classList.toggle('active',button.dataset.view===activeView)); bind(); }
function fileAsDataUrl(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('文件读取失败'));reader.readAsDataURL(file);});}
function bind(){
  if(typeof mountOutputControls==='function')mountOutputControls();
  bindTournamentFormat();
  bindFeatures();
  bindDraftSequence();
  mountBpStatsControls();
  bindShowdown();
  document.querySelectorAll('[data-api]').forEach(button=>button.addEventListener('click',()=>send(button.dataset.api,JSON.parse(button.dataset.body))));
  document.querySelectorAll('[data-scene]').forEach(button=>button.addEventListener('click',()=>send('/api/scene',{phase:button.dataset.scene})));
  document.querySelectorAll('.draft-form').forEach(form=>form.addEventListener('submit',event=>{event.preventDefault();const f=new FormData(form);if(state.draft.sequence&&getDraftStep()?.side!==form.dataset.side)return;const kind=event.submitter?.value||'preview';send(kind==='preview'?'/api/draft/preview':'/api/draft',draftActionPayload(f.get('hero'),form.dataset.side,kind==='preview'?'pick':kind));}));
  document.querySelectorAll('#postgame-form,#production-postgame-form').forEach(form=>form.addEventListener('submit',event=>{event.preventDefault();const f=new FormData(event.currentTarget); const players=state.postgame.players.map((p,i)=>{const [kills=0,deaths=0,assists=0]=String(f.get(`kda-${i}`)).split('/').map(Number); return {...p,hero:f.get(`hero-${i}`),kills,deaths,assists,gold:f.get(`gold-${i}`),damage:f.get(`damage2-${i}`)??f.get(`damage-${i}`),damageTaken:f.get(`taken2-${i}`)??f.get(`taken-${i}`)};});send('/api/postgame',{durationSec:f.get('durationSec'),winner:f.get('winner'),players});}));
  $('#meta-form')?.addEventListener('submit',event=>{event.preventDefault();const f=new FormData(event.currentTarget);send('/api/meta',{eventName:f.get('eventName'),roundName:f.get('roundName')});send('/api/teams',{blue:{name:f.get('blueName'),shortName:f.get('blueName')},red:{name:f.get('redName'),shortName:f.get('redName')}});});
  $('#excel-file')?.addEventListener('change',async event=>{const file=event.target.files[0];if(!file)return;const result=await send('/api/import/excel',{dataBase64:await fileAsDataUrl(file)});if(result){$('#import-result').textContent=`已导入：${result.imported.map(t=>t.name).join('、')}；赛事：${state.meta.eventName}；轮次：${state.meta.roundName}`;toast('赛前资料导入完成');}});
  $('#postgame-excel-file')?.addEventListener('change',async event=>{const file=event.target.files[0];if(!file)return;const result=await send('/api/import/postgame-excel',{dataBase64:await fileAsDataUrl(file)});if(result){activeView='postgame';render();const winner=result.state.postgame.winner;const winnerName=result.state.teams[winner].name;const node=$('#postgame-import-result');if(node)node.textContent=`已载入 ${result.imported.players.length} 名选手 · ${winnerName} 获胜 · 系列赛 ${result.state.teams.blue.score}:${result.state.teams.red.score} · 本局人头 ${result.imported.blueKills}:${result.imported.redKills}`;toast(`赛后数据导入完成，${winnerName} 获胜，请复核后确认MVP`);}});
}
document.querySelectorAll('.tabs button').forEach(button=>button.addEventListener('click',()=>{activeView=button.dataset.view;render();}));
connectBroadcast((next)=>{state=next;render();}, 'control', message=>receiveShowdownMusic(message));
setInterval(()=>{if(!state)return;const timer=$('#draft-timer');if(timer)timer.textContent=remainingDraftTime(state.draft);},250);
