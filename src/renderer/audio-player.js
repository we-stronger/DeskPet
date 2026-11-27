(function attachAudioPlayer(root) {
  if (!root) return;

  let currentAudio = null;
  let currentSource = "";
  let currentMeta = null;
  let currentLyrics = [];
  let currentLyric = null;
  let nextLyric = null;
  let isPlaying = false;
  let hasEnded = false;
  let volume = 1;
  let muted = false;
  const listeners = new Set();

  function parseTimestamp(raw) {
    const match = /^(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?$/.exec(String(raw || "").trim());
    if (!match) return null;
    const minutes = Number(match[1]);
    const seconds = Number(match[2]);
    const fraction = match[3] ? Number(match[3].padEnd(3, "0").slice(0, 3)) / 1000 : 0;
    if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) return null;
    return minutes * 60 + seconds + fraction;
  }

  function parseLrc(text) {
    if (typeof text !== "string" || !text.trim()) return [];
    const lines = [];
    text.split(/\r?\n/).forEach((line) => {
      const timestamps = [...line.matchAll(/\[([0-9]{1,2}:[0-9]{2}(?:[.:][0-9]{1,3})?)\]/g)];
      if (!timestamps.length) return;
      const lyricText = line.replace(/\[[^\]]+\]/g, "").trim();
      timestamps.forEach((timestamp) => {
        const time = parseTimestamp(timestamp[1]);
        if (time !== null) lines.push({ time, text: lyricText });
      });
    });
    return lines.sort((a, b) => a.time - b.time);
  }

  function mergeLyrics(lyric, tlyric) {
    const primary = parseLrc(lyric);
    const translations = parseLrc(tlyric);
    return primary.map((line) => {
      const translated = translations.find((item) => Math.abs(item.time - line.time) < 0.35);
      return {
        ...line,
        translation: translated && translated.text ? translated.text : "",
      };
    });
  }

  function findLyricPair(time) {
    if (!currentLyrics.length || !Number.isFinite(time)) {
      return { current: null, next: null };
    }
    let currentIndex = -1;
    for (let index = 0; index < currentLyrics.length; index += 1) {
      if (currentLyrics[index].time <= time + 0.01) currentIndex = index;
      else break;
    }
    return {
      current: currentIndex >= 0 ? currentLyrics[currentIndex] : null,
      next: currentLyrics[currentIndex + 1] || (currentIndex < 0 ? currentLyrics[0] : null),
    };
  }

  function getState() {
    return {
      source: currentSource,
      playing: isPlaying,
      meta: currentMeta ? { ...currentMeta } : null,
      currentTime: currentAudio && Number.isFinite(currentAudio.currentTime) ? currentAudio.currentTime : 0,
      duration: currentAudio && Number.isFinite(currentAudio.duration) ? currentAudio.duration : 0,
      currentLyric: currentLyric ? { ...currentLyric } : null,
      nextLyric: nextLyric ? { ...nextLyric } : null,
      ended: hasEnded,
    };
  }

  function emitState() {
    const state = getState();
    listeners.forEach((listener) => {
      try {
        listener(state);
      } catch (_error) {
        // Listener failures should not interrupt playback.
      }
    });
  }

  function updateCurrentLyric() {
    const pair = findLyricPair(currentAudio && Number.isFinite(currentAudio.currentTime)
      ? currentAudio.currentTime
      : 0);
    const changed = JSON.stringify(pair.current || null) !== JSON.stringify(currentLyric || null)
      || JSON.stringify(pair.next || null) !== JSON.stringify(nextLyric || null);
    currentLyric = pair.current;
    nextLyric = pair.next;
    // Time updates also drive the status-bar progress indicator. Emit even
    // when the lyric line stays the same so every subscriber sees one state.
    if (changed || currentAudio) emitState();
  }

  function stop() {
    if (currentAudio && typeof currentAudio.pause === "function") {
      currentAudio.pause();
    }
    currentAudio = null;
    currentSource = "";
    currentMeta = null;
    currentLyrics = [];
    currentLyric = null;
    nextLyric = null;
    isPlaying = false;
    hasEnded = false;
    emitState();
  }

  async function playUrl(url, meta = null) {
    if (typeof url !== "string" || !/^https?:\/\//i.test(url)) {
      return { success: false, error: "invalid-url" };
    }
    const AudioCtor = root.Audio;
    if (typeof AudioCtor !== "function") {
      return { success: false, error: "audio-unavailable" };
    }

    stop();
    const audio = new AudioCtor(url);
    audio.preload = "auto";
    currentAudio = audio;
    audio.volume = volume;
    audio.muted = muted;
    currentSource = url;
    currentMeta = meta && typeof meta === "object" ? { ...meta } : null;
    currentLyrics = mergeLyrics(currentMeta && currentMeta.lyric, currentMeta && currentMeta.tlyric);
    currentLyric = null;
    nextLyric = null;
    hasEnded = false;
    const startTime = Number(currentMeta?.startTime);
    function restorePosition() {
      if (currentAudio !== audio || !(startTime > 0) || !Number.isFinite(audio.duration)) return;
      if (startTime < audio.duration - 0.5) audio.currentTime = startTime;
    }
    if (typeof audio.addEventListener === "function") {
      if (startTime > 0) audio.addEventListener("loadedmetadata", restorePosition, { once: true });
      audio.addEventListener("timeupdate", updateCurrentLyric);
      audio.addEventListener("ended", () => {
        if (currentAudio !== audio) return;
        isPlaying = false;
        hasEnded = true;
        emitState();
      });
      audio.addEventListener("pause", () => {
        if (currentAudio !== audio) return;
        isPlaying = false;
        emitState();
      });
      audio.addEventListener("play", () => {
        if (currentAudio !== audio) return;
        isPlaying = true;
        hasEnded = false;
        emitState();
      });
    }
    try {
      if (audio.readyState >= 1) restorePosition();
      await audio.play();
      if (currentAudio !== audio) return { success: false, error: "playback-superseded" };
      isPlaying = true;
      updateCurrentLyric();
      emitState();
      return { success: true, method: "audio", target: url };
    } catch (error) {
      const logger = root.console || (typeof console !== "undefined" ? console : null);
      if (logger && typeof logger.warn === "function") {
        logger.warn("[audio-player] playUrl failed", (error && error.message) || "audio-play-failed");
      }
      if (currentAudio === audio) stop();
      return { success: false, error: (error && error.message) || "audio-play-failed" };
    }
  }

  function getCurrentSource() {
    return currentSource;
  }

  function setLyrics({ playbackId, lyric, tlyric } = {}) {
    if (!currentAudio || !playbackId || currentMeta?.playbackId !== playbackId) return false;
    currentLyrics = mergeLyrics(lyric, tlyric);
    updateCurrentLyric();
    return true;
  }

  function seekTo(time) {
    if (!currentAudio || !currentSource || !Number.isFinite(Number(time))) {
      return { success: false, error: "no-current-source", currentTime: 0 };
    }
    const requested = Math.max(0, Number(time));
    const duration = Number.isFinite(currentAudio.duration) && currentAudio.duration > 0
      ? currentAudio.duration
      : requested;
    const target = Math.min(requested, duration);
    try {
      currentAudio.currentTime = target;
      updateCurrentLyric();
      return { success: true, method: "audio", currentTime: target };
    } catch (error) {
      return { success: false, error: (error && error.message) || "seek-failed", currentTime: 0 };
    }
  }

  async function togglePlayPause() {
    if (!currentAudio || !currentSource) {
      return { success: false, error: "no-current-source", playing: false };
    }
    if (isPlaying && typeof currentAudio.pause === "function") {
      currentAudio.pause();
      isPlaying = false;
      emitState();
      return { success: true, playing: false, method: "audio" };
    }
    if (typeof currentAudio.play !== "function") {
      return { success: false, error: "audio-unavailable", playing: false };
    }
    try {
      await currentAudio.play();
      isPlaying = true;
      emitState();
      return { success: true, playing: true, method: "audio" };
    } catch (error) {
      return { success: false, error: (error && error.message) || "audio-play-failed", playing: false };
    }
  }

  function onStateChange(listener) {
    if (typeof listener !== "function") return () => {};
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function setVolume(percent, isMuted) {
    if (Number.isFinite(percent)) volume = Math.max(0, Math.min(1, percent / 100));
    muted = isMuted === true;
    if (currentAudio) {
      currentAudio.volume = volume;
      currentAudio.muted = muted;
    }
  }

  root.DeskpetAudioPlayer = {
    playUrl,
    stop,
    getCurrentSource,
    seekTo,
    getState,
    onStateChange,
    togglePlayPause,
    setVolume,
    setLyrics,
  };
})(typeof window !== "undefined" ? window : globalThis);
