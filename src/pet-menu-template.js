function percentageItems({ currentPercent, prefix, sendCommand }) {
  const presets = [...new Set([50, 75, 100, 125, 150, 200, currentPercent])].sort((a, b) => a - b);
  return presets.map((percent) => ({
    label: `${percent}%`,
    type: "radio",
    checked: percent === currentPercent,
    click: () => sendCommand(`${prefix}:${percent}`),
  }));
}

const { summarizeFocusRecords } = require("./renderer/focus-statistics");

function statusMenuItem(petState) {
  if (!petState) {
    return null;
  }

  if (petState.sleeping) {
    return {
      label: `状态：睡眠中 / 精力 ${petState.energy}`,
      enabled: false,
    };
  }

  return {
    label: `状态：心情 ${petState.mood} / 精力 ${petState.energy} / 好感 ${petState.affinity}`,
    enabled: false,
  };
}

function todayFocusSummary(records, now = new Date()) {
  const stats = summarizeFocusRecords(records, now);
  return stats.todayCount ? { count: stats.todayCount, totalMinutes: Math.round(stats.todayDurationMs / 60000) } : null;
}

function focusSubmenu({
  focusDurationMinutes,
  breakDurationMinutes,
  longBreakDurationMinutes,
  pendingTaskName,
  focusRecords,
  focusSession,
  focusTasks = [],
  currentFocusTaskId = "",
  includeCenter = true,
  sendCommand,
}) {
  const session = focusSession && typeof focusSession === "object" ? focusSession : {};
  const phase = typeof session.phase === "string" ? session.phase : "idle";
  const status = typeof session.status === "string" ? session.status : "idle";
  const sessionTaskName = typeof session.taskName === "string" ? session.taskName.trim() : "";
  const selectedTask = Array.isArray(focusTasks)
    ? focusTasks.find((task) => task?.id === currentFocusTaskId && !task.completed)
    : null;
  const taskName = sessionTaskName
    || (typeof selectedTask?.title === "string" ? selectedTask.title.trim() : "")
    || (typeof pendingTaskName === "string" ? pendingTaskName.trim() : "");
  const isFocus = phase === "focus";
  const isBreak = phase === "short-break" || phase === "long-break";
  const isWaitingForBreak = phase === "waiting-for-break";
  const isWaitingForFocus = phase === "waiting-for-focus";
  const isTimedPhase = isFocus || isBreak;
  const suggestedLongBreak = isWaitingForBreak && session.suggestedBreakPhase === "long-break";
  const breakMinutes = suggestedLongBreak ? longBreakDurationMinutes : breakDurationMinutes;
  const breakKind = suggestedLongBreak ? "长休息" : (isWaitingForBreak ? "短休息" : "休息");
  const primary = status === "paused"
    ? { label: "▶ 继续", command: "focus:toggle-pause" }
    : isTimedPhase
      ? { label: "⏸ 暂停", command: "focus:toggle-pause" }
      : isWaitingForBreak
        ? { label: `☕ 开始${breakKind}（${breakMinutes} 分钟）`, command: "break:start" }
        : { label: `▶ 开始专注（${focusDurationMinutes} 分钟）`, command: "focus:start" };
  const endLabel = isFocus
    ? "■ 提前结束专注"
    : (isBreak || isWaitingForBreak ? "⏭ 跳过本次休息" : "■ 结束专注");
  const taskLabel = taskName
    ? `当前任务：${taskName}`
    : "当前任务：未选择";
  const durationLabel = `专注 ${focusDurationMinutes} 分 / 休息 ${breakDurationMinutes} 分`;
  const summary = todayFocusSummary(focusRecords);
  const summaryLabel = summary
    ? `今日已完成 ${summary.count} 次，共 ${summary.totalMinutes} 分钟`
    : "今日还没有专注记录";
  const items = [
    { label: taskLabel, enabled: false },
    { label: durationLabel, enabled: false },
    { label: summaryLabel, enabled: false },
    { type: "separator" },
    {
      label: primary.label,
      enabled: primary.command !== "focus:start" || Boolean(selectedTask),
      click: () => sendCommand(primary.command),
    },
    ...(isFocus || isBreak || isWaitingForBreak ? [{
      label: endLabel,
      enabled: true,
      click: () => sendCommand("focus:end"),
    }] : []),
    ...(phase !== "idle" ? [{
      label: "↺ 重置",
      enabled: true,
      click: () => sendCommand("focus:reset"),
    }] : []),
    { type: "separator" },
    {
      label: "选择任务",
      submenu: focusTaskChoices({
        focusTasks,
        currentFocusTaskId,
        locked: isFocus && (status === "running" || status === "paused"),
        sendCommand,
      }),
    },
    {
      label: "＋ 新建任务…",
      enabled: true,
      click: () => sendCommand("focus:create-task"),
    },
    ...(includeCenter ? [{ label: "📋 打开专注中心", click: () => sendCommand("focus:open-center") }] : []),
    { type: "separator" },
    { label: "⛶ 全屏专注", click: () => sendCommand("focus:open-immersive") },
    { label: "♫ 音乐 + 专注", click: () => sendCommand("focus:open-music-immersive") },
  ];
  return items;
}

const TASK_SUBMENU_MAX = 5;

function focusTaskChoices({ focusTasks, currentFocusTaskId, locked, sendCommand }) {
  const tasks = Array.isArray(focusTasks)
    ? focusTasks.filter((task) => task && !task.completed && typeof task.id === "string" && task.id)
    : [];
  return [
    {
      label: "（无任务）",
      type: "radio",
      checked: !currentFocusTaskId,
      enabled: !locked,
      click: () => sendCommand(`focus:select-task:${encodeURIComponent("")}`),
    },
    ...tasks.slice(0, TASK_SUBMENU_MAX).map((task) => ({
      label: typeof task.title === "string" && task.title.trim() ? task.title.trim() : "未命名任务",
      type: "radio",
      checked: task.id === currentFocusTaskId,
      enabled: !locked,
      click: () => sendCommand(`focus:select-task:${encodeURIComponent(task.id)}`),
    })),
  ];
}

function focusTaskSelectionErrorMessage(error) {
  if (error === "active-session-locked") {
    return "专注进行中，结束本轮后再切换任务。";
  }
  if (error === "task-not-found") {
    return "这个任务已不存在，任务列表已刷新。";
  }
  return "";
}

function interactionSubmenu({ sleeping, sendCommand }) {
  return [
    { label: "摸摸头", click: () => sendCommand("pet") },
    { label: "喂食", click: () => sendCommand("feed") },
    sleeping
      ? { label: "叫醒", click: () => sendCommand("wake") }
      : { label: "休息", click: () => sendCommand("rest") },
    { label: "散步", click: () => sendCommand("walk") },
    { label: "更多动作", submenu: [
      { label: "送花", click: () => sendCommand("gift") },
      { label: "送奶茶", click: () => sendCommand("milktea") },
      { label: "沿任务栏散步", click: () => sendCommand("walk:edge") },
      { label: "开心", click: () => sendCommand("happy") },
      { label: "不满", click: () => sendCommand("pout") },
      { label: "预览听歌动作", click: () => sendCommand("music:preview-animation") },
      { label: "回到待机", click: () => sendCommand("idle") },
    ] },
  ];
}

function appearanceSubmenu({ currentSizePercent, currentSpeedPercent, sendCommand }) {
  return [
    { label: "挑选宠物…", click: () => sendCommand("settings:open-pets") },
    {
      label: "尺寸",
      submenu: percentageItems({
        currentPercent: currentSizePercent,
        prefix: "size",
        sendCommand,
      }),
    },
    {
      label: "速度",
      submenu: percentageItems({
        currentPercent: currentSpeedPercent,
        prefix: "speed",
        sendCommand,
      }),
    },
    { type: "separator" },
    { label: "↔ 重置尺寸", click: () => sendCommand("size:100") },
    { label: "⏱ 重置速度", click: () => sendCommand("speed:100") },
    { label: "重置桌宠位置", click: () => sendCommand("reset-position") },
  ];
}

function musicSubmenu({ sendCommand }) {
  return [
    { label: "⏯ 播放 / 暂停", click: () => sendCommand("music:play-pause") },
    { label: "⏭ 下一首", click: () => sendCommand("music:next") },
    { label: "⏮ 上一首", click: () => sendCommand("music:previous") },
    { type: "separator" },
    { label: "搜索音乐…", click: () => sendCommand("music:open-search") },
    { label: "播放队列", click: () => sendCommand("music:open-queue") },
    { label: "📚 我的歌单", click: () => sendCommand("music:open-playlists") },
    { label: "展开 / 收起歌词栏", click: () => sendCommand("music:toggle-lyrics") },
    { label: "⛶ 沉浸式播放器", click: () => sendCommand("music:open-immersive") },
  ];
}

function buildContextMenuTemplate({
  currentSizePercent = 100,
  currentSpeedPercent = 100,
  petState,
  focusDurationMinutes = 25,
  breakDurationMinutes = 5,
  longBreakDurationMinutes = 15,
  focusRoundsBeforeLongBreak = 4,
  pendingTaskName = "",
  focusRecords = [],
  focusSession = null,
  focusTasks = [],
  currentFocusTaskId = "",
  recentTaskNames = [],
  sendCommand,
  quit,
}) {
  const sleeping = !!(petState && petState.sleeping);
  const template = [
    { label: "听音乐", click: () => sendCommand("music:listen") },
    { label: "专注中心", click: () => sendCommand("focus:open-center") },
    { label: "聊天…", click: () => sendCommand("chat:open") },
    { type: "separator" },
    {
      label: "✨ 互动",
      submenu: interactionSubmenu({ sleeping, sendCommand }),
    },
    {
      label: "🎚 外观",
      submenu: appearanceSubmenu({ currentSizePercent, currentSpeedPercent, sendCommand }),
    },
    {
      label: "⏱ 专注",
      submenu: focusSubmenu({
        focusDurationMinutes,
        breakDurationMinutes,
        longBreakDurationMinutes,
        focusRoundsBeforeLongBreak,
        pendingTaskName,
        focusRecords,
        focusSession,
        focusTasks,
        currentFocusTaskId,
        includeCenter: false,
        sendCommand,
      }),
    },
    {
      label: "🎵 音乐",
      submenu: musicSubmenu({ sendCommand }),
    },
    { type: "separator" },
    { label: "⚙ 设置", click: () => sendCommand("settings") },
    { label: "最小化到托盘", click: () => sendCommand("hide") },
    { type: "separator" },
    { label: "⏻ 退出", click: quit },
  ];

  const status = statusMenuItem(petState);
  return status ? [status, { type: "separator" }, ...template] : template;
}

function buildTrayMenuTemplate({
  petState,
  sendCommand,
  resetPosition,
  quit,
  clockEnabled = true,
  focusIndicatorEnabled = true,
  petClickThroughEnabled = false,
  musicStatusClickThroughEnabled = false,
  focusDurationMinutes = 25,
  breakDurationMinutes = 5,
  longBreakDurationMinutes = 15,
  focusRoundsBeforeLongBreak = 4,
  pendingTaskName = "",
  focusRecords = [],
  focusSession = null,
  focusTasks = [],
  currentFocusTaskId = "",
}) {
  const template = [
    { label: "👀 显示桌宠", click: () => sendCommand("show") },
    { label: "最小化到托盘", click: () => sendCommand("hide") },
    { label: "⚙ 设置", click: () => sendCommand("settings") },
    {
      label: "⏱ 专注",
      submenu: focusSubmenu({
        focusDurationMinutes,
        breakDurationMinutes,
        longBreakDurationMinutes,
        focusRoundsBeforeLongBreak,
        pendingTaskName,
        focusRecords,
        focusSession,
        focusTasks,
        currentFocusTaskId,
        sendCommand,
      }),
    },
    { label: "↔ 重置尺寸", click: () => sendCommand("size:100") },
    { label: "⏱ 重置速度", click: () => sendCommand("speed:100") },
    { label: "📍 重置位置", click: resetPosition },
    { label: "↺ 恢复默认", click: () => sendCommand("restore-defaults") },
    { type: "separator" },
    { label: "🎵 打开音乐面板", click: () => sendCommand("music:open-panel") },
    { label: "⛶ 沉浸式播放器", click: () => sendCommand("music:open-immersive") },
    { label: "⏱ 显示时间", type: "checkbox", checked: clockEnabled, click: () => sendCommand("clock:toggle") },
    { label: "🎯 显示专注状态", type: "checkbox", checked: focusIndicatorEnabled, click: () => sendCommand("focus-indicator:toggle") },
    { label: "🖱 桌宠鼠标穿透", type: "checkbox", checked: petClickThroughEnabled, click: () => sendCommand("pet-click-through:toggle") },
    { label: "🖱 音乐栏鼠标穿透", type: "checkbox", checked: musicStatusClickThroughEnabled, click: () => sendCommand("music-click-through:toggle") },
    { type: "separator" },
    { label: "⏻ 退出", click: quit },
  ];

  const status = statusMenuItem(petState);
  return status ? [status, { type: "separator" }, ...template] : template;
}

module.exports = {
  buildContextMenuTemplate,
  buildTrayMenuTemplate,
  statusMenuItem,
  interactionSubmenu,
  appearanceSubmenu,
  musicSubmenu,
  focusSubmenu,
  focusTaskChoices,
  focusTaskSelectionErrorMessage,
  todayFocusSummary,
  TASK_SUBMENU_MAX,
};
