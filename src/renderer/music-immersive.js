(function bootMusicImmersive() {
  const root = document.querySelector("#music-immersive-root");
  const bridge = window.deskpet;
  const view = window.DeskpetMusicImmersiveView;
  const feedback = new window.OperationFeedback({ host: document.querySelector("#immersive-feedback") });
  let liveState = {};
  let playbackState = { queue: [], currentIndex: -1 };
  let focusState = {};
  let focusMode = false;
  let queueOpen = false;
  let closing = false;
  let seekPointer = null;
  let seekRevision = 0;
  let seekTarget = null;
  const received = new Set();
  const pending = new Set();
  const cleanups = [];
  root.innerHTML = view.renderImmersivePlayer();
  cleanups.push(window.DeskpetMusicVolume?.mount(root.querySelector("[data-music-volume]"), bridge, { reportError: text => feedback.error(text) }));
  const companion = window.DeskpetImmersiveCompanion?.mount({ bridge, toolbar: root.querySelector(".immersive-player__header-actions") });
  cleanups.push(() => companion?.dispose());

  function render() {
    view.patchImmersivePlayer(root, liveState, playbackState, { queueOpen, focusMode, focusState });
    const seek = root.querySelector("[data-immersive-seek]");
    if (seekPointer === null && seekTarget === null) {
      seek.max = String(Math.max(0, Number(liveState.duration) || 0));
      seek.value = String(Math.max(0, Number(liveState.currentTime) || 0));
      root.querySelector("[data-immersive-current-time]").textContent = view.formatTime(liveState.currentTime);
    }
    seek.disabled = !(Number(liveState.duration) > 0);
    root.querySelector("[data-immersive-duration]").textContent = view.formatTime(liveState.duration);
  }

  function showFeedback(message, tone) {
    if (tone === "error") feedback.error(message);
    else if (tone === "ok") feedback.success(message);
    else feedback.pending(message);
  }

  async function perform(key, operation, button) {
    if (pending.has(key)) return { success: false, error: "operation-pending" };
    pending.add(key);
    if (button) { button.dataset.pending = "true"; button.disabled = true; button.setAttribute("aria-busy", "true"); }
    feedback.pending("正在处理…");
    try {
      const result = await operation();
      if (result?.success === false) throw result;
      feedback.clear();
      return result;
    } catch (error) {
      feedback.error(error?.error === "focus-task-required"
        ? "请先在专注中心选择一个任务。" : window.DeskpetMusicFeedback.errorText(error));
      return { success: false };
    } finally {
      pending.delete(key);
      if (button) { delete button.dataset.pending; button.disabled = false; button.removeAttribute("aria-busy"); }
      render();
    }
  }

  async function sendControl(action, extra = {}, button = null) {
    if (action === "close") {
      if (closing) return;
      closing = true;
      try { await bridge.close(); } catch (_error) { closing = false; feedback.error("窗口关闭失败，请重试。"); }
      return;
    }
    if (action === "toggleQueue") {
      setQueueOpen(!queueOpen);
      return;
    }
    if (action === "toggleFocusMode") {
      const next = !focusMode;
      const result = await perform("mode", () => bridge.setMusicImmersiveMode({ focusMode: next }), button);
      if (result?.success !== false) { focusMode = next; if (next) queueOpen = false; render(); }
      return;
    }
    if (action === "openLibrary") return perform("library", () => bridge.openMusicWindow({ view: "search" }), button);
    return perform("music", () => bridge.controlPetMusic({ action, ...extra }), button);
  }

  function setQueueOpen(open) {
    queueOpen = open;
    render();
    root.querySelector(open
      ? '.immersive-queue [data-immersive-action="toggleQueue"]'
      : '.immersive-player__controls [data-immersive-action="toggleQueue"]')?.focus?.();
  }

  async function commitSeek(seconds) {
    const revision = ++seekRevision;
    seekTarget = seconds;
    try {
      const result = await bridge.controlPetMusic({ action: "seek", seconds });
      if (revision === seekRevision && result?.success === false) {
        feedback.error(window.DeskpetMusicFeedback.errorText(result));
      }
    } catch (error) {
      if (revision === seekRevision) feedback.error(window.DeskpetMusicFeedback.errorText(error));
    } finally {
      if (revision === seekRevision) { seekTarget = null; render(); }
    }
  }

  cleanups.push(window.DeskpetMusicQueueControls.attach({
    element: root, bridge, feedback: showFeedback,
    onChanged: (state) => { playbackState = state; render(); },
    play: (songId) => sendControl("playQueueItem", { songId }),
  }));
  root.addEventListener("click", (event) => {
    const focusButton = event.target.closest("[data-focus-action]");
    if (focusButton && !focusButton.disabled) {
      const action = focusButton.dataset.focusAction;
      if (action === "end" && !window.confirm("结束当前专注？未完成的本轮不会计入完成次数。")) return;
      perform("focus", () => bridge.controlPetFocus({ action, ...(action === "end" ? { confirmed: true } : {}) }), focusButton);
      return;
    }
    const button = event.target.closest("[data-immersive-action]");
    if (button && !button.disabled) sendControl(button.dataset.immersiveAction, {}, button);
  });
  root.addEventListener("input", (event) => {
    if (event.target.matches("[data-immersive-seek]")) root.querySelector("[data-immersive-current-time]").textContent = view.formatTime(event.target.value);
  });
  root.addEventListener("pointerdown", (event) => {
    if (event.target.matches("[data-immersive-seek]") && event.button === 0) seekPointer = event.pointerId;
  });
  for (const name of ["pointerup", "pointercancel"]) {
    window.addEventListener(name, (event) => {
      if (seekPointer !== event.pointerId) return;
      seekPointer = null;
      // The native range dispatches its change after pointer release.
      if (name === "pointercancel") render();
      else setTimeout(render, 0);
    });
  }
  root.addEventListener("change", (event) => {
    if (event.target.matches("[data-immersive-seek]")) commitSeek(Number(event.target.value));
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && queueOpen && !event.defaultPrevented) {
      event.preventDefault();
      setQueueOpen(false);
      return;
    }
    if (event.repeat || event.target.closest?.("input, textarea, select, button, summary, [contenteditable]")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      bridge.controlImmersiveWindow?.("leave-fullscreen").catch(() => {});
    } else if (event.key === " " || event.code === "Space") { event.preventDefault(); sendControl("playPause"); }
    else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      sendControl("seek", { seconds: Math.min(Number(liveState.duration) || Number.MAX_SAFE_INTEGER, Math.max(0, (Number(liveState.currentTime) || 0) + (event.key === "ArrowLeft" ? -5 : 5))) });
    } else {
      const action = { m: "cycleMode", q: "toggleQueue", f: "toggleFocusMode" }[event.key.toLowerCase()];
      if (action) sendControl(action);
    }
  });

  const subscriptions = [
    ["live", "onMusicLiveStateChanged", (state) => { liveState = state || {}; }],
    ["playback", "onMusicPlaybackStateChanged", (state) => { playbackState = state || { queue: [], currentIndex: -1 }; }],
    ["focus", "onFocusLiveStateChanged", (state) => { focusState = state || {}; }],
    ["mode", "onMusicImmersiveModeChanged", (state) => { focusMode = state?.focusMode === true; if (focusMode) queueOpen = false; }],
  ];
  for (const [key, method, apply] of subscriptions) cleanups.push(bridge[method]((state) => { received.add(key); apply(state); render(); }));
  const getters = ["getMusicLiveState", "getMusicPlaybackState", "getFocusLiveState", "getMusicImmersiveMode"];
  getters.forEach((method, index) => {
    bridge[method]().then((state) => { const [key, , apply] = subscriptions[index]; if (!received.has(key)) apply(state); render(); })
      .catch(() => feedback.error("部分状态加载失败，请关闭后重新打开播放器。"));
  });
  window.addEventListener("beforeunload", () => { cleanups.forEach((dispose) => dispose?.()); feedback.clear(); }, { once: true });
  render();
})();
