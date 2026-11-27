(function attachMusicImmersiveView(root) {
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

  function formatTime(value) {
    const seconds = Math.max(0, Math.floor(Number(value) || 0));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function safeArtwork(value) {
    const url = typeof value === "string" ? value.trim() : "";
    return /^https?:\/\//i.test(url) ? url : "";
  }

  function modeIcon(mode) {
    if (mode === "shuffle") return "🔀";
    if (mode === "repeat-one") return "↻¹";
    if (mode === "heartbeat") return "♡";
    return "⇅";
  }

  function modeLabel(mode) {
    if (mode === "shuffle") return "随机播放";
    if (mode === "repeat-one") return "单曲循环";
    if (mode === "heartbeat") return "心动模式";
    return "顺序播放";
  }

  function preferLiveEventState(initialState, currentState, eventReceived) {
    return eventReceived ? currentState : (initialState || {});
  }

  function renderControl(action, icon, label, options = {}) {
    const pressed = typeof options.pressed === "boolean"
      ? ` aria-pressed="${options.pressed ? "true" : "false"}"`
      : "";
    const disabled = options.disabled ? " disabled aria-disabled=\"true\"" : "";
    return `<button type="button" class="immersive-control immersive-control--${escapeHtml(action)}" data-immersive-action="${escapeHtml(action)}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}"${pressed}${disabled}><span aria-hidden="true">${icon}</span></button>`;
  }

  function renderQueue(playbackState, currentSongId) {
    const searchView = root.DeskpetMusicSearchView || (typeof require === "function" ? require("./music-search-view") : null);
    if (searchView) return searchView.renderPlaybackList(playbackState.queue || [], { ...playbackState, kind: "queue" });
    const queue = Array.isArray(playbackState.queue) ? playbackState.queue : [];
    if (!queue.length) {
      return '<p class="immersive-queue__empty">当前没有播放队列</p>';
    }
    return `<ol class="immersive-queue__list">${queue.map((item, index) => {
      const current = index === playbackState.currentIndex || String(item.id) === String(currentSongId);
      const unavailable = item.playable === false;
      return `<li class="immersive-queue__item${current ? " is-current" : ""}${unavailable ? " is-unavailable" : ""}"${current ? ' aria-current="true"' : ""}>
        <span class="immersive-queue__index">${current ? "♪" : String(index + 1).padStart(2, "0")}</span>
        <span class="immersive-queue__meta"><strong>${escapeHtml(item.title || "未知歌曲")}</strong><small>${escapeHtml(item.artist || "未知歌手")}</small></span>
        ${unavailable ? '<span class="immersive-queue__state">不可播放</span>' : ""}
      </li>`;
    }).join("")}</ol>`;
  }

  function formatFocusTime(value) {
    const seconds = Math.max(0, Math.ceil((Number(value) || 0) / 1000));
    return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function focusPrimary(state) {
    if (state.status === "paused") return { action: "togglePause", icon: "▶", label: "继续" };
    if (["focus", "short-break", "long-break"].includes(state.phase)) {
      return { action: "togglePause", icon: "Ⅱ", label: "暂停" };
    }
    if (state.phase === "waiting-for-break") return { action: "startBreak", icon: "☕", label: "休息" };
    return { action: "start", icon: "▶", label: "开始" };
  }

  function renderFocusRail(state = {}, open = false) {
    const primary = focusPrimary(state);
    const timing = describeFocusTiming(state);
    const phase = state.status === "paused"
      ? "已暂停"
      : state.phase === "focus"
        ? "专注中"
        : state.phase?.includes("break")
          ? "休息中"
          : "准备专注";
    return `<aside class="immersive-focus${open ? " is-open" : ""}" aria-label="专注计时" aria-hidden="${open ? "false" : "true"}">
      <header><span>DeskPet Focus</span><button type="button" data-immersive-action="toggleFocusMode" aria-label="收起专注计时">×</button></header>
      <p>${escapeHtml(phase)}</p>
      <small class="immersive-focus__next-step">${timing.nextLabel}</small>
      <time>${timing.waiting && !timing.displayMs ? "--:--" : formatFocusTime(timing.displayMs)}</time>
      <h2>${escapeHtml(state.taskTitle || "选择任务后开始专注")}</h2>
      <div class="immersive-focus__goal"><span>今日进度</span><strong>${Math.max(0, Number(state.todayFocusMinutes) || 0)} / ${Math.max(1, Number(state.dailyGoalMinutes) || 100)} 分钟</strong></div>
      <div class="immersive-focus__controls">
        <button type="button" data-focus-action="${primary.action}"><span aria-hidden="true">${primary.icon}</span>${primary.label}</button>
        <button type="button" data-focus-action="end">结束</button>
        <button type="button" data-focus-action="skipBreak">跳过休息</button>
      </div>
    </aside>`;
  }

  function renderImmersivePlayer(liveState = {}, playbackState = {}, options = {}) {
    const artwork = safeArtwork(liveState.coverUrl);
    const duration = Number.isFinite(Number(liveState.duration)) && Number(liveState.duration) > 0
      ? Number(liveState.duration)
      : 0;
    const currentTime = Math.min(
      Math.max(0, Number(liveState.currentTime) || 0),
      duration || Number.MAX_SAFE_INTEGER,
    );
    const currentLyric = liveState.currentLyric || {};
    const nextLyric = liveState.nextLyric || {};
    const hasSong = !!liveState.songId;
    const queueOpen = options.queueOpen === true;
    const focusMode = options.focusMode === true;
    const focusState = options.focusState || {};

    return `<section class="immersive-player${queueOpen ? " has-open-queue" : ""}${focusMode ? " has-focus-mode" : ""}" aria-label="沉浸式音乐播放器">
      <img class="immersive-player__background" ${artwork ? `src="${escapeHtml(artwork)}"` : "hidden"} alt="" />
      <div class="immersive-player__shade"></div>
      <header class="immersive-player__header">
        <span class="immersive-player__brand">DeskPet Music</span>
        <div class="immersive-player__header-actions"><button type="button" data-immersive-action="toggleFocusMode" aria-pressed="${focusMode ? "true" : "false"}">专注</button><button type="button" class="immersive-player__exit" data-immersive-action="close" aria-label="关闭播放器" title="关闭播放器">×</button></div>
      </header>
      <div class="immersive-player__content">
        <div class="immersive-player__artwork-wrap">
          <img class="immersive-player__artwork" ${artwork ? `src="${escapeHtml(artwork)}"` : "hidden"} alt="歌曲封面" />
          <div class="immersive-player__artwork immersive-player__artwork--empty" ${artwork ? "hidden" : ""} aria-hidden="true">♪</div>
        </div>
        <div class="immersive-player__details">
          <div class="immersive-player__meta">
            <p>${liveState.playing ? "正在播放" : "已暂停"} · ${escapeHtml(modeLabel(liveState.playMode))}</p>
            <h1>${escapeHtml(liveState.title || "还没有播放音乐")}</h1>
            <h2>${escapeHtml(liveState.artist || "从网易云面板选择一首歌曲")}</h2>
          </div>
          <div class="immersive-player__lyrics" aria-live="polite">
            <p class="immersive-player__lyric-current">${escapeHtml(currentLyric.text || (hasSong ? "纯音乐，请欣赏" : "音乐与桌宠会在这里同步"))}</p>
            <p class="immersive-player__lyric-translation" ${currentLyric.translation ? "" : "hidden"}>${escapeHtml(currentLyric.translation || "")}</p>
            <p class="immersive-player__lyric-next" ${nextLyric.text ? "" : "hidden"}>${escapeHtml(nextLyric.text || "")}</p>
          </div>
          <div class="immersive-player__transport">
            <div class="immersive-player__timeline">
              <span data-immersive-current-time>${formatTime(currentTime)}</span>
              <input type="range" data-immersive-seek min="0" max="${duration}" value="${currentTime}" step="0.1" aria-label="播放进度" ${duration ? "" : "disabled"} />
              <span data-immersive-duration>${formatTime(duration)}</span>
            </div>
            <div class="immersive-player__controls">
              ${renderControl("cycleMode", modeIcon(liveState.playMode), modeLabel(liveState.playMode))}
              ${renderControl("previous", "⏮", "上一首", { disabled: !playbackState.queue?.length })}
              ${renderControl("playPause", liveState.playing ? "Ⅱ" : "▶", liveState.playing ? "暂停" : "播放")}
              ${renderControl("next", "⏭", "下一首", { disabled: !playbackState.queue?.length })}
              ${renderControl("toggleLike", liveState.liked ? "♥" : "♡", liveState.liked ? "取消喜欢" : "添加到我喜欢", { pressed: liveState.liked, disabled: !hasSong })}
              ${renderControl("toggleQueue", "☷", "播放队列", { pressed: queueOpen })}
              ${renderControl("openLibrary", "⌕", "打开网易云面板")}
            </div>
            ${root.DeskpetMusicVolume?.markup() || ""}
          </div>
        </div>
      </div>
      <aside class="immersive-queue${queueOpen ? " is-open" : ""}" aria-label="当前播放队列" aria-hidden="${queueOpen ? "false" : "true"}">
        <header><div><span>播放队列</span><strong>${Array.isArray(playbackState.queue) ? playbackState.queue.length : 0} 首</strong></div><button type="button" data-immersive-action="toggleQueue" aria-label="关闭播放队列">×</button></header>
        <div class="immersive-queue__body">${renderQueue(playbackState, liveState.songId)}</div>
      </aside>
      ${renderFocusRail(focusState, focusMode)}
    </section>`;
  }

  function patchImmersivePlayer(element, live = {}, playback = {}, options = {}) {
    const find = (selector) => element.querySelector(selector);
    const text = (selector, value) => { const node = find(selector); if (node && node.textContent !== String(value)) node.textContent = String(value); };
    const surface = find(".immersive-player");
    surface.classList.toggle("has-open-queue", options.queueOpen === true);
    surface.classList.toggle("has-focus-mode", options.focusMode === true);
    for (const [selector, open] of [[".immersive-queue", options.queueOpen], [".immersive-focus", options.focusMode]]) {
      const panel = find(selector);
      panel.classList.toggle("is-open", open === true);
      panel.setAttribute("aria-hidden", String(!open));
      panel.inert = !open;
    }
    const artwork = safeArtwork(live.coverUrl);
    const placeholder = find(".immersive-player__artwork--empty");
    for (const image of element.querySelectorAll("img.immersive-player__artwork, img.immersive-player__background")) {
      if (image.dataset.artwork !== artwork) {
        image.dataset.artwork = artwork;
        image.hidden = !artwork;
        image.onerror = () => { image.hidden = true; if (image.classList.contains("immersive-player__artwork")) placeholder.hidden = false; };
        if (artwork) image.src = artwork;
        else image.removeAttribute("src");
        placeholder.hidden = !!artwork;
      }
    }
    text(".immersive-player__meta p", `${live.playing ? "正在播放" : "已暂停"} · ${modeLabel(live.playMode)}`);
    text(".immersive-player__meta h1", live.title || "还没有播放音乐");
    text(".immersive-player__meta h2", live.artist || "从网易云面板选择一首歌曲");
    text(".immersive-player__lyric-current", live.currentLyric?.text || (live.songId ? "纯音乐，请欣赏" : "音乐与桌宠会在这里同步"));
    for (const [selector, value] of [[".immersive-player__lyric-translation", live.currentLyric?.translation], [".immersive-player__lyric-next", live.nextLyric?.text]]) {
      text(selector, value || ""); find(selector).hidden = !value;
    }
    for (const [action, icon, label, pressed, disabled] of [
      ["playPause", live.playing ? "Ⅱ" : "▶", live.playing ? "暂停" : "播放", null, false],
      ["cycleMode", modeIcon(live.playMode), modeLabel(live.playMode), null, false],
      ["toggleLike", live.liked ? "♥" : "♡", live.liked ? "取消喜欢" : "添加到我喜欢", !!live.liked, !live.songId],
      ["previous", "⏮", "上一首", null, !playback.queue?.length],
      ["next", "⏭", "下一首", null, !playback.queue?.length],
      ["toggleQueue", "☷", "播放队列", !!options.queueOpen, false],
    ]) {
      const button = find(`[data-immersive-action="${action}"]`);
      text(`[data-immersive-action="${action}"] span`, icon);
      button.title = label; button.setAttribute("aria-label", label);
      if (pressed !== null) button.setAttribute("aria-pressed", String(pressed));
      button.disabled = disabled || button.dataset.pending === "true";
    }
    const queue = find(".immersive-queue__body");
    const key = JSON.stringify([playback.queue, playback.currentIndex, playback.mode, playback.nextSongId]);
    if (queue.dataset.renderKey !== key) { queue.innerHTML = renderQueue(playback, live.songId); queue.dataset.renderKey = key; }
    text(".immersive-queue header strong", `${playback.queue?.length || 0} 首`);
    const focus = options.focusState || {};
    const timing = describeFocusTiming(focus);
    const primary = focusPrimary(focus);
    const skip = ["short-break", "long-break", "waiting-for-break"].includes(focus.phase);
    text(".immersive-focus > p", focus.status === "paused" ? "已暂停" : focus.phase === "focus" ? "专注中" : ["short-break", "long-break"].includes(focus.phase) ? "休息中" : focus.phase === "waiting-for-break" ? "本轮完成" : focus.phase === "waiting-for-focus" ? "休息结束" : "准备专注");
    text(".immersive-focus time", timing.waiting && !timing.displayMs ? "--:--" : formatFocusTime(timing.displayMs));
    text(".immersive-focus h2", focus.taskTitle || "选择任务后开始专注");
    text(".immersive-focus__goal strong", `${Number(focus.todayFocusMinutes) || 0} / ${Number(focus.dailyGoalMinutes) || 100} 分钟`);
    text(".immersive-focus__next-step", timing.nextLabel);
    const primaryButton = find(".immersive-focus__controls button");
    primaryButton.dataset.focusAction = primary.action;
    if (primaryButton.dataset.label !== primary.label) { primaryButton.textContent = primary.label; primaryButton.dataset.label = primary.label; }
    find('[data-focus-action="end"]').hidden = !focus.phase || focus.phase === "idle" || skip;
    find('[data-focus-action="skipBreak"]').hidden = !skip;
    find('.immersive-player__header [data-immersive-action="toggleFocusMode"]').setAttribute("aria-pressed", String(!!options.focusMode));
  }

  const api = {
    escapeHtml,
    formatTime,
    formatFocusTime,
    modeLabel,
    preferLiveEventState,
    renderImmersivePlayer,
    patchImmersivePlayer,
  };
  if (root) root.DeskpetMusicImmersiveView = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
