(function bootFocusImmersive() {
  const root = document.querySelector("#focus-immersive-root");
  const bridge = window.deskpet;
  const view = window.DeskpetFocusImmersiveView;
  let state = {};
  let tasks = [];
  let taskDrawerOpen = false;
  let petMode = "embedded";
  let eventReceived = false;
  let workspaceEventReceived = false;
  let settingsEventReceived = false;
  let petEventReceived = false;
  let closing = false;
  const clockStyleKey = "deskpet.focusImmersiveClockStyle";
  let clockStyle = "digital";
  try {
    const saved = window.localStorage.getItem(clockStyleKey);
    if (["flip", "ring"].includes(saved)) clockStyle = saved;
  } catch (_error) {
    // The selector still works for this window.
  }
  const pendingActions = new Set();
  const unsubscribers = [];

  root.innerHTML = view.renderFocusImmersiveShell({ petMode });
  const surface = root.querySelector('[data-focus-role="surface"]');
  const petImage = root.querySelector('[data-focus-role="pet"]');
  const petToggle = root.querySelector('[data-focus-action="togglePet"]');
  const clockSelector = root.querySelector('[data-focus-role="clock-style"]');
  if (clockSelector) {
    clockSelector.value = clockStyle;
    clockSelector.addEventListener("change", () => {
      clockStyle = clockSelector.value;
      try {
        window.localStorage.setItem(clockStyleKey, clockStyle);
      } catch (_error) {
        // Keep the selection until the window closes.
      }
      render();
    });
  }
  const framePreloader = window.DeskpetFramePreload.createFramePreloader();
  const petPresenter = window.DeskpetFocusImmersivePet.createImmersivePetPresenter({
    image: petImage,
    rootElement: surface,
    toggleButton: petToggle,
    preload: (src) => framePreloader.preload(src),
  });
  const companion = window.DeskpetImmersiveCompanion?.mount({ bridge, toolbar: root.querySelector(".focus-immersive__header nav"), petImage });

  function render() {
    view.patchFocusImmersive(root, state, tasks, { taskDrawerOpen, petMode, clockStyle });
  }

  function feedback(message = "", tone = "info") {
    view.setFocusImmersiveFeedback(root, message, tone);
  }

  function workspacePayload(payload) {
    const workspace = payload && payload.workspace ? payload.workspace : payload;
    return workspace && Array.isArray(workspace.tasks) ? workspace : null;
  }

  function applyWorkspace(workspace) {
    if (!workspace || !Array.isArray(workspace.tasks)) return false;
    tasks = workspace.tasks;
    render();
    return true;
  }

  async function loadWorkspace() {
    if (typeof bridge.getFocusWorkspace === "function") {
      try {
        const result = await bridge.getFocusWorkspace();
        const workspace = workspacePayload(result);
        if (workspace) return workspace;
      } catch (_error) {
        // Fall through to the legacy task reader.
      }
    }
    const legacyTasks = typeof bridge.getFocusTasks === "function"
      ? await bridge.getFocusTasks()
      : [];
    return { tasks: Array.isArray(legacyTasks) ? legacyTasks : [] };
  }

  async function refreshWorkspace() {
    const workspace = await loadWorkspace();
    applyWorkspace(workspace);
  }

  async function setPetMode(nextMode) {
    const previous = petMode;
    petMode = petPresenter.setMode(nextMode);
    render();
    try {
      const result = await bridge.updateSettings({ focusImmersivePetMode: petMode });
      if (result?.success === false) throw new Error(result.error || "settings-save-failed");
      petMode = petPresenter.setMode(result?.focusImmersivePetMode || petMode);
      feedback();
    } catch (_error) {
      petMode = petPresenter.setMode(previous);
      feedback("桌宠显示设置保存失败，请重试", "error");
    }
    render();
  }

  async function runAction(action) {
    if (pendingActions.has(action)) return;
    if (["end", "reset"].includes(action) && !window.confirm(action === "reset" ? "重置当前计时？当前进度将被清除。" : "结束当前阶段？本轮专注会记为中断。")) return;
    if (action === "togglePet") {
      await setPetMode(petMode === "embedded" ? "hidden" : "embedded");
      return;
    }
    if (action === "toggleTasks") {
      taskDrawerOpen = !taskDrawerOpen;
      render();
      return;
    }
    if (action === "close") {
      if (closing) return;
      closing = true;
      try {
        const result = await bridge.close();
        if (result?.success === false) throw new Error(result.error || "close-failed");
      } catch (error) {
        closing = false;
        feedback("退出全屏失败，请重试", "error");
        throw error;
      }
      return;
    }
    pendingActions.add(action);
    feedback("正在处理…");
    try {
      const result = action === "openMusic"
        ? await bridge.openImmersiveMusic({ focusMode: true })
        : await bridge.controlPetFocus({ action, ...(["end", "reset"].includes(action) ? { confirmed: true } : {}) });
      if (result?.success === false) throw new Error(result.error || "focus-action-failed");
      feedback();
    } catch (error) {
      feedback(error.message === "focus-task-required" ? "请先在任务列表中选择一个任务。" : "操作失败，请确认桌宠仍在运行", "error");
      throw error;
    } finally {
      pendingActions.delete(action);
    }
  }

  root.addEventListener("click", (event) => {
    const taskButton = event.target.closest?.("[data-focus-task-id]");
    if (taskButton) {
      if (taskButton.disabled) return;
      bridge.mutateFocusWorkspace({
        action: "select",
        taskId: taskButton.dataset.focusTaskId,
      })
        .then((result) => {
          if (result?.success === false) throw new Error(result.error || "task-select-failed");
          if (!applyWorkspace(result.workspace)) throw new Error("workspace-missing");
        })
        .catch((error) => feedback(error.message === "active-session-locked" ? "当前阶段结束后可切换任务。" : "任务切换失败，请重试", "error"));
      return;
    }
    const button = event.target.closest?.("[data-focus-action]");
    if (!button) return;
    runAction(button.dataset.focusAction).catch(() => {});
  });

  root.addEventListener("submit", (event) => {
    if (!event.target.matches?.("[data-focus-task-form]")) return;
    event.preventDefault();
    const data = new FormData(event.target);
    bridge.mutateFocusWorkspace({
      action: "create",
      title: String(data.get("title") || ""),
      estimatedPomodoros: Number(data.get("estimate")) || 1,
    }).then((result) => {
      if (result?.success === false) throw new Error(result.error || "task-create-failed");
      if (!applyWorkspace(result.workspace)) throw new Error("workspace-missing");
      event.target.reset();
    }).catch(() => feedback("任务添加失败，请重试", "error"));
  });

  window.addEventListener("keydown", (event) => {
    if (event.target.matches?.("input, textarea, select") || event.isComposing || event.repeat) return;
    const key = String(event.key || "").toLowerCase();
    if (key === "escape") {
      event.preventDefault();
      if (taskDrawerOpen) { taskDrawerOpen = false; render(); }
      else bridge.controlImmersiveWindow?.("leave-fullscreen").catch(() => {});
    } else if (key === " " || event.code === "Space") {
      if (event.target.closest?.("button, summary, a, [contenteditable]")) return;
      event.preventDefault();
      const action = root.querySelector(".focus-immersive__primary")?.dataset.focusAction;
      if (action) runAction(action).catch(() => {});
    } else if (key === "t") {
      runAction("toggleTasks").catch(() => {});
    } else if (key === "m") {
      runAction("openMusic").catch(() => {});
    } else if (key === "p") {
      event.preventDefault();
      runAction("togglePet").catch(() => {});
    }
  });

  const unsubscribeLiveState = bridge.onFocusLiveStateChanged((nextState) => {
    eventReceived = true;
    state = nextState || {};
    render();
    if (typeof bridge.onFocusWorkspaceChanged !== "function") refreshWorkspace().catch(() => {});
  });
  if (typeof unsubscribeLiveState === "function") unsubscribers.push(unsubscribeLiveState);

  if (typeof bridge.onFocusWorkspaceChanged === "function") {
    const unsubscribeWorkspace = bridge.onFocusWorkspaceChanged((payload) => {
      const workspace = workspacePayload(payload);
      if (!workspace) return;
      workspaceEventReceived = true;
      applyWorkspace(workspace);
    });
    if (typeof unsubscribeWorkspace === "function") unsubscribers.push(unsubscribeWorkspace);
  }

  if (typeof bridge.onSettingsChanged === "function") {
    const unsubscribeSettings = bridge.onSettingsChanged((settings) => {
      if (!settings || !Object.hasOwn(settings, "focusImmersivePetMode")) return;
      settingsEventReceived = true;
      petMode = petPresenter.setMode(settings.focusImmersivePetMode);
      render();
    });
    if (typeof unsubscribeSettings === "function") unsubscribers.push(unsubscribeSettings);
  }

  if (typeof bridge.onPetVisualStateChanged === "function") {
    const unsubscribePet = bridge.onPetVisualStateChanged((nextState) => {
      petEventReceived = true;
      petPresenter.present(nextState).catch(() => {});
    });
    if (typeof unsubscribePet === "function") unsubscribers.push(unsubscribePet);
  }

  window.addEventListener("beforeunload", () => {
    companion?.dispose();
    petPresenter.dispose();
    while (unsubscribers.length > 0) {
      try { unsubscribers.pop()(); } catch (_error) { /* best-effort cleanup */ }
    }
  });

  Promise.all([
    bridge.getFocusLiveState(),
    loadWorkspace(),
    typeof bridge.getSettings === "function" ? bridge.getSettings() : {},
    typeof bridge.getPetVisualState === "function" ? bridge.getPetVisualState() : null,
  ]).then(([initialState, workspace, settings, petStateResult]) => {
    if (!eventReceived) state = initialState || {};
    if (!workspaceEventReceived) applyWorkspace(workspace);
    if (!settingsEventReceived) {
      petMode = petPresenter.setMode(settings?.focusImmersivePetMode);
    }
    const initialPetState = petStateResult?.state || petStateResult;
    if (!petEventReceived && initialPetState) {
      petPresenter.present(initialPetState).catch(() => {});
    }
    render();
  }).catch(() => {
    feedback("全屏专注初始化失败，请关闭后重试", "error");
    render();
  });
})();
