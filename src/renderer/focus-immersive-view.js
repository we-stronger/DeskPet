(function attachFocusImmersiveView(root) {
  const { describeFocusTiming } = typeof module !== "undefined" && module.exports
    ? require("./focus-statistics") : root.DeskpetFocusStatistics;
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatTimer(value) {
    const total = Math.max(0, Math.ceil((Number(value) || 0) / 1000));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    return hours > 0
      ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
      : `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  function phaseLabel(phase, status) {
    if (status === "paused") return "已暂停";
    if (phase === "focus") return "专注中";
    if (phase === "short-break") return "短休息";
    if (phase === "long-break") return "长休息";
    if (phase === "waiting-for-break") return "本轮完成";
    if (phase === "waiting-for-focus") return "休息完成";
    return "准备专注";
  }

  function primaryControl(state) {
    if (state.status === "paused") return { action: "togglePause", icon: "▶", label: "继续" };
    if (["focus", "short-break", "long-break"].includes(state.phase)) {
      return { action: "togglePause", icon: "Ⅱ", label: "暂停" };
    }
    if (state.phase === "waiting-for-break") {
      return { action: "startBreak", icon: "☕", label: "开始休息" };
    }
    return state.taskId
      ? { action: "start", icon: "▶", label: "开始专注" }
      : { action: "toggleTasks", icon: "☷", label: "选择任务" };
  }

  function activeTasks(tasks) {
    return Array.isArray(tasks) ? tasks.filter((task) => task && !task.completed) : [];
  }

  function renderTasks(tasks, selectedTaskId, locked = false) {
    const entries = activeTasks(tasks);
    if (!entries.length) return '<p class="focus-immersive__empty">还没有任务，在下方快速添加一个。</p>';
    return `<ul class="focus-immersive__tasks">${entries.map((task) => `<li${task.id === selectedTaskId ? ' class="is-current"' : ""}>
      <button type="button" data-focus-task-id="${escapeHtml(task.id)}"${task.id === selectedTaskId ? ' aria-current="true"' : ""}${locked ? ' disabled title="当前阶段结束后可切换"' : ""}>
        <span>${escapeHtml(task.title || "未命名任务")}</span>
        <small>${Math.max(0, Number(task.completedPomodoros) || 0)} / ${Math.max(1, Number(task.estimatedPomodoros) || 1)} 个番茄</small>
      </button>
    </li>`).join("")}</ul>`;
  }

  function renderFocusImmersiveShell({ taskDrawerOpen = false, petMode = "embedded" } = {}) {
    const hiddenPet = petMode === "hidden";
    return `<section class="focus-immersive${taskDrawerOpen ? " has-open-tasks" : ""}${hiddenPet ? " has-hidden-pet" : ""}" data-focus-role="surface" aria-label="全屏专注计时">
      <header class="focus-immersive__header">
        <div class="focus-immersive__identity">
          <span class="focus-immersive__brand">DeskPet</span>
          <strong data-focus-role="header-phase">准备专注</strong>
        </div>
        <p class="focus-immersive__today" data-focus-role="header-summary">今日 0 / 100 分钟</p>
        <nav aria-label="全屏专注操作">
          <select class="focus-immersive__style" data-focus-role="clock-style" aria-label="计时样式" title="计时样式">
            <option value="digital">简洁数字</option>
            <option value="flip">翻页</option>
            <option value="ring">进度环</option>
          </select>
          <button type="button" data-focus-action="toggleTasks" aria-pressed="${taskDrawerOpen}"><span aria-hidden="true">☷</span><span>任务</span></button>
          <button type="button" data-focus-action="openMusic"><span aria-hidden="true">♫</span><span>音乐</span></button>
          <button type="button" data-focus-action="togglePet" aria-pressed="${String(!hiddenPet)}" aria-label="${hiddenPet ? "显示桌宠" : "隐藏桌宠"}" title="${hiddenPet ? "显示桌宠" : "隐藏桌宠"}"><span aria-hidden="true">◉</span><span>桌宠</span></button>
          <button type="button" class="focus-immersive__icon-button" data-focus-action="close" aria-label="关闭专注窗口" title="关闭专注窗口">×</button>
        </nav>
      </header>
      <main class="focus-immersive__main">
        <section class="focus-immersive__timer" aria-label="当前专注阶段">
          <p class="focus-immersive__phase" data-focus-role="phase">准备专注</p>
          <p class="focus-immersive__next-step" data-focus-role="next-step" hidden></p>
          <div class="focus-immersive__clock" data-focus-role="clock" data-style="digital">
            <svg class="focus-clock-ring" viewBox="0 0 200 200" aria-hidden="true">
              <circle cx="100" cy="100" r="94" />
              <circle data-focus-role="ring-progress" cx="100" cy="100" r="94" pathLength="100"
                stroke-dasharray="100" stroke-dashoffset="100" />
            </svg>
            <time data-focus-role="timer">25:00</time>
            <div class="focus-clock-flip" data-focus-role="flip-digits" aria-hidden="true"></div>
          </div>
          <h1 data-focus-role="task-title">选择一个任务，开始专注</h1>
          <progress data-focus-role="progress" max="1" value="0">0%</progress>
          <div class="focus-immersive__metrics">
            <span><strong data-focus-role="rounds">0 / 4</strong><small>本轮循环</small></span>
            <span><strong data-focus-role="today-rounds">0</strong><small>今日轮次</small></span>
            <span><strong data-focus-role="today">0 / 100</strong><small>今日分钟</small></span>
          </div>
          <div class="focus-immersive__controls">
            <button type="button" class="focus-immersive__primary" data-focus-action="start">
              <span data-focus-role="primary-icon" aria-hidden="true">▶</span>
              <span data-focus-role="primary-label">开始专注</span>
            </button>
            <button type="button" data-focus-action="end" hidden>结束当前阶段</button>
            <button type="button" data-focus-action="skipBreak" hidden>跳过休息</button>
            <button type="button" data-focus-action="reset" hidden>重置</button>
          </div>
          <p class="focus-immersive__feedback" data-focus-role="feedback" role="status" aria-live="polite" hidden></p>
        </section>
        <div class="focus-immersive__pet-zone" aria-hidden="${hiddenPet}">
          <img class="focus-immersive__pet" data-focus-role="pet" src="../../frames/idle/idle_01.png" alt="" />
        </div>
      </main>
      <button type="button" class="focus-immersive__scrim" data-focus-action="toggleTasks" aria-label="关闭任务列表" tabindex="-1"></button>
      <aside class="focus-immersive__drawer" data-focus-role="drawer" aria-hidden="${String(!taskDrawerOpen)}">
        <header><div><span>任务列表</span><strong>选择下一轮任务</strong></div><button type="button" class="focus-immersive__icon-button" data-focus-action="toggleTasks" aria-label="关闭任务列表">×</button></header>
        <div data-focus-role="task-list"></div>
        <form data-focus-task-form>
          <input name="title" maxlength="60" required placeholder="新任务名称" aria-label="新任务名称" />
          <input name="estimate" type="number" min="1" max="20" value="1" aria-label="预计番茄数" />
          <button type="submit">添加</button>
        </form>
      </aside>
    </section>`;
  }

  function role(rootElement, name) {
    return rootElement?.querySelector?.(`[data-focus-role="${name}"]`) || null;
  }

  function setText(element, value) {
    if (element) element.textContent = String(value);
  }

  function setHidden(element, hidden) {
    if (element) element.hidden = hidden === true;
  }

  function patchClock(rootElement, display, clockStyle, completion) {
    setText(role(rootElement, "timer"), display);
    const clock = role(rootElement, "clock");
    if (!clock) return;
    const style = ["flip", "ring"].includes(clockStyle) ? clockStyle : "digital";
    const previousStyle = clock.dataset.style;
    clock.dataset.style = style;
    if (style === "ring") {
      role(rootElement, "ring-progress")?.setAttribute("stroke-dashoffset", String(100 - completion));
    }
    if (style !== "flip") return;
    const digits = role(rootElement, "flip-digits");
    if (!digits) return;
    const previous = previousStyle === "flip" ? digits.dataset.display : "";
    if (previous === display) return;
    digits.dataset.display = display;
    digits.innerHTML = [...display].map((digit, index) => {
      if (digit === ":") return '<span class="focus-clock-flip__separator">:</span>';
      const old = previous?.length === display.length ? previous[index] : "";
      const transition = old && old !== digit
        ? `<span class="focus-clock-flip__old">${old}</span><span class="focus-clock-flip__new">${digit}</span>` : "";
      return `<span class="focus-clock-flip__digit">${digit}${transition}</span>`;
    }).join("");
  }

  function patchFocusImmersive(rootElement, state = {}, tasks = [], options = {}) {
    const phase = phaseLabel(state.phase, state.status);
    const primary = primaryControl(state);
    const planned = Math.max(0, Number(state.plannedDurationMs) || 0);
    const remaining = Math.max(0, Number(state.remainingMs) || 0);
    const timing = describeFocusTiming(state);
    const elapsed = !timing.waiting && planned > 0 ? Math.max(0, planned - remaining) : 0;
    const activePhase = ["focus", "short-break", "long-break"].includes(state.phase);
    const canEnd = activePhase || state.phase === "waiting-for-break";
    const canSkipBreak = ["short-break", "long-break", "waiting-for-break"].includes(state.phase);
    const locked = activePhase && ["running", "paused"].includes(state.status);
    const surface = role(rootElement, "surface") || rootElement;

    setText(role(rootElement, "header-phase"), phase);
    setText(role(rootElement, "header-summary"), `今日 ${Math.max(0, Number(state.todayFocusMinutes) || 0)} / ${Math.max(1, Number(state.dailyGoalMinutes) || 100)} 分钟`);
    setText(role(rootElement, "phase"), phase);
    setText(role(rootElement, "next-step"), timing.nextLabel);
    setHidden(role(rootElement, "next-step"), !timing.nextLabel);
    patchClock(rootElement, timing.waiting && !timing.displayMs ? "--:--" : formatTimer(timing.displayMs), options.clockStyle, planned ? Math.min(100, elapsed / planned * 100) : 0);
    setText(role(rootElement, "task-title"), state.taskTitle || "选择一个任务，开始专注");
    setText(role(rootElement, "rounds"), `${timing.cycle.completed} / ${timing.cycle.total}`);
    setText(role(rootElement, "today-rounds"), Math.max(0, Number(state.todayFocusCount) || 0));
    setText(role(rootElement, "today"), `${Math.max(0, Number(state.todayFocusMinutes) || 0)} / ${Math.max(1, Number(state.dailyGoalMinutes) || 100)}`);

    const progress = role(rootElement, "progress");
    if (progress) {
      progress.max = planned || 1;
      progress.value = Math.min(elapsed, planned || 1);
      progress.textContent = `${planned ? Math.round((elapsed / planned) * 100) : 0}%`;
    }

    const primaryButton = rootElement?.querySelector?.(".focus-immersive__primary");
    if (primaryButton) {
      primaryButton.dataset.focusAction = primary.action;
      primaryButton.setAttribute("data-focus-action", primary.action);
      primaryButton.setAttribute("aria-label", primary.label);
    }
    setText(role(rootElement, "primary-icon"), primary.icon);
    setText(role(rootElement, "primary-label"), primary.label);
    setHidden(rootElement?.querySelector?.('[data-focus-action="end"]'), !canEnd || canSkipBreak);
    setHidden(rootElement?.querySelector?.('[data-focus-action="skipBreak"]'), !canSkipBreak);
    setHidden(rootElement?.querySelector?.('[data-focus-action="reset"]'), state.phase === "idle");

    const drawerOpen = options.taskDrawerOpen === true;
    surface?.classList?.toggle("has-open-tasks", drawerOpen);
    role(rootElement, "drawer")?.setAttribute?.("aria-hidden", String(!drawerOpen));
    const drawer = role(rootElement, "drawer");
    if (drawer) drawer.inert = !drawerOpen;
    rootElement?.querySelector?.('[data-focus-action="toggleTasks"]')?.setAttribute?.("aria-pressed", String(drawerOpen));

    const list = role(rootElement, "task-list");
    if (list) {
      const key = JSON.stringify([locked, activeTasks(tasks).map((task) => [
        task.id,
        task.title,
        task.completedPomodoros,
        task.estimatedPomodoros,
        task.id === state.taskId,
      ])]);
      if (list.dataset.renderKey !== key) {
        list.dataset.renderKey = key;
        list.innerHTML = renderTasks(tasks, state.taskId, locked);
      }
    }
  }

  function setFocusImmersiveFeedback(rootElement, message = "", tone = "info") {
    const feedback = role(rootElement, "feedback");
    if (!feedback) return;
    feedback.textContent = String(message || "");
    feedback.dataset.tone = tone === "error" ? "error" : "info";
    feedback.hidden = !message;
  }

  const api = {
    escapeHtml,
    formatTimer,
    patchFocusImmersive,
    phaseLabel,
    renderFocusImmersiveShell,
    setFocusImmersiveFeedback,
  };
  if (root) root.DeskpetFocusImmersiveView = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
