(function attachFocusTaskStore(root) {
  const MAX_TASKS = 200;
  const MAX_TITLE_LENGTH = 60;
  const MAX_ESTIMATED_POMODOROS = 20;

  function text(value, maxLength = MAX_TITLE_LENGTH) {
    return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
  }

  function integer(value, fallback, min, max) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, Math.round(number)));
  }

  function timestamp(value, fallback = 0) {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? Math.round(number) : fallback;
  }

  function normalizeTask(task) {
    if (!task || typeof task !== "object") return null;
    const id = text(task.id, 120);
    const title = text(task.title);
    if (!id || !title) return null;

    const createdAt = timestamp(task.createdAt);
    const updatedAt = timestamp(task.updatedAt, createdAt);
    const completed = task.completed === true;
    return {
      id,
      title,
      completed,
      estimatedPomodoros: integer(task.estimatedPomodoros, 1, 1, MAX_ESTIMATED_POMODOROS),
      completedPomodoros: integer(task.completedPomodoros, 0, 0, 9999),
      createdAt,
      updatedAt,
      completedAt: completed ? timestamp(task.completedAt, updatedAt) : null,
    };
  }

  function normalizeFocusTaskState(state = {}) {
    const tasks = [];
    const ids = new Set();
    const source = Array.isArray(state.tasks) ? state.tasks : [];
    for (const candidate of source) {
      const task = normalizeTask(candidate);
      if (!task || ids.has(task.id)) continue;
      ids.add(task.id);
      tasks.push(task);
      if (tasks.length >= MAX_TASKS) break;
    }

    const requestedId = text(state.currentTaskId, 120);
    const selected = tasks.find((task) => task.id === requestedId && !task.completed);
    return {
      tasks,
      currentTaskId: selected ? selected.id : "",
    };
  }

  function createFocusTaskState(initialState = {}) {
    return normalizeFocusTaskState(initialState);
  }

  function replaceTask(state, taskId, transform) {
    const normalized = normalizeFocusTaskState(state);
    let found = false;
    const tasks = normalized.tasks.map((task) => {
      if (task.id !== taskId) return task;
      found = true;
      return normalizeTask(transform(task)) || task;
    });
    return found
      ? normalizeFocusTaskState({ tasks, currentTaskId: normalized.currentTaskId })
      : normalized;
  }

  function addFocusTask(state, input = {}, options = {}) {
    const normalized = normalizeFocusTaskState(state);
    const title = text(input.title);
    if (!title) return normalized;
    const now = typeof options.now === "function" ? options.now : Date.now;
    const createId = typeof options.createId === "function"
      ? options.createId
      : () => `focus-task-${now()}-${Math.random().toString(16).slice(2)}`;
    const id = text(createId("focus-task"), 120);
    if (!id || normalized.tasks.some((task) => task.id === id)) return normalized;
    const createdAt = timestamp(now());
    const task = normalizeTask({
      id,
      title,
      completed: false,
      estimatedPomodoros: input.estimatedPomodoros,
      completedPomodoros: 0,
      createdAt,
      updatedAt: createdAt,
      completedAt: null,
    });
    const tasks = [...normalized.tasks.slice(-(MAX_TASKS - 1)), task];
    return {
      tasks,
      currentTaskId: options.select === false ? normalized.currentTaskId : task.id,
    };
  }

  function updateFocusTask(state, taskId, changes = {}, options = {}) {
    const now = typeof options.now === "function" ? options.now : Date.now;
    return replaceTask(state, text(taskId, 120), (task) => ({
      ...task,
      title: changes.title === undefined ? task.title : text(changes.title),
      estimatedPomodoros: changes.estimatedPomodoros === undefined
        ? task.estimatedPomodoros
        : changes.estimatedPomodoros,
      updatedAt: timestamp(now(), task.updatedAt),
    }));
  }

  function selectFocusTask(state, taskId) {
    const normalized = normalizeFocusTaskState(state);
    const id = text(taskId, 120);
    const selected = normalized.tasks.find((task) => task.id === id && !task.completed);
    return { ...normalized, currentTaskId: selected ? selected.id : "" };
  }

  function completeFocusTask(state, taskId, completed = true, options = {}) {
    const normalized = normalizeFocusTaskState(state);
    const id = text(taskId, 120);
    const now = typeof options.now === "function" ? options.now : Date.now;
    const changedAt = timestamp(now());
    const changed = replaceTask(normalized, id, (task) => ({
      ...task,
      completed: completed === true,
      completedAt: completed === true ? changedAt : null,
      updatedAt: changedAt,
    }));
    return completed === true && changed.currentTaskId === id
      ? { ...changed, currentTaskId: "" }
      : changed;
  }

  function deleteFocusTask(state, taskId) {
    const normalized = normalizeFocusTaskState(state);
    const id = text(taskId, 120);
    return {
      tasks: normalized.tasks.filter((task) => task.id !== id),
      currentTaskId: normalized.currentTaskId === id ? "" : normalized.currentTaskId,
    };
  }

  function clearCompletedFocusTasks(state) {
    const normalized = normalizeFocusTaskState(state);
    return {
      tasks: normalized.tasks.filter((task) => !task.completed),
      currentTaskId: normalized.currentTaskId,
    };
  }

  function incrementFocusTaskPomodoro(state, taskId, options = {}) {
    const now = typeof options.now === "function" ? options.now : Date.now;
    return replaceTask(state, text(taskId, 120), (task) => ({
      ...task,
      completedPomodoros: task.completedPomodoros + 1,
      updatedAt: timestamp(now(), task.updatedAt),
    }));
  }

  function currentFocusTask(state) {
    const normalized = normalizeFocusTaskState(state);
    return normalized.tasks.find((task) => task.id === normalized.currentTaskId) || null;
  }

  const api = {
    MAX_TASKS,
    addFocusTask,
    clearCompletedFocusTasks,
    completeFocusTask,
    createFocusTaskState,
    currentFocusTask,
    deleteFocusTask,
    incrementFocusTaskPomodoro,
    normalizeFocusTaskState,
    selectFocusTask,
    updateFocusTask,
  };

  if (root) root.DeskpetFocusTaskStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
