function createImmersivePresentation({ getPetWindow }) {
  const windows = new Map();
  const petListeners = new Map();
  let suspendedPet = null;
  let disposed = false;
  let syncing = false;
  let desktopHidden = false;

  function isPresenting(window, state) {
    return !state.failed && !window.isDestroyed() && window.isVisible()
      && !window.isMinimized();
  }

  function restorePet() {
    const previous = suspendedPet;
    suspendedPet = null;
    if (!previous || previous.window.isDestroyed()) return;
    const pet = previous.window;
    pet.webContents.backgroundThrottling = previous.backgroundThrottling;
    if (previous.visible && !previous.minimized && !pet.isVisible()) pet.showInactive();
  }

  function sync() {
    if (disposed || syncing) return;
    syncing = true;
    try {
      const presenting = [...windows].some(([window, state]) => isPresenting(window, state));
      if (!presenting && !desktopHidden) { restorePet(); return; }
      const pet = getPetWindow();
      if (!pet || pet.isDestroyed()) return;
      if (suspendedPet?.window !== pet) {
        restorePet();
        suspendedPet = {
          window: pet,
          visible: pet.isVisible(),
          minimized: pet.isMinimized(),
          backgroundThrottling: pet.webContents.backgroundThrottling,
        };
        // The hidden renderer remains the single audio/timer and animation host.
        pet.webContents.backgroundThrottling = false;
      }
      if (pet.isVisible() && !pet.isMinimized()) pet.hide();
    } finally { syncing = false; }
  }

  function watchPet(window) {
    if (disposed || petListeners.has(window)) return;
    const cleanup = () => {
      window.removeListener("show", sync);
      window.removeListener("closed", cleanup);
      petListeners.delete(window);
      if (suspendedPet?.window === window) suspendedPet = null;
    };
    window.on("show", sync);
    window.on("closed", cleanup);
    petListeners.set(window, cleanup);
    sync();
  }

  function watch(window) {
    if (disposed || windows.has(window)) return window;
    const contents = window.webContents;
    const state = { failed: false };
    const events = new Map(["show", "hide", "minimize", "restore"].map(event => [event, sync]));
    events.set("enter-full-screen", sync);
    events.set("leave-full-screen", sync);
    const onFailed = () => { state.failed = true; sync(); };
    const onLoaded = () => { state.failed = false; sync(); };
    const cleanup = () => {
      events.forEach((listener, event) => window.removeListener(event, listener));
      window.removeListener("closed", cleanup);
      contents.removeListener("render-process-gone", onFailed);
      contents.removeListener("did-finish-load", onLoaded);
      windows.delete(window);
      sync();
    };
    state.cleanup = cleanup;
    windows.set(window, state);
    events.forEach((listener, event) => window.on(event, listener));
    window.on("closed", cleanup);
    contents.on("render-process-gone", onFailed);
    contents.on("did-finish-load", onLoaded);
    sync();
    return window;
  }

  function showDesktop() {
    for (const [window, state] of windows) {
      if (isPresenting(window, state)) window.minimize();
    }
    desktopHidden = false;
    sync();
  }

  function hideDesktop() {
    desktopHidden = true;
    sync();
  }

  function dispose({ restore = true } = {}) {
    if (disposed) return;
    disposed = true;
    if (restore) restorePet();
    else suspendedPet = null;
    for (const state of windows.values()) state.cleanup();
    for (const cleanup of petListeners.values()) cleanup();
  }

  return { watch, watchPet, showDesktop, hideDesktop, dispose };
}

module.exports = { createImmersivePresentation };
