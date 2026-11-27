const fs = require("node:fs");
const path = require("node:path");

const HISTORY_MAX = 100;
const PLAYBACK_MODES = new Set(["sequence", "shuffle", "repeat-one", "heartbeat"]);

function normalizeItem(item, { history = false } = {}) {
  if (!item || (typeof item.id !== "string" && typeof item.id !== "number")) return null;
  const id = String(item.id).trim();
  if (!id) return null;
  const normalized = {
    id,
    title: typeof item.title === "string" ? item.title : "",
    artist: typeof item.artist === "string" ? item.artist : "",
    playlistId: item.playlistId == null ? "" : String(item.playlistId),
  };
  if (typeof item.coverUrl === "string" && /^https?:\/\//i.test(item.coverUrl.trim())) {
    normalized.coverUrl = item.coverUrl.trim();
  }
  if (item.liked === true) normalized.liked = true;
  if (typeof item.source === "string" && item.source.trim()) {
    normalized.source = item.source.trim().slice(0, 80);
  }
  if (item.playable === false) normalized.playable = false;
  if (typeof item.error === "string" && item.error.trim()) {
    normalized.error = item.error.trim().slice(0, 120);
  }
  if (history) {
    normalized.playedAt = typeof item.playedAt === "string" ? item.playedAt : "";
  }
  return normalized;
}

function normalizeHistory(history) {
  if (!Array.isArray(history)) return [];
  const seen = new Set();
  const result = [];
  for (const entry of history) {
    const item = normalizeItem(entry, { history: true });
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
    if (result.length >= HISTORY_MAX) break;
  }
  return result;
}

function normalizePlaybackState(state = {}) {
  const source = state && typeof state === "object" ? state : {};
  const queue = Array.isArray(source.queue)
    ? source.queue.map((item) => normalizeItem(item)).filter(Boolean)
    : [];
  const requestedIndex = Number(source.currentIndex);
  const currentIndex = queue.length
    ? Math.max(0, Math.min(queue.length - 1, Number.isInteger(requestedIndex) ? requestedIndex : 0))
    : -1;
  const resumeTrack = normalizeItem(source.resume?.track);
  const seconds = source.resume?.seconds;
  return {
    mode: PLAYBACK_MODES.has(source.mode) ? source.mode : "sequence",
    queue,
    currentIndex,
    history: normalizeHistory(source.history),
    ...(resumeTrack && Number.isFinite(seconds) && seconds >= 0 && seconds <= 86400
      ? { resume: { track: resumeTrack, seconds } } : {}),
    ...(typeof source.nextSongId === "string" && queue.some(item => item.id === source.nextSongId) && queue[currentIndex]?.id !== source.nextSongId ? { nextSongId: source.nextSongId } : {}),
  };
}

function loadPlaybackState(filePath) {
  try {
    return normalizePlaybackState(JSON.parse(fs.readFileSync(filePath, "utf8")));
  } catch (error) {
    if (error.code !== "ENOENT" && error.name !== "SyntaxError") throw error;
    return normalizePlaybackState();
  }
}

function savePlaybackState(filePath, state) {
  const normalized = normalizePlaybackState(state);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(normalized, null, 2)}\n`, "utf8");
  fs.renameSync(tmpPath, filePath);
  return normalized;
}

function removeHistoryEntry(state, songId) {
  const normalized = normalizePlaybackState(state);
  const id = String(songId == null ? "" : songId);
  return {
    ...normalized,
    history: normalized.history.filter((item) => item.id !== id),
  };
}

function clearHistory(state) {
  return {
    ...normalizePlaybackState(state),
    history: [],
  };
}

function mergePlaybackStateForPersistence(currentState, nextState) {
  const current = normalizePlaybackState(currentState);
  const next = normalizePlaybackState(nextState);
  if (current.history.length && !next.history.length) next.history = current.history;
  delete next.resume;
  if (current.resume) next.resume = current.resume;
  return next;
}

function updatePlaybackResume(state, live) {
  if (!live.songId || !live.duration || (!live.playing && state.resume?.track.id !== live.songId)) {
    return state;
  }
  const item = state.queue.find(track => track.id === live.songId);
  const track = normalizeItem({
    ...item,
    id: live.songId,
    title: live.title || item?.title,
    artist: live.artist || item?.artist,
    coverUrl: live.coverUrl || item?.coverUrl,
    liked: live.liked,
  });
  const seconds = live.ended || live.currentTime >= live.duration - 0.5
    ? 0 : Math.min(86400, Math.floor(live.currentTime));
  return { ...state, resume: { track, seconds } };
}

function editPlaybackQueue(state, operation = {}) {
  if (!operation || typeof operation !== "object") return { success: false, error: "invalid-queue-operation" };
  const next = normalizePlaybackState(state);
  const current = next.queue[next.currentIndex];
  if (operation.action === "clear") {
    delete next.nextSongId;
    next.queue = current ? [current] : [];
    next.currentIndex = current ? 0 : -1;
    return { success: true, state: next };
  }
  const index = next.queue.findIndex((item) => item.id === String(operation.songId || ""));
  if (index < 0) return { success: false, error: "song-not-in-queue" };
  if (operation.action === "remove") {
    if (next.queue[index] === current) return { success: false, error: "current-song-locked" };
    next.queue.splice(index, 1);
    if (next.nextSongId === String(operation.songId)) delete next.nextSongId;
  } else {
    const destination = operation.action === "next" ? next.currentIndex + 1
      : operation.action === "move-up" ? index - 1
        : operation.action === "move-down" ? index + 1
          : operation.action === "move" ? operation.toIndex : NaN;
    if (!Number.isInteger(destination) || destination < 0 || destination >= next.queue.length + (operation.action === "next" ? 1 : 0)) {
      return { success: false, error: "invalid-queue-operation" };
    }
    if (operation.action === "next" && next.queue[index] === current) return { success: true, state: next };
    const [item] = next.queue.splice(index, 1);
    const toIndex = operation.action === "next" && index < destination ? destination - 1 : destination;
    next.queue.splice(toIndex, 0, item);
    if (operation.action === "next") next.nextSongId = item.id;
  }
  next.currentIndex = current ? next.queue.indexOf(current) : -1;
  return { success: true, state: next };
}

module.exports = {
  HISTORY_MAX,
  clearHistory,
  editPlaybackQueue,
  loadPlaybackState,
  mergePlaybackStateForPersistence,
  normalizePlaybackState,
  removeHistoryEntry,
  savePlaybackState,
  updatePlaybackResume,
};
