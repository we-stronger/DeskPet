(function attachPetVisualState(root, factory) {
  const actionConfig = typeof module !== "undefined" && module.exports
    ? require("./renderer/action-config")
    : root.DeskpetActionConfig;
  const api = factory(actionConfig);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.DeskpetPetVisualState = api;
})(typeof window !== "undefined" ? window : globalThis, ({ actions, frameAssetPath, defaultPetSkin, normalizePetSkinId }) => {
  function whole(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.round(number)) : fallback;
  }

  function normalizePetVisualState(value = {}) {
    const input = value && typeof value === "object" ? value : {};
    const knownAction = Object.hasOwn(actions, input.action);
    const action = knownAction ? input.action : "idle";
    const frame = knownAction
      ? Math.min(actions[action].frames, Math.max(1, whole(input.frame, 1)))
      : 1;
    const skin = normalizePetSkinId(input.petSkinId);
    return {
      ...(skin !== defaultPetSkin ? { petSkinId: skin } : {}),
      action,
      frame,
      facingLeft: input.facingLeft === true,
      playing: input.playing !== false,
      revision: whole(input.revision, 0),
      updatedAt: whole(input.updatedAt, 0),
    };
  }

  function petFrameAsset(value, assetRoot = "../../frames") {
    const state = normalizePetVisualState(value);
    const rootPath = String(assetRoot || "../../frames").replace(/[\\/]+$/, "");
    return frameAssetPath(rootPath, actions[state.action], state.action, state.frame, state.petSkinId);
  }

  return { normalizePetVisualState, petFrameAsset };
});
