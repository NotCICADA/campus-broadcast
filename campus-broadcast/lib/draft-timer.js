const DRAFT_SECONDS = 30;
const MAX_DRAFT_SECONDS = 600;

function draftStepSeconds(draft) {
  const steps = draft.sequence?.steps;
  let index = draft.history?.length || 0;
  // Adjacent picks by the same side form one turn, timed from its first row.
  while (index > 0 && steps?.[index]?.kind === 'pick' && steps[index - 1]?.kind === 'pick' && steps[index].side === steps[index - 1].side) index--;
  const seconds = steps?.[index]?.durationSec;
  return Number.isInteger(seconds) && seconds >= 1 && seconds <= MAX_DRAFT_SECONDS ? seconds : DRAFT_SECONDS;
}

function remainingDraftTime(draft, now = Date.now()) {
  return draft.deadline === null || draft.deadline === undefined
    ? draft.timer
    : Math.max(0, Math.ceil((draft.deadline - now) / 1000));
}

function pauseDraftTimer(draft, now = Date.now()) {
  draft.timer = remainingDraftTime(draft, now);
  draft.deadline = null;
}

function startDraftTimer(draft, now = Date.now()) {
  if (draft.deadline === null && draft.timer > 0) draft.deadline = now + draft.timer * 1000;
}

function resetDraftTimer(draft, running = false, now = Date.now()) {
  draft.timerDurationSec = draftStepSeconds(draft);
  draft.timer = draft.timerDurationSec;
  draft.deadline = running ? now + draft.timer * 1000 : null;
}

// Called after a confirmed action has been appended to history.
function advanceDraftTimer(draft, running = false, now = Date.now()) {
  const index = draft.history?.length || 0;
  const previous = draft.sequence?.steps[index - 1], next = draft.sequence?.steps[index];
  if (previous?.kind === 'pick' && next?.kind === 'pick' && previous.side === next.side) {
    draft.timerDurationSec = draftStepSeconds(draft);
    return; // Preserve the deadline, including an expired or paused shared clock.
  }
  resetDraftTimer(draft, running, now);
}

function normalizeDraftTimer(draft, now = Date.now()) {
  const timer = Number(draft.timer);
  const seconds = draftStepSeconds(draft);
  draft.timerDurationSec = seconds;
  draft.timer = Number.isFinite(timer) ? Math.min(seconds, Math.max(0, Math.round(timer))) : seconds;
  const deadline = Number(draft.deadline);
  draft.deadline = draft.deadline == null || !Number.isFinite(deadline) || deadline <= 0 ? null : deadline;
  if (draft.deadline !== null && draft.deadline <= now) {
    draft.timer = 0;
    draft.deadline = null;
  }
  return draft;
}

module.exports = { DRAFT_SECONDS, MAX_DRAFT_SECONDS, draftStepSeconds, remainingDraftTime, pauseDraftTimer, startDraftTimer, resetDraftTimer, advanceDraftTimer, normalizeDraftTimer };
