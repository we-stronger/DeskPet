const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { dialog } = require("electron");
const { useTestProfile, findPage, openPetSettings, runCheck } = require("./electron-check-profile");
const { createDataBackup, parseDataBackup } = require("../src/main/data-backup");

const profile = useTestProfile("data-restore");
const pending = path.join(profile, "deskpet-pending-restore.json");
const settingsPath = path.join(profile, "deskpet-settings.json");
const musicPath = path.join(profile, "music-playback-state.json");
const exportPath = path.join(profile, "round-trip.json");
const testKey = "local-legacy-fixture";
fs.writeFileSync(settingsPath, JSON.stringify({ llm: { apiKey: testKey } }));
fs.writeFileSync(pending, JSON.stringify(createDataBackup({
  focusTasks: [{ id: "restore-task", title: "Restore e2e" }],
}, {
  queue: [{ id: "1" }],
})));
require("../src/main");

runCheck(async () => {
  const pet = await findPage("index");
  assert.equal(fs.existsSync(pending), false);
  const restoredSettings = fs.readFileSync(settingsPath, "utf8");
  assert.equal(JSON.parse(restoredSettings).focusTasks[0]?.title, "Restore e2e");
  assert.equal(restoredSettings.includes(testKey), false);
  assert.ok(JSON.parse(restoredSettings).llm.keyCiphertext);
  assert.equal(JSON.parse(fs.readFileSync(musicPath, "utf8")).queue[0]?.id, "1");

  const settings = await openPetSettings(pet);
  const ai = await settings.executeJavaScript("window.deskpet.getSettings().then(settings => settings.llm)");
  assert.equal(ai.hasApiKey, true);
  assert.equal(Object.hasOwn(ai, "apiKey"), false);
  assert.equal(Object.hasOwn(ai, "keyCiphertext"), false);
  const showSaveDialog = dialog.showSaveDialog;
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: exportPath });
  try {
    assert.equal((await settings.executeJavaScript("window.deskpet.exportDataBackup()")).success, true);
  } finally {
    dialog.showSaveDialog = showSaveDialog;
  }
  const backup = parseDataBackup(fs.readFileSync(exportPath));
  assert.equal(backup.settings.focusTasks[0]?.title, "Restore e2e");
  assert.equal(Object.hasOwn(backup.settings, "llm"), false);
  console.log("[e2e-data-restore] startup restore and isolated export passed");
});
