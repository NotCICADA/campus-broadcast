let closingDraft=null;
function closingControlView(){
  const c=closingDraft||state.closing;
  if(!c)return '<p>请重启导播服务以启用本场谢幕。</p>';
  const credit=state.closing?.developerCredit;
  const fixedCredit=credit?`<p class="closing-note">固定署名：<strong>${esc(credit.title)} · ${esc(credit.names[0])}</strong>，每场自动在滚动名单末尾播出。</p>`:'';
  return `<div class="grid"><article class="card span-12 closing-editor"><h2>本场谢幕</h2><p class="closing-note">滚动致谢 → 赛制回顾（可选）→ 当前对阵比分。名单按顺序展示，空分组自动跳过；每行填写一个人或组织。名单较长时会自动延长滚动时间。</p>${fixedCredit}<form id="closing-form">${c.groups.map((g,i)=>`<section class="closing-group" data-index="${i}"><label>分组名称 <input data-field="title" maxlength="40" value="${esc(g.title)}"></label><textarea data-field="names" aria-label="${esc(g.title)}名单" placeholder="每行一位姓名或组织">${esc(g.names.join('\n'))}</textarea><div class="button-row"><button type="button" data-closing="up" data-index="${i}" ${i===0?'disabled':''}>上移</button><button type="button" data-closing="down" data-index="${i}" ${i===c.groups.length-1?'disabled':''}>下移</button><button type="button" data-closing="remove" data-index="${i}">删除分组</button></div></section>`).join('')}<button type="button" data-closing="add">添加分组</button><div class="closing-settings"><label>滚动时长（秒） <input name="seconds" type="number" min="20" max="300" value="${c.seconds}"></label><label><input name="showFormat" type="checkbox" ${c.showFormat?'checked':''}> 致谢后回顾赛制</label><label>赛制停留（秒） <input name="formatSeconds" type="number" min="4" max="60" value="${c.formatSeconds}"></label></div><p class="closing-note">赛制使用“赛制介绍”当前选中的视图。播出时记录当前轮次、对阵、比分及赛制，后续准备下一场不会改动本次谢幕。</p><p>当前对阵：${esc(state.teams.blue.name)} ${state.teams.blue.score} : ${state.teams.red.score} ${esc(state.teams.red.name)}</p><div class="button-row"><button class="primary">保存名单与设置</button><button type="button" class="primary" data-closing="play">保存并从头播出</button><button type="button" data-api="/api/closing/finish" data-body="{}" ${state.phase==='closing'?'':'disabled'}>直接展示本场比分</button></div></form></article></div>`;
}
function captureClosing(){
  const f=document.querySelector('#closing-form');if(!f)return;
  closingDraft={groups:[...f.querySelectorAll('.closing-group')].map(row=>({title:row.querySelector('[data-field=title]').value,names:row.querySelector('textarea').value.split('\n')})),seconds:Number(f.elements.seconds.value),showFormat:f.elements.showFormat.checked,formatSeconds:Number(f.elements.formatSeconds.value)};
}
document.addEventListener('input',e=>{if(e.target.closest('#closing-form'))captureClosing();});
document.addEventListener('submit',async e=>{if(e.target.id!=='closing-form')return;e.preventDefault();captureClosing();const r=await send('/api/closing',closingDraft);if(r){closingDraft=null;render();toast('本场谢幕设置已保存');}});
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-closing]');if(!b)return;captureClosing();const action=b.dataset.closing,i=Number(b.dataset.index);
  if(action==='play'){const r=await send('/api/closing',closingDraft);if(r){closingDraft=null;await send('/api/scene',{phase:'closing'});}return;}
  if(action==='add'){if(closingDraft.groups.length>=20){toast('最多添加20个分组',true);return;}closingDraft.groups.push({title:'特别鸣谢',names:[]});}
  if(action==='remove')closingDraft.groups.splice(i,1);
  if(action==='up'&&i>0)[closingDraft.groups[i-1],closingDraft.groups[i]]=[closingDraft.groups[i],closingDraft.groups[i-1]];
  if(action==='down'&&i<closingDraft.groups.length-1)[closingDraft.groups[i+1],closingDraft.groups[i]]=[closingDraft.groups[i],closingDraft.groups[i+1]];
  render();
});
