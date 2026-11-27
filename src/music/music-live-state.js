const PLAY_MODES = new Set(["sequence", "shuffle", "repeat-one", "heartbeat"]);
const HOST_ACTIONS = new Set([
  "playPause",
  "previous",
  "next",
  "cycleMode",
  "toggleLike",
  "addToPlaylist",
  "openLibrary",
]);

function boundedText(value, maxLength = 160) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function nonNegativeNumber(value) {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function safeArtworkUrl(value) {
  const url = boundedText(value, 2048);
  return /^https?:\/\//i.test(url) ? url : "";
}

function normalizeLyricLine(value) {
  if (!value || typeof value !== "object") return null;
  const text = boundedText(value.text, 400);
  const translation = boundedText(value.translation, 400);
  if (!text && !translation) return null;
  return {
    time: nonNegativeNumber(value.time),
    text,
    translation,
  };
}

function normalizeMusicLiveState(value = {}) {
  const state = value && typeof value === "object" ? value : {};
  const meta = state.meta && typeof state.meta === "object" ? state.meta : {};
  const duration = nonNegativeNumber(state.duration);
  const currentTime = Math.min(nonNegativeNumber(state.currentTime), duration || Number.MAX_SAFE_INTEGER);
  const playMode = PLAY_MODES.has(meta.playMode) ? meta.playMode : "sequence";

  return {
    playing: state.playing === true,
    ended: state.ended === true,
    songId: meta.songId == null ? "" : boundedText(String(meta.songId), 80),
    title: boundedText(meta.title, 160),
    artist: boundedText(meta.artist, 160),
    coverUrl: safeArtworkUrl(meta.coverUrl),
    liked: meta.liked === true,
    playMode,
    currentTime,
    duration,
    currentLyric: normalizeLyricLine(state.currentLyric),
    nextLyric: normalizeLyricLine(state.nextLyric),
  };
}

function normalizeMusicHostControl(value = {}) {
  if (!value || typeof value !== "object") return null;
  const action = boundedText(value.action, 40);
  if (action === "playQueueItem") {
    const songId = value.songId == null ? "" : boundedText(String(value.songId), 80);
    return songId ? { action, songId } : null;
  }
  if (action === "seek") {
    if (!Number.isFinite(value.seconds) || value.seconds < 0 || value.seconds > 24 * 60 * 60) {
      return null;
    }
    return { action, seconds: value.seconds };
  }
  return HOST_ACTIONS.has(action) ? { action } : null;
}

module.exports = {
  normalizeMusicHostControl,
  normalizeMusicLiveState,
};
