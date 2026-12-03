const { ROLES } = require('./roles');
const SIDES = ['blue', 'red'];
const SPELLS = ['闪现', '惩击', '终结', '狂暴', '疾跑', '治疗术', '干扰', '眩晕', '净化', '弱化'];
const ROLE_DURATION_MS = 6000;
const INTERLUDE_MS = 1900;
const CURTAIN_MS = 1900;
const heroKey = name => String(name).startsWith('元流之子') ? '元流之子' : String(name);
function createShowdown() {
  return { picks: { blue: {}, red: {} }, locked: { blue: false, red: false }, revealed: false, revealedAt: null, sequencePausedAt: null, timer: 180, deadline: null, revealCountdownSec: 20, publicStage: 'preview' };
}
function stageAt(s, now = Date.now()) {
  if (!s.revealed || !Number.isFinite(s.revealedAt)) return 'preview';
  const elapsed = Math.max(0, now - s.revealedAt);
  const countdownMs = s.revealCountdownSec * 1000;
  if (elapsed < countdownMs) return 'countdown';
  const sinceCountdown = elapsed - countdownMs;
  if (sinceCountdown < ROLE_DURATION_MS * ROLES.length) return `role-${Math.floor(sinceCountdown / ROLE_DURATION_MS)}`;
  if (sinceCountdown < ROLE_DURATION_MS * ROLES.length + INTERLUDE_MS) return 'interlude';
  if (sinceCountdown < ROLE_DURATION_MS * ROLES.length + INTERLUDE_MS + CURTAIN_MS) return 'curtain';
  return 'lineup';
}
function refreshStage(s, now = Date.now()) {
  const stage = stageAt(s, now);
  if (stage === s.publicStage) return false;
  s.publicStage = stage;
  return true;
}
function normalizeShowdown(value) {
  const result = createShowdown();
  if (!value) return result;
  for (const side of SIDES) {
    for (const role of ROLES) {
      const pick = value.picks?.[side]?.[role];
      if (pick?.hero) result.picks[side][role] = { hero: String(pick.hero), spell: String(pick.spell || '') };
    }
    result.locked[side] = !!value.locked?.[side] && completeSide(result, side);
  }
  result.revealed = !!value.revealed && SIDES.every(side => result.locked[side]);
  result.revealedAt = result.revealed ? value.revealedAt : null;
  result.sequencePausedAt = result.revealed && Number.isFinite(value.sequencePausedAt) ? value.sequencePausedAt : null;
  result.revealCountdownSec = Number.isInteger(value.revealCountdownSec) && value.revealCountdownSec >= 5 && value.revealCountdownSec <= 60 ? value.revealCountdownSec : 20;
  result.timer = Number.isFinite(value.timer) ? Math.max(0, Math.min(900, value.timer)) : 180;
  result.deadline = !result.revealed && Number.isFinite(value.deadline) ? value.deadline : null;
  result.publicStage = stageAt(result, result.sequencePausedAt || Date.now());
  return result;
}
function completeSide(s, side) {
  const picks = ROLES.map(role => s.picks[side][role]);
  return picks.every(p => p?.hero && SPELLS.includes(p.spell)) && new Set(picks.map(p => heroKey(p.hero))).size === 5;
}
function remaining(s, now = Date.now()) { return s.deadline ? Math.max(0, Math.ceil((s.deadline - now) / 1000)) : s.timer; }
function pause(s, now) { s.timer = remaining(s, now); s.deadline = null; }
function applyShowdown(s, body, catalog, now = Date.now()) {
  const { action, side, role } = body;
  if (['pick', 'lock', 'unlock'].includes(action) && !SIDES.includes(side)) throw new Error('请选择蓝方或红方');
  if (action === 'pick') {
    if (s.revealed || s.locked[side]) throw new Error('请先撤回揭晓或解锁该队阵容');
    if (!ROLES.includes(role)) throw new Error('分路无效');
    const hero = String(body.hero || '').trim(), spell = String(body.spell || '');
    if (!hero) { delete s.picks[side][role]; return; }
    if (!catalog.some(h => h.name === hero)) throw new Error('未找到该英雄的本地素材');
    if (spell && !SPELLS.includes(spell)) throw new Error('召唤师技能无效');
    if (ROLES.some(r => r !== role && heroKey(s.picks[side][r]?.hero) === heroKey(hero))) throw new Error('同队不能重复选用英雄（元流之子各职业视为同一英雄）');
    s.picks[side][role] = { hero, spell };
  } else if (action === 'lock') {
    if (s.revealed) throw new Error('阵容已揭晓');
    if (!completeSide(s, side)) throw new Error('请填满五路不同英雄及召唤师技能后锁定');
    s.locked[side] = true;
    if (SIDES.every(id => s.locked[id])) pause(s, now);
  } else if (action === 'unlock') {
    if (s.revealed) throw new Error('请先撤回揭晓再修改');
    s.locked[side] = false;
  } else if (action === 'reveal') {
    if (!SIDES.every(id => s.locked[id] && completeSide(s, id))) throw new Error('双方阵容均锁定后才能揭晓');
    if (!s.revealed) { s.revealed = true; s.revealedAt = now; s.sequencePausedAt = null; pause(s, now); refreshStage(s, now); }
  } else if (action === 'conceal') {
    s.revealed = false; s.revealedAt = null; s.sequencePausedAt = null; refreshStage(s, now);
  } else if (action === 'replay') {
    if (!SIDES.every(id => s.locked[id] && completeSide(s, id))) throw new Error('双方阵容均锁定后才能重播');
    s.revealed = true; s.revealedAt = now; s.sequencePausedAt = null; refreshStage(s, now);
  } else if (action === 'countdown') {
    if (s.revealed) throw new Error('播放中不可更改揭晓倒计时');
    const seconds = Number(body.seconds);
    if (!Number.isInteger(seconds) || seconds < 5 || seconds > 60) throw new Error('揭晓倒计时可设为5至60秒');
    s.revealCountdownSec = seconds;
  } else if (action === 'timer') {
    if (s.revealed || SIDES.every(id => s.locked[id])) throw new Error('双方已锁定或已揭晓，无需计时');
    if (body.command === 'start') {
      if (remaining(s, now) <= 0) throw new Error('计时已结束，请先重设时间');
      if (!s.deadline) s.deadline = now + s.timer * 1000;
    } else if (body.command === 'pause') pause(s, now);
    else if (body.command === 'reset') {
      const seconds = Number(body.seconds);
      if (!Number.isInteger(seconds) || seconds < 10 || seconds > 900) throw new Error('请设置10至900秒');
      s.timer = seconds; s.deadline = null;
    } else throw new Error('计时操作无效');
  } else throw new Error('未知巅峰对决操作');
}
function swapShowdown(s) {
  [s.picks.blue, s.picks.red] = [s.picks.red, s.picks.blue];
  [s.locked.blue, s.locked.red] = [s.locked.red, s.locked.blue];
}
// OBS receives no unpublished choices. This is a presentation boundary, not
// authentication: the trusted LAN production console can still read all data.
function overlayState(state) {
  if (!state.showdown) return state;
  const stage = state.showdown.publicStage;
  if (stage === 'lineup') return state;
  const roleIndex = /^role-(\d)$/.exec(stage)?.[1];
  const picks = Object.fromEntries(SIDES.map(side => [side, roleIndex === undefined ? {} : Object.fromEntries(ROLES.slice(0, Number(roleIndex) + 1).map(role => [role, state.showdown.picks[side][role]]).filter(([, pick]) => pick))]));
  return { ...state, showdown: { ...state.showdown, picks } };
}
module.exports = { createShowdown, normalizeShowdown, applyShowdown, swapShowdown, overlayState, remaining, pause, stageAt, refreshStage, SPELLS, ROLE_DURATION_MS, INTERLUDE_MS, CURTAIN_MS };
