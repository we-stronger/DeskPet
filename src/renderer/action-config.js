(function attachActionConfig(root) {
  const actions = {
    idle: { frames: 8, fps: 5, loop: true },
    blink: { frames: 4, fps: 7, loop: false, next: "idle", frameMs: { 1: 70, 2: 85, 3: 100, 4: 70 } },
    tap: { frames: 6, fps: 7, loop: false, next: "idle" },
    happy: { frames: 8, fps: 6, loop: false, next: "idle" },
    petting: { frames: 6, fps: 7, loop: false, assetAction: "tap", sequence: [1, 3, 5, 6] },
    feeding: { frames: 8, fps: 6, loop: false, assetAction: "happy", sequence: [1, 2, 4, 8] },
    sleep: { frames: 6, fps: 4, loop: true },
    walk: { frames: 8, fps: 6, loop: true },
    // Keep known alpha-artifact frames out of the entry as well as the loop.
    music: { frames: 6, fps: 6, loop: true, sequence: [3, 5], loopFrames: [3, 5], pose: "headphones", frameMs: { 3: 430, 5: 370 } },
    "music-out": { frames: 6, fps: 6, loop: false, assetAction: "music", sequence: [3], pose: "headphones" },
    pout: { frames: 6, fps: 6, loop: false, next: "idle" },
    drag: { frames: 1, fps: 0, loop: true, assetAction: "idle" },
    land: { frames: 1, fps: 6, loop: false, assetAction: "idle" },
    drowsy: { frames: 4, fps: 8, loop: false, assetAction: "blink", sequence: [1, 2, 3], next: "sleep" },
    wake: { frames: 4, fps: 8, loop: false, assetAction: "blink", sequence: [3, 4] },
  };

  const defaultPetSkin = "classic";
  const builtinPetSkins = Object.freeze({
    classic: "经典桌宠",
    "lpc-cat": "像素猫",
    "lpc-dog": "像素狗",
  });
  const isCustomPetSkin = (value) => typeof value === "string" && /^custom-[0-9a-f]{32}$/.test(value);
  function normalizePetSkinId(value) {
    return typeof value === "string" && (Object.hasOwn(builtinPetSkins, value) || isCustomPetSkin(value))
      ? value : defaultPetSkin;
  }

  function frameAssetPath(assetRoot, config, action, frame, skin = defaultPetSkin) {
    if (skin === "lpc-cat" || skin === "lpc-dog") {
      let pose = 0;
      switch (action) {
        case "sleep": pose = 3; break;
        case "drowsy": pose = frame === 1 ? 4 : 3; break;
        case "wake": pose = frame === 3 ? 3 : 4; break;
        case "blink": pose = frame === 2 || frame === 3 ? 4 : 0; break;
        case "music": pose = frame === 5 ? 1 : 4; break;
        case "walk": pose = [0, 1, 0, 2][(frame - 1) % 4]; break;
        case "tap": pose = frame < 4 ? 4 : 0; break;
        case "petting": pose = frame === 1 ? 0 : 4; break;
        case "feeding": pose = frame === 2 || frame === 4 ? 5 : 4; break;
        case "happy": pose = frame <= 4 ? 4 : 1; break;
        case "pout": pose = frame <= 4 ? 6 : 0; break;
      }
      return `${assetRoot}/${skin}/pose-${pose}.png`;
    }
    const folder = config?.assetAction || action;
    return `${assetRoot}/${folder}/${folder}_${String(frame).padStart(2, "0")}.png`;
  }

  const api = { actions, frameAssetPath, defaultPetSkin, builtinPetSkins, isCustomPetSkin, normalizePetSkinId };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DeskpetActionConfig = api;
})(typeof window !== "undefined" ? window : globalThis);
