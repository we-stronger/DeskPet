(function attachFocusImmersivePet(root, factory) {
  const visualState = typeof module !== "undefined" && module.exports
    ? require("../pet-visual-state")
    : root.DeskpetPetVisualState;
  const api = factory(visualState, root);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.DeskpetFocusImmersivePet = api;
})(typeof window !== "undefined" ? window : globalThis, (visualState, root) => {
  function createImmersivePetPresenter({
    image,
    rootElement = null,
    toggleButton = null,
    preload,
    getPetImage = root.deskpet?.getPetImage,
    schedule = (callback, delay) => setTimeout(callback, delay),
    cancel = (timerId) => clearTimeout(timerId),
    staleAfterMs = 3000,
  } = {}) {
    if (!image || typeof preload !== "function") {
      throw new TypeError("image and preload are required");
    }

    let disposed = false;
    let requestSequence = 0;
    let staleTimer = 0;
    let lastCustomId;
    let customImageRequest;

    function cancelStaleTimer() {
      if (!staleTimer) return;
      cancel(staleTimer);
      staleTimer = 0;
    }

    function applyFrame(state, src) {
      image.src = src;
      image.classList.toggle("is-facing-left", state.facingLeft);
      image.dataset.action = state.action;
    }

    async function loadAndApply(state, sequence) {
      const id = state.petSkinId;
      let src = visualState.petFrameAsset(state);
      let ready = false;
      try {
        if (id?.startsWith("custom-") && getPetImage) {
          if (lastCustomId !== id) {
            lastCustomId = id;
            customImageRequest = Promise.resolve(getPetImage(id)).catch(() => null);
          }
          src = await customImageRequest || src;
        }
        if (disposed || sequence !== requestSequence) return false;
        ready = await preload(src);
      } catch (_error) {
        ready = false;
      }
      if (!ready || disposed || sequence !== requestSequence) return false;
      applyFrame(state, src);
      return true;
    }

    async function presentIdleFallback(sequence, petSkinId) {
      if (disposed || sequence !== requestSequence) return false;
      const fallbackSequence = ++requestSequence;
      const idle = visualState.normalizePetVisualState({
        petSkinId,
        action: "idle",
        frame: 1,
        playing: false,
      });
      return loadAndApply(idle, fallbackSequence);
    }

    function scheduleIdleFallback(sequence, petSkinId) {
      cancelStaleTimer();
      staleTimer = schedule(() => {
        staleTimer = 0;
        return presentIdleFallback(sequence, petSkinId);
      }, staleAfterMs);
    }

    function primeAdjacentFrame(state) {
      if (state.petSkinId?.startsWith("custom-")) return;
      const adjacent = visualState.normalizePetVisualState({
        ...state,
        frame: state.frame + 1,
      });
      const adjacentSrc = visualState.petFrameAsset(adjacent);
      const currentSrc = visualState.petFrameAsset(state);
      if (adjacentSrc !== currentSrc) Promise.resolve(preload(adjacentSrc)).catch(() => {});
    }

    function present(snapshot) {
      if (disposed) return Promise.resolve(false);
      const state = visualState.normalizePetVisualState(snapshot);
      const sequence = ++requestSequence;
      if (state.playing) scheduleIdleFallback(sequence, state.petSkinId);
      else cancelStaleTimer();
      primeAdjacentFrame(state);
      return loadAndApply(state, sequence);
    }

    function setMode(value) {
      const mode = value === "hidden" ? "hidden" : "embedded";
      rootElement?.classList.toggle("has-hidden-pet", mode === "hidden");
      if (toggleButton) {
        const label = mode === "hidden" ? "显示桌宠" : "隐藏桌宠";
        toggleButton.setAttribute("aria-pressed", String(mode === "embedded"));
        toggleButton.setAttribute("aria-label", label);
        toggleButton.setAttribute("title", label);
      }
      return mode;
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      requestSequence += 1;
      cancelStaleTimer();
    }

    return { dispose, present, setMode };
  }

  return { createImmersivePetPresenter };
});
