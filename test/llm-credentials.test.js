const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const test = require("node:test");
const { loadPetSettings, savePetSettings, normalizePetSettings } = require("../src/pet-settings-store");
const { registerSettingsIpc } = require("../src/main/ipc/settings-ipc");

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "deskpet-credential-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, "settings.json");
}

const key = "local-fixture";
const safeStorage = {
  isEncryptionAvailable: () => true,
  encryptString: value => { assert.equal(value, key); return Buffer.from("protected-fixture"); },
  decryptString: value => { assert.equal(value.toString(), "protected-fixture"); return key; },
};

test("migrates an existing key without writing it to the new settings file", t => {
  const file = fixture(t);
  fs.writeFileSync(file, JSON.stringify({ llm: { apiKey: key } }));
  const legacy = loadPetSettings(file, { safeStorage });
  savePetSettings(file, legacy, { safeStorage, previousLlm: legacy.llm });
  assert.equal(fs.readFileSync(file, "utf8").includes(key), false);
  assert.equal(loadPetSettings(file, { safeStorage }).llm.apiKey, key);
});

test("retains protected data when unreadable and only clears it on request", t => {
  const file = fixture(t);
  savePetSettings(file, { llm: { apiKey: key } }, { safeStorage });
  const unavailable = loadPetSettings(file);
  assert.equal(unavailable.llm.apiKey, "");
  assert.ok(unavailable.llm.keyCiphertext);
  savePetSettings(file, unavailable, { previousLlm: unavailable.llm });
  assert.equal(loadPetSettings(file, { safeStorage }).llm.apiKey, key);
  assert.throws(() => savePetSettings(file, { llm: { apiKey: "new-fixture" } }, {
    previousLlm: unavailable.llm,
  }), /secure-storage-unavailable/);
  savePetSettings(file, unavailable, { previousLlm: unavailable.llm, clearApiKey: true });
  assert.equal(loadPetSettings(file, { safeStorage }).llm.apiKey, "");
});

test("settings IPC never returns the key and only the settings window can change it", () => {
  const handlers = new Map();
  const rendererRoot = __dirname;
  const event = { senderFrame: { url: pathToFileURL(path.join(rendererRoot, "fixture.html")).href } };
  let current = normalizePetSettings({ llm: { apiKey: key, keyCiphertext: "stored" } });
  registerSettingsIpc({
    ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
    getSettings: () => current,
    persistSettings: next => (current = next),
    normalizeSettings: normalizePetSettings,
    rendererRoot,
    isAllowedSettingsSender: () => true,
    isAiSettingsSender: sender => sender.settingsWindow === true,
  });
  const read = handlers.get("settings:get");
  const update = handlers.get("settings:update");
  assert.equal(read(event).llm, undefined);
  assert.equal(update(event, { llm: { apiKey: "ignored" } }).llm, undefined);
  assert.equal(current.llm.apiKey, key);
  const settings = { ...event, settingsWindow: true };
  assert.equal(read(settings).llm.hasApiKey, true);
  const updated = update(settings, { llm: { model: "custom" } });
  assert.equal(updated.llm.model, "custom");
  assert.equal(current.llm.apiKey, key);
  assert.equal(Object.hasOwn(updated.llm, "apiKey"), false);
  assert.equal(Object.hasOwn(updated.llm, "keyCiphertext"), false);
});
