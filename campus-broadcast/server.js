const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const FormatModel = require('./public/tournament-format-model');
const MvpArt = require('./public/mvp-art');
const BpStats = require('./public/bp-stats-model');
const Closing = require('./lib/closing');
const BpStatsImport = require('./lib/bp-stats');
const { ObsOutput } = require('./lib/obs-output');
const obsOutput = new ObsOutput();
let outputPreparation = null;
const { heroes, serveMedia } = require('./lib/heroes');
const { backdrops, randomBackdrop, serveBackdrop } = require('./lib/backdrops');
const { music, serveMusicMedia } = require('./lib/music');
const { ROLES, alignRoles, swapRole } = require('./lib/roles');
const { normalizeDraftHistory, resetDraft, clearDraftArchive, swapDraftSides, recordDraftWinner, recordDraftScoreChange } = require('./lib/draft-history');
const { pauseDraftTimer, resetDraftTimer, advanceDraftTimer, normalizeDraftTimer } = require('./lib/draft-timer');
const { parseSequenceCells, currentStep, syncSequence, hasDraftActions, installSequence, normalizeSequence, validateDraftAction } = require('./lib/draft-sequence');
const { clearDraftPreviews, stageDraftPreview, cancelDraftPreview, validatePreviewConfirmation, normalizeDraftPreviews } = require('./lib/draft-preview');
const { createShowdown, normalizeShowdown, applyShowdown, swapShowdown, overlayState, pause: pauseShowdown, refreshStage: refreshShowdownStage } = require('./lib/showdown');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const EVENT_LOGO_FILE = path.resolve(ROOT, '../素材/其他素材/赛事logo.png');
const DRAFT_IDLE_LOGO_FILE = path.resolve(ROOT, '../素材/空背景/纯校徽logo.png');
const DATA_DIR = process.env.BROADCAST_DATA_DIR || path.join(ROOT, 'data');
const STATE_FILE = path.join(DATA_DIR, 'broadcast-state.json');
const PORT = Number(process.env.PORT || 8787);
const sockets = new Set();
const MUSIC_PHASES = ['intro', 'format', 'draft', 'showdown', 'intermission', 'postgame', 'matchups', 'mvp'];
const FORMAT_VIEWS = ['overview', 'round1', 'round2', 'playoffs', 'final'];
const DEFAULT_MUSIC_VOLUMES = Object.fromEntries(MUSIC_PHASES.map(phase => [phase, 30]));
const STANDBY_STYLES = ['classic', 'matchup', 'matchup-light', 'arena'];
function validStandbyTeamGap(value) {
  return typeof value === 'number' && Number.isInteger(value * 2) && value >= -5 && value <= 3;
}
function normalizeMusicVolumes(input) {
  return Object.fromEntries(MUSIC_PHASES.map(phase => {
    const value = Number(input?.[phase]);
    return [phase, Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 30];
  }));
}

function player(id, name, role, team, hero) {
  return { id, name, role, team, hero, rating: 0, kills: 0, deaths: 0, assists: 0, gold: 0, goldShare: 0, damage: 0, damageShare: 0, damageTaken: 0, takenShare: 0, participation: 0, teamMvp: false, confirmed: false };
}

function createDefaultState() {
  const bluePlayers = [
    player('b1', '蓝方·对抗路', '对抗路', 'blue', '待选'), player('b2', '蓝方·打野', '打野', 'blue', '待选'),
    player('b3', '蓝方·中路', '中路', 'blue', '待选'), player('b4', '蓝方·发育路', '发育路', 'blue', '待选'), player('b5', '蓝方·游走', '游走', 'blue', '待选')
  ];
  const redPlayers = [
    player('r1', '红方·对抗路', '对抗路', 'red', '待选'), player('r2', '红方·打野', '打野', 'red', '待选'),
    player('r3', '红方·中路', '中路', 'red', '待选'), player('r4', '红方·发育路', '发育路', 'red', '待选'), player('r5', '红方·游走', '游走', 'red', '待选')
  ];
  return {
    revision: 1,
    updatedAt: new Date().toISOString(),
    meta: { eventName: '校园王者荣耀邀请赛', roundName: '胜者组 · BO3', gameNumber: 1, bestOf: 3 },
    phase: 'standby',
    standbyStyle: 'classic',
    standbyTeamGaps: { left: 0, right: 0 },
    closing: Closing.normalize(),
    closingSession: null,
    tournamentFormat: FormatModel.normalize(),
    teams: {
      blue: { id: 'blue', name: '蓝方战队', shortName: 'BLUE', score: 0, color: '#38a7ff', players: bluePlayers },
      red: { id: 'red', name: '红方战队', shortName: 'RED', score: 0, color: '#ff5c73', players: redPlayers }
    },
    live: { timeSec: 0, blueKills: 0, redKills: 0, blueGold: 0, redGold: 0 },
    draft: { timer: 30, timerDurationSec: 30, deadline: null, banCount: 4, banBackdropBrightness: 85, sequence: null, activeTeam: 'blue', bans: { blue: [], red: [] }, picks: { blue: [], red: [] }, previews: { blue: null, red: null }, history: [], backdrop: null, presentation: null },
    draftArchive: [],
    showdown: createShowdown(),
    eventLog: [],
    replayMarkers: [],
    postgame: { winner: null, durationSec: 0, players: [...bluePlayers, ...redPlayers] },
    audioCue: null,
    musicVolumes: { ...DEFAULT_MUSIC_VOLUMES },
    mvp: { candidateId: null, rivalId: null, confirmedId: null, score: null, axes: [] },
    mvpArtProfiles: {},
    bpStats: BpStats.normalize()
  };
}

function normalizeState(input) {
  const fallback = createDefaultState();
  const state = input && typeof input === 'object' ? input : fallback;
  state.meta ||= fallback.meta;
  state.standbyStyle = STANDBY_STYLES.includes(state.standbyStyle) ? state.standbyStyle : 'classic';
  const teamGaps = state.standbyTeamGaps;
  state.standbyTeamGaps = {
    left: validStandbyTeamGap(teamGaps?.left) ? teamGaps.left : 0,
    right: validStandbyTeamGap(teamGaps?.right) ? teamGaps.right : 0
  };
  state.closing = Closing.normalize(state.closing);
  state.closingSession ||= null;
  state.teams ||= fallback.teams;
  state.teams.blue ||= fallback.teams.blue;
  state.teams.red ||= fallback.teams.red;
  state.live ||= fallback.live;
  delete state.live.running;
  delete state.live.blueTowers;
  delete state.live.redTowers;
  delete state.live.blueObjectives;
  delete state.live.redObjectives;
  state.draft ||= fallback.draft;
  state.draft.bans ||= { blue: [], red: [] };
  state.draft.picks ||= { blue: [], red: [] };
  state.draft.history ||= [];
  state.draft.backdrop ??= null;
  state.draft.presentation ??= null;
  const banBackdropBrightness = Number(state.draft.banBackdropBrightness ?? 85);
  state.draft.banBackdropBrightness = Number.isFinite(banBackdropBrightness) ? Math.max(0, Math.min(100, Math.round(banBackdropBrightness))) : 85;
  state.draft.banCount = Math.min(5, Math.max(1, clampInteger(state.draft.banCount ?? 4, 1)));
  normalizeSequence(state.draft);
  normalizeDraftTimer(state.draft);
  normalizeDraftPreviews(state.draft, heroes);
  if (state.draft.picks.blue.length >= 5 && state.draft.picks.red.length >= 5 && (!state.draft.sequence || !currentStep(state.draft))) { state.draft.timer = 0; state.draft.deadline = null; }
  state.draft.activeTeam = ['blue', 'red'].includes(state.draft.activeTeam) ? state.draft.activeTeam : 'blue';
  normalizeDraftHistory(state);
  state.showdown = normalizeShowdown(state.showdown);
  state.tournamentFormat = FormatModel.normalize(state.tournamentFormat);
  delete state.ocr;
  state.eventLog ||= [];
  state.replayMarkers ||= [];
  state.postgame ||= { winner: null, durationSec: 0, players: [...state.teams.blue.players, ...state.teams.red.players] };
  state.mvp ||= fallback.mvp;
  state.mvpArtProfiles = MvpArt.normalizeProfiles(state.mvpArtProfiles);
  state.bpStats = BpStats.normalize(state.bpStats);
  state.audioCue ??= null;
  state.musicVolumes = normalizeMusicVolumes(state.musicVolumes);
  const renameKda = axes => Array.isArray(axes) ? axes.map(axis => axis?.label === 'KDA影响' ? { ...axis, label: 'KDA' } : axis) : axes;
  state.mvp.axes = renameKda(state.mvp.axes) || [];
  if (Array.isArray(state.postgame.matchups)) state.postgame.matchups = state.postgame.matchups.map(matchup => ({ ...matchup, axes: renameKda(matchup.axes) || [] }));
  state.phase = !state.phase || state.phase === 'live' ? 'standby' : state.phase;
  for (const side of ['blue','red']) state.teams[side].roster ||= state.teams[side].players.map(p=>({name:p.name,role:p.role}));
  return state;
}

function loadState() {
  try { return normalizeState(JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))); } catch { return createDefaultState(); }
}

let state = loadState();
let broadcastPhase = state.phase;
let showdownMusicRevision = state.revision || 0;
let showdownMusicSample = null;
refreshMvpCandidate();

function refreshMatchups() {
  state.postgame.matchups = ROLES.map(role => {
    const blue = state.postgame.players.filter(p=>p.team==='blue' && p.role===role);
    const red = state.postgame.players.filter(p=>p.team==='red' && p.role===role);
    return { role, blue:blue.length===1?blue[0]:null, red:red.length===1?red[0]:null, axes:blue.length===1 && red.length===1 ? mvpAxes(blue[0],red[0],state.postgame.durationSec) : [] };
  });
}

function draftComplete() {
  return state.draft.picks.blue.length >= 5 && state.draft.picks.red.length >= 5 && (!state.draft.sequence || !currentStep(state.draft));
}
function persistAndBroadcast(reason = 'update') {
  refreshMatchups();
  state.revision = (state.revision || 0) + 1;
  if (state.phase !== broadcastPhase) {
    broadcastPhase = state.phase;
    showdownMusicRevision = state.revision;
    showdownMusicSample = null;
  }
  state.updatedAt = new Date().toISOString();
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
  broadcast({ type: 'state', reason, state });
}

function websocketFrame(payload) {
  const data = Buffer.from(JSON.stringify(payload));
  if (data.length < 126) return Buffer.concat([Buffer.from([0x81, data.length]), data]);
  if (data.length < 65536) { const header = Buffer.alloc(4); header[0] = 0x81; header[1] = 126; header.writeUInt16BE(data.length, 2); return Buffer.concat([header, data]); }
  const header = Buffer.alloc(10); header[0] = 0x81; header[1] = 127; header.writeBigUInt64BE(BigInt(data.length), 2); return Buffer.concat([header, data]);
}

function broadcast(payload) {
  const frame = websocketFrame(payload);
  const publicFrame = websocketFrame({ ...payload, state: overlayState(payload.state) });
  for (const socket of sockets) {
    if (!socket.destroyed) socket.write(socket.overlay ? publicFrame : frame);
  }
}

function relayShowdownMusic({ source, obs, revision, position, duration, playing }) {
  if (state.phase !== 'showdown' || (obsOutput.enabled && obs !== true)) return;
  if (typeof source !== 'string' || !source || source.length > 48 || typeof obs !== 'boolean' ||
      !Number.isInteger(revision) || revision < showdownMusicRevision || revision > (state.revision || 0) ||
      !Number.isFinite(duration) || duration <= 0 || !Number.isFinite(position) || position < 0 ||
      typeof playing !== 'boolean') return;

  const now = Date.now(), previous = showdownMusicSample;
  if (previous && previous.source !== source && now - previous.at < 1500) {
    if (previous.obs && !obs) return;
    if (previous.obs === obs && (previous.playing || !playing)) return;
  }
  showdownMusicSample = { source, obs, playing, at: now };
  const frame = websocketFrame({
    type: 'showdown-music', position: Math.min(position, duration), duration, playing
  });
  for (const socket of sockets) {
    if (!socket.overlay && !socket.destroyed && socket.writableLength < 65536) socket.write(frame);
  }
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(payload));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let chunks = []; let size = 0;
    req.on('data', chunk => { size += chunk.length; if (size > 12 * 1024 * 1024) { reject(new Error('请求体超过 12 MB')); req.destroy(); return; } chunks.push(chunk); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new Error('请求不是有效 JSON')); } });
    req.on('error', reject);
  });
}

function number(value, fallback = 0) { const n = Number(value); return Number.isFinite(n) ? n : fallback; }
function clampInteger(value, min = 0) { return Math.max(min, Math.round(number(value, min))); }
function allPlayers() { return state.postgame.players?.length ? state.postgame.players : [...state.teams.blue.players, ...state.teams.red.players]; }
function formatClock(seconds) { const m = Math.floor(seconds / 60); const s = seconds % 60; return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; }

function addEvent(type, side, detail = '') {
  state.eventLog.unshift({ id: crypto.randomUUID(), at: new Date().toISOString(), clock: formatClock(state.live.timeSec), type, side, detail });
  state.eventLog = state.eventLog.slice(0, 80);
}

function getPlayer(id) { return allPlayers().find(p => p.id === id); }

function mvpAxes(subject, rival, durationSec) {
  const players = allPlayers();
  const team = players.filter(p => p.team === subject.team);
  const teamKills = subject.team === 'blue' ? Math.max(state.live.blueKills, 1) : Math.max(state.live.redKills, 1);
  const totalDamage = Math.max(team.reduce((sum, p) => sum + number(p.damage), 0), 1);
  const totalTaken = Math.max(team.reduce((sum, p) => sum + number(p.damageTaken), 0), 1);
  const minutes = Math.max(durationSec / 60, 1);
  const raw = {
    'KDA': (number(subject.kills) + number(subject.assists) * 0.7) / Math.max(number(subject.deaths) + 1, 1),
    '参团率': number(subject.participation) || (number(subject.kills) + number(subject.assists)) / teamKills,
    '分均经济': number(subject.gold) / minutes,
    '输出占比': number(subject.damageShare) || number(subject.damage) / totalDamage,
    '承伤占比': number(subject.takenShare) || number(subject.damageTaken) / totalTaken
  };
  const rivalTeam = players.filter(p => p.team === rival.team);
  const rivalKills = rival.team === 'blue' ? Math.max(state.live.blueKills, 1) : Math.max(state.live.redKills, 1);
  const rivalDamage = Math.max(rivalTeam.reduce((sum, p) => sum + number(p.damage), 0), 1);
  const rivalTaken = Math.max(rivalTeam.reduce((sum, p) => sum + number(p.damageTaken), 0), 1);
  const rivalRaw = {
    'KDA': (number(rival.kills) + number(rival.assists) * 0.7) / Math.max(number(rival.deaths) + 1, 1),
    '参团率': number(rival.participation) || (number(rival.kills) + number(rival.assists)) / rivalKills,
    '分均经济': number(rival.gold) / minutes,
    '输出占比': number(rival.damageShare) || number(rival.damage) / rivalDamage,
    '承伤占比': number(rival.takenShare) || number(rival.damageTaken) / rivalTaken
  };
  return Object.keys(raw).map(label => ({ label, value: raw[label], rivalValue: rivalRaw[label], normalized: raw[label] === 0 && rivalRaw[label] === 0 ? 0 : Math.round((raw[label] / Math.max(raw[label], rivalRaw[label])) * 100), rivalNormalized: raw[label] === 0 && rivalRaw[label] === 0 ? 0 : Math.round((rivalRaw[label] / Math.max(raw[label], rivalRaw[label])) * 100) }));
}

function scoreMvp(players, durationSec) {
  const minutes = Math.max(number(durationSec) / 60, 1);
  const byTeam = { blue: players.filter(p => p.team === 'blue'), red: players.filter(p => p.team === 'red') };
  const maxGpm = Math.max(...players.map(p => number(p.gold) / minutes), 1);
  const scores = players.map(p => {
    const team = byTeam[p.team];
    const teamKills = p.team === 'blue' ? Math.max(state.live.blueKills, 1) : Math.max(state.live.redKills, 1);
    const damageShare = number(p.damageShare) || number(p.damage) / Math.max(team.reduce((sum, x) => sum + number(x.damage), 0), 1);
    const takenShare = number(p.takenShare) || number(p.damageTaken) / Math.max(team.reduce((sum, x) => sum + number(x.damageTaken), 0), 1);
    const kda = Math.min((number(p.kills) + number(p.assists) * 0.7) / Math.max(number(p.deaths) + 1, 1) / 7, 1);
    const participation = Math.min(number(p.participation) || (number(p.kills) + number(p.assists)) / teamKills, 1);
    const gpm = Math.min((number(p.gold) / minutes) / maxGpm, 1);
    const impact = p.role === '游走' || p.role === '对抗路' ? Math.max(damageShare, takenShare) : damageShare;
    return { id: p.id, score: Math.round((kda * 0.22 + participation * 0.28 + gpm * 0.18 + impact * 0.22 + takenShare * 0.10) * 100) };
  }).sort((a, b) => b.score - a.score);
  return scores;
}

function refreshMvpCandidate() {
  const players=state.postgame.players||[];
  const eligible=players.filter(p=>p.team===state.postgame.winner);
  const ranked=scoreMvp(players,state.postgame.durationSec).filter(item=>eligible.some(p=>p.id===item.id));
  const confirmed=eligible.find(p=>p.id===state.mvp.confirmedId);
  const candidate=confirmed||eligible.find(p=>p.id===ranked[0]?.id);
  const rival=candidate&&players.find(p=>p.team!==candidate.team&&p.role===candidate.role&&ROLES.includes(p.role));
  state.mvp={candidateId:candidate?.id||null,rivalId:rival?.id||null,confirmedId:confirmed?.id||null,score:ranked.find(item=>item.id===candidate?.id)?.score??null,axes:rival?mvpAxes(candidate,rival,state.postgame.durationSec):[]};
}

function detectEocd(buffer) {
  for (let pos = buffer.length - 22; pos >= Math.max(0, buffer.length - 65557); pos--) if (buffer.readUInt32LE(pos) === 0x06054b50) return pos;
  throw new Error('不是有效的 XLSX/ZIP 文件');
}

function readZipEntries(buffer) {
  const eocd = detectEocd(buffer);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  const total = buffer.readUInt16LE(eocd + 10);
  const entries = new Map(); let pos = centralOffset;
  for (let i = 0; i < total; i++) {
    if (buffer.readUInt32LE(pos) !== 0x02014b50) throw new Error('XLSX 中央目录损坏');
    const compression = buffer.readUInt16LE(pos + 10); const compressedSize = buffer.readUInt32LE(pos + 20);
    const nameLen = buffer.readUInt16LE(pos + 28); const extraLen = buffer.readUInt16LE(pos + 30); const commentLen = buffer.readUInt16LE(pos + 32); const localOffset = buffer.readUInt32LE(pos + 42);
    const name = buffer.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    if (buffer.readUInt32LE(localOffset) !== 0x04034b50) throw new Error('XLSX 本地目录损坏');
    const localNameLen = buffer.readUInt16LE(localOffset + 26); const localExtraLen = buffer.readUInt16LE(localOffset + 28); const start = localOffset + 30 + localNameLen + localExtraLen;
    const packed = buffer.subarray(start, start + compressedSize);
    entries.set(name, compression === 0 ? packed : compression === 8 ? zlib.inflateRawSync(packed) : Buffer.alloc(0));
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function unescapeXml(value = '') { return value.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))); }
function columnIndex(ref) { let n = 0; for (const char of ref.replace(/\d/g, '')) n = n * 26 + char.charCodeAt(0) - 64; return n - 1; }
function columnName(index) { let n = index + 1; let out = ''; while (n > 0) { const rest = (n - 1) % 26; out = String.fromCharCode(65 + rest) + out; n = Math.floor((n - 1) / 26); } return out; }

function parseFirstWorksheet(buffer) {
  const files = readZipEntries(buffer);
  const sharedXml = files.get('xl/sharedStrings.xml')?.toString('utf8') || '';
  const shared = [...sharedXml.matchAll(/<(?:\w+:)?si\b[^>]*\/>|<(?:\w+:)?si\b[^>]*>([\s\S]*?)<\/(?:\w+:)?si>/g)].map(match => unescapeXml(match[1] || ''));
  const xml = files.get('xl/worksheets/sheet1.xml')?.toString('utf8');
  if (!xml) throw new Error('未找到第一张工作表');
  const cells = new Map();
  for (const match of xml.matchAll(/<(?:\w+:)?c\b([^>]*?)\/>|<(?:\w+:)?c\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?c>/g)) {
    const attributes = match[1] ?? match[2]; const content = match[3] ?? '';
    const ref = /\br="([A-Z]+\d+)"/.exec(attributes)?.[1]; if (!ref) continue;
    const type = /\bt="([^"]+)"/.exec(attributes)?.[1];
    const raw = /<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/.exec(content)?.[1] ?? '';
    const inline = /<(?:\w+:)?is\b[^>]*>([\s\S]*?)<\/(?:\w+:)?is>/.exec(content)?.[1] ?? '';
    const value = type === 's' ? (shared[Number(raw)] || '') : type === 'inlineStr' ? unescapeXml(inline) : unescapeXml(raw);
    cells.set(ref, value);
  }
  return cells;
}

function cellAt(cells, row, col) { return cells.get(`${columnName(col)}${row}`) ?? ''; }
function parseBoolean(value) { return ['1', 'true', '是', 'yes', 'y', 'mvp'].includes(String(value).trim().toLowerCase()); }
function normalizedShare(value) { const parsed = number(value, 0); return parsed > 1 ? parsed / 100 : parsed; }
function normalizedSide(value) {
  const text = String(value || '').trim().toLowerCase();
  if (['blue', '蓝方', '蓝'].includes(text)) return 'blue';
  if (['red', '红方', '红'].includes(text)) return 'red';
  return null;
}

function parseXlsxRoster(buffer) {
  const cells = parseFirstWorksheet(buffer);
  const metadata = { eventName: String(cells.get('B1') || '').trim(), roundName: String(cells.get('B2') || '').trim() };
  const headers = [];
  for (const [ref, value] of cells) if (String(value).trim() === '队伍名称') headers.push({ row: Number(ref.match(/\d+/)[0]), col: columnIndex(ref) });
  const roster = [];
  for (const header of headers) {
    let teamName = '';
    const members = [];
    const memberRoles = [];
    const nextHeader = headers.filter(next => next.col === header.col && next.row > header.row).sort((a, b) => a.row - b.row)[0];
    const endRow = nextHeader ? nextHeader.row : header.row + 18;
    for (let row = header.row + 1; row < endRow; row++) {
      const team = cells.get(`${columnName(header.col)}${row}`) || '';
      const member = cells.get(`${columnName(header.col + 1)}${row}`) || '';
      if (!teamName && team && !['请输入文本', '队伍名称'].includes(team)) teamName = String(team).trim();
      if (member && String(member).trim() && String(member) !== '队员ID' && members.length < 5) {
        const roleCell = String(cellAt(cells,row,header.col+2)).trim();
        const role = ROLES.includes(roleCell) ? roleCell : ROLES[Number(roleCell.replace('位置',''))-1] || ROLES[members.length];
        members.push(String(member).trim()); memberRoles.push(role);
      }
    }
    if (teamName && members.length) {
      if (new Set(members).size!==members.length || new Set(memberRoles).size!==memberRoles.length) throw Error(`${teamName} 的队员ID或分路重复`);
      roster.push({ name: teamName, players: members, roles: memberRoles });
    }
  }
  const unique = roster.filter((item, index, list) => list.findIndex(x => x.name === item.name) === index);
  if (!unique.length) throw new Error('未在工作表中识别到“队伍名称 / 队员ID”数据');
  return { roster: unique, metadata };
}

function parseXlsxDraftSequence(buffer) { return parseSequenceCells(parseFirstWorksheet(buffer)); }

function parseXlsxPostgame(buffer) {
  const cells = parseFirstWorksheet(buffer);
  const rows = new Map();
  for (const [ref, value] of cells) {
    const row = Number(ref.match(/\d+/)?.[0]); const col = columnIndex(ref);
    if (!rows.has(row)) rows.set(row, new Map());
    rows.get(row).set(col, value);
  }
  let headerRow = 0; let headers = new Map();
  for (const [row, values] of rows) {
    const current = new Map();
    for (const [col, value] of values) current.set(String(value).trim(), col);
    if (current.has('队伍标识') && current.has('选手ID') && current.has('英雄') && current.has('击杀') && current.has('死亡') && current.has('助攻')) { headerRow = row; headers = current; break; }
  }
  if (!headerRow) throw new Error('未识别到赛后数据表头，请使用导播台赛后数据模板');
  const metadata = {};
  for (const [row, values] of rows) {
    if (row >= headerRow) continue;
    for (const [col, value] of values) {
      const key = String(value).trim();
      if (['赛事名称', '对局名称', '胜方', '蓝方人头', '红方人头', '对局时长(秒)', '数据来源'].includes(key)) metadata[key] = cellAt(cells, row, col + 1);
    }
  }
  const col = name => headers.get(name);
  const players = [];
  const maxRow = Math.max(...rows.keys());
  for (let row = headerRow + 1; row <= maxRow && players.length < 10; row++) {
    const side = normalizedSide(cellAt(cells, row, col('队伍标识')));
    const name = String(cellAt(cells, row, col('选手ID')) || '').trim();
    if (!side || !name) continue;
    const slot = clampInteger(cellAt(cells, row, col('对位序号')), 1) || players.filter(p => p.team === side).length + 1;
    const role = String(cellAt(cells, row, col('分路')) || '').trim() || ['对抗路', '打野', '中路', '发育路', '游走'][slot - 1] || '替补';
    players.push({
      ...player(`${side}-result-${players.filter(p=>p.team===side).length+1}`, name, role, side, String(cellAt(cells, row, col('英雄')) || '待定').trim()),
      rating: number(cellAt(cells, row, col('评分'))), kills: clampInteger(cellAt(cells, row, col('击杀'))), deaths: clampInteger(cellAt(cells, row, col('死亡'))), assists: clampInteger(cellAt(cells, row, col('助攻'))),
      gold: clampInteger(cellAt(cells, row, col('总经济'))), goldShare: normalizedShare(cellAt(cells, row, col('经济占比'))), damage: clampInteger(cellAt(cells, row, col('输出伤害'))), damageShare: normalizedShare(cellAt(cells, row, col('输出占比'))),
      damageTaken: clampInteger(cellAt(cells, row, col('承受伤害'))), takenShare: normalizedShare(cellAt(cells, row, col('承伤占比'))), participation: normalizedShare(cellAt(cells, row, col('参团率'))),
      teamMvp: parseBoolean(cellAt(cells, row, col('队内MVP'))), confirmed: parseBoolean(cellAt(cells, row, col('数据确认'))), teamName: String(cellAt(cells, row, col('队伍名称')) || '').trim()
    });
  }
  if (players.length !== 10 || players.filter(p => p.team === 'blue').length !== 5 || players.filter(p => p.team === 'red').length !== 5) throw new Error('赛后数据必须包含蓝红双方各5名选手');
  const winner = normalizedSide(metadata['胜方']) || (String(metadata['胜方']).includes('红') ? 'red' : String(metadata['胜方']).includes('蓝') ? 'blue' : null);
  return {
    metadata,
    players,
    winner,
    durationSec: clampInteger(metadata['对局时长(秒)']),
    blueKills: clampInteger(metadata['蓝方人头']),
    redKills: clampInteger(metadata['红方人头']),
    teams: {
      blue: players.find(p => p.team === 'blue')?.teamName || '',
      red: players.find(p => p.team === 'red')?.teamName || ''
    }
  };
}

function updateTeamFromImport(side, imported, historyId) {
  const roles = ['对抗路', '打野', '中路', '发育路', '游走'];
  state.teams[side].historyId = historyId || crypto.randomUUID();
  state.teams[side].name = imported.name;
  state.teams[side].shortName = imported.name.slice(0, 8);
  state.teams[side].players = imported.players.map((name, index) => player(`${side}-${index + 1}`, name, imported.roles?.[index] || roles[index] || '替补', side, '待选'));
  while (state.teams[side].players.length < 5) state.teams[side].players.push(player(`${side}-${state.teams[side].players.length + 1}`, `${side === 'blue' ? '蓝方' : '红方'}替补`, roles[state.teams[side].players.length] || '替补', side, '待选'));
  state.teams[side].roster = state.teams[side].players.map(p=>({name:p.name,role:p.role}));
}

function swapTeamSides() {
  normalizeDraftHistory(state);
  const blueRoster = state.teams.blue.roster;
  state.teams.blue.roster = state.teams.red.roster;
  state.teams.red.roster = blueRoster;
  const blueIdentity = { historyId: state.teams.blue.historyId, name: state.teams.blue.name, shortName: state.teams.blue.shortName, score: state.teams.blue.score, players: state.teams.blue.players };
  const redIdentity = { historyId: state.teams.red.historyId, name: state.teams.red.name, shortName: state.teams.red.shortName, score: state.teams.red.score, players: state.teams.red.players };
  Object.assign(state.teams.blue, redIdentity, { players: redIdentity.players.map(p => ({ ...p, team: 'blue' })) });
  Object.assign(state.teams.red, blueIdentity, { players: blueIdentity.players.map(p => ({ ...p, team: 'red' })) });
  swapDraftSides(state.draft);
  clearDraftPreviews(state.draft);
  swapShowdown(state.showdown);
  if (state.postgame?.winner) state.postgame.winner = state.postgame.winner === 'blue' ? 'red' : 'blue';
  if (Array.isArray(state.postgame?.players)) state.postgame.players = state.postgame.players.map(player => ({ ...player, team: player.team === 'blue' ? 'red' : 'blue' }));
  const candidate = getPlayer(state.mvp?.candidateId);
  const rival = candidate && state.postgame.players.find(player => player.team !== candidate.team && player.role === candidate.role);
  if (candidate) state.mvp = { ...state.mvp, rivalId: rival?.id || null, axes: rival ? mvpAxes(candidate, rival, state.postgame.durationSec) : [] };
}

function swapTeamNames() {
  const blue = { name: state.teams.blue.name, shortName: state.teams.blue.shortName };
  state.teams.blue.name = state.teams.red.name; state.teams.blue.shortName = state.teams.red.shortName;
  state.teams.red.name = blue.name; state.teams.red.shortName = blue.shortName;
}

async function handleApi(req, res, pathname) {
  if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}` && req.headers.origin !== `https://${req.headers.host}`) return sendJson(res, 403, { error: '不允许跨站控制导播台' });
  if (req.method === 'GET' && pathname === '/api/output/status') return sendJson(res, 200, { output: obsOutput.status() });
  if (req.method === 'GET' && pathname === '/api/output/prepare') return sendJson(res, 200, { preparation: outputPreparation && { id: outputPreparation.id, state: outputPreparation.state } });
  if (req.method === 'GET' && pathname === '/api/output/preview') {
    try {
      if (!obsOutput.currentScene) throw Error('OBS 尚未连接');
      const result = await obsOutput.request('GetSourceScreenshot', { sourceName: obsOutput.currentScene, imageFormat: 'jpg', imageWidth: 640, imageCompressionQuality: 65 });
      return sendJson(res, 200, { image: result.imageData });
    } catch (error) { return sendJson(res, 400, { error: error.message }); }
  }
  if (req.method === 'GET' && pathname === '/api/heroes') return sendJson(res, 200, { heroes, backdrops });
  if (req.method === 'GET' && pathname === '/api/audio') return sendJson(res, 200, { music });
  if (req.method === 'GET' && pathname === '/api/state') { refreshMatchups(); return sendJson(res, 200, { state: new URL(req.url, 'http://localhost').searchParams.get('surface') === 'overlay' ? overlayState(state) : state }); }
  let body;
  try { body = await parseBody(req); } catch (error) { return sendJson(res, 400, { error: error.message }); }
  try {
    if (req.method === 'POST' && pathname === '/api/showdown/music-clock') {
      if (body) relayShowdownMusic(body);
      res.writeHead(204, { 'cache-control': 'no-store' });
      return res.end();
    }
    if (req.method === 'POST' && pathname === '/api/output/ready') {
      if (outputPreparation && body.id === outputPreparation.id) outputPreparation.resolve();
      return sendJson(res, 200, { ok: true });
    }
    if (req.method !== 'GET' && obsOutput.busy) throw Error('正在切换实际播出画面，请等待完成后再操作');
    if (req.method === 'POST' && pathname.startsWith('/api/output/')) {
      if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) return sendJson(res, 403, { error: 'OBS 连接设置只能在本机操作' });
      obsOutput.busy = true;
      try {
        if (pathname === '/api/output/connect') await obsOutput.connect(body);
        else if (pathname === '/api/output/config') await obsOutput.configure(body);
        else if (pathname === '/api/output/disconnect') obsOutput.disconnect();
        else if (pathname === '/api/output/refresh') await obsOutput.refresh();
        else throw Error('未知 OBS 操作');
      } catch (error) { obsOutput.error = error.message; throw error; }
      finally { obsOutput.busy = false; }
      return sendJson(res, 200, { output: obsOutput.status() });
    }
    if (req.method === 'POST' && pathname === '/api/standby/style') {
      if (!STANDBY_STYLES.includes(body.style)) throw new Error('请选择有效的等待界面样式');
      if (state.standbyStyle !== body.style) {
        state.standbyStyle = body.style;
        persistAndBroadcast('standby-style');
      }
      return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/standby/team-gap') {
      const changes = Object.entries(body);
      if (!changes.length || changes.some(([side, gap]) => !['left', 'right'].includes(side) || !validStandbyTeamGap(gap))) {
        throw new Error('请为左侧或右侧指定 -5 到 3 之间的间距，以 0.5 为步长');
      }
      if (changes.some(([side, gap]) => state.standbyTeamGaps[side] !== gap)) {
        Object.assign(state.standbyTeamGaps, body);
        persistAndBroadcast('standby-team-gap');
      }
      return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/tournament-format') {
      if (!FORMAT_VIEWS.includes(body.view)) throw new Error('请选择有效的赛制展示阶段');
      state.tournamentFormat = { ...FormatModel.normalize(state.tournamentFormat), view: body.view };
      persistAndBroadcast('tournament-format'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/tournament-format/edit') {
      state.tournamentFormat = FormatModel.update(state.tournamentFormat, body);
      persistAndBroadcast('tournament-format-edit'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/tournament-format/import') {
      const raw = String(body.dataBase64 || '').replace(/^data:.*;base64,/, '');
      if (!raw) throw Error('请选择队伍名称 Excel');
      const names = FormatModel.parseTeamCells(parseFirstWorksheet(Buffer.from(raw, 'base64')));
      state.tournamentFormat = FormatModel.update(state.tournamentFormat, { action: 'import', names });
      persistAndBroadcast('tournament-format-import'); return sendJson(res, 200, { state, imported: names });
    }
    if (req.method === 'POST' && pathname === '/api/showdown') {
      if (body.action === 'lock' && ['blue', 'red'].includes(body.side) && !ROLES.every(role => state.teams[body.side].players.filter(p => p.role === role).length === 1)) throw new Error('赛前名单应包含五个不同分路各一名选手，请先核对资料');
      if (body.action === 'reset') state.showdown = createShowdown();
      else applyShowdown(state.showdown, body, heroes);
      if (body.action === 'lock' && state.phase === 'showdown' && state.showdown.locked.blue && state.showdown.locked.red && !state.showdown.revealed) applyShowdown(state.showdown, { action: 'reveal' }, heroes);
      // Do not log hidden choices: eventLog is included in the public state.
      addEvent('巅峰对决', ['blue', 'red'].includes(body.side) ? body.side : null, String(body.action).slice(0, 20));
      persistAndBroadcast('showdown'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/closing') {
      state.closing = Closing.normalize(body); persistAndBroadcast('closing-config'); return sendJson(res,200,{state});
    }
    if (req.method === 'POST' && pathname === '/api/closing/finish') {
      if(state.phase!=='closing'||!state.closingSession)throw Error('请先播出本场谢幕');
      state.closingSession.mode='result';persistAndBroadcast('closing-finish');return sendJson(res,200,{state});
    }
    if (req.method === 'POST' && ['/api/scene', '/api/scene/validate'].includes(pathname)) {
      const phases = ['standby', 'intro', 'format', 'match-start', 'draft', 'showdown', 'pause', 'intermission', 'postgame', 'mvp', 'matchups', 'safe', 'game', 'closing'];
      if (!phases.includes(body.phase)) throw new Error('未知场景');
      if (body.expectOutputLinked && !obsOutput.enabled) throw Error('OBS 联动已关闭或服务已重启，请重新连接并启用；未切换图文');
      if (body.phase === 'game' && !obsOutput.enabled) throw Error('“进入游戏”需要先启用 OBS 联动；手动模式请在直播软件切换游戏来源');
      if (body.phase==='matchups') {
        const players=state.postgame.players||[];
        const rolesComplete=players.length===10&&['blue','red'].every(side=>{
          const team=players.filter(p=>p.team===side);
          return team.length===5&&ROLES.every(role=>team.filter(p=>p.role===role).length===1);
        });
        const issues=[];
        if(!rolesComplete)issues.push('请完成分路核对：两队各五人，每个分路各一名选手');
        if(!(Number(state.postgame.durationSec)>0))issues.push('请填写并保存对局时长，不能为0分0秒');
        if(issues.length)throw new Error(issues.join('；'));
      }
      const closingSession=body.phase==='closing'?Closing.session(state,crypto.randomUUID()):state.closingSession;
      // Preflight checks must not switch scenes, pause timers, or broadcast a revision.
      if (pathname === '/api/scene/validate') return sendJson(res, 200, { valid: true, outputLinked: obsOutput.enabled });
      obsOutput.busy = true;
      let previousObsScene = '', obsSwitchAttempted = false;
      try {
        if (obsOutput.enabled) {
          const overlayUrl = await obsOutput.validateMapping();
          if (Number(overlayUrl.port || 80) !== PORT) throw Error('OBS 浏览器源端口与当前导播台不一致，请检查 URL');
          previousObsScene = obsOutput.currentScene;
          const target = body.phase === 'game' ? obsOutput.config.gameScene : obsOutput.config.graphicsScene;
          if (target !== previousObsScene && body.phase !== 'game') {
            let timer;
            try {
              await new Promise((resolve, reject) => {
                outputPreparation = { id: crypto.randomUUID(), state: overlayState({ ...structuredClone(state), phase: body.phase, closingSession }), resolve };
                timer = setTimeout(() => reject(Error('OBS 图文源未就绪，未切换。请检查 URL 的 output=obs 参数及不可见时关闭设置')), 7000);
              });
            } finally { clearTimeout(timer); }
          }
          if (target !== previousObsScene) { obsSwitchAttempted = true; await obsOutput.switchTo(target); }
        }
      const previousPhase = state.phase;
      if (previousPhase === 'showdown' && body.phase !== 'showdown') {
        pauseShowdown(state.showdown);
        if (state.showdown.revealed && state.showdown.publicStage !== 'lineup') state.showdown.sequencePausedAt = Date.now();
      }
      if (previousPhase === 'draft' && body.phase !== 'draft') pauseDraftTimer(state.draft);
      state.phase = body.phase;
      if(body.phase==='closing')state.closingSession=closingSession;
      if (body.phase === 'draft' && !draftComplete()) {
        resetDraftTimer(state.draft, true);
        if (!state.draft.backdrop) {
          state.draft.backdrop = randomBackdrop();
          state.draft.presentation = { id: crypto.randomUUID(), type: 'backdrop', backdrop: state.draft.backdrop, at: Date.now() };
        }
      }
      if (body.phase === 'showdown' && state.showdown.locked.blue && state.showdown.locked.red && !state.showdown.revealed) applyShowdown(state.showdown, { action: 'reveal' }, heroes);
      if (body.phase === 'showdown' && state.showdown.sequencePausedAt) {
        state.showdown.revealedAt += Date.now() - state.showdown.sequencePausedAt;
        state.showdown.sequencePausedAt = null;
      }
      addEvent('场景切换', null, body.phase); persistAndBroadcast('scene'); return sendJson(res, 200, { state });
      } catch (error) {
        if (obsSwitchAttempted && previousObsScene && obsOutput.connected) {
          try { await obsOutput.switchTo(previousObsScene); }
          catch { error.message += '；无法确认已恢复原 OBS 场景，请立即检查实际输出'; }
        }
        obsOutput.error = error.message;
        broadcast({ type: 'state', reason: 'output-cancel', state });
        throw error;
      } finally { outputPreparation = null; obsOutput.busy = false; }
    }
    if (req.method === 'POST' && pathname === '/api/music/volume') {
      if (body.all !== undefined) {
        const value = Number(body.all);
        if (!Number.isInteger(value) || value < 0 || value > 100) throw new Error('音量须为 0–100 的整数');
        state.musicVolumes = Object.fromEntries(MUSIC_PHASES.map(phase => [phase, value]));
      } else {
        if (!MUSIC_PHASES.includes(body.phase)) throw new Error('未知音乐场景');
        const value = Number(body.volume);
        if (!Number.isInteger(value) || value < 0 || value > 100) throw new Error('音量须为 0–100 的整数');
        state.musicVolumes[body.phase] = value;
      }
      persistAndBroadcast('music-volume'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/meta') {
      state.meta = { ...state.meta, ...Object.fromEntries(Object.entries(body).filter(([key]) => ['eventName', 'roundName', 'gameNumber', 'bestOf'].includes(key))) }; persistAndBroadcast('meta'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/teams') {
      const previousScores = { blue: state.teams.blue.score, red: state.teams.red.score };
      for (const side of ['blue', 'red']) if (body[side]) {
        const update = body[side]; state.teams[side].name = String(update.name || state.teams[side].name).slice(0, 30); state.teams[side].shortName = String(update.shortName || state.teams[side].shortName).slice(0, 12); state.teams[side].score = clampInteger(update.score ?? state.teams[side].score);
      }
      recordDraftScoreChange(state, previousScores);
      persistAndBroadcast('teams'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/teams/swap-sides') {
      if (state.draft.sequence && hasDraftActions(state.draft)) throw new Error('顺序 BP 进行中，请先清空本局 BP 或切回手动模式，再交换红蓝方');
      const previousBlue = state.teams.blue.name; const previousRed = state.teams.red.name;
      swapTeamSides(); syncSequence(state.draft); addEvent('红蓝方交换', null, `${previousBlue} ↔ ${previousRed}`); persistAndBroadcast('team-side-swap'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/teams/swap-names') {
      const previousBlue = state.teams.blue.name; const previousRed = state.teams.red.name;
      swapTeamNames(); addEvent('队名交换', null, `${previousBlue} ↔ ${previousRed}`); persistAndBroadcast('team-name-swap'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/postgame/role') {
      const { selected, other } = swapRole(state.postgame.players, body.playerId, body.role);
      state.mvp.confirmedId = null;
      refreshMvpCandidate();
      addEvent('赛后分路修正',selected.team,`${selected.name} → ${body.role}${other ? `，与 ${other.name} 交换` : ''}`);
      persistAndBroadcast('postgame-role'); return sendJson(res,200,{state});
    }
    if (req.method === 'POST' && pathname === '/api/postgame/winner') {
      if (!['blue', 'red'].includes(body.winner)) throw new Error('请选择蓝方或红方获胜');
      state.postgame.winner = body.winner;
      recordDraftWinner(state, body.winner);
      refreshMvpCandidate();
      addEvent('赛果修正', body.winner, `${state.teams[body.winner].name} 获胜`);
      persistAndBroadcast('postgame-winner'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/draft/preview') {
      stageDraftPreview(state.draft, body, heroes);
      persistAndBroadcast('draft-preview'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/draft/preview/cancel') {
      cancelDraftPreview(state.draft, body);
      persistAndBroadcast('draft-preview'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && ['/api/draft/stats/preview', '/api/draft/stats/import'].includes(pathname)) {
      const raw = String(body.dataBase64 || '').replace(/^data:.*;base64,/, '');
      if (!raw) throw Error('请选择胜率 Excel 文件');
      const buffer = Buffer.from(raw, 'base64');
      const records = BpStatsImport.parse(readZipEntries(buffer), heroes);
      const fileName = path.basename(String(body.fileName || 'BP胜率.xlsx')).slice(0, 160);
      if (pathname.endsWith('/preview')) return sendJson(res, 200, { records, fileName });
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const target = path.join(DATA_DIR, 'bp-winrates.xlsx');
      fs.writeFileSync(target + '.tmp', buffer); fs.renameSync(target + '.tmp', target);
      state.bpStats = { ...BpStats.normalize(state.bpStats), records, display: [], fileName, importedAt: new Date().toISOString() };
      persistAndBroadcast('bp-stats'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/draft/stats/display') {
      state.bpStats = BpStatsImport.display(state.bpStats, state.teams, body);
      persistAndBroadcast('bp-stats'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/draft') {
      const action = validateDraftAction(state.draft, body, heroes);
      validatePreviewConfirmation(state.draft, body, action);
      body = { ...body, ...action };
      const { hero } = action;
      if (body.kind === 'ban' && state.bpStats.restoreOnBan) state.bpStats.display = [];
      const list = body.kind === 'ban' ? state.draft.bans[body.side] : state.draft.picks[body.side];
      list.push(hero); state.draft.history.push({ side: body.side, kind: body.kind, hero });
      normalizeDraftPreviews(state.draft, heroes);
      state.draft.backdrop = randomBackdrop(); advanceDraftTimer(state.draft, true);
      if (body.kind === 'ban') state.draft.presentation = { id: crypto.randomUUID(), type: 'ban', hero, side: body.side, backdrop: state.draft.backdrop, at: Date.now() };
      else state.draft.presentation = { id: crypto.randomUUID(), type: 'pick', hero, side: body.side, final: false, at: Date.now() };
      if (draftComplete()) { state.draft.timer = 0; state.draft.deadline = null; state.draft.presentation.final = true; state.draft.backdrop = randomBackdrop(); }
      state.draft.activeTeam = body.side === 'blue' ? 'red' : 'blue'; syncSequence(state.draft); addEvent(body.kind === 'ban' ? '禁用' : '选用', body.side, hero); persistAndBroadcast('draft'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/draft/undo') {
      const last = state.draft.history.at(-1);
      if (!last) throw new Error('暂无可撤回的BP操作');
      const list = last.kind === 'ban' ? state.draft.bans[last.side] : state.draft.picks[last.side];
      const index = list.lastIndexOf(last.hero);
      if (index < 0) throw new Error('未找到可撤回的英雄');
      state.draft.history.pop();
      clearDraftPreviews(state.draft);
      list.splice(index, 1); state.draft.activeTeam = last.side; resetDraftTimer(state.draft, true); state.draft.presentation = null;
      syncSequence(state.draft);
      state.draft.backdrop = randomBackdrop(); addEvent('撤回BP', last.side, `${last.kind === 'ban' ? '禁用' : '选用'} · ${last.hero}`);
      persistAndBroadcast('draft-undo'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/draft/appearance') {
      const brightness = body.banBackdropBrightness;
      if (!Number.isInteger(brightness) || brightness < 0 || brightness > 100) throw new Error('Ban 时空镜亮度请输入 0–100 的整数');
      state.draft.banBackdropBrightness = brightness;
      persistAndBroadcast('draft-appearance'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/draft/config') {
      if (state.draft.sequence) throw new Error('顺序模式的禁用数量由 Excel 决定，请修改顺序表或切回手动模式');
      const banCount = Math.min(5, Math.max(1, clampInteger(body.banCount, 4)));
      if (Object.values(state.draft.bans).some(list => list.length > banCount)) throw new Error('已有禁用英雄数量超过目标数量，请先撤回多余禁用');
      state.draft.banCount = banCount; addEvent('BP禁用数量调整', null, `每方 ${banCount} 个`); persistAndBroadcast('draft-config'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/draft/sequence/import') {
      const raw = String(body.dataBase64 || '').replace(/^data:.*;base64,/, '');
      if (!raw) throw new Error('请选择 BP 顺序 Excel 文件');
      const imported = parseXlsxDraftSequence(Buffer.from(raw, 'base64'));
      installSequence(state.draft, imported, body.fileName);
      clearDraftPreviews(state.draft);
      resetDraftTimer(state.draft, state.phase === 'draft');
      addEvent('导入BP顺序', null, `${imported.steps.length} 步 · 每方 ${imported.banCount} 个 Ban`);
      persistAndBroadcast('draft-sequence'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/draft/sequence/clear') {
      state.draft.sequence = null;
      clearDraftPreviews(state.draft);
      if (draftComplete()) { state.draft.timer = 0; state.draft.deadline = null; }
      else resetDraftTimer(state.draft, state.phase === 'draft');
      addEvent('BP切换手动模式', null, '保留本局禁选及历史');
      persistAndBroadcast('draft-sequence'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/draft/reset') { state.bpStats.display = []; const archived = resetDraft(state); resetDraftTimer(state.draft, state.phase === 'draft'); if (archived) addEvent('保存历史BP', null, `第 ${archived.number} 局`); persistAndBroadcast('draft-reset'); return sendJson(res, 200, { state }); }
    if (req.method === 'POST' && pathname === '/api/draft/history') {
      if (typeof body.show !== 'boolean') throw new Error('请指定是否展示历史BP');
      normalizeDraftHistory(state);
      if (body.show && !state.draftArchive.length) throw new Error('暂无历史BP，请先清空本局BP以保存选人');
      state.draft.showHistory = body.show;
      state.draft.historyPage = Math.max(0, Math.min(clampInteger(body.page ?? state.draft.historyPage), Math.ceil(state.draftArchive.length / 5) - 1));
      if (body.show) {
        if (state.phase !== 'draft' && !draftComplete()) resetDraftTimer(state.draft, true);
        state.phase = 'draft'; state.draft.backdrop ||= randomBackdrop();
      }
      persistAndBroadcast('draft-history'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/draft/history/clear') { clearDraftArchive(state); addEvent('清除全局BP', null, '历史选人已清除'); persistAndBroadcast('draft-history-clear'); return sendJson(res, 200, { state }); }
    if (req.method === 'POST' && pathname === '/api/import/excel') {
      const raw = String(body.dataBase64 || '').replace(/^data:.*;base64,/, ''); if (!raw) throw new Error('缺少 Excel 文件'); const { roster, metadata } = parseXlsxRoster(Buffer.from(raw, 'base64'));
      if (metadata.eventName) state.meta.eventName = metadata.eventName.slice(0, 50);
      if (metadata.roundName) state.meta.roundName = metadata.roundName.slice(0, 50);
      const identities = new Map(Object.values(state.teams).map(team => [team.name, team.historyId]));
      state.showdown = createShowdown();
      updateTeamFromImport('blue', roster[0], identities.get(roster[0].name)); if (roster[1]) updateTeamFromImport('red', roster[1], identities.get(roster[1].name)); state.postgame.players = [...state.teams.blue.players, ...state.teams.red.players]; addEvent('资料导入', null, `${roster.length} 支队伍`); persistAndBroadcast('excel-import'); return sendJson(res, 200, { imported: roster, metadata, state });
    }
    if (req.method === 'POST' && pathname === '/api/import/postgame-excel') {
      const raw = String(body.dataBase64 || '').replace(/^data:.*;base64,/, ''); if (!raw) throw new Error('缺少赛后 Excel 文件');
      const imported = parseXlsxPostgame(Buffer.from(raw, 'base64'));
      if (!imported.winner) throw new Error('赛后 Excel 的“胜方”无效，请填写“蓝方”或“红方”后重新导入');
      const roleNotices = alignRoles(imported,state.teams);
      if (imported.metadata['赛事名称']) state.meta.eventName = String(imported.metadata['赛事名称']).slice(0, 50);
      if (imported.metadata['对局名称']) state.meta.roundName = String(imported.metadata['对局名称']).slice(0, 50);
      state.live.blueKills = imported.blueKills; state.live.redKills = imported.redKills;
      state.live.blueGold = imported.players.filter(p => p.team === 'blue').reduce((sum, p) => sum + p.gold, 0);
      state.live.redGold = imported.players.filter(p => p.team === 'red').reduce((sum, p) => sum + p.gold, 0);
      const scoringSide = imported.winner;
      recordDraftWinner(state, scoringSide);
      state.teams[scoringSide].score = clampInteger(state.teams[scoringSide].score + 1);
      state.postgame = { winner: scoringSide, durationSec: imported.durationSec, players: imported.players, roleNotices };
      state.audioCue = null;
      state.mvp.confirmedId = null;
      refreshMvpCandidate();
      addEvent('赛后Excel导入', scoringSide, `${state.teams[scoringSide].name} 获胜 · ${imported.players.length} 名选手`); persistAndBroadcast('postgame-excel-import'); return sendJson(res, 200, { imported, state });
    }
    if (req.method === 'POST' && pathname === '/api/postgame') {
      if (!Array.isArray(body.players) || body.players.length < 2) throw new Error('需要至少两名选手的结算数据');
      state.postgame.players = body.players.map((p, index) => ({ ...player(p.id || `p${index}`, String(p.name || `选手${index + 1}`), String(p.role || '未设分路'), p.team === 'red' ? 'red' : 'blue', String(p.hero || '待定')), rating: number(p.rating), kills: clampInteger(p.kills), deaths: clampInteger(p.deaths), assists: clampInteger(p.assists), gold: clampInteger(p.gold), goldShare: normalizedShare(p.goldShare), damage: clampInteger(p.damage), damageShare: normalizedShare(p.damageShare), damageTaken: clampInteger(p.damageTaken), takenShare: normalizedShare(p.takenShare), participation: normalizedShare(p.participation), teamMvp: Boolean(p.teamMvp), confirmed: Boolean(p.confirmed) }));
      state.postgame.durationSec = clampInteger(body.durationSec ?? state.live.timeSec); state.postgame.winner = ['blue', 'red'].includes(body.winner) ? body.winner : state.postgame.winner;
      if (['blue', 'red'].includes(body.winner)) recordDraftWinner(state, body.winner);
      refreshMvpCandidate();
      persistAndBroadcast('postgame'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/mvp/art') {
      const asset = heroes.find(hero => hero.name === body.hero);
      if (!asset) throw new Error('未找到该英雄的素材');
      const config = MvpArt.validate(body.config);
      if (!asset[config.source]) throw new Error(config.source === 'poster' ? '该英雄没有海报，请选择半身像' : '该英雄没有半身像，请选择海报');
      state.mvpArtProfiles[asset.name] = config;
      persistAndBroadcast('mvp-art'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/mvp/confirm') {
      if (!['blue','red'].includes(state.postgame.winner)) throw new Error('请先确认本局胜方');
      const selected = state.postgame.players.find(p=>p.id===body.playerId);
      if (!selected) throw new Error('未找到MVP选手，请先导入赛后数据');
      if (selected.team!==state.postgame.winner) throw new Error('MVP只能选择本局胜方选手');
      state.mvp.confirmedId = selected.id; refreshMvpCandidate(); addEvent('MVP确认', selected.team, selected.name); persistAndBroadcast('mvp-confirm'); return sendJson(res, 200, { state });
    }
    if (req.method === 'POST' && pathname === '/api/replay') { const marker = { id: crypto.randomUUID(), at: new Date().toISOString(), clock: formatClock(state.live.timeSec), label: String(body.label || '精彩时刻').slice(0, 40), status: 'marked' }; state.replayMarkers.unshift(marker); state.replayMarkers = state.replayMarkers.slice(0, 30); addEvent('回放打点', null, marker.label); persistAndBroadcast('replay'); return sendJson(res, 200, { marker, state }); }
    if (req.method === 'POST' && pathname === '/api/reset') { const profiles = state.mvpArtProfiles, stats = { ...state.bpStats, display: [] }, { standbyStyle, standbyTeamGaps, closing } = state; state = createDefaultState(); state.closing = closing; state.mvpArtProfiles = profiles; state.bpStats = stats; state.standbyStyle = standbyStyle; state.standbyTeamGaps = standbyTeamGaps; persistAndBroadcast('reset'); return sendJson(res, 200, { state }); }
    return sendJson(res, 404, { error: '未找到接口' });
  } catch (error) { return sendJson(res, 400, { error: error.message || '请求失败' }); }
}

function staticFile(res, pathname) {
  const requested = pathname === '/' ? '/control.html' : pathname; const filePath = path.resolve(PUBLIC_DIR, `.${requested}`);
  if (!filePath.startsWith(PUBLIC_DIR)) return sendJson(res, 403, { error: '非法路径' });
  fs.readFile(filePath, (error, file) => {
    if (error) return sendJson(res, 404, { error: '页面不存在' });
    const type = filePath.endsWith('.html') ? 'text/html; charset=utf-8' : filePath.endsWith('.js') ? 'application/javascript; charset=utf-8' : filePath.endsWith('.css') ? 'text/css; charset=utf-8' : filePath.endsWith('.png') ? 'image/png' : 'application/octet-stream';
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }); res.end(file);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname === '/draft-idle-logo.png') {
    if (!fs.existsSync(DRAFT_IDLE_LOGO_FILE)) return sendJson(res, 404, { error: 'BP 校徽素材不存在' });
    res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(DRAFT_IDLE_LOGO_FILE).on('error', () => res.destroy()).pipe(res);
  }
  if (url.pathname === '/event-logo.png') {
    if (!fs.existsSync(EVENT_LOGO_FILE)) return sendJson(res, 404, { error: '赛事 Logo 不存在' });
    res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(EVENT_LOGO_FILE).on('error', () => res.destroy()).pipe(res);
  }
  if (url.pathname.startsWith('/hero-media/')) return serveMedia(req,res,url.pathname);
  if (url.pathname.startsWith('/backdrop-media/')) return serveBackdrop(req,res,url.pathname);
  if (url.pathname.startsWith('/music-media/')) return serveMusicMedia(req,res,url.pathname);
  if (url.pathname.startsWith('/api/')) return handleApi(req, res, url.pathname);
  return staticFile(res, url.pathname);
});

server.on('upgrade', (req, socket) => {
  refreshMatchups();
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`); if (url.pathname !== '/ws' || req.headers.upgrade?.toLowerCase() !== 'websocket') return socket.destroy();
  const key = req.headers['sec-websocket-key']; if (!key) return socket.destroy();
  const accept = crypto.createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
  socket.overlay = url.searchParams.get('surface') === 'overlay';
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`); sockets.add(socket); socket.write(websocketFrame({ type: 'state', reason: 'connected', state: socket.overlay ? overlayState(state) : state })); socket.on('close', () => sockets.delete(socket)); socket.on('error', () => sockets.delete(socket));
});

setInterval(() => {
  if (state.bpStats.display.some(card => card.expiresAt && card.expiresAt <= Date.now())) {
    state.bpStats.display = state.bpStats.display.filter(card => !card.expiresAt || card.expiresAt > Date.now());
    persistAndBroadcast('bp-stats');
  }
  if (state.phase === 'showdown' && state.showdown.revealed && !state.showdown.sequencePausedAt && refreshShowdownStage(state.showdown)) { persistAndBroadcast('showdown-stage'); return; }
  if (state.showdown.deadline && state.showdown.deadline <= Date.now()) { pauseShowdown(state.showdown); persistAndBroadcast('showdown-timeout'); }
}, 1000).unref();

if (require.main === module) server.listen(PORT, '0.0.0.0', () => console.log(`校园导播台已启动：http://127.0.0.1:${PORT}/control.html`));

module.exports = { createDefaultState, normalizeState, scoreMvp, mvpAxes, parseXlsxRoster, parseXlsxPostgame, parseXlsxDraftSequence, readZipEntries };
