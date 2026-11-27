const path = require("node:path");
const { fileURLToPath } = require("node:url");

function createPublicSettingsSnapshot(settings) {
  const snapshot = settings && typeof settings === "object" && !Array.isArray(settings)
    ? { ...settings }
    : {};
  delete snapshot.llm;
  return snapshot;
}

function runSettingsSideEffect(name, effect, onSideEffectError) {
  try {
    effect();
  } catch (error) {
    try {
      onSideEffectError(name, error);
    } catch (_reportError) {
      // Side-effect reporting must not change a successful persistence result.
    }
  }
}

function registerSettingsIpc({
  ipcMain,
  getSettings,
  persistSettings,
  normalizeSettings,
  broadcastSettings = () => {},
  refreshTray = () => {},
  sendSettingsToPet = () => {},
  getPetWindow = () => null,
  onSideEffectError = () => {},
  isAllowedSettingsSender = () => false,
  isRestrictedSettingsSender = () => false,
  rendererRoot,
} = {}) {
  const invalidSender = (event) => !isAllowedSettingsSender(event)
    || !isLocalRendererSender(event, rendererRoot);

  ipcMain.handle("settings:update", (event, patch = {}) => {
    if (invalidSender(event)) {
      return { success: false, error: "invalid-sender" };
    }
    const restricted = isRestrictedSettingsSender(event);
    const requestedPatch = patch && typeof patch === "object" && !Array.isArray(patch)
      ? patch
      : {};
    const allowedPatch = restricted
      ? { focusImmersivePetMode: requestedPatch.focusImmersivePetMode }
      : requestedPatch;
    const normalized = normalizeSettings({ ...(getSettings() || {}), ...allowedPatch });
    const saved = persistSettings(normalized);
    const publicSettings = createPublicSettingsSnapshot(saved);
    runSettingsSideEffect(
      "broadcastSettings",
      () => broadcastSettings(publicSettings),
      onSideEffectError,
    );
    runSettingsSideEffect("refreshTray", refreshTray, onSideEffectError);
    runSettingsSideEffect("sendSettingsToPet", () => {
      const petWindow = getPetWindow();
      if (!petWindow || event?.sender !== petWindow.webContents) sendSettingsToPet();
    }, onSideEffectError);
    return restricted ? publicSettings : saved;
  });

  ipcMain.handle("settings:get", (event) => {
    if (invalidSender(event)) {
      return { success: false, error: "invalid-sender" };
    }
    const normalized = normalizeSettings(getSettings() || {});
    return isRestrictedSettingsSender(event)
      ? createPublicSettingsSnapshot(normalized)
      : normalized;
  });
}

function senderUrl(event) {
  if (typeof event?.senderFrame?.url === "string" && event.senderFrame.url) {
    return event.senderFrame.url;
  }
  if (typeof event?.sender?.getURL === "function") {
    try {
      return event.sender.getURL();
    } catch (_error) {
      return "";
    }
  }
  return "";
}

function isLocalRendererSender(event, rendererDir) {
  if (typeof rendererDir !== "string" || !rendererDir) return false;
  const url = senderUrl(event);
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "file:") return false;
    const resolvedFilePath = path.resolve(fileURLToPath(parsed));
    if (path.extname(resolvedFilePath).toLowerCase() !== ".html") return false;
    const resolvedRendererDir = path.resolve(rendererDir);
    const resolvedFileDir = path.dirname(resolvedFilePath);
    if (process.platform === "win32") {
      return resolvedFileDir.toLowerCase() === resolvedRendererDir.toLowerCase();
    }
    return resolvedFileDir === resolvedRendererDir;
  } catch (_error) {
    return false;
  }
}

function isRegisteredWindowSender(event, windows) {
  if (!event?.sender || !Array.isArray(windows)) return false;
  return windows.some((window) => window
    && typeof window.isDestroyed === "function"
    && !window.isDestroyed()
    && window.webContents === event.sender);
}

function registerFocusCenterIpc({
  ipcMain,
  service,
  rendererRoot,
  isAllowedSender = () => false,
  isProgressSender = () => false,
  openFocusCenter = () => {},
} = {}) {
  const invalidSender = (event) => !isAllowedSender(event)
    || !isLocalRendererSender(event, rendererRoot);

  ipcMain.handle("focus:workspace:get", (event) => {
    if (invalidSender(event)) return { success: false, error: "invalid-sender" };
    return { success: true, workspace: service.snapshot() };
  });

  ipcMain.handle("focus:workspace:mutate", (event, operation = {}) => {
    if (invalidSender(event)) return { success: false, error: "invalid-sender" };
    if (operation?.action === "increment-progress" && !isProgressSender(event)) {
      return { success: false, error: "invalid-sender" };
    }
    return service.execute(operation);
  });

  ipcMain.handle("focus:center:open", (event, options = {}) => {
    if (invalidSender(event)) return { success: false, error: "invalid-sender" };
    openFocusCenter({ quickAdd: options.quickAdd === true });
    return { success: true };
  });
}

module.exports = {
  createPublicSettingsSnapshot,
  isLocalRendererSender,
  isRegisteredWindowSender,
  registerFocusCenterIpc,
  registerSettingsIpc,
};
