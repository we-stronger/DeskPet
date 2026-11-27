function createWindowIntentCoordinator(sendIntent) {
  let loaded = false;
  let pendingIntent;

  function queue(intent = {}) {
    const normalized = { quickAdd: intent.quickAdd === true };
    if (loaded) {
      sendIntent(normalized);
      return;
    }
    pendingIntent = {
      quickAdd: Boolean(pendingIntent?.quickAdd || normalized.quickAdd),
    };
  }

  function markLoaded() {
    loaded = true;
    if (!pendingIntent) return;
    const intent = pendingIntent;
    pendingIntent = undefined;
    sendIntent(intent);
  }

  function reset() {
    loaded = false;
    pendingIntent = undefined;
  }

  return { markLoaded, queue, reset };
}

function createWindowManager({ BrowserWindow, resolveUrl, onLoadError = () => {} } = {}) {
  function open(entry = {}) {
    const existing = entry.get?.();
    if (existing && !existing.isDestroyed()) {
      if (existing.isMinimized?.()) existing.restore();
      existing.show?.();
      existing.focus?.();
      return existing;
    }

    const window = new BrowserWindow(entry.windowOptions || {});
    entry.set?.(window);
    if (entry.removeMenu !== false) window.removeMenu?.();
    window.once?.("ready-to-show", () => {
      if (entry.showOnReady !== false && !window.isDestroyed?.()) {
        if (entry.maximizeOnReady) window.maximize?.();
        window.show?.();
      }
    });
    window.on?.("closed", () => {
      if (entry.get?.() !== window) return;
      entry.set?.(undefined);
      entry.onClosed?.();
    });
    const target = resolveUrl(entry.rendererPath);
    window.loadURL(target).catch((error) => {
      try {
        onLoadError(entry.name || entry.rendererPath, error);
      } catch (_reportError) {
        // Reporting must not leave a failed window registered.
      }
      if (entry.get?.() === window) {
        try {
          entry.onLoadError?.(error);
        } catch (_entryError) {
          // Entry cleanup continues even when its callback fails.
        }
      }
      if (window.isDestroyed?.() !== true) {
        try {
          window.close?.();
        } catch (_closeError) {
          // Fall through to destroy below.
        }
      }
      if (window.isDestroyed?.() !== true) {
        try {
          window.destroy?.();
        } catch (_destroyError) {
          // The reference is still cleared so a later open can retry.
        }
      }
      if (entry.get?.() === window) entry.set?.(undefined);
    });
    return window;
  }

  return { open };
}

module.exports = { createWindowIntentCoordinator, createWindowManager };
