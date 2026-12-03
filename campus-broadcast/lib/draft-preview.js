const { randomUUID } = require('node:crypto');
const { validateDraftAction } = require('./draft-sequence');

function clearDraftPreviews(draft) { draft.previews = { blue: null, red: null }; }

// Hover choices are never added to picks/history and never own a timer/presentation.
function stageDraftPreview(draft, body, catalog) {
  if (body.kind !== undefined && body.kind !== 'pick') throw Error('预选只适用于选用阶段，不能预选禁用');
  const action = validateDraftAction(draft, { ...body, kind: 'pick' }, catalog);
  const preview = { id: randomUUID(), hero: action.hero, slot: draft.picks[action.side].length,
    sequenceId: draft.sequence?.id || null, stepIndex: draft.sequence ? draft.history.length : null };
  draft.previews ||= { blue: null, red: null };
  draft.previews[action.side] = preview;
  return action;
}

function cancelDraftPreview(draft, body) {
  const preview = draft.previews?.[body.side];
  if (!['blue', 'red'].includes(body.side) || !preview || preview.id !== body.previewId) throw Error('预选已更新，请按当前预选重新操作');
  draft.previews[body.side] = null;
}

function validatePreviewConfirmation(draft, body, action) {
  if (body.previewId === undefined) return; // Original direct Ban/Pick path is unchanged.
  const preview = draft.previews?.[action.side];
  if (action.kind !== 'pick' || !preview || preview.id !== body.previewId || preview.hero !== action.hero || preview.slot !== draft.picks[action.side].length) throw Error('预选已更新或取消，请核对后重新锁定');
}

// Used after a committed action and on reload. A preview never reserves a hero;
// if the other team locks/bans it, or the ordered step changes, it disappears.
function normalizeDraftPreviews(draft, catalog) {
  const previous = draft.previews;
  clearDraftPreviews(draft);
  for (const side of ['blue', 'red']) {
    const preview = previous?.[side];
    if (!preview || typeof preview.id !== 'string' || preview.slot !== draft.picks[side].length || preview.sequenceId !== (draft.sequence?.id || null)) continue;
    if (draft.sequence && preview.stepIndex !== draft.history.length) continue;
    try {
      const action = validateDraftAction(draft, { side, kind: 'pick', hero: preview.hero, sequenceId: preview.sequenceId, stepIndex: preview.stepIndex }, catalog);
      draft.previews[side] = { id: preview.id, hero: action.hero, slot: preview.slot, sequenceId: preview.sequenceId, stepIndex: preview.stepIndex };
    } catch { /* Obsolete or now-illegal preview: keep the confirmed BP intact. */ }
  }
}

module.exports = { clearDraftPreviews, stageDraftPreview, cancelDraftPreview, validatePreviewConfirmation, normalizeDraftPreviews };
