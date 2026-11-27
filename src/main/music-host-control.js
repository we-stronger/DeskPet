function createMusicHostControl({ getPetWindow, normalizeControl, schedule = setTimeout, cancel = clearTimeout, timeoutMs = 30000 }) {
  let sequence = 0;
  const pending = new Map();
  function finish(requestId, result) {
    const request = pending.get(requestId);
    if (!request) return false;
    pending.delete(requestId);
    cancel(request.timer);
    request.resolve(result);
    return true;
  }
  function send(payload) {
    const control = normalizeControl(payload);
    if (!control) return Promise.resolve({ success: false, error: "invalid-control" });
    const window = getPetWindow();
    if (!window || window.isDestroyed()) return Promise.resolve({ success: false, error: "no-pet-window" });
    const requestId = `music-control-${++sequence}`;
    return new Promise((resolve) => {
      const timer = schedule(() => finish(requestId, { success: false, error: "music-host-timeout" }), timeoutMs);
      pending.set(requestId, { resolve, timer });
      try {
        window.webContents.send("pet:command", `music:host-control:${encodeURIComponent(JSON.stringify({ ...control, requestId }))}`);
      } catch (_error) {
        finish(requestId, { success: false, error: "no-pet-window" });
      }
    });
  }
  function accept(event, payload = {}) {
    const window = getPetWindow();
    if (!window || window.isDestroyed() || window.webContents !== event?.sender) return { success: false, error: "invalid-sender" };
    const found = finish(payload.requestId, {
      success: payload.success === true,
      ...(typeof payload.error === "string" ? { error: payload.error.slice(0, 100) } : {}),
      ...(payload.cancelled === true ? { cancelled: true } : {}),
    });
    return { success: found };
  }
  function dispose() {
    for (const requestId of pending.keys()) finish(requestId, { success: false, error: "no-pet-window" });
  }
  return { send, accept, dispose };
}

module.exports = { createMusicHostControl };
