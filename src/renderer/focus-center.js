(function attachFocusCenterController(root) {
  const ERROR_MESSAGES = {
    "invalid-sender": "当前窗口没有操作权限，请重新打开专注中心。",
    "invalid-title": "请输入 1 到 60 个字符的任务名称。",
    "task-limit-reached": "任务已达到 200 项上限，请先完成或删除一些任务。",
    "active-session-locked": "专注或休息进行中，结束当前阶段后才能修改该任务。",
    "task-not-found": "任务已不存在，列表将同步到最新状态。",
    "notification-failed": "内容已保存，但系统通知发送失败。",
    "invalid-control": "当前计时操作无效，请刷新状态后重试。",
    "focus-task-required": "请先在任务列表中选择一个任务。",
    "no-pet-window": "桌宠计时器尚未连接，请先启动桌宠。",
    "operation-pending": "正在处理上一项操作，请稍候。",
    "no-change": "内容没有变化。",
  };

  const PENDING_NAMES = {
    create: "task:create",
    select: "task:select",
    "plan-next": "task:plan-next",
    update: "task:update",
    complete: "task:complete",
    reopen: "task:reopen",
    delete: "task:delete",
    "clear-completed": "task:clear-completed",
    "clear-records": "history:clear",
  };

  const SUCCESS_MESSAGES = {
    "task:create": "任务已添加。",
    "task:select": "当前任务已切换。",
    "task:plan-next": "已安排下一轮任务，本轮不变。",
    "task:update": "任务已更新。",
    "task:complete": "任务已完成。",
    "task:reopen": "任务已恢复。",
    "task:delete": "任务已删除。",
    "task:clear-completed": "已完成任务已清理。",
    "history:clear": "专注历史已清空。",
    "focus:start": "专注已开始。",
    "focus:pause": "计时已暂停。",
    "focus:resume": "计时已继续。",
    "focus:startBreak": "休息已开始。",
    "focus:skipBreak": "已跳过当前休息。",
    "focus:end": "当前阶段已结束。",
    "focus:reset": "计时已重置。",
    "window:focus": "已打开全屏计时。",
    "window:music-focus": "已打开音乐专注界面。",
  };

  function errorCode(value) {
    if (typeof value === "string") return value.trim();
    if (value && typeof value === "object") {
      return String(value.error || value.code || value.message || "").trim();
    }
    return "";
  }

  function feedbackForError(value) {
    const code = errorCode(value);
    if (ERROR_MESSAGES[code]) return ERROR_MESSAGES[code];
    if (/network|fetch|econn|timeout|timed out|socket|offline/i.test(code)) {
      return "网络连接失败，请检查网络后重试。";
    }
    if (/host|pet|window|connect/i.test(code)) {
      return "桌宠计时器暂时无法响应，请确认桌宠仍在运行。";
    }
    return code ? `操作失败：${code.slice(0, 80)}` : "操作失败，请稍后重试。";
  }

  function unwrapWorkspaceResult(value) {
    if (value && value.success === false) {
      return { success: false, error: errorCode(value) || "workspace-unavailable" };
    }
    const workspace = value && value.workspace && typeof value.workspace === "object"
      ? value.workspace
      : value;
    if (!workspace || typeof workspace !== "object" || Array.isArray(workspace)) {
      return { success: false, error: "workspace-unavailable" };
    }
    return { success: true, workspace };
  }

  function unwrapLiveStateResult(value) {
    if (value && value.success === false) {
      return { success: false, error: errorCode(value) || "host-unavailable" };
    }
    const liveState = value && value.state && typeof value.state === "object"
      ? value.state
      : value;
    if (!liveState || typeof liveState !== "object" || Array.isArray(liveState)) {
      return { success: false, error: "host-unavailable" };
    }
    return { success: true, liveState };
  }

  function isTypingTarget(target) {
    const tagName = String(target?.tagName || "").toUpperCase();
    return target?.isContentEditable === true
      || tagName === "INPUT"
      || tagName === "TEXTAREA"
      || tagName === "SELECT"
      || tagName === "BUTTON";
  }

  function liveStateChangedBeyondRemaining(previous, next) {
    const first = previous && typeof previous === "object" ? previous : {};
    const second = next && typeof next === "object" ? next : {};
    const keys = new Set([...Object.keys(first), ...Object.keys(second)]);
    keys.delete("remainingMs");
    for (const key of keys) {
      if (first[key] !== second[key]) return true;
    }
    return false;
  }

  function isRemainingOnlyUpdate(previous, next) {
    if (!previous || !next || previous.remainingMs === next.remainingMs) return false;
    return !liveStateChangedBeyondRemaining(previous, next);
  }

  function doesLiveStateAcknowledge(action, previous, next) {
    if (!next || next.connected !== true || !liveStateChangedBeyondRemaining(previous, next)) return false;
    if (action === "start" || action === "primary") {
      return next.phase === "focus" && next.status === "running";
    }
    if (action === "pause" || action === "togglePause") return next.status === "paused";
    if (action === "resume") return next.status === "running";
    if (action === "startBreak") {
      return (next.phase === "short-break" || next.phase === "long-break") && next.status === "running";
    }
    if (action === "skipBreak") {
      return next.phase === "waiting-for-focus" || next.phase === "idle"
        || (previous?.phase !== next.phase && next.phase !== "short-break" && next.phase !== "long-break");
    }
    if (action === "end") {
      return next.phase !== previous?.phase || next.status !== previous?.status;
    }
    if (action === "reset") return next.phase === "idle" && next.status === "idle";
    return false;
  }

  function renderBootFailure(documentObject, _error) {
    const feedback = documentObject?.getElementById?.("focus-operation-feedback");
    if (!feedback) return false;
    feedback.textContent = "专注中心初始化失败，请重新打开窗口。";
    feedback.className = "focus-operation-feedback is-error";
    return true;
  }

  function createFocusCenterController({
    bridge = root?.deskpet,
    documentObject = root?.document,
    view = root?.DeskpetFocusCenterView,
    windowObject = root,
    setTimeoutFn = root?.setTimeout?.bind(root) || setTimeout,
    clearTimeoutFn = root?.clearTimeout?.bind(root) || clearTimeout,
    hostAckTimeoutMs = 2_000,
  } = {}) {
    if (!bridge || !documentObject || !view) {
      throw new Error("focus-center-dependencies-missing");
    }

    const state = {
      workspace: null,
      liveState: null,
      connected: false,
      pendingOperation: "",
      editingTask: null,
      durationDraft: "",
      durationBadInput: false,
      lastDuration: null,
      feedback: null,
    };
    try {
      const recent = Number(windowObject.localStorage?.getItem("deskpet.lastFocusDuration"));
      if (Number.isInteger(recent) && recent >= 1 && recent <= 180) state.lastDuration = recent;
    } catch {}
    const rootElement = documentObject.getElementById("focus-center-root");
    const feedbackElement = documentObject.getElementById("focus-operation-feedback");
    const cleanups = [];
    let started = false;
    let destroyed = false;
    let loaded = false;
    let pendingQuickAdd = false;
    let workspaceRevision = 0;
    let liveRevision = 0;
    let clearQuickAddOnRender = false;
    let pendingHostAck = null;
    let hostAckTimer = null;

    if (!rootElement) throw new Error("focus-center-root-missing");

    function getState() {
      return state;
    }

    function quickAddDraft() {
      const title = documentObject.getElementById("focus-task-title");
      const estimate = documentObject.getElementById("focus-task-estimate");
      if (!title && !estimate) return null;
      return {
        title: title?.value || "",
        estimate: estimate?.value || "1",
        focusedId: documentObject.activeElement === title
          ? "focus-task-title"
          : documentObject.activeElement === estimate
            ? "focus-task-estimate"
            : "",
        selectionStart: Number.isInteger(documentObject.activeElement?.selectionStart)
          ? documentObject.activeElement.selectionStart
          : null,
        selectionEnd: Number.isInteger(documentObject.activeElement?.selectionEnd)
          ? documentObject.activeElement.selectionEnd
          : null,
      };
    }

    function restoreQuickAddDraft(draft) {
      if (!draft) return;
      const title = documentObject.getElementById("focus-task-title");
      const estimate = documentObject.getElementById("focus-task-estimate");
      if (title) title.value = draft.title;
      if (estimate) estimate.value = draft.estimate;
      const focused = draft.focusedId ? documentObject.getElementById(draft.focusedId) : null;
      if (!focused || typeof focused.focus !== "function") return;
      focused.focus();
      if (
        draft.selectionStart !== null
        && draft.selectionEnd !== null
        && typeof focused.setSelectionRange === "function"
      ) {
        focused.setSelectionRange(draft.selectionStart, draft.selectionEnd);
      }
    }

    function focusQuickAdd() {
      const title = documentObject.getElementById("focus-task-title");
      if (!title || typeof title.focus !== "function") {
        pendingQuickAdd = true;
        return false;
      }
      title.focus();
      if (typeof title.setSelectionRange === "function") {
        const end = String(title.value || "").length;
        title.setSelectionRange(end, end);
      }
      pendingQuickAdd = false;
      return true;
    }

    function captureViewPosition() {
      const taskScroll = rootElement.querySelector?.(".focus-task-scroll");
      const historyScroll = rootElement.querySelector?.(".focus-history-scroll");
      const details = Array.from(rootElement.querySelectorAll?.("details") || []);
      return {
        taskScrollTop: Number(taskScroll?.scrollTop) || 0,
        historyScrollTop: Number(historyScroll?.scrollTop) || 0,
        detailsOpen: details.map((element) => element.open === true),
      };
    }

    function restoreViewPosition(snapshot) {
      if (!snapshot) return;
      const taskScroll = rootElement.querySelector?.(".focus-task-scroll");
      const historyScroll = rootElement.querySelector?.(".focus-history-scroll");
      if (taskScroll) taskScroll.scrollTop = snapshot.taskScrollTop;
      if (historyScroll) historyScroll.scrollTop = snapshot.historyScrollTop;
      Array.from(rootElement.querySelectorAll?.("details") || []).forEach((element, index) => {
        element.open = snapshot.detailsOpen[index] === true;
      });
    }

    function render() {
      if (destroyed) return;
      const draft = clearQuickAddOnRender ? null : quickAddDraft();
      const focusedEditor = documentObject.activeElement?.dataset?.taskEditField;
      const durationFocused = documentObject.activeElement?.id === "focus-round-duration";
      const editorSelection = documentObject.activeElement?.selectionStart;
      const viewPosition = captureViewPosition();
      rootElement.innerHTML = view.renderFocusCenter(state);
      clearQuickAddOnRender = false;
      restoreQuickAddDraft(draft);
      restoreViewPosition(viewPosition);
      if (durationFocused) documentObject.getElementById("focus-round-duration")?.focus?.();
      if (focusedEditor) {
        const input = rootElement.querySelector?.(`[data-task-edit-field="${focusedEditor}"]`);
        input?.focus?.();
        if (focusedEditor === "title" && Number.isInteger(editorSelection)) input?.setSelectionRange?.(editorSelection, editorSelection);
      }
      loaded = true;
      if (pendingQuickAdd) focusQuickAdd();
    }

    function patchTimer(nextLiveState) {
      const timer = rootElement.querySelector?.(".focus-timer");
      const progress = rootElement.querySelector?.(".focus-phase-progress");
      if (!timer || !progress || typeof view.formatRemaining !== "function") return false;
      const planned = Math.max(1, Math.round(Number(nextLiveState.plannedDurationMs) || 1));
      const remaining = Math.min(planned, Math.max(0, Math.round(Number(nextLiveState.remainingMs) || 0)));
      const elapsed = Math.max(0, planned - remaining);
      timer.textContent = view.formatRemaining(remaining);
      timer.dateTime = `PT${Math.ceil(remaining / 1000)}S`;
      progress.max = planned;
      progress.value = elapsed;
      progress.textContent = `${Math.round((elapsed / planned) * 100)}%`;
      return true;
    }

    function setFeedback(message, type = "error") {
      if (destroyed) return;
      state.feedback = message ? { message, type } : null;
      if (!feedbackElement) return;
      feedbackElement.textContent = message || "";
      feedbackElement.className = `focus-operation-feedback${message ? ` is-${type}` : ""}`;
    }

    function reportFailure(value) {
      setFeedback(feedbackForError(value), "error");
    }

    function resultFeedback(result, pendingName) {
      if (result?.warning) {
        setFeedback(feedbackForError(result.warning), "warning");
        return;
      }
      setFeedback(SUCCESS_MESSAGES[pendingName] || "操作已完成。", "success");
    }

    async function executeExclusive(pendingName, operation, onSuccess) {
      if (state.pendingOperation) {
        const result = { success: false, error: "operation-pending" };
        reportFailure(result);
        return result;
      }
      state.pendingOperation = pendingName;
      render();
      try {
        const result = await operation();
        if (!result || result.success === false) {
          reportFailure(result || { error: "unknown-error" });
          return result || { success: false, error: "unknown-error" };
        }
        if (typeof onSuccess === "function") onSuccess(result);
        resultFeedback(result, pendingName);
        return result;
      } catch (error) {
        reportFailure(error);
        return { success: false, error: errorCode(error) || "operation-failed" };
      } finally {
        state.pendingOperation = "";
        render();
      }
    }

    async function mutateWorkspace(operation = {}) {
      const action = String(operation.action || "").trim();
      const pendingName = PENDING_NAMES[action] || `task:${action || "mutation"}`;
      const revisionAtStart = workspaceRevision;
      return executeExclusive(
        pendingName,
        () => bridge.mutateFocusWorkspace(operation),
        (result) => {
          const unwrapped = unwrapWorkspaceResult(result);
          if (unwrapped.success && workspaceRevision === revisionAtStart) {
            state.workspace = unwrapped.workspace;
            workspaceRevision += 1;
          }
          if (action === "create") clearQuickAddOnRender = true;
        },
      );
    }

    function clearHostAckTimer() {
      if (hostAckTimer !== null) {
        clearTimeoutFn(hostAckTimer);
        hostAckTimer = null;
      }
    }

    function finishHostAcknowledgement(ack, { timedOut = false } = {}) {
      if (!ack || pendingHostAck !== ack) return false;
      clearHostAckTimer();
      pendingHostAck = null;
      state.pendingOperation = "";
      if (timedOut) {
        state.connected = false;
        state.liveState = { ...(state.liveState || {}), connected: false };
        setFeedback("命令已发送，但尚未收到桌宠状态确认，请检查桌宠是否仍在运行。", "warning");
      } else {
        if (ack.action === "start") {
          const minutes = Math.round(Number(state.liveState?.plannedDurationMs) / 60000);
          if (Number.isInteger(minutes) && minutes >= 1 && minutes <= 180) {
            state.lastDuration = minutes;
            try { windowObject.localStorage?.setItem("deskpet.lastFocusDuration", String(minutes)); } catch {}
          }
          state.durationDraft = "";
          state.durationBadInput = false;
        }
        resultFeedback({}, ack.pendingName);
      }
      render();
      return true;
    }

    async function runHostControl(action, options = {}) {
      const normalizedAction = String(action || "").trim();
      if (state.pendingOperation) {
        const result = { success: false, error: "operation-pending" };
        reportFailure(result);
        return result;
      }
      const pendingName = `focus:${normalizedAction}`;
      const ack = {
        action: normalizedAction,
        liveRevision,
        pendingName,
        previous: state.liveState,
      };
      pendingHostAck = ack;
      state.pendingOperation = pendingName;
      render();
      try {
        const result = await bridge.controlPetFocus({
          action: normalizedAction,
          ...(options.confirmed ? { confirmed: true } : {}),
          ...(options.durationMinutes ? { durationMinutes: options.durationMinutes } : {}),
        });
        if (!result || result.success === false) {
          pendingHostAck = null;
          state.pendingOperation = "";
          if (errorCode(result) === "no-pet-window") state.connected = false;
          reportFailure(result || { error: "unknown-error" });
          render();
          return result || { success: false, error: "unknown-error" };
        }
        if (pendingHostAck === ack) {
          hostAckTimer = setTimeoutFn(
            () => finishHostAcknowledgement(ack, { timedOut: true }),
            Math.max(250, Number(hostAckTimeoutMs) || 2_000),
          );
        }
        return { ...result, awaitingAcknowledgement: pendingHostAck === ack };
      } catch (error) {
        if (pendingHostAck === ack) pendingHostAck = null;
        state.pendingOperation = "";
        if (errorCode(error) === "no-pet-window") state.connected = false;
        reportFailure(error);
        render();
        return { success: false, error: errorCode(error) || "operation-failed" };
      }
    }

    async function openWindowMode(mode) {
      const focusMode = mode === "music-focus";
      return executeExclusive(
        focusMode ? "window:music-focus" : "window:focus",
        () => focusMode
          ? bridge.openImmersiveMusic({ focusMode: true })
          : bridge.openFocusImmersive(),
      );
    }

    function findTask(taskId) {
      const tasks = Array.isArray(state.workspace?.tasks) ? state.workspace.tasks : [];
      return tasks.find((task) => String(task.id) === String(taskId));
    }

    async function handleTaskAction(action, taskId) {
      if (action === "cancel-edit") {
        state.editingTask = null;
        render();
        return { success: true };
      }
      if (action === "clear-completed") {
        if (!windowObject.confirm("清理所有已完成任务？此操作无法撤销。")) return { success: false, error: "cancelled" };
        return mutateWorkspace({ action: "clear-completed" });
      }
      const task = findTask(taskId);
      if (!task) {
        reportFailure("task-not-found");
        return { success: false, error: "task-not-found" };
      }
      if (action === "delete") {
        if (!windowObject.confirm(`删除任务“${task.title || "未命名任务"}”？此操作无法撤销。`)) {
          return { success: false, error: "cancelled" };
        }
      }
      if (action === "edit") {
        if (["focus", "short-break", "long-break"].includes(state.liveState?.phase)
          && ["running", "paused"].includes(state.liveState?.status)) {
          reportFailure("active-session-locked");
          return { success: false, error: "active-session-locked" };
        }
        state.editingTask = { taskId, title: task.title || "", estimatedPomodoros: task.estimatedPomodoros || 1 };
        render();
        rootElement.querySelector?.('[data-task-edit-field="title"]')?.focus?.();
        return { success: true, editing: true };
      }
      return mutateWorkspace({ action, taskId });
    }

    async function handleFocusAction(action) {
      if (
        (action === "end" && !windowObject.confirm("结束当前阶段？本轮专注可能会记为中断。"))
        || (action === "reset" && !windowObject.confirm("重置当前计时？当前进度将被清除。"))
      ) {
        return { success: false, error: "cancelled" };
      }
      const input = action === "start" ? documentObject.getElementById("focus-round-duration") : null;
      const rawDuration = input ? input.value : state.durationDraft;
      const durationMinutes = action === "start" && rawDuration ? Number(rawDuration) : undefined;
      if (input?.validity?.badInput || (durationMinutes !== undefined
        && (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 180))) {
        setFeedback("本轮时长请输入 1 到 180 之间的整数。", "error");
        input?.focus?.();
        return { success: false, error: "invalid-duration" };
      }
      return runHostControl(action, { confirmed: action === "end" || action === "reset", durationMinutes });
    }

    async function handleSubmit(event) {
      const form = event?.target;
      if (form?.matches?.("[data-focus-edit-form]")) {
        event.preventDefault();
        const draft = state.editingTask;
        if (!draft) return;
        const title = String(form.querySelector("[name='title']")?.value || "").trim();
        const estimate = Number(form.querySelector("[name='estimatedPomodoros']")?.value);
        draft.title = title;
        draft.estimatedPomodoros = estimate;
        if (!title || title.length > 60) { reportFailure("invalid-title"); return; }
        if (!Number.isInteger(estimate) || estimate < 1 || estimate > 20) {
          setFeedback("预计番茄数必须是 1 到 20 的整数。", "error");
          return;
        }
        const result = await mutateWorkspace({ action: "update", taskId: draft.taskId, title, estimatedPomodoros: estimate });
        if (result?.success || result?.error === "no-change") { state.editingTask = null; render(); }
        return;
      }
      if (!form?.matches?.("[data-focus-task-form]")) return;
      event.preventDefault();
      const titleInput = form.querySelector?.("[name='title']")
        || documentObject.getElementById("focus-task-title");
      const estimateInput = form.querySelector?.("[name='estimatedPomodoros']")
        || documentObject.getElementById("focus-task-estimate");
      const title = String(titleInput?.value || "").trim();
      if (!title || title.length > 60) {
        reportFailure("invalid-title");
        return;
      }
      const estimate = Number(estimateInput?.value || 1);
      const estimatedPomodoros = Number.isInteger(estimate) && estimate >= 1 && estimate <= 20
        ? estimate
        : 1;
      const startNow = event.submitter?.dataset?.startAfterCreate === "true";
      if (startNow) {
        const model = view.createFocusCenterViewModel(state);
        if (!model.connected || model.primary.action !== "start" || model.locked) return;
        if (!view.roundDurationPreview(state.durationDraft, model.workspace.focusDurationMinutes, state.durationBadInput).valid) {
          setFeedback("本轮时长请输入 1 到 180 之间的整数。", "error");
          documentObject.getElementById("focus-round-duration")?.focus?.();
          return;
        }
      }
      const created = await mutateWorkspace({ action: "create", title, estimatedPomodoros });
      if (startNow && created?.success && created.workspace?.currentTaskId
          && created.workspace.currentTaskId === state.workspace?.currentTaskId) {
        await handleFocusAction("start");
      }
    }

    async function handleClick(event) {
      const button = event?.target?.closest?.("button");
      if (!button || button.disabled) return;
      if (button.dataset?.durationPreset) {
        state.durationDraft = button.dataset.durationPreset;
        state.durationBadInput = false;
        render();
        rootElement.querySelector(`[data-duration-preset="${Number(state.durationDraft)}"]`)?.focus?.();
        return;
      }
      const taskAction = button.dataset?.taskAction;
      if (taskAction) {
        const menu = button.closest?.("details.focus-task-menu");
        if (menu) menu.open = false;
        await handleTaskAction(taskAction, button.dataset.taskId || "");
        return;
      }
      if (button.dataset?.historyAction === "clear") {
        if (!windowObject.confirm("清空全部专注历史？此操作无法撤销。")) return;
        await mutateWorkspace({ action: "clear-records" });
        return;
      }
      if (button.dataset?.focusAction) {
        await handleFocusAction(button.dataset.focusAction);
        return;
      }
      if (button.dataset?.windowAction === "open-focus-fullscreen") {
        await openWindowMode("focus");
      } else if (button.dataset?.windowAction === "open-music-focus") {
        await openWindowMode("music-focus");
      }
    }

    async function handleKeydown(event) {
      if (event?.key === "Escape" && state.editingTask && !state.pendingOperation) {
        event.preventDefault?.();
        state.editingTask = null;
        render();
        return;
      }
      const typing = isTypingTarget(event?.target);
      if ((event?.key === "F11" || event?.code === "F11") && !event?.repeat) {
        event.preventDefault?.();
        return openWindowMode("focus");
      }
      if (typing || event?.repeat || event?.altKey || event?.ctrlKey || event?.metaKey) return undefined;
      if (event?.code === "Space" || event?.key === " ") {
        event.preventDefault?.();
        const primary = view.primaryFocusControl(state.liveState || {});
        return handleFocusAction(primary.action);
      }
      if (String(event?.key || "").toLowerCase() === "t") {
        event.preventDefault?.();
        focusQuickAdd();
      }
      return undefined;
    }

    function handleIntent(intent = {}) {
      if (intent.quickAdd === true) {
        pendingQuickAdd = true;
        if (loaded) focusQuickAdd();
      }
    }

    function runSafely(task) {
      Promise.resolve(task).catch((error) => reportFailure(error));
    }

    const onSubmit = (event) => runSafely(handleSubmit(event));
    const onInput = (event) => {
      if (event.target?.id === "focus-round-duration") {
        state.durationDraft = event.target.value;
        state.durationBadInput = event.target.validity?.badInput === true;
        const model = view.createFocusCenterViewModel(state);
        const preview = view.roundDurationPreview(state.durationDraft, model.workspace.focusDurationMinutes, state.durationBadInput);
        const timer = rootElement.querySelector(".focus-timer");
        if (timer) {
          timer.textContent = preview.valid ? view.formatRemaining(preview.ms) : "--:--";
          timer.dateTime = `PT${preview.ms / 1000}S`;
        }
        const error = documentObject.getElementById("focus-duration-error");
        if (error) error.hidden = preview.valid;
        event.target.setAttribute("aria-invalid", String(!preview.valid));
        const start = rootElement.querySelector('[data-focus-action="start"]');
        if (start) start.disabled = !preview.valid || !model.connected || !model.selectedTask || Boolean(model.pendingOperation);
      }
      const field = event.target?.dataset?.taskEditField;
      if (state.editingTask && field) {
        state.editingTask[field] = event.target.value;
      }
    };
    const onClick = (event) => runSafely(handleClick(event));
    const onKeydown = (event) => runSafely(handleKeydown(event));
    const onBeforeUnload = () => destroy();

    function subscribe() {
      if (typeof bridge.onFocusWorkspaceChanged === "function") {
        cleanups.push(bridge.onFocusWorkspaceChanged((workspace) => {
          if (destroyed) return;
          const unwrapped = unwrapWorkspaceResult(workspace);
          if (!unwrapped.success) {
            reportFailure(unwrapped);
            return;
          }
          workspaceRevision += 1;
          state.workspace = unwrapped.workspace;
          render();
        }));
      }
      if (typeof bridge.onFocusLiveStateChanged === "function") {
        cleanups.push(bridge.onFocusLiveStateChanged((liveState) => {
          if (destroyed) return;
          const unwrapped = unwrapLiveStateResult(liveState);
          if (!unwrapped.success) {
            state.connected = false;
            reportFailure(unwrapped);
            render();
            return;
          }
          const previousLiveState = state.liveState;
          liveRevision += 1;
          state.liveState = unwrapped.liveState;
          state.connected = unwrapped.liveState.connected === true;
          const ack = pendingHostAck;
          if (!state.connected && ack) {
            pendingHostAck = null;
            clearHostAckTimer();
            state.pendingOperation = "";
            reportFailure("no-pet-window");
            render();
            return;
          }
          if (
            ack
            && liveRevision > ack.liveRevision
            && doesLiveStateAcknowledge(ack.action, ack.previous, unwrapped.liveState)
          ) {
            finishHostAcknowledgement(ack);
            return;
          }
          if (isRemainingOnlyUpdate(previousLiveState, unwrapped.liveState) && patchTimer(unwrapped.liveState)) {
            return;
          }
          render();
        }));
      }
      if (typeof bridge.onFocusCenterIntent === "function") {
        cleanups.push(bridge.onFocusCenterIntent(handleIntent));
      }
    }

    async function start() {
      if (started) return state;
      started = true;
      subscribe();
      rootElement.addEventListener("submit", onSubmit);
      rootElement.addEventListener("input", onInput);
      rootElement.addEventListener("click", onClick);
      windowObject.addEventListener("keydown", onKeydown);
      windowObject.addEventListener("beforeunload", onBeforeUnload);

      const workspaceRevisionAtStart = workspaceRevision;
      const liveRevisionAtStart = liveRevision;
      let workspaceRequest;
      let liveRequest;
      try {
        workspaceRequest = bridge.getFocusWorkspace();
        liveRequest = bridge.getFocusLiveState();
      } catch (error) {
        reportFailure(error);
        render();
        return state;
      }
      const settle = (request) => Promise.resolve(request).then(
        (value) => ({ success: true, value }),
        (error) => ({ success: false, error }),
      );
      const [workspaceResponse, liveResponse] = await Promise.all([
        settle(workspaceRequest),
        settle(liveRequest),
      ]);

      if (workspaceRevision === workspaceRevisionAtStart) {
        const result = workspaceResponse.success
          ? unwrapWorkspaceResult(workspaceResponse.value)
          : { success: false, error: workspaceResponse.error };
        if (result.success) state.workspace = result.workspace;
        else reportFailure(result);
      }
      if (liveRevision === liveRevisionAtStart) {
        const result = liveResponse.success
          ? unwrapLiveStateResult(liveResponse.value)
          : { success: false, error: liveResponse.error };
        if (result.success) {
          state.liveState = result.liveState;
          state.connected = result.liveState.connected === true;
        } else {
          state.connected = false;
          reportFailure(result);
        }
      }
      render();
      return state;
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      rootElement.removeEventListener("submit", onSubmit);
      rootElement.removeEventListener("input", onInput);
      rootElement.removeEventListener("click", onClick);
      windowObject.removeEventListener("keydown", onKeydown);
      windowObject.removeEventListener("beforeunload", onBeforeUnload);
      pendingHostAck = null;
      clearHostAckTimer();
      while (cleanups.length) {
        const cleanup = cleanups.pop();
        if (typeof cleanup === "function") {
          try { cleanup(); } catch (_error) { /* Best-effort renderer teardown. */ }
        }
      }
    }

    return {
      destroy,
      focusQuickAdd,
      getState,
      handleFocusAction,
      handleIntent,
      handleKeydown,
      handleTaskAction,
      mutateWorkspace,
      openWindowMode,
      render,
      runHostControl,
      start,
    };
  }

  const api = {
    createFocusCenterController,
    doesLiveStateAcknowledge,
    feedbackForError,
    isRemainingOnlyUpdate,
    isTypingTarget,
    renderBootFailure,
    unwrapLiveStateResult,
    unwrapWorkspaceResult,
  };

  if (root) root.DeskpetFocusCenterController = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  if (root?.document && root?.deskpet && root?.DeskpetFocusCenterView) {
    const boot = () => {
      try {
        const controller = createFocusCenterController();
        root.focusCenterController = controller;
        controller.start().catch((error) => renderBootFailure(root.document, error));
      } catch (error) {
        renderBootFailure(root.document, error);
      }
    };
    if (root.document.readyState === "loading") {
      root.document.addEventListener("DOMContentLoaded", boot, { once: true });
    } else {
      boot();
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
