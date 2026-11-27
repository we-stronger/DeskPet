const {
  MAX_TASKS,
  addFocusTask,
  clearCompletedFocusTasks,
  completeFocusTask,
  deleteFocusTask,
  incrementFocusTaskPomodoro,
  normalizeFocusTaskState,
  selectFocusTask,
  updateFocusTask,
} = require("../renderer/focus-task-store");

const ACTIONS = new Set([
  "create",
  "update",
  "select",
  "plan-next",
  "complete",
  "reopen",
  "delete",
  "clear-completed",
  "clear-records",
  "increment-progress",
]);

const LOCKED_ACTIONS = new Set([
  "update",
  "select",
  "complete",
  "reopen",
  "delete",
  "clear-completed",
  "clear-records",
]);

function cloneEntries(entries) {
  return entries.map((entry) => ({ ...entry }));
}

function workspaceFromSettings(settings) {
  return {
    tasks: cloneEntries(Array.isArray(settings.focusTasks) ? settings.focusTasks : []),
    currentTaskId: typeof settings.currentFocusTaskId === "string"
      ? settings.currentFocusTaskId
      : "",
    records: cloneEntries(Array.isArray(settings.focusRecords) ? settings.focusRecords : []),
    dailyGoalMinutes: settings.focusDailyGoalMinutes,
    ...(Number.isInteger(settings.focusDurationMinutes) ? { focusDurationMinutes: settings.focusDurationMinutes } : {}),
  };
}

function isActiveFocusSession(liveState) {
  return ["focus", "short-break", "long-break"].includes(liveState?.phase)
    && (liveState.status === "running" || liveState.status === "paused");
}

function normalizedTaskId(value) {
  return typeof value === "string" ? value.trim().slice(0, 120) : "";
}

function normalizedTransitionKey(value) {
  return typeof value === "string" ? value.trim().slice(0, 240) : "";
}

function validTitle(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isSettingsObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function completedProgressRecord(value, taskId, transitionKey) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const plannedDurationMs = Number(value.plannedDurationMs);
  const actualDurationMs = Number(value.actualDurationMs);
  const focusDurationMs = Number(value.focusDurationMs);
  const startedAt = Number(value.startedAt);
  if (value.transitionKey !== transitionKey
    || value.taskId !== taskId
    || value.phase !== "focus"
    || value.result !== "completed"
    || typeof value.id !== "string" || !value.id
    || typeof value.sessionId !== "string" || !value.sessionId
    || !Number.isFinite(plannedDurationMs) || plannedDurationMs <= 0
    || !Number.isFinite(actualDurationMs) || actualDurationMs < 0
    || !Number.isFinite(focusDurationMs) || focusDurationMs < 0
    || !Number.isFinite(startedAt)
    || typeof value.completedAt !== "string" || !Number.isFinite(Date.parse(value.completedAt))) {
    return null;
  }
  return { ...value };
}

function reconcileFocusProgress(settings, now = Date.now) {
  const tasks = new Map((settings.focusTasks || []).map(task => [task.id, task]));
  const transitions = new Set(settings.focusProgressTransitions || []);
  let changed = false;
  for (const record of settings.focusRecords || []) {
    const key = normalizedTransitionKey(record?.transitionKey);
    const task = tasks.get(record?.taskId);
    if (!key || !task || transitions.has(key) || !completedProgressRecord(record, task.id, key)) continue;
    tasks.set(task.id, { ...task, completedPomodoros: Math.min(9999, task.completedPomodoros + 1), updatedAt: now() });
    transitions.add(key);
    changed = true;
  }
  return changed ? {
    ...settings,
    focusTasks: [...tasks.values()],
    focusProgressTransitions: [...transitions].slice(-500),
  } : settings;
}

function createFocusCenterService({
  getSettings,
  getLiveState,
  persistSettings,
  normalizeSettings,
  notifySettingsChanged = () => {},
  now = Date.now,
  createId,
}) {
  for (const dependency of [getSettings, getLiveState, persistSettings, normalizeSettings, now]) {
    if (typeof dependency !== "function") {
      throw new TypeError("Focus center service dependencies must be functions");
    }
  }
  if (typeof notifySettingsChanged !== "function") {
    throw new TypeError("notifySettingsChanged must be a function");
  }
  if (createId !== undefined && typeof createId !== "function") {
    throw new TypeError("createId must be a function");
  }
  const appliedProgressTransitions = new Set();

  function snapshot() {
    return workspaceFromSettings(normalizeSettings(getSettings()));
  }

  function commitSession({ session, records } = {}) {
    if ((session !== null && !isSettingsObject(session)) || !Array.isArray(records)) {
      return { success: false, error: "invalid-session" };
    }
    const current = normalizeSettings(getSettings());
    if (session && current.focusSession?.sessionId === session.sessionId
      && current.focusSession.revision > session.revision) {
      return { success: false, error: "stale-session" };
    }
    const normalized = normalizeSettings({ ...current, focusSession: session, focusRecords: records });
    if (session && !normalized.focusSession) return { success: false, error: "invalid-session" };
    const next = reconcileFocusProgress(normalized, now);
    const saved = persistSettings(next) || next;
    try {
      notifySettingsChanged(saved, { syncPet: false });
      return { success: true };
    } catch (_error) {
      return { success: true, warning: "notification-failed" };
    }
  }

  function execute(input) {
    const action = input && typeof input === "object" ? input.action : "";
    if (!ACTIONS.has(action)) {
      return { success: false, error: "invalid-action" };
    }

    const activeSession = isActiveFocusSession(getLiveState());
    if (activeSession && LOCKED_ACTIONS.has(action)) {
      return { success: false, error: "active-session-locked" };
    }

    if (action === "create" && !validTitle(input.title)) {
      return { success: false, error: "invalid-title" };
    }
    if (action === "update" && input.title !== undefined && !validTitle(input.title)) {
      return { success: false, error: "invalid-title" };
    }
    const transitionKey = action === "increment-progress"
      ? normalizedTransitionKey(input.transitionKey)
      : "";
    if (action === "increment-progress" && !transitionKey) {
      return { success: false, error: "invalid-transition" };
    }
    const settings = normalizeSettings(getSettings());
    const persistedProgressTransitions = Array.isArray(settings.focusProgressTransitions)
      ? settings.focusProgressTransitions
      : [];
    if (transitionKey && (
      appliedProgressTransitions.has(transitionKey)
      || persistedProgressTransitions.includes(transitionKey)
    )) {
      return {
        success: true,
        duplicate: true,
        workspace: workspaceFromSettings(settings),
      };
    }
    const progressTaskId = action === "increment-progress" ? normalizedTaskId(input.taskId) : "";
    const existingProgressRecord = transitionKey
      ? (Array.isArray(settings.focusRecords) ? settings.focusRecords : [])
          .find((record) => record?.transitionKey === transitionKey)
      : null;
    const progressRecord = transitionKey
      ? completedProgressRecord(existingProgressRecord || input.record, progressTaskId, transitionKey)
      : null;
    if (action === "increment-progress" && !progressRecord) {
      return { success: false, error: "invalid-record" };
    }
    const initialState = normalizeFocusTaskState({
      tasks: settings.focusTasks,
      currentTaskId: settings.currentFocusTaskId,
    });
    let nextState = initialState;
    let records = Array.isArray(settings.focusRecords) ? settings.focusRecords : [];

    if (action === "create") {
      if (initialState.tasks.length >= MAX_TASKS) {
        return { success: false, error: "task-limit-reached" };
      }
      nextState = addFocusTask(initialState, {
        title: input.title,
        estimatedPomodoros: input.estimatedPomodoros,
      }, {
        now,
        createId,
        select: !activeSession,
      });
    } else if (action === "clear-completed") {
      if (!initialState.tasks.some((entry) => entry.completed)) {
        return { success: false, error: "no-change" };
      }
      nextState = clearCompletedFocusTasks(initialState);
    } else if (action === "clear-records") {
      if (records.length === 0) {
        return { success: false, error: "no-change" };
      }
      records = [];
    } else {
      const taskId = normalizedTaskId(input.taskId);
      if (action === "select" && !taskId) {
        if (!initialState.currentTaskId) {
          return { success: false, error: "no-change" };
        }
        nextState = selectFocusTask(initialState, "");
      } else {
        const currentTask = initialState.tasks.find((entry) => entry.id === taskId);
        if (!currentTask) {
          return { success: false, error: "task-not-found" };
        }

        if (action === "update") {
          nextState = updateFocusTask(initialState, taskId, {
            title: input.title,
            estimatedPomodoros: input.estimatedPomodoros,
          }, { now });
          const updatedTask = nextState.tasks.find((entry) => entry.id === taskId);
          if (updatedTask.title === currentTask.title
            && updatedTask.estimatedPomodoros === currentTask.estimatedPomodoros) {
            return { success: false, error: "no-change" };
          }
        } else if (action === "select" || action === "plan-next") {
          if (currentTask.completed || initialState.currentTaskId === taskId) {
            return { success: false, error: "no-change" };
          }
          nextState = selectFocusTask(initialState, taskId);
        } else if (action === "complete") {
          if (currentTask.completed) {
            return { success: false, error: "no-change" };
          }
          nextState = completeFocusTask(initialState, taskId, true, { now });
        } else if (action === "reopen") {
          if (!currentTask.completed) {
            return { success: false, error: "no-change" };
          }
          nextState = completeFocusTask(initialState, taskId, false, { now });
        } else if (action === "delete") {
          nextState = deleteFocusTask(initialState, taskId);
        } else if (action === "increment-progress") {
          nextState = incrementFocusTaskPomodoro(initialState, taskId, { now });
          if (!existingProgressRecord) records = [...records, progressRecord].slice(-500);
        }
      }
    }

    const taskStateChanged = JSON.stringify(nextState) !== JSON.stringify(initialState);
    const recordsChanged = records !== settings.focusRecords;
    if (!taskStateChanged && !recordsChanged) {
      return { success: false, error: "no-change" };
    }

    const nextSettings = {
      ...settings,
      focusTasks: nextState.tasks,
      currentFocusTaskId: nextState.currentTaskId,
      focusRecords: records,
      focusProgressTransitions: transitionKey
        ? [...persistedProgressTransitions, transitionKey].slice(-500)
        : persistedProgressTransitions,
    };
    const persistedSettings = persistSettings(nextSettings);
    const finalSettings = isSettingsObject(persistedSettings)
      ? persistedSettings
      : normalizeSettings(nextSettings);
    const result = {
      success: true,
      workspace: workspaceFromSettings(finalSettings),
    };
    if (transitionKey) appliedProgressTransitions.add(transitionKey);
    try {
      notifySettingsChanged(finalSettings);
    } catch (_error) {
      result.warning = "notification-failed";
    }
    return result;
  }

  return { commitSession, execute, snapshot };
}

module.exports = { createFocusCenterService, reconcileFocusProgress };
