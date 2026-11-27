const test = require("node:test");
const assert = require("node:assert/strict");
const { createDataBackup, parseDataBackup, summarizeDataBackup, MAX_BACKUP_BYTES } = require("../src/main/data-backup");

test("backup preserves workspace and playback but excludes credentials and active timers", () => {
  const date = "2026-11-27T01:02:03.000Z";
  const backup = createDataBackup({
    petSkinId: "lpc-cat",
    focusTasks: [{ id: "test-task", title: "Practice", createdAt: date }],
    focusRecords: [{ task: "Practice", completedAt: date, focusDurationMs: 900000 }],
    focusSession: { phase: "focus", status: "running" },
    llm: { apiKey: "test-only-value", endpoint: "https://private.example/api" },
    cookie: "test-only-cookie",
  }, {
    queue: [{ id: "4", coverUrl: "https://public.example/cover.jpg?token=private" }],
    history: [{ id: "8", playedAt: date }],
    resume: { track: { id: "4" }, seconds: 45 },
  }, date);
  const payload = JSON.stringify(backup);
  assert.doesNotMatch(payload, /test-only-|private\.example|token=|apiKey/);
  assert.equal(backup.settings.petSkinId, "lpc-cat");
  assert.equal(backup.settings.focusSession, null);
  const restored = parseDataBackup(Buffer.from(payload));
  assert.equal(restored.playback.resume.seconds, 45);
  assert.deepEqual(summarizeDataBackup(restored), { exportedAt: date, tasks: 1, focusRecords: 1, queue: 1, history: 1 });
});

test("restore rejects invalid, different-version, and oversized backup files", () => {
  assert.throws(() => parseDataBackup(Buffer.from("{broken")), /invalid-backup/);
  assert.throws(() => parseDataBackup(Buffer.from('{"format":"deskpet-backup","version":2}')), /invalid-backup/);
  assert.throws(() => parseDataBackup(Buffer.alloc(MAX_BACKUP_BYTES + 1)), /invalid-backup/);
});
