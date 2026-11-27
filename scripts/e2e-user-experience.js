const assert = require("node:assert/strict");
const { useTestProfile, findPage, openPetSettings, runCheck } = require("./electron-check-profile");

useTestProfile("ux");
require("../src/main");

runCheck(async () => {
  const pet = await findPage("index");
  assert.equal(await pet.executeJavaScript("!!document.querySelector('#pet')"), true);
  await pet.executeJavaScript("window.deskpet.openFocusCenter()");
  const focus = await findPage("focus-center");
  assert.equal(await focus.executeJavaScript("!!document.querySelector('#focus-center-root')"), true);
  assert.equal(await focus.executeJavaScript("window.deskpet.getFocusLiveState().then(state => state.phase)"), "idle");

  const settings = await openPetSettings(pet);
  assert.equal(await settings.executeJavaScript("!!document.querySelector('#settings-export-data')"), true);
  assert.equal(await settings.executeJavaScript("!!document.querySelector('#settings-restore-data')"), true);
  console.log("[e2e-ux] pet, focus center, and settings passed");
});
