(function attachFocusPreferences(root) {
  const DEFAULT_DAILY_GOAL_MINUTES = 100;
  const MAX_DAILY_GOAL_MINUTES = 720;

  function normalizeDailyGoalMinutes(value) {
    const minutes = Number(value);
    if (!Number.isFinite(minutes) || minutes <= 0) {
      return DEFAULT_DAILY_GOAL_MINUTES;
    }
    return Math.min(MAX_DAILY_GOAL_MINUTES, Math.max(1, Math.round(minutes)));
  }

  function normalizeFocusPreferences(preferences = {}) {
    return {
      dailyGoalMinutes: normalizeDailyGoalMinutes(preferences.dailyGoalMinutes),
      autoStartBreaks: preferences.autoStartBreaks === true,
      autoStartFocus: preferences.autoStartFocus === true,
    };
  }

  function nextAutomaticFocusCommand(snapshot, preferences = {}) {
    if (!snapshot || snapshot.status !== "waiting") return null;
    const normalized = normalizeFocusPreferences(preferences);
    if (snapshot.phase === "waiting-for-break" && normalized.autoStartBreaks) {
      return { name: "start-break", payload: {} };
    }
    if (snapshot.phase === "waiting-for-focus" && normalized.autoStartFocus) {
      return {
        name: "start",
        payload: {
          taskName: typeof snapshot.taskName === "string" ? snapshot.taskName : "",
        },
      };
    }
    return null;
  }

  const api = {
    DEFAULT_DAILY_GOAL_MINUTES,
    MAX_DAILY_GOAL_MINUTES,
    nextAutomaticFocusCommand,
    normalizeDailyGoalMinutes,
    normalizeFocusPreferences,
  };

  if (root) root.DeskpetFocusPreferences = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
