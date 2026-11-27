function requireFunction(value, name) {
  if (typeof value !== "function") throw new TypeError(`${name} must be a function`);
  return value;
}

function registerTask5RuntimeIpc({
  ipcMain,
  isLocalRendererSender,
  isAllowedFocusHostSender,
  isAllowedFocusImmersiveSender,
  isAllowedMusicImmersiveSender,
  sendFocusHostControl,
  openFocusImmersive,
  openMusicImmersive,
} = {}) {
  if (!ipcMain || typeof ipcMain.handle !== "function") {
    throw new TypeError("ipcMain.handle is required");
  }
  requireFunction(isLocalRendererSender, "isLocalRendererSender");
  requireFunction(isAllowedFocusHostSender, "isAllowedFocusHostSender");
  requireFunction(isAllowedFocusImmersiveSender, "isAllowedFocusImmersiveSender");
  requireFunction(isAllowedMusicImmersiveSender, "isAllowedMusicImmersiveSender");
  requireFunction(sendFocusHostControl, "sendFocusHostControl");
  requireFunction(openFocusImmersive, "openFocusImmersive");
  requireFunction(openMusicImmersive, "openMusicImmersive");

  ipcMain.handle("focus:host-control", (event, payload = {}) => {
    if (!isLocalRendererSender(event) || !isAllowedFocusHostSender(event)) {
      return { success: false, error: "invalid-sender" };
    }
    return sendFocusHostControl(payload);
  });

  ipcMain.handle("focus:open-immersive", (event) => {
    if (!isLocalRendererSender(event) || !isAllowedFocusImmersiveSender(event)) {
      return { success: false, error: "invalid-sender" };
    }
    openFocusImmersive();
    return { success: true };
  });

  ipcMain.handle("music:open-immersive", (event, options = {}) => {
    if (!isLocalRendererSender(event) || !isAllowedMusicImmersiveSender(event)) {
      return { success: false, error: "invalid-sender" };
    }
    openMusicImmersive({ focusMode: options.focusMode === true });
    return { success: true };
  });
}

module.exports = { registerTask5RuntimeIpc };
