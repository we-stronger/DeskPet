(function attachFocusCenterView(root) {
  const { describeFocusTiming } = typeof module !== "undefined" && module.exports
    ? require("./focus-statistics") : root.DeskpetFocusStatistics;
  const ACTIVE_PHASES = new Set(["focus", "short-break", "long-break"]);
  const BREAK_PHASES = new Set(["short-break", "long-break"]);
  const MAX_DURATION_MS = 24 * 60 * 60 * 1000;
  const MAX_DAILY_GOAL_MINUTES = 720;
  const MAX_DAILY_MINUTES = 24 * 60;
  const MAX_COUNT = 9999;
  const MAX_TASKS = 200;
  const MAX_RECORDS = 500;
  const MAX_ESTIMATED_POMODOROS = 20;
  const WORKSPACE_MUTATIONS = new Set([
    "create",
    "select",
    "plan-next",
    "update",
    "complete",
    "reopen",
    "delete",
    "clear-completed",
    "clear-records",
    "task:create",
    "task:select",
    "task:update",
    "task:complete",
    "task:reopen",
    "task:delete",
    "task:clear-completed",
    "task:clear-records",
    "history:clear",
  ]);

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function clampNumber(value, options = {}) {
    const min = Number.isFinite(options.min) ? options.min : 0;
    const max = Number.isFinite(options.max) ? Math.max(min, options.max) : Number.MAX_SAFE_INTEGER;
    const fallback = Number.isFinite(options.fallback) ? options.fallback : min;
    const number = Number(value);
    if (!Number.isFinite(number)) return Math.min(max, Math.max(min, fallback));
    const normalized = options.integer === true ? Math.round(number) : number;
    return Math.min(max, Math.max(min, normalized));
  }

  function nonNegative(value, fallback = 0, max = Number.MAX_SAFE_INTEGER) {
    return clampNumber(value, { fallback, min: 0, max });
  }

  function boundedText(value, maxLength) {
    return typeof value === "string" ? value.slice(0, maxLength) : "";
  }

  function isWorkspaceMutationPending(value) {
    return WORKSPACE_MUTATIONS.has(typeof value === "string" ? value.trim() : "");
  }

  function normalizeTask(task) {
    if (!task || typeof task !== "object" || Array.isArray(task)) return null;
    return {
      ...task,
      id: boundedText(task.id, 120),
      title: boundedText(task.title, 60),
      completed: task.completed === true,
      estimatedPomodoros: clampNumber(task.estimatedPomodoros, {
        fallback: 1,
        min: 1,
        max: MAX_ESTIMATED_POMODOROS,
        integer: true,
      }),
      completedPomodoros: clampNumber(task.completedPomodoros, {
        fallback: 0,
        min: 0,
        max: MAX_COUNT,
        integer: true,
      }),
    };
  }

  function normalizeLiveState(value) {
    const state = value && typeof value === "object" && !Array.isArray(value) ? value : {};
    return {
      phase: boundedText(state.phase, 32) || "idle",
      status: boundedText(state.status, 32) || "idle",
      taskId: boundedText(state.taskId, 120),
      taskTitle: boundedText(state.taskTitle, 60),
      remainingMs: clampNumber(state.remainingMs, { max: MAX_DURATION_MS, integer: true }),
      plannedDurationMs: clampNumber(state.plannedDurationMs, { max: MAX_DURATION_MS, integer: true }),
      nextDurationMs: clampNumber(state.nextDurationMs, { max: MAX_DURATION_MS, integer: true }),
      suggestedBreakPhase: boundedText(state.suggestedBreakPhase, 32),
      completedFocusRounds: clampNumber(state.completedFocusRounds, { max: MAX_COUNT, integer: true }),
      roundsBeforeLongBreak: clampNumber(state.roundsBeforeLongBreak, {
        fallback: 4,
        min: 1,
        max: MAX_COUNT,
        integer: true,
      }),
      todayFocusMinutes: clampNumber(state.todayFocusMinutes, {
        max: MAX_DAILY_MINUTES,
        integer: true,
      }),
      dailyGoalMinutes: clampNumber(state.dailyGoalMinutes, {
        fallback: 100,
        min: 1,
        max: MAX_DAILY_GOAL_MINUTES,
        integer: true,
      }),
    };
  }

  function formatRemaining(value) {
    const milliseconds = clampNumber(value, { max: MAX_DURATION_MS, integer: true });
    const totalSeconds = Math.ceil(milliseconds / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    if (hours > 0) {
      return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    }
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  function primaryFocusControl(state = {}) {
    const phase = state.phase || "idle";
    const paused = state.status === "paused";
    const isBreak = BREAK_PHASES.has(phase);
    if (phase === "waiting-for-break") {
      return { action: "startBreak", label: "开始休息", icon: "☕" };
    }
    if (phase === "waiting-for-focus") {
      return { action: "start", label: "开始下一轮", icon: "▶" };
    }
    if (paused && ACTIVE_PHASES.has(phase)) {
      return { action: "resume", label: isBreak ? "继续休息" : "继续", icon: "▶" };
    }
    if (ACTIVE_PHASES.has(phase)) {
      return { action: "pause", label: isBreak ? "暂停休息" : "暂停", icon: "Ⅱ" };
    }
    return { action: "start", label: "开始专注", icon: "▶" };
  }

  function phaseText(state = {}) {
    if (state.status === "paused") return BREAK_PHASES.has(state.phase) ? "休息已暂停" : "专注已暂停";
    if (state.phase === "focus") return "专注中";
    if (state.phase === "short-break") return "短休息";
    if (state.phase === "long-break") return "长休息";
    if (state.phase === "waiting-for-break") return "本轮已完成";
    if (state.phase === "waiting-for-focus") return "休息已完成";
    return "准备专注";
  }

  function recordResult(record = {}) {
    return record.result || record.outcome || "";
  }

  function recordTime(record = {}) {
    const candidates = [record.endedAt, record.completedAt, record.startedAt];
    for (const value of candidates) {
      if (value === undefined || value === null || value === "") continue;
      const timestamp = typeof value === "number" ? value : Date.parse(value);
      if (Number.isFinite(timestamp)) return timestamp;
    }
    return null;
  }

  function recordDuration(record = {}) {
    return clampNumber(
      record.actualDurationMs ?? record.durationMs ?? record.focusDurationMs,
      { max: MAX_DURATION_MS },
    );
  }

  function dateKey(timestamp) {
    const date = new Date(timestamp);
    if (!Number.isFinite(date.getTime())) return "";
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function startOfDay(timestamp) {
    const date = new Date(timestamp);
    date.setHours(0, 0, 0, 0);
    return date.getTime();
  }

  function buildTrend(records, now) {
    const dated = records
      .map((record) => ({ record, timestamp: recordTime(record) }))
      .filter((entry) => Number.isFinite(entry.timestamp));
    if (!dated.length) return [];

    const totals = new Map();
    for (const { record, timestamp } of dated) {
      if (record.phase !== "focus" || recordResult(record) !== "completed") continue;
      const key = dateKey(timestamp);
      totals.set(key, (totals.get(key) || 0) + recordDuration(record) / 60_000);
    }

    const today = new Date(startOfDay(now));
    return Array.from({ length: 7 }, (_unused, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - (6 - index));
      const timestamp = date.getTime();
      const key = dateKey(timestamp);
      return {
        key,
        date: `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}`,
        minutes: clampNumber(totals.get(key), { max: MAX_DAILY_MINUTES, integer: true }),
      };
    });
  }

  function completedStreak(records, now) {
    const completedDays = new Set(records
      .filter((record) => record.phase === "focus" && recordResult(record) === "completed")
      .map(recordTime)
      .filter(Number.isFinite)
      .map(dateKey));
    if (!completedDays.size) return 0;

    const cursor = new Date(startOfDay(now));
    if (!completedDays.has(dateKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1);
    let streak = 0;
    while (streak < MAX_COUNT && completedDays.has(dateKey(cursor.getTime()))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  function createFocusCenterViewModel(input = {}) {
    const source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
    const workspaceSource = source.workspace && typeof source.workspace === "object" && !Array.isArray(source.workspace)
      ? source.workspace
      : {};
    const tasks = Array.isArray(workspaceSource.tasks)
      ? workspaceSource.tasks.map(normalizeTask).filter(Boolean).slice(0, MAX_TASKS)
      : [];
    const records = Array.isArray(workspaceSource.records)
      ? workspaceSource.records
        .filter((record) => record && typeof record === "object" && !Array.isArray(record))
        .slice(-MAX_RECORDS)
      : [];
    const workspace = {
      tasks,
      records,
      currentTaskId: boundedText(workspaceSource.currentTaskId, 120),
      focusDurationMinutes: clampNumber(workspaceSource.focusDurationMinutes, { fallback: 25, min: 1, max: 180, integer: true }),
      dailyGoalMinutes: clampNumber(workspaceSource.dailyGoalMinutes, {
        fallback: 100,
        min: 1,
        max: MAX_DAILY_GOAL_MINUTES,
        integer: true,
      }),
    };
    const liveState = normalizeLiveState(source.liveState);
    const activeTasks = tasks.filter((task) => task.completed !== true);
    const completedTasks = tasks.filter((task) => task.completed === true);
    const locked = ["focus", "short-break", "long-break"].includes(liveState.phase)
      && (liveState.status === "running" || liveState.status === "paused");
    const nextTaskId = workspace.currentTaskId;
    const selectedTaskId = locked ? liveState.taskId : (nextTaskId || liveState.taskId);
    const selectedTask = activeTasks.find((task) => String(task.id) === selectedTaskId) || null;
    const requestedGoal = source.liveState && typeof source.liveState === "object"
      ? source.liveState.dailyGoalMinutes
      : undefined;
    const goalMinutes = clampNumber(requestedGoal ?? workspace.dailyGoalMinutes, {
      fallback: 100,
      min: 1,
      max: MAX_DAILY_GOAL_MINUTES,
      integer: true,
    });
    const todayMinutes = liveState.todayFocusMinutes;
    const now = Number.isFinite(Number(source.now)) ? Number(source.now) : Date.now();
    const todayKey = dateKey(now);
    const todayRecords = records.filter((record) => dateKey(recordTime(record)) === todayKey);

    const pendingOperation = typeof source.pendingOperation === "string"
      ? source.pendingOperation.trim()
      : "";
    return {
      workspace,
      liveState,
      connected: source.connected === true,
      pendingOperation,
      workspacePending: Boolean(pendingOperation),
      editingTask: source.editingTask || null,
      activeTasks,
      completedTasks,
      selectedTask,
      selectedTaskId,
      nextTaskId,
      locked,
      primary: primaryFocusControl(liveState),
      goalMinutes,
      goalProgress: Math.min(100, Math.max(0, Math.round((todayMinutes / goalMinutes) * 100))),
      metrics: {
        todayMinutes,
        completedFocusCount: Math.min(MAX_COUNT, todayRecords.filter((record) => record.phase === "focus" && recordResult(record) === "completed").length),
        streak: completedStreak(records, now),
        interruptedCount: Math.min(MAX_COUNT, todayRecords.filter((record) => record.phase === "focus" && recordResult(record) === "interrupted").length),
      },
      trend: buildTrend(records, now),
      records,
    };
  }

  function disabledAttribute(disabled) {
    return disabled ? " disabled" : "";
  }

  function renderTaskList(tasks, options = {}) {
    const entries = Array.isArray(tasks) ? tasks.filter(Boolean) : [];
    const completed = options.completed === true;
    const emptyText = completed ? "还没有完成的任务" : "还没有进行中的任务";
    if (!entries.length) return `<p class="focus-empty">${emptyText}</p>`;

    const locked = options.locked === true;
    const pending = typeof options.pendingOperation === "string" ? options.pendingOperation.trim() : "";
    return `<ul class="focus-task-list" aria-label="${completed ? "已完成任务" : "进行中任务"}">${entries.map((task) => {
      const id = escapeHtml(task.id);
      const selected = String(task.id) === String(options.selectedTaskId || "");
      const plannedNext = locked && String(task.id) === String(options.nextTaskId || "");
      const disabled = locked || Boolean(pending);
      const estimate = clampNumber(task.estimatedPomodoros, { fallback: 1, min: 1, max: MAX_ESTIMATED_POMODOROS, integer: true });
      const done = clampNumber(task.completedPomodoros, { max: MAX_COUNT, integer: true });
      const editor = options.editingTask?.taskId === task.id ? options.editingTask : null;
      if (editor && !locked) {
        return `<li class="focus-task-row is-editing" data-task-id="${id}">
          <form class="focus-task-editor" data-focus-edit-form data-task-id="${id}">
            <label>任务名称<input name="title" data-task-edit-field="title" maxlength="60" required value="${escapeHtml(editor.title)}"${disabledAttribute(Boolean(pending))}></label>
            <label>预计番茄<input name="estimatedPomodoros" data-task-edit-field="estimatedPomodoros" type="number" min="1" max="20" required value="${escapeHtml(editor.estimatedPomodoros)}"${disabledAttribute(Boolean(pending))}></label>
            <div><button type="submit"${disabledAttribute(Boolean(pending))}>${pending === "task:update" ? "保存中…" : "保存"}</button><button type="button" data-task-action="cancel-edit"${disabledAttribute(Boolean(pending))}>取消</button></div>
          </form>
        </li>`;
      }
      return `<li class="focus-task-row${selected ? " is-selected" : ""}${completed ? " is-completed" : ""}" data-task-id="${id}">
        <div class="focus-task-row__content">
          ${completed ? `<strong>${escapeHtml(task.title || "未命名任务")}</strong>` : `<button class="focus-task-select" type="button" data-task-action="select" data-task-id="${id}"${disabledAttribute(disabled)} aria-pressed="${selected}" title="选择任务"><strong>${escapeHtml(task.title || "未命名任务")}</strong></button>`}
          <span>${done} / ${estimate} 个番茄</span>
        </div>
        <div class="focus-task-row__actions">
          ${locked && !completed ? `<button class="focus-next-task" type="button" data-task-action="plan-next" data-task-id="${id}" aria-pressed="${plannedNext}"${disabledAttribute(Boolean(pending) || plannedNext)}>${plannedNext ? "下一轮" : "设为下一轮"}</button>` : ""}
          ${completed
            ? `<button type="button" data-task-action="reopen" data-task-id="${id}"${disabledAttribute(disabled)} aria-label="恢复任务" title="恢复任务">↶</button>`
            : `<button type="button" data-task-action="complete" data-task-id="${id}"${disabledAttribute(disabled)} aria-label="完成任务" title="完成任务">✓</button>`}
          <details class="focus-task-menu"><summary aria-label="更多任务操作" title="更多任务操作">⋯</summary><div>
            ${completed ? "" : `<button type="button" data-task-action="edit" data-task-id="${id}"${disabledAttribute(disabled)} aria-label="编辑任务" title="编辑任务">编辑任务</button>`}
            <button type="button" data-task-action="delete" data-task-id="${id}"${disabledAttribute(disabled)} aria-label="删除任务" title="删除任务">删除任务</button>
          </div></details>
        </div>
      </li>`;
    }).join("")}</ul>`;
  }

  function roundDurationPreview(value, defaultMinutes, invalidInput = false) {
    const minutes = value === "" || value == null ? defaultMinutes : Number(value);
    const valid = !invalidInput && Number.isInteger(minutes) && minutes >= 1 && minutes <= 180;
    return { valid, ms: valid ? minutes * 60000 : 0 };
  }

  function historyPresentation(record = {}) {
    const phase = record.phase || "focus";
    const result = recordResult(record);
    if (phase === "short-break") return { label: "短休息", className: "is-break" };
    if (phase === "long-break") return { label: "长休息", className: "is-break" };
    if (result === "interrupted") return { label: "已中断专注", className: "is-interrupted" };
    if (result === "skipped") return { label: "已跳过专注", className: "is-interrupted" };
    if (result === "completed") return { label: "已完成专注", className: "is-completed" };
    return { label: "未知记录", className: "is-unknown" };
  }

  function recordTimePresentation(record) {
    const timestamp = recordTime(record);
    if (!Number.isFinite(timestamp)) return { label: "时间未知", datetime: "" };
    const date = new Date(timestamp);
    if (!Number.isFinite(date.getTime())) return { label: "时间未知", datetime: "" };
    return {
      label: `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`,
      datetime: date.toISOString(),
    };
  }

  function renderHistory(records) {
    const entries = Array.isArray(records) ? records.filter(Boolean) : [];
    if (!entries.length) return '<p class="focus-empty">还没有专注记录</p>';
    return `<ol class="focus-history-list">${entries.slice().reverse().map((record) => {
      const presentation = historyPresentation(record);
      const time = recordTimePresentation(record);
      const title = boundedText(record.taskTitle, 60)
        || boundedText(record.taskName, 60)
        || boundedText(record.task, 60)
        || "未关联任务";
      const minutes = clampNumber(recordDuration(record) / 60_000, { max: MAX_DAILY_MINUTES, integer: true });
      return `<li class="focus-history-row ${presentation.className}">
        <span class="focus-history-row__marker" aria-hidden="true"></span>
        <div><strong>${escapeHtml(presentation.label)}</strong><span>${escapeHtml(title)}</span></div>
        <time${time.datetime ? ` datetime="${escapeHtml(time.datetime)}"` : ""}>${escapeHtml(time.label)}</time>
        <span>${minutes} 分钟</span>
      </li>`;
    }).join("")}</ol>`;
  }

  function operationText(operation) {
    const labels = {
      "focus:start": "正在开始专注",
      "focus:pause": "正在暂停",
      "focus:resume": "正在继续",
      "focus:startBreak": "正在开始休息",
      "focus:skipBreak": "正在跳过休息",
      "focus:end": "正在结束当前阶段",
      "focus:reset": "正在重置",
      "task:create": "正在添加任务",
      "task:update": "正在保存任务",
      "task:select": "正在切换任务",
      "task:complete": "正在完成任务",
      "task:reopen": "正在恢复任务",
      "task:delete": "正在删除任务",
      "task:clear-completed": "正在清理已完成任务",
      "task:clear-records": "正在清空历史",
      "history:clear": "正在清空历史",
    };
    return labels[operation] || (operation ? "正在处理" : "");
  }

  function renderTrend(trend, goalMinutes) {
    if (!Array.isArray(trend) || !trend.length) {
      return '<p class="focus-empty focus-trend__empty">暂无趋势数据</p>';
    }
    const max = Math.max(1, goalMinutes, ...trend.map((entry) => nonNegative(entry.minutes, 0, MAX_DAILY_MINUTES)));
    return `<div class="focus-trend" aria-label="最近七天专注趋势">${trend.map((entry) => `<div class="focus-trend__day">
      <span>${clampNumber(entry.minutes, { max: MAX_DAILY_MINUTES, integer: true })} 分</span>
      <progress max="${max}" value="${Math.min(max, nonNegative(entry.minutes, 0, MAX_DAILY_MINUTES))}" aria-label="${escapeHtml(entry.date)} 专注进度">${Math.round((nonNegative(entry.minutes, 0, MAX_DAILY_MINUTES) / max) * 100)}%</progress>
      <time>${escapeHtml(entry.date)}</time>
    </div>`).join("")}</div>`;
  }

  function renderFocusCenter(input = {}) {
    const model = createFocusCenterViewModel(input);
    const state = model.liveState;
    const pending = model.pendingOperation.trim();
    const workspacePending = model.workspacePending;
    const timerPending = pending.startsWith("focus:") || isWorkspaceMutationPending(pending);
    const timerDisabled = !model.connected || timerPending;
    const planned = Math.max(1, clampNumber(state.plannedDurationMs, { fallback: 1, max: MAX_DURATION_MS, integer: true }));
    const timing = describeFocusTiming(state);
    const remaining = Math.min(planned, clampNumber(state.remainingMs, { max: MAX_DURATION_MS, integer: true }));
    const elapsed = timing.waiting ? 0 : Math.max(0, planned - remaining);
    const defaultMinutes = model.workspace.focusDurationMinutes;
    const canPreview = model.primary.action === "start";
    const preview = roundDurationPreview(input?.durationDraft, defaultMinutes, input?.durationBadInput);
    const displayedMs = canPreview ? preview.ms : timing.waiting ? timing.displayMs : remaining;
    const canEnd = ACTIVE_PHASES.has(state.phase) || state.phase === "waiting-for-break";
    const canSkipBreak = BREAK_PHASES.has(state.phase) || state.phase === "waiting-for-break";
    const feedback = operationText(pending);

    return `<div class="focus-center-workbench">
      <header class="focus-command-bar">
        <div>
          <span class="focus-eyebrow">DeskPet Focus</span>
          <h1>专注中心</h1>
        </div>
        <div class="focus-command-bar__status">
          <span class="focus-connection${model.connected ? " is-connected" : ""}">${model.connected ? "桌宠已连接" : "正在连接桌宠"}</span>
          <span>今日目标 ${model.metrics.todayMinutes} / ${model.goalMinutes} 分钟</span>
        </div>
        <nav class="focus-command-bar__actions" aria-label="专注显示模式">
          <button type="button" data-window-action="open-focus-fullscreen">全屏计时</button>
          <button type="button" data-window-action="open-music-focus">音乐 + 专注</button>
        </nav>
      </header>

      ${feedback ? `<p class="focus-operation-status" role="status" aria-live="polite"><span class="focus-spinner" aria-hidden="true"></span>${escapeHtml(feedback)}</p>` : ""}

      <main class="focus-workbench-grid">
        <section class="focus-timer-panel" aria-labelledby="focus-timer-heading">
          <div class="focus-section-heading">
            <div><span>当前阶段</span><h2 id="focus-timer-heading">${escapeHtml(phaseText(state))}</h2></div>
            <span>本循环 ${timing.cycle.completed} / ${timing.cycle.total} 轮</span>
          </div>
          <p class="focus-current-task">${escapeHtml(model.selectedTask?.title || state.taskTitle || "选择一个任务，开始专注")}</p>
          ${timing.nextLabel ? `<p class="focus-next-step" role="status">${timing.nextLabel}</p>` : ""}
          <time class="focus-timer" datetime="PT${Math.ceil(displayedMs / 1000)}S">${(timing.waiting || canPreview) && !displayedMs ? "--:--" : formatRemaining(displayedMs)}</time>
          <progress class="focus-phase-progress" max="${planned}" value="${elapsed}" aria-label="当前阶段进度">${Math.round((elapsed / planned) * 100)}%</progress>
          ${model.primary.action === "start" ? `<label class="focus-round-duration" for="focus-round-duration">
            <span>本轮时长</span><input id="focus-round-duration" type="number" min="1" max="180" step="1"
              value="${escapeHtml(input?.durationDraft ?? "")}" placeholder="${defaultMinutes}" aria-invalid="${!preview.valid}" aria-describedby="focus-duration-error"${disabledAttribute(timerDisabled)} /><span>分钟</span>
              <small id="focus-duration-error"${preview.valid ? " hidden" : ""}>请输入 1 到 180 之间的整数。</small>
          </label><div class="focus-duration-presets" role="group" aria-label="常用专注时长">${[15, 25, 45].map(minutes => `<button type="button" data-duration-preset="${minutes}" aria-pressed="${Number(input?.durationDraft) === minutes}"${disabledAttribute(timerDisabled)}>${minutes} 分钟</button>`).join("")}${Number.isInteger(input?.lastDuration) && input.lastDuration >= 1 && input.lastDuration <= 180 && ![15, 25, 45].includes(input.lastDuration) ? `<button type="button" data-duration-preset="${input.lastDuration}" aria-pressed="${Number(input?.durationDraft) === input.lastDuration}"${disabledAttribute(timerDisabled)}>最近 ${input.lastDuration} 分钟</button>` : ""}</div>` : ""}
          <div class="focus-timer-controls">
            <button type="button" class="focus-primary-button" data-focus-action="${model.primary.action}"${disabledAttribute(timerDisabled || (canPreview && (!model.selectedTask || !preview.valid)))} aria-label="${escapeHtml(model.primary.label)}" title="${canPreview && !model.selectedTask ? "请先选择一个任务" : escapeHtml(model.primary.label)}"><span aria-hidden="true">${model.primary.icon}</span>${escapeHtml(model.primary.label)}</button>
            ${canSkipBreak ? `<button type="button" data-focus-action="skipBreak"${disabledAttribute(timerDisabled)} aria-label="跳过休息" title="跳过休息">跳过休息</button>` : ""}
            ${canEnd && !canSkipBreak ? `<button type="button" data-focus-action="end"${disabledAttribute(timerDisabled)} aria-label="结束当前阶段" title="结束当前阶段">结束</button>` : ""}
            ${state.phase !== "idle" ? `<button type="button" data-focus-action="reset"${disabledAttribute(timerDisabled)} aria-label="重置计时" title="重置计时">↺</button>` : ""}
          </div>
          ${!model.connected ? '<p class="focus-connection-note">计时器连接后即可操作；任务与历史仍可查看。</p>' : ""}
        </section>

        <aside class="focus-task-panel" aria-labelledby="focus-task-heading">
          <div class="focus-section-heading">
            <div><span>下一步</span><h2 id="focus-task-heading">任务</h2></div>
            <span>${model.activeTasks.length} 项进行中</span>
          </div>
          <form class="focus-quick-add" data-focus-task-form>
            <label for="focus-task-title">快速添加任务</label>
            <div>
              <input id="focus-task-title" name="title" maxlength="60" required placeholder="要完成什么？" autocomplete="off"${disabledAttribute(workspacePending)}>
              <label class="focus-estimate" for="focus-task-estimate"><span>预计</span><input id="focus-task-estimate" name="estimatedPomodoros" type="number" min="1" max="20" value="1"${disabledAttribute(workspacePending)}><span>番茄</span></label>
              <button id="focus-task-create" type="submit"${disabledAttribute(workspacePending)}>${pending === "task:create" ? "添加中" : "添加"}</button>
            </div>
            ${canPreview && model.connected && !model.locked ? `<button class="focus-add-start" type="submit" data-start-after-create="true"${disabledAttribute(workspacePending || timerDisabled)}>添加并开始</button>` : ""}
          </form>
          <div class="focus-task-scroll">
            ${renderTaskList(model.activeTasks, { selectedTaskId: model.selectedTaskId, nextTaskId: model.nextTaskId, locked: model.locked, pendingOperation: pending, editingTask: model.editingTask })}
            <details class="focus-completed-tasks">
              <summary>已完成任务 <span>${model.completedTasks.length}</span></summary>
              ${renderTaskList(model.completedTasks, { completed: true, locked: model.locked, pendingOperation: pending })}
              <button type="button" data-task-action="clear-completed"${disabledAttribute(model.locked || workspacePending || !model.completedTasks.length)} aria-label="清理已完成任务" title="清理已完成任务">清理已完成</button>
            </details>
          </div>
        </aside>
      </main>

      <section class="focus-overview-band" aria-labelledby="focus-overview-heading">
        <div class="focus-section-heading">
          <div><span>节奏概览</span><h2 id="focus-overview-heading">今天与最近七天</h2></div>
          <span>目标完成 ${model.goalProgress}%</span>
        </div>
        <progress class="focus-goal-progress" max="100" value="${model.goalProgress}" aria-label="今日专注目标进度">${model.goalProgress}%</progress>
        <dl class="focus-metrics">
          <div><dt>今日专注</dt><dd>${model.metrics.todayMinutes}<span> 分钟</span></dd></div>
          <div><dt>完成番茄</dt><dd>${model.metrics.completedFocusCount}<span> 个</span></dd></div>
          <div><dt>连续专注</dt><dd>${model.metrics.streak}<span> 天</span></dd></div>
          <div><dt>今日中断</dt><dd>${model.metrics.interruptedCount}<span> 次</span></dd></div>
        </dl>
        ${renderTrend(model.trend, model.goalMinutes)}
      </section>

      <details class="focus-history-band">
        <summary><span><strong>专注历史</strong><small>查看已完成、中断与休息记录</small></span><span>${model.records.length} 条</span></summary>
        <div class="focus-history-toolbar"><button type="button" data-history-action="clear"${disabledAttribute(model.locked || workspacePending || !model.records.length)} aria-label="清空专注历史" title="清空专注历史">清空历史</button></div>
        <div class="focus-history-scroll">${renderHistory(model.records)}</div>
      </details>
    </div>`;
  }

  const api = {
    escapeHtml,
    formatRemaining,
    roundDurationPreview,
    primaryFocusControl,
    createFocusCenterViewModel,
    renderTaskList,
    renderHistory,
    renderFocusCenter,
  };

  if (root) root.DeskpetFocusCenterView = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
