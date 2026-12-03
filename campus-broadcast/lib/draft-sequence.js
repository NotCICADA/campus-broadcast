const { randomUUID } = require('node:crypto');
const { DRAFT_SECONDS, MAX_DRAFT_SECONDS } = require('./draft-timer');
const SIDES = ['blue', 'red'];
// Profession variants share a team pick limit, but each has its own Ban/Pick identity.
const heroKey = name => String(name || '').normalize('NFKC').trim();
const isYuanHero = name => heroKey(name).startsWith('元流之子');

function validateSteps(steps) {
  if (!Array.isArray(steps) || steps.length < 12 || steps.length > 20) throw new Error('完整 BP 顺序应包含双方各 5 次 Pick、各 1–5 次 Ban（共 12–20 步）');
  const counts = { blue: { ban: 0, pick: 0 }, red: { ban: 0, pick: 0 } };
  steps.forEach((step, index) => {
    if (!SIDES.includes(step.side) || !['ban', 'pick'].includes(step.kind)) throw new Error(`第 ${index + 1} 步的阵营或操作无效`);
    if (step.durationSec !== undefined && (!Number.isInteger(step.durationSec) || step.durationSec < 1 || step.durationSec > MAX_DRAFT_SECONDS)) throw new Error(`第 ${index + 1} 步的倒计时长必须为 1–${MAX_DRAFT_SECONDS} 秒的整数`);
    const expected = ++counts[step.side][step.kind];
    if (!Number.isInteger(step.slot) || step.slot !== expected || step.slot > 5) throw new Error(`第 ${index + 1} 步编号错误：应为 ${step.side === 'blue' ? 'B' : 'R'}${expected} ${step.kind === 'ban' ? 'Ban' : 'Pick'}；Ban 和 Pick 分别从 1 连续编号`);
  });
  if (SIDES.some(side => counts[side].pick !== 5)) throw new Error('完整顺序必须包含蓝红双方各 5 次 Pick');
  if (counts.blue.ban < 1 || counts.blue.ban !== counts.red.ban) throw new Error('蓝红双方的 Ban 数量必须相同，且每方为 1–5 个');
  return counts.blue.ban;
}

function parseSequenceCells(cells) {
  const headers = [...cells].filter(([, value]) => ['操作', 'BP操作', 'BP顺序', 'ACTION'].includes(String(value).trim().toUpperCase()));
  if (headers.length > 1) throw new Error('第一张工作表只能有一个“操作”表头');
  const header = headers[0]?.[0], column = header?.match(/^[A-Z]+/)[0] || 'A', start = header ? Number(header.match(/\d+$/)[0]) + 1 : 1;
  const durationTitles = new Set(['倒计时长(秒)', '倒计时(秒)', '时长(秒)', '倒计时长', '倒计时', '时长', 'DURATION_SEC', 'DURATION', 'SECONDS']);
  const durationHeaders = [...cells].filter(([ref, value]) => Number(ref.match(/\d+$/)[0]) === (header ? start - 1 : 1) && durationTitles.has(String(value).normalize('NFKC').replace(/\s/g, '').toUpperCase()));
  if (durationHeaders.length > 1) throw new Error('第一张工作表只能有一个倒计时长列');
  if (durationHeaders.length && !header) throw new Error('配置倒计时长时，请在同一行填写“操作”和“倒计时长(秒)”表头');
  const durationColumn = durationHeaders[0]?.[0].match(/^[A-Z]+/)[0];
  if (durationColumn) {
    for (const [ref, value] of cells) {
      const row = Number(ref.match(/\d+$/)[0]);
      if (ref.match(/^[A-Z]+/)[0] === durationColumn && row >= start && String(value ?? '').trim() && !String(cells.get(`${column}${row}`) ?? '').trim()) throw new Error(`${ref} 已填写倒计时长，但同一行缺少 BP 操作`);
    }
  }
  const rows = [...cells].filter(([ref, value]) => ref.match(/^[A-Z]+/)[0] === column && Number(ref.match(/\d+$/)[0]) >= start && String(value).trim()).sort(([a], [b]) => Number(a.match(/\d+$/)[0]) - Number(b.match(/\d+$/)[0]));
  const steps = [];
  for (const [ref, value] of rows) {
    const durationRef = durationColumn ? `${durationColumn}${ref.match(/\d+$/)[0]}` : null;
    const rawSeconds = durationRef ? String(cells.get(durationRef) ?? '').normalize('NFKC').trim() : '';
    const secondsMatch = /^(\d+)(?:\s*(?:s|秒))?$/i.exec(rawSeconds);
    const durationSec = rawSeconds === '' ? DRAFT_SECONDS : secondsMatch ? Number(secondsMatch[1]) : NaN;
    if (!Number.isInteger(durationSec) || durationSec < 1 || durationSec > MAX_DRAFT_SECONDS) throw new Error(`${durationRef} 倒计时长无效：请填写 1–${MAX_DRAFT_SECONDS} 秒的整数，留空默认 ${DRAFT_SECONDS} 秒`);
    const tokens = String(value).normalize('NFKC').trim().split(/\s*(?:→|->|\r?\n)\s*/);
    for (const token of tokens) {
      const match = /^(B|R|蓝方|红方)\s*([1-5])\s*(Ban|Pick|禁用|选用)$/i.exec(token.trim());
      if (!match) throw new Error(`${ref} 格式错误：请填写 B1 Ban、R1 Pick 等操作，不要填写省略号`);
      steps.push({ side: /^(B|蓝方)$/i.test(match[1]) ? 'blue' : 'red', kind: /^(Ban|禁用)$/i.test(match[3]) ? 'ban' : 'pick', slot: Number(match[2]), durationSec });
    }
  }
  return { steps, banCount: validateSteps(steps) };
}

function currentStep(draft) { return draft.sequence?.steps[draft.history.length] || null; }
function syncSequence(draft) { const step = currentStep(draft); if (step) draft.activeTeam = step.side; }
function hasDraftActions(draft) { return draft.history.length > 0 || SIDES.some(side => draft.bans[side].length || draft.picks[side].length); }
function installSequence(draft, imported, name) {
  if (hasDraftActions(draft)) throw new Error('本局已有禁选，请先清空本局 BP，再导入顺序');
  const banCount = validateSteps(imported.steps);
  draft.sequence = { id: randomUUID(), name: String(name || 'BP顺序.xlsx').slice(0, 120), steps: imported.steps.map(step => ({ ...step, durationSec: step.durationSec ?? DRAFT_SECONDS })) };
  draft.banCount = banCount;
  syncSequence(draft);
}
function normalizeSequence(draft) {
  if (!draft.sequence) { draft.sequence = null; return; }
  try { draft.banCount = validateSteps(draft.sequence.steps); }
  catch { draft.sequence = null; return; }
  draft.sequence.steps = draft.sequence.steps.map(step => ({ ...step, durationSec: step.durationSec ?? DRAFT_SECONDS }));
  draft.sequence.id ||= randomUUID();
  syncSequence(draft);
}

// Validation completes before any state is changed, including history and the clock.
function validateDraftAction(draft, body, catalog) {
  let { side, kind } = body;
  if (draft.sequence) {
    const step = currentStep(draft);
    if (!step) throw new Error('本局 BP 顺序已完成，可撤回或清空本局 BP');
    if (body.sequenceId !== draft.sequence.id || body.stepIndex !== draft.history.length) throw new Error('BP 步骤已更新，请按当前步骤重新操作');
    if ((side !== undefined && side !== step.side) || (kind !== undefined && kind !== step.kind)) throw new Error(`当前步骤必须由${step.side === 'blue' ? '蓝方' : '红方'}${step.kind === 'ban' ? '禁用' : '选用'}英雄`);
    ({ side, kind } = step);
  }
  if (!SIDES.includes(side) || !['ban', 'pick'].includes(kind)) throw new Error('BP 操作无效');
  const input = String(body.hero || '').normalize('NFKC').trim();
  const found = catalog.find(h => h.name.normalize('NFKC') === input) || (input === '元流之子' ? catalog.find(h => h.name === '元流之子(辅助)') : null);
  if (!found) throw new Error('未找到该英雄，请从头像列表选择或输入素材库中的完整英雄名');
  const hero = found.name, key = heroKey(hero);
  if (SIDES.some(s => draft.bans[s].some(h => heroKey(h) === key))) throw new Error(`${hero} 已被禁用，本局不能再次禁用或选用`);
  if (SIDES.some(s => draft.picks[s].some(h => heroKey(h) === key))) throw new Error(`${hero} 已被选用，本局不能重复选用或禁用`);
  if (kind === 'pick' && isYuanHero(hero) && draft.picks[side].some(isYuanHero)) throw new Error('该队已选用元流之子，本局同队只能选择一个职业');
  const list = kind === 'ban' ? draft.bans[side] : draft.picks[side];
  if (list.length >= (kind === 'ban' ? draft.banCount : 5)) throw new Error('该队该类 BP 栏位已满');
  return { side, kind, hero };
}

module.exports = { parseSequenceCells, validateSteps, currentStep, syncSequence, hasDraftActions, installSequence, normalizeSequence, validateDraftAction, heroKey };
