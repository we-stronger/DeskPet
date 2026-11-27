const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { applyRestoreTransaction, recoverInterruptedRestore } = require("../src/main/data-restore-transaction");

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "deskpet-restore-"));
  t.after(() => fs.rmSync(directory, { force: true, recursive: true }));
  const [pending, settings, playback] = ["pending.json", "settings.json", "playback.json"].map(name => path.join(directory, name));
  fs.writeFileSync(pending, "pending");
  fs.writeFileSync(settings, "original settings");
  return { pending, settings, playback, files: [settings, playback] };
}

test("failed second write restores the first file and keeps the pending restore", t => {
  const { pending, settings, playback, files } = fixture(t);
  assert.throws(() => applyRestoreTransaction(pending, files, () => {
    fs.writeFileSync(settings, "new settings");
    fs.writeFileSync(playback, "new playback");
    throw Error("write failed");
  }), /write failed/);
  assert.equal(fs.readFileSync(settings, "utf8"), "original settings");
  assert.equal(fs.existsSync(playback), false);
  assert.equal(fs.existsSync(pending), true);
  assert.equal(fs.existsSync(`${pending}.journal`), false);
});

test("a previously interrupted restore rolls back before startup reads either file", t => {
  const { pending, settings, playback, files } = fixture(t);
  fs.writeFileSync(`${pending}.journal`, JSON.stringify({
    version: 1, previous: [Buffer.from("original settings").toString("base64"), null],
  }));
  fs.writeFileSync(settings, "partial settings");
  fs.writeFileSync(playback, "partial playback");
  recoverInterruptedRestore(pending, files);
  assert.equal(fs.readFileSync(settings, "utf8"), "original settings");
  assert.equal(fs.existsSync(playback), false);
  assert.equal(fs.existsSync(pending), true);
});

test("a completed restore keeps the new files when a leftover journal exists", t => {
  const { pending, settings, playback, files } = fixture(t);
  applyRestoreTransaction(pending, files, () => {
    fs.writeFileSync(settings, "new settings");
    fs.writeFileSync(playback, "new playback");
  });
  assert.equal(fs.existsSync(pending), false);
  fs.writeFileSync(`${pending}.journal`, JSON.stringify({ version: 1, previous: [null, null] }));
  recoverInterruptedRestore(pending, files);
  assert.equal(fs.readFileSync(settings, "utf8"), "new settings");
  assert.equal(fs.readFileSync(playback, "utf8"), "new playback");
  assert.equal(fs.existsSync(`${pending}.journal`), false);
});
