function registerImmersiveWindowIpc({ ipcMain, getWindow, isAllowedSender }) {
  ipcMain.handle("immersive:window", (event, action = "get") => {
    if (!isAllowedSender(event)) return { success: false, error: "invalid-sender" };
    const window = getWindow(event);
    if (!window || window.isDestroyed()) return { success: false, error: "unknown-window" };
    if (action === "toggle-fullscreen") window.setFullScreen(!window.isFullScreen());
    else if (action === "leave-fullscreen") window.setFullScreen(false);
    else if (action !== "get") return { success: false, error: "invalid-action" };
    return { success: true, fullscreen: window.isFullScreen(), maximized: window.isMaximized() };
  });
}

module.exports = { registerImmersiveWindowIpc };
