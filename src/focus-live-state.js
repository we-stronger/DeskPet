const PHASES = new Set([
  "idle",
  "focus",
  "short-break",
  "long-break",
  "waiting-for-break",
  "waiting-for-focus",
]);
const STATUSES = new Set(["idle", "running", "paused", "waiting"]);
const SIMPLE_ACTIONS = new Set([
  "primary",
  "start",
  "togglePause",
  "pause",
  "resume",
  "startBreak",
  "skipBreak",
  "end",
  "reset",
]);

function boundedText(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function nonNegative(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
}

function whole(value, fallback = 0) {
  return Math.round(nonNegative(value, fallback));
}

function normalizeFocusLiveState(value = {}) {
  const state = value && typeof value === "object" ? value : {};
  const roundsBeforeLongBreak = whole(state.roundsBeforeLongBreak, 4);
  const dailyGoalMinutes = whole(state.dailyGoalMinutes, 100);
  return {
    phase: PHASES.has(state.phase) ? state.phase : "idle",
    status: STATUSES.has(state.status) ? state.status : "idle",
    taskId: state.taskId == null ? "" : boundedText(String(state.taskId), 120),
    taskTitle: boundedText(state.taskTitle, 60),
    remainingMs: whole(state.remainingMs),
    plannedDurationMs: whole(state.plannedDurationMs),
    completedFocusRounds: whole(state.completedFocusRounds),
    roundsBeforeLongBreak: roundsBeforeLongBreak > 0 ? roundsBeforeLongBreak : 4,
    todayFocusMinutes: whole(state.todayFocusMinutes),
    dailyGoalMinutes: dailyGoalMinutes > 0 ? dailyGoalMinutes : 100,
    ...(Number.isFinite(state.nextDurationMs) && state.nextDurationMs > 0 ? { nextDurationMs: whole(state.nextDurationMs) } : {}),
    ...(["short-break", "long-break"].includes(state.suggestedBreakPhase) ? { suggestedBreakPhase: state.suggestedBreakPhase } : {}),
    ...(Number.isFinite(state.todayFocusCount) ? { todayFocusCount: whole(state.todayFocusCount) } : {}),
  };
}

function createFocusLiveSnapshot(value = {}, connected = false) {
  return {
    ...normalizeFocusLiveState(value),
    connected: connected === true,
  };
}

function normalizeFocusHostControl(value = {}) {
  if (!value || typeof value !== "object") return null;
  const action = boundedText(value.action, 32);
  if (action === "start" && value.durationMinutes !== undefined) {
    const durationMinutes = value.durationMinutes;
    return Number.isInteger(durationMinutes) && durationMinutes >= 1 && durationMinutes <= 180
      ? { action, durationMinutes } : null;
  }
  if (SIMPLE_ACTIONS.has(action)) return {
    action,
    ...(["end", "reset"].includes(action) && value.confirmed === true ? { confirmed: true } : {}),
  };
  if (action === "selectTask") {
    const taskId = boundedText(value.taskId, 120);
    return taskId ? { action, taskId } : null;
  }
  if (action === "createTask") {
    const title = boundedText(value.title, 60);
    if (!title) return null;
    const estimate = Math.round(nonNegative(value.estimatedPomodoros, 1));
    return {
      action,
      title,
      estimatedPomodoros: Math.min(20, Math.max(1, estimate)),
    };
  }
  return null;
}

module.exports = {
  createFocusLiveSnapshot,
  normalizeFocusHostControl,
  normalizeFocusLiveState,
};
