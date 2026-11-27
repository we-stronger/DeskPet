const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const http = require("node:http");
const { app } = require("electron");
const { useTestProfile, findPage, openPetSettings, runCheck } = require("./electron-check-profile");

const secondaryProfile = process.argv.find(arg => arg.startsWith("--secondary-profile="));
if (secondaryProfile) {
  app.setPath("userData", secondaryProfile.slice("--secondary-profile=".length));
  require("../src/main");
  app.whenReady().then(() => app.exit(3));
  return;
}
const profile = useTestProfile("ux");
require("../src/main");

async function waitFor(check, label) {
  for (let i = 0; i < 80; i++) {
    if (await check()) return;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out: ${label}`);
}

async function checkAudio(pet) {
  const sampleRate = 8000;
  const audio = Buffer.alloc(44 + sampleRate * 2 * 12);
  audio.write("RIFF", 0);
  audio.writeUInt32LE(audio.length - 8, 4);
  audio.write("WAVEfmt ", 8);
  audio.writeUInt32LE(16, 16);
  audio.writeUInt16LE(1, 20);
  audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(sampleRate, 24);
  audio.writeUInt32LE(sampleRate * 2, 28);
  audio.writeUInt16LE(2, 32);
  audio.writeUInt16LE(16, 34);
  audio.write("data", 36);
  audio.writeUInt32LE(audio.length - 44, 40);
  const server = http.createServer((request, response) => {
    const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range || "");
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(Number(range[2]), audio.length - 1) : audio.length - 1;
    if (start > end) {
      response.writeHead(416, { "Content-Range": `bytes */${audio.length}` });
      response.end();
      return;
    }
    response.writeHead(range ? 206 : 200, {
      "Content-Type": "audio/wav",
      "Accept-Ranges": "bytes",
      "Content-Length": end - start + 1,
      ...(range ? { "Content-Range": `bytes ${start}-${end}/${audio.length}` } : {}),
    });
    response.end(audio.subarray(start, end + 1));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const url = `http://127.0.0.1:${server.address().port}/fixture.wav`;
    const play = payload => pet.executeJavaScript(`window.deskpet.playAudioUrlInPet(${JSON.stringify({ url, ...payload })})`);
    assert.equal((await play({ songId: "1", title: "First fixture" })).success, true);
    await pet.executeJavaScript("window.deskpet.openImmersiveMusic()");
    const immersive = await findPage("music-immersive");
    const state = "window.deskpet.getMusicLiveState()";
    await waitFor(async () => (await immersive.executeJavaScript(state)).songId === "1", "immersive audio state");
    assert.equal((await immersive.executeJavaScript("window.deskpet.controlPetMusic({action: 'playPause'})")).success, true);
    await waitFor(async () => !(await pet.executeJavaScript(state)).playing, "host paused by immersive controls");
    assert.equal((await immersive.executeJavaScript("window.deskpet.controlPetMusic({action: 'seek', seconds: 3})")).success, true);
    await waitFor(async () => (await pet.executeJavaScript(state)).currentTime >= 2.9, "host seek");
    assert.equal((await play({ songId: "2", title: "Second fixture" })).success, true);
    await waitFor(async () => (await immersive.executeJavaScript(state)).songId === "2", "new song visible in immersive window");
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

runCheck(async () => {
  const pet = await findPage("index");
  assert.equal(await pet.executeJavaScript("!!document.querySelector('#pet')"), true);
  await pet.executeJavaScript("window.deskpet.openFocusCenter()");
  const focus = await findPage("focus-center");
  assert.equal(await focus.executeJavaScript("!!document.querySelector('#focus-center-root')"), true);
  assert.equal(await focus.executeJavaScript("window.deskpet.getFocusLiveState().then(state => state.phase)"), "idle");
  const focusAction = payload => focus.executeJavaScript(`window.deskpet.controlPetFocus(${JSON.stringify(payload)})`);
  const focusStatus = status => waitFor(async () =>
    (await focus.executeJavaScript("window.deskpet.getFocusLiveState()")).status === status,
  `focus ${status}`);
  assert.equal((await focusAction({ action: "start" })).error, "focus-task-required");
  const created = await focus.executeJavaScript("window.deskpet.mutateFocusWorkspace({action:'create',title:'Local fixture',select:true})");
  assert.equal(created.success, true);
  const task = created.workspace.tasks.find(item => item.title === "Local fixture");
  assert.ok(task);
  assert.equal(created.workspace.currentTaskId, task.id);
  assert.equal((await focus.executeJavaScript(`window.deskpet.mutateFocusWorkspace({action:'update',title:'Edited fixture',taskId:${JSON.stringify(task.id)}})`)).success, true);
  assert.equal((await focusAction({ action: "start", durationMinutes: 1 })).success, true);
  await focusStatus("running");
  await focusAction({ action: "pause" });
  await focusStatus("paused");
  await focusAction({ action: "resume" });
  await focusStatus("running");
  await focusAction({ action: "end", confirmed: true });
  await focusStatus("idle");

  const settings = await openPetSettings(pet);
  assert.equal(await settings.executeJavaScript("!!document.querySelector('#settings-export-data')"), true);
  assert.equal(await settings.executeJavaScript("!!document.querySelector('#settings-restore-data')"), true);
  await checkAudio(pet);

  const activated = once(app, "second-instance");
  const duplicate = spawn(process.execPath, [__filename, `--secondary-profile=${profile}`], {
    stdio: "ignore", windowsHide: true,
  });
  assert.equal((await once(duplicate, "exit"))[0], 0);
  await activated;
  console.log("[e2e-ux] focus workflow, settings, real local audio, and single instance passed");
});
