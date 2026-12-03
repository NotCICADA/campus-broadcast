const { randomUUID } = require('node:crypto');
const { syncSequence } = require('./draft-sequence');
const { resetDraftTimer } = require('./draft-timer');

function normalizeDraftHistory(state) {
  state.draftArchive = Array.isArray(state.draftArchive) ? state.draftArchive : [];
  for (const side of ['blue', 'red']) state.teams[side].historyId ||= randomUUID();
  state.draft.showHistory = Boolean(state.draft.showHistory);
  state.draft.historyPage = Math.max(0, Math.min(Number(state.draft.historyPage) || 0, Math.ceil(state.draftArchive.length / 5) - 1));
}

function archiveDraft(state) {
  normalizeDraftHistory(state);
  if (!['blue', 'red'].some(side => state.draft.picks[side].length)) return null;
  const teams = ['blue', 'red'].map(side => ({
    id: state.teams[side].historyId,
    name: state.teams[side].name,
    side,
    picks: state.draft.picks[side].map((hero, index) => ({
      hero,
      role: state.teams[side].players[index]?.role || '',
      playerName: state.teams[side].players[index]?.name || ''
    }))
  }));
  const record = { id: randomUUID(), number: (state.draftArchive.at(-1)?.number || 0) + 1, savedAt: new Date().toISOString(), teams, winnerTeamId: state.draft.winnerTeamId || null, winnerSource: state.draft.winnerSource || null };
  state.draftArchive.push(record);
  return record;
}

// Store team identity, never a side: the next game may exchange red and blue.
function recordDraftWinner(state, side, source = 'confirmed') {
  if (!['blue', 'red'].includes(side)) return;
  normalizeDraftHistory(state);
  const winnerTeamId = state.teams[side].historyId;
  let target;
  if (['blue', 'red'].some(s => state.draft.picks[s].length)) target = state.draft;
  else if (!['blue', 'red'].some(s => state.draft.bans[s].length) && !state.draft.history.length) {
    // Also support confirmation just after archiving, before the next BP starts.
    const last = state.draftArchive.at(-1);
    if (last && ['blue', 'red'].every(s => last.teams.some(t => t.id === state.teams[s].historyId))) target = last;
  }
  if (!target || (source === 'score' && target.winnerSource === 'confirmed')) return;
  target.winnerTeamId = winnerTeamId;
  target.winnerSource = source;
}

function recordDraftScoreChange(state, previous) {
  const delta = side => state.teams[side].score - previous[side];
  const side = delta('blue') === 1 && delta('red') === 0 ? 'blue'
    : delta('red') === 1 && delta('blue') === 0 ? 'red' : null;
  if (side) recordDraftWinner(state, side, 'score');
}

function resetDraft(state) {
  const archived = archiveDraft(state);
  state.draft = { timer: 30, deadline: null, banCount: state.draft.banCount, banBackdropBrightness: state.draft.banBackdropBrightness ?? 85, sequence: state.draft.sequence ? { ...state.draft.sequence, id: randomUUID() } : null, activeTeam: 'blue', bans: { blue: [], red: [] }, picks: { blue: [], red: [] }, previews: { blue: null, red: null }, history: [], backdrop: null, presentation: null, showHistory: false, historyPage: 0 };
  syncSequence(state.draft);
  resetDraftTimer(state.draft);
  return archived;
}

function clearDraftArchive(state) {
  state.draftArchive = [];
  state.draft.showHistory = false;
  state.draft.historyPage = 0;
}

function swapDraftSides(draft) {
  for (const key of ['picks', 'bans']) [draft[key].blue, draft[key].red] = [draft[key].red, draft[key].blue];
  const flip = side => side === 'blue' ? 'red' : 'blue';
  draft.activeTeam = flip(draft.activeTeam);
  draft.history = draft.history.map(action => ({ ...action, side: flip(action.side) }));
  if (draft.presentation?.side) draft.presentation.side = flip(draft.presentation.side);
}

module.exports = { normalizeDraftHistory, archiveDraft, resetDraft, clearDraftArchive, swapDraftSides, recordDraftWinner, recordDraftScoreChange };
