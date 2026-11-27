const fs = require("node:fs");
const path = require("node:path");
const { app, BrowserWindow, Menu } = require("electron");

function useTestProfile(name) {
  const profiles = path.join(__dirname, "..", ".runtime");
  fs.mkdirSync(profiles, { recursive: true });
  const profile = fs.mkdtempSync(path.join(profiles, `${name}-`));
  app.setPath("userData", profile);
  return profile;
}

async function findPage(name) {
  const pathSuffix = `/${name}.html`;
  const deadline = Date.now() + 8_000;
  while (Date.now() < deadline) {
    const window = BrowserWindow.getAllWindows().find((item) =>
      item.webContents.getURL().endsWith(pathSuffix) && !item.webContents.isLoadingMainFrame());
    if (window) return window.webContents;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out waiting for ${name}.html`);
}

async function openPetSettings(pet) {
  const popup = Menu.prototype.popup;
  let menu;
  Menu.prototype.popup = function () { menu = this; };
  try {
    await pet.executeJavaScript("window.deskpet.showMenu()");
  } finally {
    Menu.prototype.popup = popup;
  }
  const settings = menu?.items.find(({ label }) => label?.endsWith("\u8bbe\u7f6e"));
  if (!settings) throw new Error("Settings is missing from the pet menu");
  settings.click(settings, BrowserWindow.fromWebContents(pet), {});
  return findPage("settings");
}

function runCheck(check) {
  const timeout = setTimeout(() => {
    console.error("Electron check timed out");
    app.exit(1);
  }, 20_000);
  app.whenReady().then(check).then(() => {
    clearTimeout(timeout);
    app.exit(0);
  }).catch((error) => {
    clearTimeout(timeout);
    console.error(error);
    app.exit(1);
  });
}

module.exports = { useTestProfile, findPage, openPetSettings, runCheck };
