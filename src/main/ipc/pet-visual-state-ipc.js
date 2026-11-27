function requireFunction(value, name) {
  if (typeof value !== "function") throw new TypeError(`${name} must be a function`);
  return value;
}

function registerPetVisualStateIpc({
  ipcMain,
  isPetSender,
  isConsumerSender,
  getState,
  setState,
} = {}) {
  if (!ipcMain || typeof ipcMain.handle !== "function") {
    throw new TypeError("ipcMain.handle is required");
  }
  requireFunction(isPetSender, "isPetSender");
  requireFunction(isConsumerSender, "isConsumerSender");
  requireFunction(getState, "getState");
  requireFunction(setState, "setState");

  ipcMain.handle("pet:visual-state:get", (event) => {
    if (!isConsumerSender(event)) return { success: false, error: "invalid-sender" };
    return { success: true, state: getState() };
  });

  ipcMain.handle("pet:visual-state:update", (event, payload = {}) => {
    if (!isPetSender(event)) return { success: false, error: "invalid-sender" };
    return { success: true, state: setState(payload) };
  });
}

module.exports = { registerPetVisualStateIpc };
