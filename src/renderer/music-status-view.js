(function attachMusicStatusView(root) {
  function escapeHtml(text) {
    return String(text == null ? "" : text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderButton(action, label, title, { disabled = false, pressed = null, busy = false } = {}) {
    const disabledAttrs = disabled ? " disabled aria-disabled=\"true\"" : "";
    const pressedAttr = typeof pressed === "boolean" ? ` aria-pressed="${pressed ? "true" : "false"}"` : "";
    const busyAttr = busy ? ' aria-busy="true"' : "";
    return `<button class="music-status-bar__button" type="button" data-music-action="${action}" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}"${pressedAttr}${disabledAttrs}${busyAttr}>${label}</button>`;
  }

  function normalizeLyricStyle(style = {}) {
    const color = typeof style.color === "string" && /^#[0-9a-f]{6}$/i.test(style.color.trim())
      ? style.color.trim()
      : "#243044";
    const rawSize = Number(style.fontSize);
    const fontSize = Number.isFinite(rawSize) && rawSize >= 10 && rawSize <= 22
      ? Math.round(rawSize)
      : 12;
    const rawControlSize = Number(style.controlSize);
    const controlSize = Number.isFinite(rawControlSize) && rawControlSize >= 24 && rawControlSize <= 44
      ? Math.round(rawControlSize)
      : 31;
    return { color, fontSize, controlSize };
  }

  function normalizeMediaUrl(value) {
    const url = typeof value === "string" ? value.trim() : "";
    return /^https?:\/\//i.test(url) ? url : "";
  }

  function formatTime(value) {
    const seconds = Math.max(0, Math.floor(Number(value) || 0));
    const minutes = Math.floor(seconds / 60);
    return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function modeLabel(mode) {
    if (mode === "shuffle") return "随机";
    if (mode === "repeat-one") return "单曲";
    if (mode === "heartbeat") return "心动";
    return "顺序";
  }

  function modeIcon(mode) {
    if (mode === "shuffle") return "&#128256;";
    if (mode === "repeat-one") return '<span aria-hidden="true">&#8635;</span><small aria-hidden="true">1</small>';
    if (mode === "heartbeat") return "&#9829;";
    return "&#8645;";
  }

  function getMusicMiniState({
    title, artist, playing, songId, hasSource, canResume, coverUrl, playbackCapabilities = {},
  } = {}) {
    return {
      hasTrack: Boolean(songId || hasSource || canResume),
      title: title || "网易云音乐",
      artist: artist || "",
      status: playing ? "正在播放" : canResume ? "上次播放" : "已暂停",
      playLabel: playing ? "暂停" : canResume ? "继续上次播放" : "播放",
      coverUrl: normalizeMediaUrl(coverUrl),
      canPlayPrevious: playbackCapabilities.canPlayPrevious === true,
      canPlayNext: playbackCapabilities.canPlayNext === true,
    };
  }

  function mountMusicMini(host) {
    const title = host.querySelector("[data-mini-title]");
    const status = host.querySelector("[data-mini-status]");
    const cover = host.querySelector("img");
    const play = host.querySelector('[data-music-action="playPause"]');
    const playIcon = play.querySelector("[data-mini-play]");
    const pauseIcon = play.querySelector("[data-mini-pause]");
    const previous = host.querySelector('[data-music-action="previous"]');
    const next = host.querySelector('[data-music-action="next"]');
    let lastCoverUrl = "";

    cover.addEventListener("error", () => { cover.hidden = true; });
    return (view, collapsed) => {
      const visible = collapsed && view.hasTrack;
      host.hidden = !visible;
      if (!visible) return false;

      if (title.textContent !== view.title) title.textContent = view.title;
      title.title = view.artist ? `${view.title} · ${view.artist}` : view.title;
      if (status.textContent !== view.status) status.textContent = view.status;
      if (lastCoverUrl !== view.coverUrl) {
        lastCoverUrl = view.coverUrl;
        cover.hidden = !lastCoverUrl;
        if (lastCoverUrl) cover.src = lastCoverUrl;
        else cover.removeAttribute("src");
      }
      if (play.title !== view.playLabel) {
        play.title = view.playLabel;
        play.setAttribute("aria-label", view.playLabel);
      }
      const showsPause = view.playLabel === "暂停";
      playIcon.toggleAttribute("hidden", showsPause);
      pauseIcon.toggleAttribute("hidden", !showsPause);
      previous.disabled = !view.canPlayPrevious;
      next.disabled = !view.canPlayNext;
      return true;
    };
  }

  function renderMusicStatusBar({
    title = "网易云音乐",
    artist = "",
    status = "待命",
    lyric = "",
    translation = "",
    nextLyric = "",
    nextTranslation = "",
    playing = false,
    lyricStyle = {},
    playMode = "sequence",
    playbackCapabilities = {},
    songId = "",
    liked = false,
    likePending = false,
    clockSummary = "",
    focusSummary = "",
    coverUrl = "",
    currentTime = 0,
    duration = 0,
    canResume = false,
    chooseTrack = false,
  } = {}) {
    const playLabel = playing ? "&#10074;&#10074;" : "&#9654;";
    const playTitle = playing ? "暂停/播放" : canResume ? "继续上次播放" : chooseTrack ? "选择歌曲" : "播放/暂停";
    const meta = artist ? `${title} · ${artist}` : title;
    const style = normalizeLyricStyle(lyricStyle);
    const modeText = modeLabel(playMode);
    const modeSymbol = modeIcon(playMode);
    const safeCoverUrl = normalizeMediaUrl(coverUrl);
    const safeDuration = Number.isFinite(Number(duration)) && Number(duration) > 0 ? Number(duration) : 0;
    const safeCurrentTime = Number.isFinite(Number(currentTime)) ? Math.max(0, Number(currentTime)) : 0;
    const progress = safeDuration ? Math.min(100, Math.round((safeCurrentTime / safeDuration) * 100)) : 0;
    const widgets = [
      clockSummary ? `<span class="music-status-bar__widget music-status-bar__widget--clock">${escapeHtml(clockSummary)}</span>` : "",
      focusSummary ? `<span class="music-status-bar__widget music-status-bar__widget--focus">${escapeHtml(focusSummary)}</span>` : "",
    ].filter(Boolean).join("");
    const renderLyricRow = (text, translatedText, stateClass) => text
      ? `<span class="music-status-bar__lyric-line ${stateClass}">${escapeHtml(text)}${translatedText ? `<small class="music-status-bar__translation">${escapeHtml(translatedText)}</small>` : ""}</span>`
      : "";
    const lyricHtml = [
      renderLyricRow(lyric, translation, "is-current"),
      renderLyricRow(nextLyric, nextTranslation, "is-upcoming"),
    ].filter(Boolean).join("") || `<span class="music-status-bar__lyric-line is-status">${escapeHtml(status)}</span>`;
    const songActionDisabled = !songId;
    const likeLabel = liked
      ? '<span class="music-status-bar__like-mark" aria-hidden="true">&#10084;</span>'
      : '<span class="music-status-bar__like-mark" aria-hidden="true">&#9825;</span>';
    return `<div class="music-status-bar__main" data-lyric-color="${style.color}" data-lyric-size="${style.fontSize}" data-control-size="${style.controlSize}">
      <span class="music-status-bar__decor" aria-hidden="true"><b>✦</b><b>🍃</b><b>✧</b><b>✦</b><b>✧</b><b>✦</b></span>
      <span class="music-status-bar__sparkles" aria-hidden="true"><i>✧</i><i>✦</i><i>✧</i><i>✦</i></span>
      <div class="music-status-bar__track">
        <div class="music-status-bar__cover-wrap">
          ${safeCoverUrl ? `<img class="music-status-bar__cover" data-cover-url="${escapeHtml(safeCoverUrl)}" src="${escapeHtml(safeCoverUrl)}" alt="" loading="lazy" />` : ""}
          <span class="music-status-bar__cover-placeholder"${safeCoverUrl ? " hidden" : ""} aria-hidden="true">♪</span>
        </div>
        <div class="music-status-bar__text">
        <strong>${escapeHtml(meta)}</strong>
        <span class="music-status-bar__meta">${escapeHtml(status)} · ${escapeHtml(modeText)}</span>
        ${widgets ? `<span class="music-status-bar__widgets">${widgets}</span>` : ""}
        <span class="music-status-bar__lyric">${lyricHtml}</span>
        <div class="music-status-bar__progress${safeDuration ? "" : " is-disabled"}" data-progress="${progress}" data-duration="${safeDuration}" role="slider" tabindex="${safeDuration ? 0 : -1}" aria-label="播放进度" aria-disabled="${safeDuration ? "false" : "true"}" aria-valuemin="0" aria-valuemax="${Math.round(safeDuration)}" aria-valuenow="${Math.round(Math.min(safeCurrentTime, safeDuration))}" aria-valuetext="${formatTime(safeCurrentTime)} / ${formatTime(safeDuration)}"><span class="music-status-bar__progress-fill"></span><span class="music-status-bar__progress-time" aria-hidden="true">${formatTime(safeCurrentTime)} / ${formatTime(safeDuration)}</span></div>
        </div>
      </div>
      <div class="music-status-bar__controls">
        ${renderButton("previous", "&#9198;", "上一首", { disabled: playbackCapabilities.canPlayPrevious === false })}
        ${renderButton("playPause", playLabel, playTitle)}
        ${renderButton("next", "&#9197;", "下一首", { disabled: playbackCapabilities.canPlayNext === false })}
        ${renderButton("cycleMode", modeSymbol, `切换播放模式：${modeText}`)}
        ${renderButton("toggleLike", likeLabel, likePending ? "正在更新喜欢状态" : liked ? "从我喜欢删除" : "添加到我喜欢", { pressed: liked, disabled: songActionDisabled || likePending, busy: likePending })}
        ${renderButton("addToPlaylist", "&#8862;", "添加到歌单", { disabled: songActionDisabled })}
        ${renderButton("account", "&#128100;", "网易云登录 / 退出登录")}
        ${renderButton("immersive", "&#9974;", "沉浸式播放器")}
      </div>
    </div>`;
  }

  const api = { renderMusicStatusBar, getMusicMiniState, mountMusicMini, modeLabel, modeIcon, formatTime };
  if (root) {
    root.DeskpetMusicStatusView = api;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
