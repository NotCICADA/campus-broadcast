function getDraftStep() { return state.draft.sequence?.steps[state.draft.history.length] || null; }
function draftActionPayload(hero, side, kind) {
  const step = getDraftStep(), sequence = state.draft.sequence;
  return sequence ? { hero, side: step?.side, kind: step?.kind, sequenceId: sequence.id, stepIndex: state.draft.history.length } : { hero, side, kind };
}
function draftPreviewControls(side) {
  const preview = state.draft.previews?.[side];
  if (!preview) return `<div class="draft-preview-status ${side}"><span>${esc(sideName(side))} · 暂无预选</span></div>`;
  const confirm = { ...draftActionPayload(preview.hero, side, 'pick'), previewId: preview.id };
  return `<div class="draft-preview-status ${side}"><span>${esc(sideName(side))} · 第 ${preview.slot + 1} 个选人框</span><strong>预选：${esc(preview.hero)}</strong><div class="button-row">${actionButton('确认锁定','/api/draft',confirm,'primary')}${actionButton('取消预选','/api/draft/preview/cancel',{side,previewId:preview.id})}</div></div>`;
}
function draftHeroReason(name, side = heroSide, kind = heroKind) {
  const key = value => String(value || '').normalize('NFKC').trim();
  const step = getDraftStep();
  if (step) ({ side, kind } = step);
  for (const team of ['blue', 'red']) {
    if (state.draft.bans[team].some(hero => key(hero) === key(name))) return '已禁用';
    if (state.draft.picks[team].some(hero => key(hero) === key(name))) return '已选用';
  }
  if (kind === 'pick' && key(name).startsWith('元流之子') && state.draft.picks[side].some(hero => key(hero).startsWith('元流之子'))) return '本队已选元流之子';
  return '';
}
function draftSequenceView() {
  const d = state.draft, sequence = d.sequence, step = getDraftStep(), index = d.history.length;
  const label = action => `${action.side === 'blue' ? 'B' : 'R'}${action.slot} ${action.kind === 'ban' ? 'Ban' : 'Pick'}`;
  const follows = i => sequence?.steps[i]?.kind === 'pick' && sequence.steps[i - 1]?.kind === 'pick' && sequence.steps[i].side === sequence.steps[i - 1].side;
  return `<article class="card span-12 draft-sequence-card"><div class="card-title"><h2>Excel 导入 BP 顺序</h2><small>${sequence ? '按顺序操作' : '手动 BP'}</small></div>
    <div class="sequence-import-row"><div><p class="quality">第一张工作表“操作”列逐行填写 B1 Ban、R1 Ban、B1 Pick 等；B / R 表示蓝 / 红方，Ban 与 Pick 分别从 1 编号。导入前需清空本局 BP。</p><p class="quality">“倒计时长(秒)”支持 1–600 秒整数，留空或旧表默认 30 秒。同方相邻 Pick 共用一轮时间，以整轮第一行的时长为准，后续连选行不另开计时。</p><p class="quality">完整顺序需双方各 5 次 Pick、各 1–5 次 Ban。可交错禁选，禁用框数量随表格调整。</p></div><div class="button-row"><a class="primary" href="/templates/bp-sequence-timed.xlsx" download="BP顺序模板_含倒计时.xlsx">下载含倒计时的模板</a><label class="file-button">导入 BP 顺序<input id="draft-sequence-file" type="file" accept=".xlsx"></label>${sequence ? actionButton('取消顺序 · 切回手动','/api/draft/sequence/clear',{},'warning') : ''}</div></div>
    ${sequence ? `<div class="sequence-current ${step?.side || 'done'}"><span>${step ? `第 ${index + 1} / ${sequence.steps.length} 步` : `已完成 ${sequence.steps.length} 步`}</span><strong>${step ? `${esc(sideName(step.side))} · ${label(step)} · ${step.kind === 'ban' ? '禁用' : '选用'}英雄` : '本局 BP 已完成'}</strong>${step ? `<b class="sequence-duration">本轮 ${d.timerDurationSec ?? step.durationSec ?? 30} 秒${follows(index)||follows(index+1)?' · 连选共用':''}</b>` : ''}<small>${esc(sequence.name)}</small></div><div class="sequence-steps" aria-label="BP 完整操作顺序">${sequence.steps.map((action, i) => `<div class="sequence-step ${action.side} ${i < index ? 'done' : i === index ? 'current' : ''}" ${i === index ? 'aria-current="step"' : ''}><small>${i + 1}</small><b>${label(action)}</b><em class="sequence-step-duration">${follows(i)?'共用本轮计时':`${action.durationSec ?? 30} 秒`}</em><span>${i < index ? esc(d.history[i].hero) : i === index ? '当前步骤' : '待操作'}</span></div>`).join('')}</div><p class="quality">同方连续选人期间，数字和进度条继续倒数，整轮结束后才重新计时。撤回或重新进入 BP 按当前整轮时长重置；清空本局保存历史选人，并沿用顺序从第一步开始。取消顺序恢复手动 30 秒。</p>` : '<p class="quality sequence-manual-note">未导入顺序时，自行选择红蓝方和禁选类型，每步 30 秒。两种模式均校验英雄合法性与本局唯一性。</p>'}
  </article>`;
}
function bindDraftSequence() {
  document.querySelector('#draft-sequence-file')?.addEventListener('change', async event => {
    const file = event.target.files[0]; if (!file) return;
    try {
      const result = await send('/api/draft/sequence/import', { fileName: file.name, dataBase64: await fileAsDataUrl(file) });
      if (result) toast(`已导入 ${result.state.draft.sequence.steps.length} 步 BP 顺序`);
    } catch (error) { toast(error.message, true); }
    finally { const input = document.querySelector('#draft-sequence-file'); if (input) input.value = ''; }
  });
}
