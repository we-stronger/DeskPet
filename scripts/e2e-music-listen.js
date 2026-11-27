// Run with: electron scripts/e2e-music-listen.js
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { app, BrowserWindow, Menu } = require("electron");

const profiles = path.join(__dirname, "..", ".runtime");
fs.mkdirSync(profiles, { recursive: true });
app.setPath("userData", fs.mkdtempSync(path.join(profiles, "music-listen-")));
require("../src/main");

const page = name => BrowserWindow.getAllWindows().find(win => win.webContents.getURL().endsWith(`/${name}.html`));
const waitFor = async (check) => {
  const deadline = Date.now() + 8_000;
  while (Date.now() < deadline) {
    const value = await check();
    if (value) return value;
    await new Promise(resolve => setTimeout(resolve, 60));
  }
  throw new Error("Music menu did not reach the expected state.");
};

app.whenReady().then(async () => {
  const pet = await waitFor(() => page("index"));
  const js = code => pet.webContents.executeJavaScript(code, true);
  await waitFor(() => js("document.querySelector('#music-status-toggle')?.title==='选择歌曲'"));
  const savedPopup = Menu.prototype.popup;
  let menu;
  Menu.prototype.popup = function () { menu = this; };
  try { await js("window.deskpet.showMenu()"); } finally { Menu.prototype.popup = savedPopup; }

  const play = menu.items.find(item => item.label === "听音乐");
  assert.ok(play);
  play.click(play, pet, {});
  const music = await waitFor(() => page("music"));
  await waitFor(() => music.webContents.executeJavaScript("!!document.querySelector('#music-window-search-input')"));
  music.close();
  assert.equal(await js("window.DeskpetAudioPlayer.getState().playing"), false);

  const interaction = menu.items.find(item => item.label.includes("互动")).submenu;
  const actions = interaction.items.find(item => item.label === "更多动作").submenu;
  const preview = actions.items.find(item => item.label === "预览听歌动作");
  preview.click(preview, pet, {});
  await waitFor(() => js("document.querySelector('#pet').dataset.action==='music'"));
  assert.equal(await js("window.DeskpetAudioPlayer.getState().playing"), false);
  await waitFor(() => js("document.querySelector('#pet').dataset.action==='idle'"));
  console.log("[e2e-listen] playback and animation menu actions passed");
  app.exit(0);
}).catch(error => {
  console.error(error);
  app.exit(1);
});
