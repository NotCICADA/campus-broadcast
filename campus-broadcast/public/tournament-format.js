// Shared by the console preview and the OBS browser source.
const tournamentFormatViews = [
  { id: 'overview', label: '完整流程' },
  { id: 'round1', label: '第一轮' },
  { id: 'round2', label: '第二轮' },
  { id: 'playoffs', label: '四强双败' },
  { id: 'final', label: '总决赛' }
];
function tournamentFormatView(state) {
  return tournamentFormatViews.some(item => item.id === state.tournamentFormat?.view) ? state.tournamentFormat.view : 'overview';
}
function formatTrophyContents() {
  // The same transparent asset is used in cards and native SVG bracket groups.
  return '<image href="/assets/tournament-trophy.png" width="120" height="140" preserveAspectRatio="xMidYMid meet"/>';
}
function formatTrophy() {
  return `<svg class="format-trophy" viewBox="0 0 120 140" aria-hidden="true">${formatTrophyContents()}</svg>`;
}
function formatShield() {
  return '<svg viewBox="0 0 30 34" fill="none" aria-hidden="true"><path d="M15 2L27 7V18C27 25 22 29 15 32C8 29 3 25 3 18V7Z" fill="currentColor" fill-opacity=".13" stroke="currentColor" stroke-width="2"/><path d="M15 9L21 12V18L15 23L9 18V12Z" fill="currentColor"/></svg>';
}
function formatDiagramDefs(id) {
  return `<defs><linearGradient id="${id}-white" x2="1" y2="1"><stop stop-color="#fffdf5"/><stop offset="1" stop-color="#d9d6d2"/></linearGradient><linearGradient id="${id}-gold" x2="1" y2="1"><stop stop-color="#fbeab1"/><stop offset=".5" stop-color="#ddb464"/><stop offset="1" stop-color="#ffe6a1"/></linearGradient><marker id="${id}-arrow" markerWidth="6" markerHeight="6" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="#ead5a4"/></marker></defs>`;
}
// Each arrow gets its own path, ending horizontally just before the target seat.
function formatDiagramArrow(d, id) {
  return `<path class="format-diagram-arrow" d="${d}" marker-end="url(#${id}-arrow)"/>`;
}
function formatDiagramSlot(x, y, label, id, gold = false, width = 190, height = 28) {
  return `<g class="format-team-slot" transform="translate(${x} ${y})"><rect width="${width}" height="${height}" fill="url(#${id}-${gold ? 'gold' : 'white'})"/><path d="M1 0V${height}" stroke="${gold ? '#be8f35' : '#76a59a'}" stroke-width="4"/><path d="M5 0V${height}" stroke="#fffa"/><path d="M18 5L27 9V17L18 24L9 17V9Z" fill="${gold ? '#916a29' : '#6b8c91'}" fill-opacity=".16" stroke="${gold ? '#9b7639' : '#5d808b'}"/><path d="M18 10L22 12V16L18 19L14 16V12Z" fill="${gold ? '#9b7639' : '#5d808b'}"/><text ${label.length*14>width-44?`textLength="${width-44}" lengthAdjust="spacingAndGlyphs"`:''} x="36" y="${height / 2 + 5}" fill="#30271b" font-size="14" font-weight="500">${esc(label)}</text><path d="M${width - 10} 0L${width - 70} ${height}H${width - 105}L${width - 45} 0Z" fill="#ffffff19"/></g>`;
}
function formatGroupSummary(count, entries) {
  return `<div class="format-group-pictogram">${Array.from({length:count}, (_,i)=>`<div class="format-mini-group"><small>${esc(entries[i].name)}</small>${entries[i].teams.map(team=>`<span class="format-mini-slot">${formatShield()}<em>${esc(team||'待定')}</em></span>`).join('')}<span class="format-mini-arrow">↓</span>${entries[i].qualified.map(team=>`<span class="format-mini-slot qualified">${formatShield()}<em>${esc(team||'待晋级')}</em></span>`).join('')}</div>`).join('')}</div><p class="format-summary-caption">组内单循环</p>`;
}
function formatMiniBracket() {
  return `<svg class="format-mini-bracket" viewBox="0 0 260 190" fill="none" aria-hidden="true"><g stroke="#d8c199" stroke-width="1.5"><path d="M55 28H76V43H98M55 58H76V43M55 90H76V105H98M55 120H76V105M139 43H165V74H198M139 105H165V74M55 157H98M139 157H220V85"/></g><g fill="#e6e5dc" stroke="#88a198"><rect x="9" y="20" width="46" height="16"/><rect x="9" y="50" width="46" height="16"/><rect x="9" y="82" width="46" height="16"/><rect x="9" y="112" width="46" height="16"/></g><g fill="#e9c77d" stroke="#f3dda4"><rect x="98" y="35" width="41" height="16"/><rect x="98" y="97" width="41" height="16"/><rect x="9" y="149" width="46" height="16"/><rect x="98" y="149" width="41" height="16"/><path d="M220 59L235 65V80L220 93L205 80V65Z"/></g></svg><p class="format-summary-caption">胜者组 / 败者组</p>`;
}
function formatGroupDetails(count, qualified, next, entries) {
  const id = `format-group-${count}`;
  return `<svg class="format-group-diagram" viewBox="0 0 1120 340" role="img" aria-label="${count}组，每组三队单循环，每组前两名晋级，${next}">${formatDiagramDefs(id)}${Array.from({length:count},(_,i)=>{
    const cy = (i + .5) * 340 / count;
    return `<g><text class="format-diagram-heading" ${entries[i].name.length>5?'textLength="85" lengthAdjust="spacingAndGlyphs"':''} x="12" y="${cy + 5}">${esc(entries[i].name)}</text>${[-33,0,33].map((offset,slot)=>formatDiagramSlot(110,cy+offset-13,entries[i].teams[slot]||'待定队伍',id,false,208,26)).join('')}<g class="format-diagram-lines"><path d="M318 ${cy-33}H352V${cy+33}H318M483 ${cy}H536M810 ${cy-21}H859V${cy+21}H810"/>${formatDiagramArrow(`M352 ${cy}H407`,id)}${formatDiagramArrow(`M536 ${cy}V${cy-21}H604`,id)}${formatDiagramArrow(`M536 ${cy}V${cy+21}H604`,id)}${formatDiagramArrow(`M859 ${cy}H916`,id)}</g><circle cx="448" cy="${cy}" r="32" fill="#26190e" stroke="#dfc17e" stroke-width="1.5"/><path d="M427 ${cy-25}A32 32 0 0 1 478 ${cy-10}" fill="none" stroke="#f4d99a" marker-end="url(#${id}-arrow)"/><text class="format-cycle-label" x="448" y="${cy+5}" text-anchor="middle">单循环</text>${formatDiagramSlot(610,cy-35,entries[i].qualified[0]||'小组第一 · 待定',id,true,200)}${formatDiagramSlot(610,cy+7,entries[i].qualified[1]||'小组第二 · 待定',id,true,200)}<rect x="922" y="${cy-23}" width="184" height="46" fill="url(#${id}-gold)" stroke="#fff0bd"/><text class="format-promoted-label" x="1014" y="${cy+6}" text-anchor="middle">${next}</text></g>`;
  }).join('')}</svg><p class="format-detail-note">同组队伍两两交手 · 每组前两名晋级 · ${qualified===6?'共六队进入第二轮':'共四队晋级双败阶段'}</p>`;
}
function formatBracket(f) {
  const b=FormatModel.bracket(f), teams=f.playoffs.teams;
  const id='format-double';
  return `<div class="format-bracket-wrap"><svg class="format-bracket" viewBox="0 0 1280 370" role="img" aria-label="四强双败：胜者组首轮的四队分两场交手，胜者进入胜者组决赛，负者落入败者组首轮；胜者组决赛负者与败者组首轮胜者交手，两组冠军进入总决赛。">${formatDiagramDefs(id)}<g class="format-diagram-lines"><path d="M205 49H240V83H205M205 149H240V183H205M520 83H568V117H520M205 264H240V298H205M520 254H568V302H520M1000 148H1016V228H1000"/>${formatDiagramArrow("M240 66H276V83H324",id)}${formatDiagramArrow("M240 166H286V117H324",id)}${formatDiagramArrow("M568 100H670V148H794",id)}${formatDiagramArrow("M240 281H276V302H324",id)}${formatDiagramArrow("M568 278H670V228H794",id)}${formatDiagramArrow("M1016 188H1030",id)}</g><g class="format-diagram-drop">${formatDiagramArrow("M425 143V195H300V254H324",id)}</g><rect class="format-match-outline" x="317" y="55" width="216" height="88"/><text class="format-diagram-heading" x="15" y="22">胜者组首轮</text><text class="format-diagram-heading" x="330" y="40">胜者组决赛</text><text class="format-diagram-heading" x="15" y="235">败者组首轮</text><text class="format-diagram-heading" x="330" y="225">败者组决赛</text><text class="format-diagram-heading" x="800" y="112">总决赛</text>${formatDiagramSlot(15,35,teams[0]||'四强队伍',id)}${formatDiagramSlot(15,69,teams[1]||'四强队伍',id)}${formatDiagramSlot(15,135,teams[2]||'四强队伍',id)}${formatDiagramSlot(15,169,teams[3]||'四强队伍',id)}${formatDiagramSlot(330,69,b.semi1.winner||'首轮胜者',id,true)}${formatDiagramSlot(330,103,b.semi2.winner||'首轮胜者',id,true)}${formatDiagramSlot(15,250,b.semi1.loser||'首轮负者',id)}${formatDiagramSlot(15,284,b.semi2.loser||'首轮负者',id)}${formatDiagramSlot(330,240,b.upper.loser||'胜者组决赛负者',id,true)}${formatDiagramSlot(330,288,b.lower1.winner||'败者组首轮胜者',id,true)}${formatDiagramSlot(800,132,b.upper.winner||'胜者组冠军',id,true,200,32)}${formatDiagramSlot(800,212,b.lower2.winner||'败者组冠军',id,true,200,32)}<text class="format-drop-label" x="445" y="185">负者进入败者组</text><g transform="translate(1168 126.4) scale(.88)" class="format-diagram-trophy">${formatTrophyContents()}</g>${formatDiagramSlot(1036,172,b.final.winner||'冠军待定',id,true,110,32)}</svg><div class="format-bracket-legend"><span><i></i>胜者晋级</span><span class="lower"><i></i>负者进入败者组</span></div></div>`;
}
function formatFinalDetails(f) {
  const b=FormatModel.bracket(f);
  return `<div class="format-final-detail"><div class="format-final-path"><div class="format-final-team">${formatShield()}<strong>${esc(b.upper.winner||'胜者组冠军 · 待定')}</strong></div></div><div class="format-championship">${formatTrophy()}<strong>${esc(b.final.winner ? `冠军：${b.final.winner}` : '争夺本届冠军')}</strong></div><div class="format-final-path lower"><div class="format-final-team">${formatShield()}<strong>${esc(b.lower2.winner||'败者组冠军 · 待定')}</strong></div></div></div>`;
}
function tournamentFormatScreen(state) {
  const f=FormatModel.normalize(state.tournamentFormat);
  const view = tournamentFormatView(state);
  const stages = [
    { id: 'round1', title: '第一轮', en: 'GROUP STAGE I', lead: '九队分为三组，每组三队单循环', summary: formatGroupSummary(3,f.round1), note: '每组前两名晋级', destination: '晋级队伍进入第二轮', detail: formatGroupDetails(3, 6, '晋级第二轮',f.round1) },
    { id: 'round2', title: '第二轮', en: 'GROUP STAGE II', lead: '六队分为两组，每组三队单循环', summary: formatGroupSummary(2,f.round2), note: '每组前两名晋级', destination: '晋级队伍进入四强', detail: formatGroupDetails(2, 4, '晋级四强',f.round2) },
    { id: 'playoffs', title: '四强双败', en: 'DOUBLE ELIMINATION', lead: '四强展开双败淘汰，胜败两路通往总决赛', summary: formatMiniBracket(), note: '双败淘汰', destination: '胜败两路，会师决赛', detail: formatBracket(f) },
    { id: 'final', title: '总决赛', en: 'GRAND FINAL', lead: '胜者组冠军与败者组冠军会师总决赛', summary: `<div class="format-summary-trophy">${formatTrophy()}</div><p class="format-summary-caption">CHAMPIONSHIP</p>`, note: '线下观赛', destination: '见证冠军诞生', detail: formatFinalDetails(f) }
  ];
  return `<main class="format-screen" data-focus="${view}" aria-label="赛事赛制介绍"><div class="format-grid" aria-hidden="true"></div><header class="format-masthead"><div><span class="format-eyebrow">TOURNAMENT FORMAT</span><h1>赛制介绍</h1></div><div class="format-event"><strong>${esc(state.meta.eventName)}</strong><span class="format-view-label">${tournamentFormatViews.find(item => item.id === view).label}</span></div></header><div class="format-overview-links" aria-hidden="true"><i>→</i><i>→</i><i>→</i></div>${stages.map((stage, index) => {
    const focused = view === stage.id;
    return `<article class="format-stage ${focused ? 'is-focused' : view !== 'overview' ? 'is-muted' : ''}" data-format-stage="${stage.id}" style="--stage-index:${index};--stage-x:${4.5 + index * 23.3}%;--stage-accent:#f2d18c" aria-hidden="${view !== 'overview' && !focused}"><header class="format-stage-heading"><small>${stage.en}</small><h2>${stage.title}</h2><p class="format-stage-lead">${stage.lead}</p></header><div class="format-card-summary" aria-hidden="${focused}">${stage.summary}<strong class="format-summary-rule">${stage.note}</strong><div class="format-card-bottom">${stage.destination}</div></div><div class="format-stage-detail" aria-hidden="${!focused}">${stage.detail}</div></article>`;
  }).join('')}<footer class="format-footer"><nav class="format-progress" aria-label="赛制阶段">${tournamentFormatViews.map(item=>`<span data-format-progress="${item.id}" class="${item.id===view?'active':''}">${item.label}</span>`).join('')}</nav></footer></main>`;
}
// Keep the background and cards mounted: changing focus expands the existing card.
function patchTournamentFormat(root, state) {
  const screen = root.querySelector('.format-screen');
  if (!screen) return false;
  const dataKey = JSON.stringify(FormatModel.normalize(state.tournamentFormat));
  if (screen.dataset.contentKey !== dataKey) {
    const template = document.createElement('template');
    template.innerHTML = tournamentFormatScreen(state);
    screen.querySelectorAll('[data-format-stage]').forEach(card => {
      const fresh = template.content.querySelector(`[data-format-stage="${card.dataset.formatStage}"]`);
      for (const selector of ['.format-card-summary','.format-stage-detail']) {
        const target=card.querySelector(selector), content=fresh.querySelector(selector).innerHTML;
        if(target.innerHTML!==content)target.innerHTML=content;
      }
    });
    screen.dataset.contentKey = dataKey;
  }
  const view = tournamentFormatView(state);
  screen.dataset.focus = view;
  screen.querySelector('.format-event strong').textContent = state.meta.eventName;
  screen.querySelector('.format-view-label').textContent = tournamentFormatViews.find(item => item.id === view).label;
  screen.querySelectorAll('[data-format-stage]').forEach(card => {
    const focused = card.dataset.formatStage === view;
    card.classList.toggle('is-focused', focused);
    card.classList.toggle('is-muted', view !== 'overview' && !focused);
    card.setAttribute('aria-hidden', String(view !== 'overview' && !focused));
    card.querySelector('.format-card-summary').setAttribute('aria-hidden', String(focused));
    card.querySelector('.format-stage-detail').setAttribute('aria-hidden', String(!focused));
  });
  screen.querySelectorAll('[data-format-progress]').forEach(item => item.classList.toggle('active', item.dataset.formatProgress === view));
  return true;
}
function formatEditButton(label, body, selected=false, disabled=false) {
  return `<button type="button" class="format-choice ${selected?'active':''}" ${disabled?'disabled':''} aria-pressed="${selected}" data-format-action="${esc(JSON.stringify(body))}">${esc(label)}</button>`;
}
function formatTeamSelect(f,stage,group,slot,current,eligible) {
  const body={action:'assign',stage,group,slot};
  return `<select aria-label="${stage} 小组${group+1} 席位${slot+1}" data-format-assign="${esc(JSON.stringify(body))}"><option value="">待定 / 清空席位</option>${eligible.map(t=>`<option value="${esc(t)}" ${t===current?'selected':''}>${esc(t)}</option>`).join('')}</select>`;
}
function formatRosterImport() {
  const f=FormatModel.normalize(state.tournamentFormat);
  return `<article class="card span-12"><div class="card-title"><h2>赛制队伍名称 Excel 导入</h2><small>与当前红蓝方比赛名单独立</small></div><p class="quality">第一张表以“队伍名称”为表头，每行一队。导入会合并队名池、自动去重，不改变已有分组。接着在下方选择分组及晋级队伍。</p><div class="button-row"><label class="file-button">导入队名 Excel<input id="format-team-file" type="file" accept=".xlsx"></label><a class="file-button" href="/templates/format-teams.xlsx" download="赛制队伍名称示例.xlsx">下载示例 Excel</a></div><p class="quality">已导入 ${f.pool.length} 支：${f.pool.length?f.pool.map(esc).join('、'):'尚未导入'}</p></article>`;
}
function formatGroupEditor(f,stage) {
  const eligible=stage==='round1'?f.pool:FormatModel.qualifiers(f,'round1');
  return `<section class="format-editor-block"><h3>${stage==='round1'?'第一轮分组与晋级':'第二轮分组与晋级'}</h3><p class="quality">${stage==='round1'?'从队名池选择每组参赛队伍。':'只能选择第一轮已确认的晋级队伍。'}同一队伍选择到新席位时，会与原席位交换；点击已选晋级按钮可取消。</p><div class="format-editor-groups">${f[stage].map((g,group)=>`<section class="format-editor-group"><form class="format-group-name" data-stage="${stage}" data-group="${group}"><label>小组名称<input name="name" maxlength="18" required value="${esc(g.name)}"></label><button type="submit">保存组名</button></form>${g.teams.map((team,slot)=>`<div class="format-editor-seat">${formatTeamSelect(f,stage,group,slot,team,eligible)}<div class="format-qualify-buttons">${[0,1].map(rank=>formatEditButton(rank===0?'晋级第一':'晋级第二',{action:'qualify',stage,group,rank,team},!!team&&g.qualified[rank]===team,!team)).join('')}</div></div>`).join('')}<p class="quality">第一：${esc(g.qualified[0]||'待定')}　第二：${esc(g.qualified[1]||'待定')}</p></section>`).join('')}</div></section>`;
}
function formatMatchEditor(f,key) {
  const m=FormatModel.bracket(f)[key];
  return `<section class="format-editor-match"><h4>${FormatModel.matchNames[key]}</h4><div class="button-row">${m.teams.map(t=>formatEditButton(t||'等待上游赛果',{action:'winner',match:key,team:t},!!t&&m.winner===t,!m.ready)).join('')}${formatEditButton('清除胜者',{action:'winner',match:key,team:''},false,!m.winner)}</div><p class="quality">${m.winner?`已确认胜者：${esc(m.winner)}`:'点击队伍按钮确认本场胜者'}</p></section>`;
}
function formatEditor() {
  const f=FormatModel.normalize(state.tournamentFormat),view=f.view;
  let content='';
  if(view==='overview'||view==='round1')content+=formatGroupEditor(f,'round1');
  if(view==='overview'||view==='round2')content+=formatGroupEditor(f,'round2');
  if(view==='overview'||view==='playoffs')content+=`<section class="format-editor-block"><h3>四强分组与晋级</h3><p class="quality">从第二轮晋级队伍选择首轮对阵；每两个席位组成一场比赛。</p><div class="format-playoff-seats">${f.playoffs.teams.map((t,slot)=>`<label>${slot<2?'上半区':'下半区'} · 席位${slot%2+1}${formatTeamSelect(f,'playoffs',0,slot,t,FormatModel.qualifiers(f,'round2'))}</label>`).join('')}</div>${Object.keys(FormatModel.matchNames).filter(k=>k!=='final').map(k=>formatMatchEditor(f,k)).join('')}</section>`;
  if(view==='overview'||view==='playoffs'||view==='final')content+=`<section class="format-editor-block"><h3>总决赛与冠军</h3><p class="quality">双方来自胜者组冠军及败者组冠军；请在四强双败阶段调整上游结果。</p>${formatMatchEditor(f,'final')}</section>`;
  return `<article class="card span-12"><div class="card-title"><h2>当前页分组与晋级编辑</h2><small>修改实时保存</small></div><p class="quality">选队与晋级操作立即保存并同步图文层。修改上游分组或结果后，不再有效的下游选择会清除，请重新核对。</p>${content}</article>`;
}
function bindTournamentFormat() {
  document.querySelectorAll('[data-format-action]').forEach(button=>button.addEventListener('click',()=>send('/api/tournament-format/edit',JSON.parse(button.dataset.formatAction))));
  document.querySelectorAll('[data-format-assign]').forEach(select=>select.addEventListener('change',()=>send('/api/tournament-format/edit',{...JSON.parse(select.dataset.formatAssign),team:select.value})));
  document.querySelectorAll('.format-group-name').forEach(form=>form.addEventListener('submit',event=>{event.preventDefault();send('/api/tournament-format/edit',{action:'rename-group',stage:form.dataset.stage,group:Number(form.dataset.group),name:new FormData(form).get('name')});}));
  document.querySelector('#format-team-file')?.addEventListener('change',async event=>{
    const file=event.target.files[0];if(!file)return;
    try {const result=await send('/api/tournament-format/import',{dataBase64:await fileAsDataUrl(file)});if(result)toast(`队名导入完成：${result.imported.length} 支，请选择分组`);}catch(error){toast(error.message);}
  });
}
function tournamentFormatControl() {
  const view = tournamentFormatView(state), index = tournamentFormatViews.findIndex(item => item.id === view);
  return `<div class="grid"><article class="card span-12"><div class="card-title"><h2>赛制介绍</h2><small>${state.phase === 'format' ? '正在播出赛制介绍' : '当前未播出赛制介绍'}</small></div><p class="quality">先选择完整流程或需要重点讲解的阶段，再点击播出。正在播出时，点击下方阶段即可实时放大；点击“完整流程”返回总览。</p><div class="button-row">${actionButton('播出赛制介绍','/api/scene',{phase:'format'},'primary')}</div><div class="format-control-views">${tournamentFormatViews.map(item => `<button type="button" class="${item.id === view ? 'active' : ''}" aria-pressed="${item.id === view}" data-api="/api/tournament-format" data-body='${JSON.stringify({view:item.id})}'>${item.label}</button>`).join('')}</div><div class="format-control-step"><button type="button" data-api="/api/tournament-format" data-body='${JSON.stringify({view:tournamentFormatViews[Math.max(0,index-1)].id})}' ${index===0?'disabled':''}>← 上一部分</button><span>${index + 1} / ${tournamentFormatViews.length}</span><button type="button" data-api="/api/tournament-format" data-body='${JSON.stringify({view:tournamentFormatViews[Math.min(tournamentFormatViews.length-1,index+1)].id})}' ${index===tournamentFormatViews.length-1?'disabled':''}>下一部分 →</button></div></article>${formatRosterImport()}${formatEditor()}</div>`;
}
