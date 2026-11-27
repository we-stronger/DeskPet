const { normalizePetSettings } = require("../pet-settings-store");
const { normalizePlaybackState } = require("../music/music-playback-store");

const MAX_BACKUP_BYTES = 8 * 1024 * 1024;
const FORMAT = "deskpet-backup";
const VERSION = 1;

function isRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value);
}

function cleanTrack(track) {
  const { coverUrl, error, ...local } = track;
  return local;
}

function createDataBackup(settings, playback, exportedAt = new Date().toISOString()) {
  const { llm, ...publicSettings } = normalizePetSettings(settings);
  const library = normalizePlaybackState(playback);
  return {
    format: FORMAT,
    version: VERSION,
    exportedAt,
    settings: { ...publicSettings, focusSession: null },
    playback: {
      ...library,
      queue: library.queue.map(cleanTrack),
      history: library.history.map(cleanTrack),
      ...(library.resume ? { resume: { ...library.resume, track: cleanTrack(library.resume.track) } } : {}),
    },
  };
}

function parseDataBackup(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length > MAX_BACKUP_BYTES) throw new Error("invalid-backup");
  let data;
  try { data = JSON.parse(buffer.toString("utf8")); } catch { throw new Error("invalid-backup"); }
  if (!isRecord(data) || data.format !== FORMAT || data.version !== VERSION || !isRecord(data.settings)
      || !Array.isArray(data.settings.focusTasks) || !Array.isArray(data.settings.focusRecords)
      || !isRecord(data.playback) || !Array.isArray(data.playback.queue) || !Array.isArray(data.playback.history)) {
    throw new Error("invalid-backup");
  }
  const exportedAt = typeof data.exportedAt === "string" && Number.isFinite(Date.parse(data.exportedAt))
    ? new Date(data.exportedAt).toISOString() : "";
  return createDataBackup(data.settings, data.playback, exportedAt);
}

function summarizeDataBackup(backup) {
  return {
    exportedAt: backup.exportedAt,
    tasks: backup.settings.focusTasks.length,
    focusRecords: backup.settings.focusRecords.length,
    queue: backup.playback.queue.length,
    history: backup.playback.history.length,
  };
}

module.exports = { createDataBackup, parseDataBackup, summarizeDataBackup, MAX_BACKUP_BYTES };
