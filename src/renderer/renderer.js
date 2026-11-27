(function bootDeskpet() {
  const { actions, frameAssetPath, defaultPetSkin, isCustomPetSkin, normalizePetSkinId } = window.DeskpetActionConfig;
  let petSkinId = defaultPetSkin;
  let requestedPetSkin = defaultPetSkin;
  let customPetImage = "";

  const pet = document.querySelector("#pet");
  const moodBubble = document.querySelector("#mood-bubble");
  const chatReplyBubble = document.querySelector("#chat-reply-bubble");
  const stage = document.querySelector("#stage");
  const settingsPanel = document.querySelector("#settings-panel");
  const sizeInput = document.querySelector("#size-input");
  const speedInput = document.querySelector("#speed-input");
  const opacityInput = document.querySelector("#opacity-input");
  const autoBehaviorInput = document.querySelector("#auto-behavior-input");
  const autoWalkInput = document.querySelector("#auto-walk-input");
  const sizeOutput = document.querySelector("#size-output");
  const speedOutput = document.querySelector("#speed-output");
  const opacityOutput = document.querySelector("#opacity-output");
  const settingsClose = document.querySelector("#settings-close");
  const statusMood = document.querySelector("#status-mood");
  const statusEnergy = document.querySelector("#status-energy");
  const statusAffinity = document.querySelector("#status-affinity");
  const statusRelationship = document.querySelector("#status-relationship");
  const statusAction = document.querySelector("#status-action");
  const statusCombo = document.querySelector("#status-combo");
  const mouseReactInput = document.querySelector("#mouse-react-input");
  const dailyGreetingInput = document.querySelector("#daily-greeting-input");
  const focusPhaseEl = document.querySelector("#focus-phase");
  const focusRemainingEl = document.querySelector("#focus-remaining");
  const focusCurrentTaskEl = document.querySelector("#focus-current-task");
  const focusCurrentTaskProgressEl = document.querySelector("#focus-current-task-progress");
  const focusOpenCenter = document.querySelector("#focus-open-center");
  const statusStreak = document.querySelector("#status-streak");
  const focusIndicator = document.querySelector("#focus-indicator");
  const musicStatusBar = document.querySelector("#music-status-bar");
  const musicStatusContent = document.querySelector("#music-status-content");
  const musicStatusBody = document.querySelector("#music-status-body");
  const musicStatusToggle = document.querySelector("#music-status-toggle");
  const musicStatusMini = document.querySelector("#music-status-mini");
  const updateMusicStatusMini = musicStatusMini && window.DeskpetMusicStatusView.mountMusicMini(musicStatusMini);
  const clockEl = document.querySelector("#clock");
  const clockEnabledInput = document.querySelector("#clock-enabled-input");
  const clockOpacityInput = document.querySelector("#clock-opacity-input");
  const clockOpacityOutput = document.querySelector("#clock-opacity-output");
  const clockDisplayModeInput = document.querySelector("#clock-display-mode-input");
  const focusIndicatorEnabledInput = document.querySelector("#focus-indicator-enabled-input");
  const focusDisplayModeInput = document.querySelector("#focus-display-mode-input");
  const petClickThroughInput = document.querySelector("#pet-click-through-input");
  const musicStatusClickThroughInput = document.querySelector("#music-status-click-through-input");
  const musicStatusOpacityInput = document.querySelector("#music-status-opacity-input");
  const musicStatusOpacityOutput = document.querySelector("#music-status-opacity-output");
  const settings = window.DeskpetSettings;
  const moodBubbleApi = window.DeskpetMoodBubble;
  const pointerPolicy = window.DeskpetPointerActionPolicy;
  const visualStyle = window.DeskpetVisualStyle;
  const bridge = window.deskpet;
  const runtimeStyle = window.DeskpetRuntimeStyle?.createRuntimeStyleManager?.(document);
  const holdVisualLock = window.DeskpetHoldVisualLock.createHoldVisualLock(pet);
  const framePreloader = window.DeskpetFramePreload.createFramePreloader();

  function applyRuntimeStyle(element, id, declarations) {
    if (!runtimeStyle || !element) return false;
    return runtimeStyle.apply(element, id, declarations);
  }

  function clearRuntimeStyle(element, id = "") {
    if (!runtimeStyle || !element) return false;
    return runtimeStyle.clear(element, id);
  }
  const mouseReact = new window.DeskpetMouseReact.MouseReact();
  const clock = new window.DeskpetClock.Clock();
  let mouseReactEnabled = true;
  let dailyGreetingEnabled = true;
  let clockEnabled = true;
  let clockOpacityPercent = 100;
  let clockDisplayMode = "floating";
  let focusIndicatorEnabled = true;
  let focusDisplayMode = "floating";
  let petClickThroughEnabled = false;
  let musicStatusClickThroughEnabled = false;
  let musicStatusOpacityPercent = 100;
  let focusActive = false;
  let clockIntervalId = 0;
  let lastMouseEventsIgnored = null;
  let walkEdgeOnly = false;
  const walkMovementRunner = new window.WalkMovementRunner({
    movement: new window.WalkMovement({ stepPx: 9, maxDistancePx: 150 }),
    moveBy: (dx, dy) => {
      const rect = pet.getBoundingClientRect();
      return window.deskpet.moveBy(dx, dy, {
        inset: (stage.clientWidth - rect.width * .55) / 2,
        footY: rect.bottom - rect.height * 8 / 512,
        edgeOnly: walkEdgeOnly,
      });
    },
  });
  let sizePercent = 100;
  let speedPercent = 100;
  let opacityPercent = 100;
  let autoBehaviorEnabled = true;
  let autoWalkEnabled = true;
  let focusDurationMinutes = 25;
  let breakDurationMinutes = 5;
  let longBreakDurationMinutes = 15;
  let focusRoundsBeforeLongBreak = 4;
  let focusNotificationsEnabled = true;
  let focusSoundEnabled = false;
  let focusPetReactionsEnabled = true;
  let focusConfirmInterrupt = true;
  let focusDailyGoalMinutes = 100;
  let focusAutoStartBreaks = false;
  let focusAutoStartFocus = false;
  let pendingTaskName = "";
  let focusTasks = [];
  let currentFocusTaskId = "";
  let unsubscribeSettingsChanged = null;
  let focusRecords = [];
  let focusSessionController = null;
  let focusRuntime = null;
  let focusSessionSnapshot = null;
  let pendingFocusCommits = 0;
  let focusSettingsLoaded = false;
  let lastFocusLiveStateKey = "";
  let lastPetVisualStateKey = "";
  let petVisualRevision = 0;
  // Top-left position of the clock widget, in CSS pixels relative to
  // #stage. null = let the auto-anchor place it. The renderer skips
  // the auto-anchor (which would otherwise track the empty margins of
  // the pet sprite) once the user has dragged the clock somewhere.
  let clockPosition = null;
  // True while the user is mid-drag on the clock. syncWidgetPositions
  // must NOT clobber the live drag position by re-applying the
  // pre-drag clockPosition (which is what caused the per-frame
  // flicker). The drag end handler clears the flag and writes the
  // final position to clockPosition.
  let isDraggingClock = false;
  let isDraggingFocus = false;
  let isDraggingMusic = false;
  let focusIndicatorPosition = null;
  let musicStatusPosition = null;
  let lastMusicDockKey = "";
  let musicStatusPlaying = false;
  let musicProgressSeeking = null;
  let lastMusicStatusRenderKey = "";
  let musicResumeRequest = null;
  let likedLookupRevision = 0;
  const pendingLikeSongIds = new Set();
  let musicLyricStyle = { color: "#243044", fontSize: 12, controlSize: 31 };
  let musicStatusState = { title: "网易云音乐", artist: "", status: "待命", lyric: "", translation: "", nextLyric: "", nextTranslation: "", songId: "", liked: false, coverUrl: "", currentTime: 0, duration: 0 };
  let musicStatusRuntime = null;
  const BASE_PET_VISUAL_SIZE = 512;
  const MUSIC_STATUS_WIDTH = 400;
  const MUSIC_STATUS_HEIGHT = 132;
  const MUSIC_STATUS_DRAG_EXTRA_BOTTOM = 0;
  // The CSS positions the clock with left + transform: translateX(-50%)
  // so the auto-anchor's center-anchored output lines up. clockPosition
  // stores the visual top-left (matching what the drag helper reports
  // via getBoundingClientRect, which is what the user actually sees),
  // so the applied CSS left has to add half the element's width to
  // compensate for the centering. Without this the clock visibly
  // shifts by half its width when the saved position is applied.
  function visualToCssLeft(visualX) {
    // Read the live width so the saved visual position lines up
    // with the CSS centering. Fall back to the layout hint from
    // widget-anchor (76px) when the clock hasn't been laid out yet
    // (e.g. the first applyClockPosition right after boot, before
    // innerHTML has been written).
    const measured = clockEl ? clockEl.getBoundingClientRect().width : 0;
    const w = measured > 0 ? measured : 76;
    return visualX + w / 2;
  }
  function clampClockPosition({ x, y }) {
    return clampStageWidgetPosition({ x, y }, clockEl, 76, 50);
  }
  function clampStageWidgetPosition({ x, y }, element, fallbackWidth, fallbackHeight, { extraBottom = 0 } = {}) {
    const rect = element ? element.getBoundingClientRect() : null;
    const width = rect && rect.width > 0 ? rect.width : fallbackWidth;
    const height = rect && rect.height > 0 ? rect.height : fallbackHeight;
    const stageWidth = stage ? (stage.clientWidth || 512) : 512;
    const stageHeight = stage ? (stage.clientHeight || 512) : 512;
    return {
      x: Math.max(0, Math.min(stageWidth - width, Math.round(x))),
      y: Math.max(0, Math.min(stageHeight - height + extraBottom, Math.round(y))),
    };
  }
  function clampMusicStatusPosition(position) {
    return clampStageWidgetPosition(
      position,
      musicStatusBar,
      MUSIC_STATUS_WIDTH,
      MUSIC_STATUS_HEIGHT,
      { extraBottom: MUSIC_STATUS_DRAG_EXTRA_BOTTOM },
    );
  }
  let widgetRuntime = null;
  function ensureWidgetRuntime() {
    if (widgetRuntime || !window.DeskpetWidgetRuntime?.WidgetRuntime) return widgetRuntime;
    widgetRuntime = new window.DeskpetWidgetRuntime.WidgetRuntime({
      elements: {
        clock: {
          element: clockEl,
          size: { width: 76, height: 50 },
          priority: 2,
          managePresentation: false,
          applyOpacity: false,
          clampPosition: (position) => clampClockPosition(position),
          toStylePosition: (position) => ({ left: `${visualToCssLeft(position.x)}px`, top: `${position.y}px` }),
          onDragStart: () => { isDraggingClock = true; },
          onDragEnd: (state) => { clockPosition = state.position; isDraggingClock = false; refreshPetShape(); },
        },
        focus: {
          element: focusIndicator,
          size: { width: 126, height: 34 },
          priority: 1,
          managePresentation: false,
          applyOpacity: false,
          clampPosition: (position) => clampStageWidgetPosition(position, focusIndicator, 126, 34),
          onDragStart: () => { isDraggingFocus = true; },
          onDragEnd: (state) => { focusIndicatorPosition = state.position; isDraggingFocus = false; refreshPetShape(); },
        },
        music: {
          element: musicStatusBar,
          size: { width: MUSIC_STATUS_WIDTH, height: MUSIC_STATUS_HEIGHT },
          priority: 0,
          managePresentation: false,
          applyOpacity: false,
          clampPosition: (position) => clampMusicStatusPosition(position),
          onDragStart: () => { isDraggingMusic = true; },
          onDragEnd: (state) => { musicStatusPosition = state.position; isDraggingMusic = false; refreshPetShape(); },
        },
      },
      dragApi: window.DeskpetWidgetDrag,
      coordinationApi: window.DeskpetWidgetCoordination,
      runtimeStyle,
      onPersist: (payload, dirtyIds) => {
        const patch = {};
        if (dirtyIds.includes("clock")) patch.clockPosition = payload.widgets.clock.position;
        if (dirtyIds.includes("focus")) patch.focusIndicatorPosition = payload.widgets.focus.position;
        if (dirtyIds.includes("music")) patch.musicStatusPosition = payload.widgets.music.position;
        if (Object.keys(patch).length && typeof bridge.updateSettings === "function") {
          bridge.updateSettings(patch).catch(() => {});
        }
      },
    });
    return widgetRuntime;
  }
  function loadWidgetRuntime(settingsValue) {
    const runtime = ensureWidgetRuntime();
    if (!runtime) return;
    runtime.load({ widgets: {
      clock: { position: clockPosition || undefined },
      focus: { position: focusIndicatorPosition || undefined },
      music: { position: musicStatusContent?.hidden ? undefined : musicStatusPosition || undefined },
    } });
  }
  function normalizeMusicLyricStyle(style = {}) {
    const color = typeof style.color === "string" && /^#[0-9a-f]{6}$/i.test(style.color.trim())
      ? style.color.trim()
      : "#243044";
    const rawSize = Number(style.fontSize);
    const fontSize = Number.isFinite(rawSize) && rawSize >= 10 && rawSize <= 22
      ? Math.round(rawSize)
      : 12;
    const rawControlSize = Number(style.controlSize);
    const controlSize = Number.isFinite(rawControlSize) && rawControlSize >= 24 && rawControlSize <= 44
      ? Math.round(rawControlSize)
      : 31;
    return { color, fontSize, controlSize };
  }
  function normalizeWidgetDisplayMode(mode) {
    return mode === "music" || mode === "hidden" ? mode : "floating";
  }
  function normalizeMusicStatusOpacity(value) {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 20 || number > 100) {
      return 100;
    }
    return Math.round(number);
  }
  function applyMusicLyricStyle(style) {
    musicLyricStyle = normalizeMusicLyricStyle(style);
    setMusicStatus(musicStatusState, { playing: musicStatusPlaying });
  }
  function visibleScaleForStage() {
    const stageWidth = stage ? (stage.clientWidth || BASE_PET_VISUAL_SIZE) : BASE_PET_VISUAL_SIZE;
    const stageHeight = stage ? (stage.clientHeight || BASE_PET_VISUAL_SIZE) : BASE_PET_VISUAL_SIZE;
    const fit = Math.min(1, BASE_PET_VISUAL_SIZE / stageWidth, BASE_PET_VISUAL_SIZE / stageHeight);
    return settings.visibleScaleForAction(sizePercent, animation.action) * fit;
  }
  function applyClockPosition() {
    if (!clockEl || !clockPosition) return;
    applyRuntimeStyle(clockEl, "clock-position", {
      left: `${visualToCssLeft(clockPosition.x)}px`,
      top: `${clockPosition.y}px`,
      right: "auto",
    });
  }
  function applyFocusIndicatorPosition() {
    if (!focusIndicator || !focusIndicatorPosition) return;
    applyRuntimeStyle(focusIndicator, "focus-position", {
      left: `${focusIndicatorPosition.x}px`,
      top: `${focusIndicatorPosition.y}px`,
      right: "auto",
      bottom: "auto",
    });
  }
  function clearFocusIndicatorPosition() {
    if (!focusIndicator) return;
    clearRuntimeStyle(focusIndicator);
  }
  function applyMusicStatusPosition() {
    if (!musicStatusBar || musicStatusContent?.hidden || !musicStatusPosition || isDraggingMusic) return;
    const { x, y } = clampMusicStatusPosition(musicStatusPosition);
    applyRuntimeStyle(musicStatusBar, "widget-music", {
      left: `${x}px`,
      top: `${y}px`,
      right: "auto",
      bottom: "auto",
    });
  }
  function applyMusicStatusPresentation() {
    if (!musicStatusBar) return;
    applyRuntimeStyle(musicStatusBar, "music-status-presentation", {
      opacity: String(Math.max(0.2, Math.min(1, musicStatusOpacityPercent / 100))),
    });
    musicStatusBar.classList.toggle("is-click-through", musicStatusClickThroughEnabled);
    musicStatusBar.dataset.clickThrough = musicStatusClickThroughEnabled ? "true" : "false";
    musicStatusBar.setAttribute(
      "aria-label",
      musicStatusClickThroughEnabled ? "网易云音乐状态条，当前已穿透" : "网易云音乐状态条",
    );
  }
  function setMusicStatusCollapsed(collapsed) {
    if (!musicStatusBar || !musicStatusContent || !musicStatusToggle) return;
    musicStatusBar.classList.toggle("is-collapsed", collapsed);
    musicStatusContent.hidden = collapsed;
    musicStatusToggle.setAttribute("aria-expanded", String(!collapsed));
    if (!collapsed) {
      clearRuntimeStyle(musicStatusBar, "music-mini-dock");
      lastMusicDockKey = "";
    }
    syncMusicStatusMini();
    applyMusicStatusPosition();
    requestAnimationFrame(refreshPetShape);
  }
  function rememberMusicStatusCollapsed(collapsed) {
    setMusicStatusCollapsed(collapsed);
    try { window.localStorage.setItem("deskpet.musicStatusCollapsed", String(collapsed)); } catch {}
  }
  function syncMusicStatusMini(playbackCapabilities = window.DeskpetMusicPlaybackService?.getPlaybackCapabilities?.()) {
    if (!updateMusicStatusMini) return;
    const view = window.DeskpetMusicStatusView.getMusicMiniState({
      ...musicStatusState, playing: musicStatusPlaying, playbackCapabilities,
    });
    const miniVisible = updateMusicStatusMini(view, musicStatusContent.hidden);
    musicStatusBar.classList.toggle("has-mini-track", miniVisible);
    const label = musicStatusContent.hidden
      ? (miniVisible ? "展开歌词栏" : "选择歌曲") : "收起歌词栏";
    musicStatusToggle.setAttribute("aria-label", label);
    musicStatusToggle.title = label;
  }
  function applyPetMouseEventsPolicy() {
    if (!bridge || typeof bridge.setPetMouseEventsIgnored !== "function") return;
    if (stage) {
      stage.dataset.petClickThrough = petClickThroughEnabled ? "true" : "false";
      stage.setAttribute(
        "aria-label",
        petClickThroughEnabled ? "桌宠，当前已穿透" : "桌宠",
      );
    }
    const ignored = pointerPolicy && typeof pointerPolicy.shouldIgnorePetMouseEvents === "function"
      ? pointerPolicy.shouldIgnorePetMouseEvents({ petClickThroughEnabled, musicStatusClickThroughEnabled })
      : petClickThroughEnabled;
    if (ignored === lastMouseEventsIgnored) return;
    lastMouseEventsIgnored = ignored;
    bridge.setPetMouseEventsIgnored(ignored).catch(() => {
      lastMouseEventsIgnored = null;
    });
  }
  function clearMusicStatusPosition() {
    if (!musicStatusBar) return;
    clearRuntimeStyle(musicStatusBar, "widget-music");
  }
  function dockCollapsedMusicStatus(imageData) {
    if (!musicStatusContent?.hidden || !musicStatusBar) return;
    const petRect = { left: pet.offsetLeft, top: pet.offsetTop, width: pet.offsetWidth, height: pet.offsetHeight };
    if (!petRect.width || !petRect.height) return;
    const shape = actionShapeCache.get(actionShapeKey(displayedPose?.layoutAction, displayedPose?.petSkinId)) || (imageData?.data && {
      bbox: geometryForFrame(imageData).bbox,
      imageSize: imageData,
    });
    const [silhouette] = window.DeskpetPetShapeRects.mapBoundingBoxToPetRect({
      ...shape, petRect, mirrored: pet.classList.contains("is-facing-left"),
    });
    const petBounds = silhouette || { x: petRect.left, y: petRect.top, width: petRect.width, height: petRect.height };
    const widgetSize = { width: musicStatusBar.offsetWidth, height: musicStatusBar.offsetHeight };
    const viewport = { x: 0, y: 0, width: stage.clientWidth, height: stage.clientHeight };
    const { availLeft, availTop, availWidth, availHeight } = window.screen;
    if (Number.isFinite(availLeft) && Number.isFinite(availTop)) {
      const left = Math.max(0, availLeft - window.screenX);
      const top = Math.max(0, availTop - window.screenY);
      const right = Math.min(viewport.width, availLeft + availWidth - window.screenX);
      const bottom = Math.min(viewport.height, availTop + availHeight - window.screenY);
      if (right - left >= widgetSize.width && bottom - top >= widgetSize.height) {
        Object.assign(viewport, { x: left, y: top, width: right - left, height: bottom - top });
      }
    }
    const { x, y } = window.DeskpetWidgetAnchor.computeMusicDockPosition({ petBounds, widgetSize, viewport });
    const key = `${x}:${y}`;
    if (key === lastMusicDockKey) return;
    if (applyRuntimeStyle(musicStatusBar, "music-mini-dock", { left: `${x}px`, top: `${y}px`, right: "auto", bottom: "auto" })) {
      lastMusicDockKey = key;
    }
  }
  function coordinatePinnedWidgetPositions() {
    const coordinator = window.DeskpetWidgetCoordination;
    if (!coordinator || typeof coordinator.resolveWidgetPositions !== "function" || !stage) return;
    const musicRect = (musicStatusPosition || musicStatusContent?.hidden) && musicStatusBar?.getBoundingClientRect();
    const resolved = coordinator.resolveWidgetPositions({
      stage: { width: stage.clientWidth || 512, height: stage.clientHeight || 512 },
      music: {
        visible: Boolean(musicRect),
        position: musicRect ? { x: musicRect.left, y: musicRect.top } : { x: 12, y: 12 },
        size: { width: musicRect?.width || MUSIC_STATUS_WIDTH, height: musicRect?.height || MUSIC_STATUS_HEIGHT },
      },
      focus: {
        visible: Boolean(focusIndicatorPosition && focusIndicator && !focusIndicator.hidden),
        position: focusIndicatorPosition || { x: 12, y: 12 },
        size: { width: 126, height: 34 },
      },
      clock: {
        visible: Boolean(clockPosition && clockEl && !clockEl.hidden),
        position: clockPosition || { x: 12, y: 12 },
        size: { width: 76, height: 50 },
      },
    });
    if (resolved.focus && focusIndicator && !isDraggingFocus) {
      applyRuntimeStyle(focusIndicator, "focus-position", {
        left: `${resolved.focus.x}px`,
        top: `${resolved.focus.y}px`,
        right: "auto",
        bottom: "auto",
      });
    }
    if (resolved.clock && clockEl && !isDraggingClock) {
      applyRuntimeStyle(clockEl, "clock-position", {
        left: `${visualToCssLeft(resolved.clock.x)}px`,
        top: `${resolved.clock.y}px`,
        right: "auto",
      });
    }
  }
  const animation = new window.AnimationController({
    actions,
    assetRoot: "../../frames",
  });
  const drag = new window.DragController({ threshold: 6 });
  const petState = new window.PetStateController({
    sleepAfterMs: 5 * 60 * 1000,
    walkChance: 0.12,
    walkCooldownMs: 75 * 1000,
    expressionChance: 0.24,
    energyDrainPerTick: 2,
    interactionEnergyCost: 4,
    wakeEnergy: 35,
  });
  const focusPetBridge = new window.DeskpetFocusPetBridge.FocusPetBridge({
    onBehavior: ({ action, reason, token }) => {
      if (reason === "drag-started") holdVisualLock.unlock();
      if (reason === "drag-released") {
        play("land");
        return;
      }
      if (!focusPetReactionsEnabled && !["interaction", "drag-started", "action-completed"].includes(reason)) return;
      play(action, { token });
    },
    onBubble: ({ text }) => {
      if (focusPetReactionsEnabled) showCustomBubble(text);
    },
    onQuietMode: (quiet) => {
      focusActive = quiet;
    },
    resolveAmbientAction: () => resolveAmbientAction(),
  });
  let lastPixelPetTap = -Infinity;
  const petInteractionRuntime = new window.DeskpetPetInteractionRuntime.PetInteractionRuntime({
    drag,
    petState,
    focusPetBridge,
    currentFocusSnapshot,
    resolveAction: (result) => pointerPolicy.visualActionForPointerResult(result),
    resolveTapKind: () => {
      if (!petSkinId.startsWith("lpc-") || petState.sleeping) return "tap";
      const now = performance.now();
      if (now - lastPixelPetTap < 360) {
        lastPixelPetTap = -Infinity;
        return "pet";
      }
      lastPixelPetTap = now;
      return "tap";
    },
    onTap: (feedback) => {
      savePetState();
      if (feedback.action !== "tap" && !focusActive && !petClickThroughEnabled) showMoodBubble(feedback.gesture || feedback.action);
    },
  });

  // Pet sprite hit-region: the pet window is a fixed 512闂?12 transparent
  // rectangle, but only the opaque pixels of the current sprite should
  // block clicks (so apps underneath stay clickable on the empty
  // margins). We push the sprite's opaque bounding box to the main
  // process on every frame and let it call BrowserWindow.setShape().
  let lastShapeKey = null;
  let displayedPose = null;
  let heldPose = null;
  const actionShapeCache = new Map();
  const actionShapePending = new Map();
  const frameGeometry = new WeakMap();

  function geometryForFrame(imageData) {
    let geometry = frameGeometry.get(imageData);
    if (!geometry) {
      const hitTest = window.DeskpetPetHitTest;
      geometry = { bbox: hitTest.computeOpaqueBoundingBox(imageData) };
      frameGeometry.set(imageData, geometry);
    }
    return geometry;
  }
  function loadImageData(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0);
          const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
          resolve({ data: data.data, width: data.width, height: data.height });
        } catch (_error) {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }
  const hitTester = window.DeskpetPetHitTest.createHitTester({
    loader: loadImageData,
  });

  function framePathForAction(action, frame, skin = petSkinId) {
    if (isCustomPetSkin(skin)) return customPetImage;
    return frameAssetPath(animation.assetRoot, actions[action], action, frame, skin);
  }

  function actionShapeKey(action, skin = petSkinId) {
    return `${skin}:${action}`;
  }

  async function applyPetSkin(value) {
    const id = normalizePetSkinId(value);
    if (requestedPetSkin === id) return;
    requestedPetSkin = id;
    try {
      const custom = isCustomPetSkin(id);
      const image = custom ? await bridge.getPetImage(id) : framePathForAction("idle", 1, id);
      if (!image || !await framePreloader.preload(image)) throw new Error("invalid-image");
      if (requestedPetSkin !== id) return;
      customPetImage = custom ? image : "";
      petSkinId = id;
      renderFrame();
    } catch {
      if (requestedPetSkin === id) {
        requestedPetSkin = petSkinId;
        showCustomBubble("暂时无法加载这个宠物。");
      }
    }
  }

  function primeActionShape(action, skin) {
    const key = actionShapeKey(action, skin);
    if (!action || actionShapeCache.has(key) || actionShapePending.has(key)) return;
    const config = actions[action];
    if (!config || !Number.isFinite(config.frames) || config.frames <= 0) return;
    const frames = config.sequence || Array.from({ length: config.frames }, (_, index) => index + 1);
    const paths = [...new Set(frames.map(frame => framePathForAction(action, frame, skin)))];
    const pending = Promise.all(paths.map((src) => {
      framePreloader.preload(src);
      return hitTester.load(src);
    }))
      .then((frames) => {
        const validFrames = frames.filter((frame) => frame && frame.data && frame.width > 0);
        const boxes = validFrames.map(frame => geometryForFrame(frame).bbox);
        const bbox = window.DeskpetPetShapeRects.unionBoundingBoxes(boxes);
        if (bbox && validFrames[0]) {
          actionShapeCache.set(key, {
            bbox,
            imageSize: {
              width: validFrames[0].width,
              height: validFrames[0].height || validFrames[0].width,
            },
          });
          if (animation.action === action && petSkinId === skin) {
            requestAnimationFrame(refreshPetShape);
          }
        }
      })
      .finally(() => {
        actionShapePending.delete(key);
      });
    actionShapePending.set(key, pending);
  }

  function addVisibleUiShapeRect(rects, element) {
    if (!element || element.hidden) return;
    const style = window.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return;
    const elementRect = element.getBoundingClientRect();
    if (elementRect.width > 0 && elementRect.height > 0) {
      rects.push({
        x: elementRect.left,
        y: elementRect.top,
        width: elementRect.width,
        height: elementRect.height,
      });
    }
  }

  function visibleUiShapeRects() {
    const rects = [];
    addVisibleUiShapeRect(rects, settingsPanel);
    addVisibleUiShapeRect(rects, moodBubble);
    addVisibleUiShapeRect(rects, chatReplyBubble);
    addVisibleUiShapeRect(rects, clockEl);
    addVisibleUiShapeRect(rects, focusIndicator);
    if (!musicStatusClickThroughEnabled) addVisibleUiShapeRect(rects, musicStatusBar);
    addVisibleUiShapeRect(rects, document.querySelector("#music-panel"));
    return rects;
  }

  function updatePetShape(imageData) {
    if (!bridge || typeof bridge.setPetShape !== "function") return;
    const rects = visibleUiShapeRects();
    if (imageData && pet) {
      const petRect = { left: pet.offsetLeft, top: pet.offsetTop, width: pet.offsetWidth, height: pet.offsetHeight };
      const isMirrored = pet.classList.contains("is-facing-left");
      const actionShape = actionShapeCache.get(actionShapeKey(displayedPose?.layoutAction, displayedPose?.petSkinId));
      const shapeStart = rects.length;
      if (actionShape) {
        rects.push(...window.DeskpetPetShapeRects.mapBoundingBoxToPetRect({
          bbox: actionShape.bbox,
          imageSize: actionShape.imageSize,
          petRect,
          mirrored: isMirrored,
        }));
      } else {
        rects.push(...window.DeskpetPetShapeRects.computePetShapeRects({
          imageData,
          petRect,
          mirrored: isMirrored,
        }));
      }
      if (displayedPose && ["idle", "drag", "land", "music", "music-out", "sleep", "wake"].includes(displayedPose.action)) {
        for (let i = shapeStart; i < rects.length; i += 1) {
          rects[i] = { x: rects[i].x - 8, y: rects[i].y - 8, width: rects[i].width + 16, height: rects[i].height + 16 };
        }
      }
    }
    if (!rects.length) {
      // Transient miss (image data not ready) — keep last valid shape instead
      // of resetting to the full rectangular shape, which on Windows can
      // cause a brief OS-level re-composite flicker. Only fully reset if
      // there has never been a valid shape yet.
      if (!lastShapeKey) {
        bridge.setPetShape(null).catch(() => {});
      }
      return;
    }
    const key = rects
      .map((rect) => `${Math.round(rect.x)},${Math.round(rect.y)},${Math.round(rect.width)},${Math.round(rect.height)}`)
      .join("|");
    if (key === lastShapeKey) return;
    lastShapeKey = key;
    bridge.setPetShape(rects).catch(() => {});
  }

  function refreshPetShape() {
    const pose = displayedPose;
    hitTester.load(pose?.src).then((imageData) => {
      if (displayedPose !== pose) return;
      syncWidgetPositions(imageData);
      updatePetShape(imageData);
    }).catch(() => {
      if (displayedPose !== pose) return;
      updatePetShape(null);
    });
  }
  let frameTimer = 0;
  let frameGeneration = 0;
  let frameRequest = 0;
  let actionToken = null;
  let previewListening = false;
  let musicPreviewTimer = null;
  let lastAudioMotionPlaying = false;
  let walkFacingLeft = false;
  let activePointerId = null;
  let hoverTimers = [];
  let blinkTimer = 0;
  let idleTimer = 0;
  let moodBubbleTimer = 0;
  let chatBubbleTimer = 0;
  let chatBubbleQueue = [];
  let chatBubbleActive = false;

  function setOutput(output, value) {
    if (output) {
      output.value = `${Math.round(value)}%`;
      output.textContent = `${Math.round(value)}%`;
    }
  }

  function updateClockWidget() {
    if (!clockEl) return;
    clockEl.dataset.displayMode = clockDisplayMode;
    applyRuntimeStyle(clockEl, "clock-presentation", {
      opacity: String(Math.max(0.2, Math.min(1, clockOpacityPercent / 100))),
    });
    if (!clockEnabled || clockDisplayMode !== "floating") {
      clockEl.hidden = true;
      clockEl.classList.remove("is-visible");
      refreshPetShape();
      setMusicStatus(musicStatusState, { playing: musicStatusPlaying });
      return;
    }
    const now = new Date();
    clockEl.innerHTML = `<span class="clock-widget__date">${clock.formatDate(now)}</span><span class="clock-widget__time">${clock.formatTime(now)}</span>`;
    clockEl.hidden = false;
    clockEl.classList.add("is-visible");
    requestAnimationFrame(refreshPetShape);
  }

  function clockSummaryText() {
    if (!clockEnabled || clockDisplayMode !== "music") return "";
    return clock.format(new Date());
  }

  function hideEmbeddedClockWidget() {
    if (!clockEl || !clockEnabled || clockDisplayMode !== "music") return;
    clockEl.dataset.displayMode = "music";
    clockEl.hidden = true;
    clockEl.classList.remove("is-visible");
    clearRuntimeStyle(clockEl, "clock-anchor");
  }

  function focusSummaryText() {
    const snapshot = currentFocusSnapshot();
    if (!focusIndicatorEnabled || focusDisplayMode !== "music" || snapshot.phase === "idle") return "";
    const total = Math.max(0, Math.ceil(snapshot.remainingMs / 1000));
    const mm = String(Math.floor(total / 60)).padStart(2, "0");
    const ss = String(total % 60).padStart(2, "0");
    const phaseLabel = snapshot.phase.includes("break") ? "休息" : snapshot.phase.includes("waiting") ? "等待" : "专注";
    const paused = snapshot.status === "paused" ? "已暂停 · " : "";
    const task = snapshot.taskName || pendingTaskName;
    return `${phaseLabel} ${paused}${mm}:${ss}${task ? ` · ${task}` : ""}`;
  }

  function startClockInterval() {
    if (clockIntervalId) return;
    updateClockWidget();
    clockIntervalId = setInterval(updateClockWidget, 30 * 1000);
  }

  function setMusicStatus(status, { playing = musicStatusPlaying } = {}) {
    if (!musicStatusBar || !musicStatusContent || !window.DeskpetMusicStatusView) return;
    hideEmbeddedClockWidget();
    musicStatusPlaying = playing;
    if (status && typeof status === "object") {
      musicStatusState = { ...musicStatusState, ...status };
    } else {
      musicStatusState = {
        ...musicStatusState,
        status: status || "",
        lyric: "",
        translation: "",
        nextLyric: "",
        nextTranslation: "",
      };
    }
    const playMode = window.DeskpetMusicPlaybackService?.getPlaybackState?.().mode || "sequence";
    const playbackCapabilities = window.DeskpetMusicPlaybackService?.getPlaybackCapabilities?.() || {};
    syncMusicStatusMini(playbackCapabilities);
    const likePending = pendingLikeSongIds.has(musicStatusState.songId);
    const clockSummary = clockSummaryText();
    const focusSummary = focusSummaryText();
    const musicStatusRenderKey = JSON.stringify({
      ...musicStatusState,
      currentTime: 0,
      duration: 0,
      playing: musicStatusPlaying,
      lyricStyle: musicLyricStyle,
      playMode,
      playbackCapabilities,
      likePending,
      clockSummary,
      focusSummary,
    });
    if (musicStatusRenderKey !== lastMusicStatusRenderKey) {
      const keepSeekFocus = musicStatusBody.contains(document.activeElement)
        && document.activeElement.matches(".music-status-bar__progress");
      musicStatusBody.innerHTML = window.DeskpetMusicStatusView.renderMusicStatusBar({
        ...musicStatusState,
        playing: musicStatusPlaying,
        lyricStyle: musicLyricStyle,
        playMode,
        playbackCapabilities,
        likePending,
        clockSummary,
        focusSummary,
      });
      if (keepSeekFocus) musicStatusBody.querySelector('[role="slider"][tabindex="0"]')?.focus({ preventScroll: true });
      lastMusicStatusRenderKey = musicStatusRenderKey;
      musicStatusBar.querySelectorAll("img[data-cover-url]").forEach((image) => {
        image.addEventListener("error", () => {
          image.hidden = true;
          const placeholder = image.nextElementSibling;
          if (placeholder) placeholder.hidden = false;
        }, { once: true });
      });
    }
    const lyricStyle = normalizeMusicLyricStyle(musicLyricStyle);
    applyRuntimeStyle(musicStatusBar, "music-status-lyric", {
      "--music-lyric-color": lyricStyle.color,
      "--music-lyric-size": `${lyricStyle.fontSize}px`,
      "--music-control-size": `${lyricStyle.controlSize}px`,
      "--music-progress": String(musicStatusState.duration > 0
        ? Math.min(100, Math.max(0, (Number(musicStatusState.currentTime || 0) / Number(musicStatusState.duration)) * 100))
        : 0),
    });
    if (musicProgressSeeking) {
      updateMusicProgressPreview(musicProgressSeeking.seconds, musicProgressSeeking.duration);
    } else {
      updateMusicProgressDisplay(musicStatusState.currentTime, musicStatusState.duration);
    }
    applyMusicStatusPosition();
    applyMusicStatusPresentation();
    requestAnimationFrame(refreshPetShape);
  }

  function updateMusicProgressDisplay(currentTime, duration) {
    const progress = musicStatusBar?.querySelector(".music-status-bar__progress");
    if (!progress) return;
    const safeDuration = Math.max(0, Number(duration) || 0);
    const safeCurrentTime = Math.max(0, Math.min(safeDuration, Number(currentTime) || 0));
    const percent = safeDuration ? (safeCurrentTime / safeDuration) * 100 : 0;
    progress.dataset.progress = String(percent);
    progress.dataset.duration = String(safeDuration);
    progress.tabIndex = safeDuration ? 0 : -1;
    progress.classList.toggle("is-disabled", !safeDuration);
    progress.setAttribute("aria-disabled", String(!safeDuration));
    progress.setAttribute("aria-valuemax", String(Math.round(safeDuration)));
    progress.setAttribute("aria-valuenow", String(Math.round(safeCurrentTime)));
    const time = `${formatMusicTime(safeCurrentTime)} / ${formatMusicTime(safeDuration)}`;
    progress.setAttribute("aria-valuetext", time);
    const label = progress.querySelector(".music-status-bar__progress-time");
    if (label) label.textContent = time;
  }

  function formatMusicTime(seconds) {
    return window.DeskpetMusicStatusView?.formatTime
      ? window.DeskpetMusicStatusView.formatTime(seconds)
      : "0:00";
  }

  function progressPositionFromEvent(event) {
    const progress = musicStatusBar?.querySelector(".music-status-bar__progress");
    if (!progress || typeof progress.getBoundingClientRect !== "function") return null;
    const duration = Number(progress.dataset.duration);
    const rect = progress.getBoundingClientRect();
    if (!Number.isFinite(duration) || duration <= 0 || !rect.width) return null;
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    return { progress, duration, seconds: ratio * duration };
  }

  function updateMusicProgressPreview(seconds, duration) {
    const progress = musicStatusBar?.querySelector(".music-status-bar__progress");
    if (!progress) return;
    const safeDuration = Math.max(0, Number(duration) || 0);
    const safeSeconds = Math.max(0, Math.min(safeDuration, Number(seconds) || 0));
    progress.classList.add("is-seeking");
    progress.setAttribute("aria-valuenow", String(Math.round(safeSeconds)));
    const label = progress.querySelector(".music-status-bar__progress-time");
    if (label) label.textContent = `${formatMusicTime(safeSeconds)} / ${formatMusicTime(safeDuration)}`;
    applyRuntimeStyle(musicStatusBar, "music-progress-preview", {
      "--music-progress-preview": safeDuration ? String((safeSeconds / safeDuration) * 100) : "0",
    });
  }

  function finishMusicProgressSeek(event, { commit = true } = {}) {
    if (!musicProgressSeeking || event.pointerId !== musicProgressSeeking.pointerId) return;
    const position = progressPositionFromEvent(event) || musicProgressSeeking;
    if (commit && window.DeskpetAudioPlayer?.seekTo) {
      window.DeskpetAudioPlayer.seekTo(position.seconds);
    }
    if (musicStatusBar?.hasPointerCapture?.(event.pointerId)) {
      musicStatusBar.releasePointerCapture(event.pointerId);
    }
    musicProgressSeeking = null;
    clearRuntimeStyle(musicStatusBar, "music-progress-preview");
    musicStatusBar?.querySelector(".music-status-bar__progress")?.classList.remove("is-seeking");
  }

  function setMusicPlaybackStatus(text) {
    setMusicStatus(text || "", { playing: musicStatusPlaying });
  }

  function audioStateStatus(state) {
    const meta = state && state.meta ? state.meta : {};
    const lyric = state && state.currentLyric;
    const status = {
      title: meta.title || "网易云音乐",
      artist: meta.artist || "",
      songId: String(meta.songId || ""),
      hasSource: Boolean(state?.source),
      status: state && state.playing ? "正在播放" : "已暂停",
      lyric: lyric && lyric.text ? lyric.text : "",
      translation: lyric && lyric.translation ? lyric.translation : "",
      nextLyric: state && state.nextLyric && state.nextLyric.text ? state.nextLyric.text : "",
      nextTranslation: state && state.nextLyric && state.nextLyric.translation ? state.nextLyric.translation : "",
      coverUrl: meta.coverUrl || meta.coverImgUrl || meta.picUrl || "",
      currentTime: state && Number.isFinite(state.currentTime) ? state.currentTime : 0,
      duration: state && Number.isFinite(state.duration) ? state.duration : 0,
    };
    if (Object.prototype.hasOwnProperty.call(meta, "liked")) {
      status.liked = meta.liked === true;
    }
    return status;
  }

  async function refreshCurrentLikedState(songId) {
    const id = songId ? String(songId) : "";
    if (!id || !bridge || typeof bridge.checkLikedSongs !== "function") {
      if (!id && musicStatusState.liked) setMusicStatus({ liked: false }, { playing: musicStatusPlaying });
      return;
    }
    const revision = ++likedLookupRevision;
    const result = await bridge.checkLikedSongs([id]).catch(() => null);
    if (revision === likedLookupRevision && result?.success && result.liked && musicStatusState.songId === id && !pendingLikeSongIds.has(id)) {
      setMusicStatus({ liked: result.liked[id] === true }, { playing: musicStatusPlaying });
      publishCurrentMusicLiveState();
    }
  }

  function ensureAudioStatusSubscription() {
    if (musicStatusRuntime) return;
    const audioPlayer = window.DeskpetAudioPlayer;
    if (!audioPlayer || typeof audioPlayer.onStateChange !== "function" || !window.DeskpetMusicStatusRuntime?.MusicStatusRuntime) return;
    musicStatusRuntime = new window.DeskpetMusicStatusRuntime.MusicStatusRuntime({
      audioPlayer,
      onRender: (state) => {
        handleAudioStatusState(state);
      },
    });
    musicStatusRuntime.start();
  }

  function reportMusicLiveState(state) {
    if (!bridge || typeof bridge.reportMusicLiveState !== "function") return;
    const playbackState = window.DeskpetMusicPlaybackService?.getPlaybackState?.() || {};
    bridge.reportMusicLiveState({
      ...state,
      meta: {
        ...(state && state.meta ? state.meta : {}),
        liked: state?.source ? musicStatusState.liked : false,
        playMode: playbackState.mode || "sequence",
      },
    }).catch(() => {});
  }

  function publishCurrentMusicLiveState() {
    const state = window.DeskpetAudioPlayer?.getState?.();
    if (state && state.source) reportMusicLiveState(state);
  }

  function showMusicStandby(bookmark) {
    const track = bookmark?.track;
    setMusicStatus({
      title: track?.title || "网易云音乐",
      artist: track?.artist || "",
      songId: "",
      hasSource: false,
      status: track ? "上次播放" : "未选择歌曲",
      lyric: track ? `从 ${formatMusicTime(bookmark.seconds)} 继续播放` : "",
      translation: "",
      nextLyric: "",
      nextTranslation: "",
      coverUrl: track?.coverUrl || "",
      currentTime: 0,
      duration: 0,
      liked: false,
      canResume: Boolean(track),
      chooseTrack: !track,
    }, { playing: false });
  }

  async function handleAudioStatusState(state) {
      if (!state) return;
      syncAmbientMotion(Boolean(state.playing));
      if (!state.source) {
        showMusicStandby(window.DeskpetMusicPlaybackService?.getPlaybackState?.().resume);
        reportMusicLiveState(state);
        return;
      }
      if (state.ended && window.DeskpetMusicPlaybackService) {
        const queueResult = await window.DeskpetMusicPlaybackService.playNext({
          reason: "ended",
          bridge,
          audioPlayer: window.DeskpetAudioPlayer,
          setStatus: setMusicPlaybackStatus,
          logger: console,
        }).catch(() => null);
        if (queueResult && queueResult.success) {
          setMusicStatus("下一首", { playing: true });
          return;
        }
      }
      const nextStatus = audioStateStatus(state);
      const previousSongId = musicStatusState.songId;
      if (nextStatus.songId === previousSongId) delete nextStatus.liked;
      else if (!Object.prototype.hasOwnProperty.call(nextStatus, "liked")) nextStatus.liked = false;
      setMusicStatus({ ...nextStatus, canResume: false, chooseTrack: false }, { playing: !!state.playing });
      reportMusicLiveState(state);
      if (nextStatus.songId && nextStatus.songId !== previousSongId) {
        refreshCurrentLikedState(nextStatus.songId);
      }
  }

  async function runMusicStatusAction(action, control = {}) {
    if (!bridge) return;
    if (action === "playQueueItem") {
      const service = window.DeskpetMusicPlaybackService;
      if (!service) return { success: false, error: "no-queue" };
      const state = await service.syncPlaybackState(bridge);
      const item = state.queue.find((song) => song.id === control.songId);
      if (!item) return { success: false, error: "song-not-in-queue" };
      return service.playSongWithFallback(item.id, {
        bridge, queue: state.queue, mode: state.mode,
        audioPlayer: window.DeskpetAudioPlayer,
        meta: item, setStatus: setMusicPlaybackStatus, logger: console,
      });
    }
    if (action === "immersive") {
      const result = await bridge.openImmersiveMusic?.().catch(() => null);
      setMusicStatus(result && result.success ? "已进入沉浸式播放器" : "全屏播放器打开失败", {
        playing: musicStatusPlaying,
      });
      return;
    }
    if (action === "toggleLike") {
      const songId = musicStatusState.songId ? String(musicStatusState.songId) : "";
      if (!songId || typeof bridge.likeSong !== "function") {
        setMusicStatus("当前没有可收藏的歌曲", { playing: musicStatusPlaying });
        return { success: false, error: "no-song" };
      }
      if (pendingLikeSongIds.has(songId)) return { success: false, error: "busy" };
      pendingLikeSongIds.add(songId);
      likedLookupRevision++;
      const nextLiked = !musicStatusState.liked;
      setMusicStatus(nextLiked ? "正在加入我喜欢..." : "正在取消喜欢...", { playing: musicStatusPlaying });
      const result = await bridge.likeSong(songId, nextLiked).catch(() => null)
        .finally(() => pendingLikeSongIds.delete(songId));
      if (musicStatusState.songId !== songId) return result || { success: false, error: "network" };
      if (result?.success) {
        setMusicStatus({ liked: nextLiked, status: nextLiked ? "已加入我喜欢" : "已取消喜欢" }, { playing: musicStatusPlaying });
        publishCurrentMusicLiveState();
        if (control.desktopInteraction && nextLiked && musicStatusPlaying && animation.action === "music"
          && !petClickThroughEnabled && !holdVisualLock.isLocked() && !petInteractionRuntime.dragging) {
          play("happy");
        }
      } else {
        setMusicStatus("操作失败，请先登录网易云", { playing: musicStatusPlaying });
      }
      return result || { success: false, error: "network" };
    }
    if (action === "addToPlaylist") {
      const songId = musicStatusState.songId ? String(musicStatusState.songId) : "";
      if (!songId) {
        setMusicStatus("当前没有可添加的歌曲", { playing: musicStatusPlaying });
        return;
      }
      const song = {
        id: songId,
        title: musicStatusState.title || "",
        artist: musicStatusState.artist || "",
      };
      if (window.DeskpetMusicPanel && typeof window.DeskpetMusicPanel.addSongToPlaylist === "function") {
        setMusicStatus("选择要加入的歌单", { playing: musicStatusPlaying });
        await window.DeskpetMusicPanel.addSongToPlaylist(song).catch(() => null);
      } else {
        await bridge.openMusicWindow?.().catch(() => null);
        setMusicStatus("请在音乐窗口中添加到歌单", { playing: musicStatusPlaying });
      }
      return;
    }
    if (action === "openLibrary") return bridge.openMusicWindow({ view: "search" });
    if (action === "account") {
      setMusicStatus("打开面板");
      if (window.DeskpetMusicPanel && typeof window.DeskpetMusicPanel.open === "function") {
        window.DeskpetMusicPanel.open("home");
        setMusicStatus("账号面板已打开");
        return;
      }
      const result = await bridge.openMusicWindow?.().catch(() => null);
      setMusicStatus(result && result.success ? "面板已打开" : "面板打开失败");
      return;
    }
    if (action === "cycleMode" && window.DeskpetMusicPlaybackService) {
      const result = typeof window.DeskpetMusicPlaybackService.cyclePlaybackMode === "function"
        ? window.DeskpetMusicPlaybackService.cyclePlaybackMode({ bridge })
        : { success: false };
      const label = window.DeskpetMusicStatusView?.modeLabel?.(result && result.mode) || "顺序";
      setMusicStatus(`播放模式：${label}`, { playing: musicStatusPlaying });
      publishCurrentMusicLiveState();
      return result;
    }
    const map = {
      playPause: "播放/暂停",
      previous: "上一首",
      next: "下一首",
    };
    if (!map[action]) return;
    if ((action === "previous" || action === "next") && window.DeskpetMusicPlaybackService) {
      const capabilities = window.DeskpetMusicPlaybackService.getPlaybackCapabilities?.();
      if (capabilities && !capabilities.hasQueue) {
        setMusicStatus("播放列表为空", { playing: musicStatusPlaying });
        return { success: false, error: "no-queue" };
      }
      const queueResult = action === "next"
        ? await window.DeskpetMusicPlaybackService.playNext({
          bridge,
          audioPlayer: window.DeskpetAudioPlayer,
          setStatus: setMusicPlaybackStatus,
          logger: console,
        }).catch(() => null)
        : await window.DeskpetMusicPlaybackService.playPrevious({
          bridge,
          audioPlayer: window.DeskpetAudioPlayer,
          setStatus: setMusicPlaybackStatus,
          logger: console,
        }).catch(() => null);
      if (queueResult && queueResult.success) {
        setMusicStatus(action === "next" ? "下一首" : "上一首", { playing: true });
        return queueResult;
      }
      return queueResult || { success: false, error: "no-audio-url" };
    }
    if (action === "playPause" && window.DeskpetAudioPlayer && typeof window.DeskpetAudioPlayer.togglePlayPause === "function") {
      if (musicResumeRequest) return musicResumeRequest;
      const state = typeof window.DeskpetAudioPlayer.getState === "function"
        ? window.DeskpetAudioPlayer.getState()
        : null;
      if (state && state.source) {
        const toggled = await window.DeskpetAudioPlayer.togglePlayPause().catch(() => null);
        if (toggled && toggled.success) {
          setMusicStatus(toggled.playing ? "正在播放" : "已暂停", { playing: toggled.playing });
          return toggled;
        }
        setMusicPlaybackStatus("无法继续播放，请重试");
        return { success: false, error: "audio-play-failed" };
      }
      const service = window.DeskpetMusicPlaybackService;
      if (service?.resumeLastPlayback) {
        musicResumeRequest = service.resumeLastPlayback({
          bridge,
          audioPlayer: window.DeskpetAudioPlayer,
          setStatus: setMusicPlaybackStatus,
        }).catch(() => ({ success: false, error: "audio-play-failed" }))
          .finally(() => { musicResumeRequest = null; });
        const result = await musicResumeRequest;
        if (result.success) return result;
        if (result.error !== "no-song") {
          if (!["playback-superseded", "cancelled"].includes(result.error)) {
            setMusicPlaybackStatus(window.DeskpetMusicFeedback?.errorText(result, "无法继续上次播放，请重试")
              || "无法继续上次播放，请重试");
          }
          return result;
        }
      }
    }
    setMusicStatus(
      action === "playPause" ? "当前没有正在播放的歌曲" : "播放队列中没有可用歌曲",
      { playing: musicStatusPlaying },
    );
    return { success: false, error: action === "playPause" ? "no-song" : "no-queue" };
  }

  function clampFocusMinutes(value, fallback, min, max) {
    const number = Number(value);
    if (!Number.isFinite(number)) {
      return fallback;
    }
    return Math.max(min, Math.min(max, Math.round(number)));
  }

  function focusTaskState() {
    return window.DeskpetFocusTaskStore.normalizeFocusTaskState({
      tasks: focusTasks,
      currentTaskId: currentFocusTaskId,
    });
  }

  function selectedFocusTask() {
    return window.DeskpetFocusTaskStore.currentFocusTask(focusTaskState());
  }

  function renderCompactFocusSummary() {
    const snapshot = currentFocusSnapshot();
    const choosingTask = snapshot.phase === "idle" || snapshot.phase === "waiting-for-focus";
    const sessionTask = !choosingTask && snapshot.taskId
      ? focusTasks.find((task) => task.id === snapshot.taskId)
      : null;
    const selected = sessionTask || selectedFocusTask();
    if (focusCurrentTaskEl) {
      focusCurrentTaskEl.textContent = selected?.title || (!choosingTask && snapshot.taskName) || "未选择任务";
    }
    if (focusCurrentTaskProgressEl) {
      focusCurrentTaskProgressEl.textContent = selected
        ? `${selected.completedPomodoros} / ${selected.estimatedPomodoros} 个番茄`
        : "打开专注中心添加或选择任务";
    }
  }

  function focusTaskMutationLocked() {
    const snapshot = currentFocusSnapshot();
    return snapshot.phase === "focus"
      && (snapshot.status === "running" || snapshot.status === "paused");
  }

  function commitFocusTaskState(nextState) {
    const normalized = window.DeskpetFocusTaskStore.normalizeFocusTaskState(nextState);
    focusTasks = normalized.tasks;
    currentFocusTaskId = normalized.currentTaskId;
    pendingTaskName = selectedFocusTask()?.title || "";
    renderCompactFocusSummary();
  }

  function applyFocusWorkspace(workspace) {
    if (!workspace || !Array.isArray(workspace.tasks)) return;
    commitFocusTaskState({
      tasks: workspace.tasks,
      currentTaskId: workspace.currentTaskId,
    });
  }

  function applyFocusTaskSettingsSnapshot(settingsSnapshot) {
    if (!settingsSnapshot || typeof settingsSnapshot !== "object") return;
    if (!(Object.hasOwn(settingsSnapshot, "focusTasks")
      || Object.hasOwn(settingsSnapshot, "currentFocusTaskId"))) return;
    commitFocusTaskState({
      tasks: settingsSnapshot.focusTasks,
      currentTaskId: settingsSnapshot.currentFocusTaskId,
    });
  }

  function saveFocusSettings() {
    pendingFocusCommits += 1;
    bridge.commitFocusSession({
      session: focusSessionSnapshot && focusSessionSnapshot.phase !== "idle"
        ? focusSessionSnapshot
        : null,
      records: focusRecords,
    }).then(result => {
      if (!result?.success) throw new Error("focus-save-failed");
    }).catch(() => showCustomBubble("专注进度未能保存，请检查本地存储。", 3600))
      .finally(() => { pendingFocusCommits -= 1; });
  }

  function currentFocusSnapshot() {
    if (focusSessionController) return focusSessionController.snapshot();
    return {
      phase: "idle",
      status: "idle",
      remainingMs: focusDurationMinutes * 60 * 1000,
      taskId: "",
      taskName: "",
      completedFocusRounds: 0,
      roundsBeforeLongBreak: focusRoundsBeforeLongBreak,
      suggestedBreakPhase: null,
    };
  }

  function publishFocusLiveState() {
    if (!bridge || typeof bridge.reportFocusLiveState !== "function") return;
    const snapshot = currentFocusSnapshot();
    const choosingTask = snapshot.phase === "idle" || snapshot.phase === "waiting-for-focus";
    const selected = choosingTask ? selectedFocusTask() : null;
    const stats = window.DeskpetFocusStatistics?.summarizeFocusRecords?.(
      focusRecords,
      new Date(),
      snapshot,
    ) || { todayDurationMs: 0 };
    const state = {
      phase: snapshot.phase,
      status: snapshot.status,
      taskId: choosingTask ? (selected?.id || "") : snapshot.taskId,
      taskTitle: choosingTask ? (selected?.title || "") : snapshot.taskName,
      remainingMs: snapshot.remainingMs,
      plannedDurationMs: snapshot.plannedDurationMs || focusDurationMinutes * 60 * 1000,
      completedFocusRounds: snapshot.completedFocusRounds,
      roundsBeforeLongBreak: snapshot.roundsBeforeLongBreak || focusRoundsBeforeLongBreak,
      todayFocusMinutes: Math.round((stats.todayDurationMs || 0) / 60000),
      todayFocusCount: stats.todayCount || 0,
      dailyGoalMinutes: focusDailyGoalMinutes,
      suggestedBreakPhase: snapshot.suggestedBreakPhase,
      nextDurationMs: snapshot.phase === "waiting-for-break"
        ? (snapshot.suggestedBreakPhase === "long-break" ? longBreakDurationMinutes : breakDurationMinutes) * 60000
        : snapshot.phase === "waiting-for-focus" ? focusDurationMinutes * 60000 : 0,
    };
    const key = JSON.stringify(state);
    if (key === lastFocusLiveStateKey) return;
    lastFocusLiveStateKey = key;
    bridge.reportFocusLiveState(state).catch(() => {});
  }

  function startSelectedFocus(durationMinutes) {
    const task = selectedFocusTask();
    if (!task) {
      showCustomBubble("请先选择一个任务，再开始专注。");
      return { success: false, code: "focus-task-required" };
    }
    return focusSessionController?.startFocus({
      taskId: task.id,
      taskName: task.title,
      ...(durationMinutes ? { durationMs: durationMinutes * 60000 } : {}),
    });
  }

  function runFocusHostControl(control) {
    if (!control || typeof control !== "object") return;
    const snapshot = currentFocusSnapshot();
    if (control.action === "primary") {
      if (snapshot.status === "paused") focusSessionController?.resume();
      else if (snapshot.phase === "focus" || snapshot.phase === "short-break" || snapshot.phase === "long-break") focusSessionController?.pause();
      else if (snapshot.phase === "waiting-for-break") startCurrentBreak();
      else startSelectedFocus(control.durationMinutes);
      return;
    }
    if (control.action === "start") startSelectedFocus(control.durationMinutes);
    else if (control.action === "togglePause") {
      if (snapshot.status === "paused") focusSessionController?.resume();
      else focusSessionController?.pause();
    } else if (control.action === "pause") focusSessionController?.pause();
    else if (control.action === "resume") focusSessionController?.resume();
    else if (control.action === "startBreak") startCurrentBreak();
    else if (control.action === "skipBreak") focusSessionController?.skipBreak();
    else if (control.action === "end") {
      if (snapshot.phase === "focus") {
        if (control.confirmed) focusSessionController?.interruptFocus();
        else interruptCurrentFocus();
      }
      else focusSessionController?.skipBreak();
    } else if (control.action === "reset") {
      if (!control.confirmed && snapshot.phase !== "idle" && !window.confirm("重置当前计时？当前进度将被清除。")) return;
      focusSessionController?.reset();
    }
    else if (control.action === "selectTask" && !focusTaskMutationLocked()) {
      bridge.mutateFocusWorkspace({ action: "select", taskId: control.taskId })
        .then((result) => {
          if (!result?.success) throw new Error(result?.error || "task-select-failed");
          applyFocusWorkspace(result.workspace);
        })
        .catch(() => showCustomBubble("任务切换失败，请重试", 3200));
    } else if (control.action === "createTask" && !focusTaskMutationLocked()) {
      bridge.mutateFocusWorkspace({
        action: "create",
        title: control.title,
        estimatedPomodoros: control.estimatedPomodoros,
      }).then((result) => {
        if (!result?.success) throw new Error(result?.error || "task-create-failed");
        applyFocusWorkspace(result.workspace);
      }).catch(() => showCustomBubble("任务添加失败，请重试", 3200));
    }
  }

  function handleFocusSessionEvent(event) {
    publishFocusLiveState();
    const automaticCommand = event.type === "phase-completed" && window.DeskpetFocusPreferences
      ? window.DeskpetFocusPreferences.nextAutomaticFocusCommand(event.snapshot, {
        autoStartBreaks: focusAutoStartBreaks,
        autoStartFocus: focusAutoStartFocus && Boolean(selectedFocusTask()),
      })
      : null;
    focusPetBridge.handleSessionEvent({
      ...event,
      automaticCommand: automaticCommand?.name || "",
    });
    const completed = event.type === "phase-completed" || event.type === "phase-completed-restored";
    if (automaticCommand) {
      Promise.resolve().then(() => {
        if (automaticCommand.name === "start") return startSelectedFocus();
        return focusRuntime?.command(automaticCommand.name, automaticCommand.payload);
      });
    }
    if (!completed || !focusNotificationsEnabled) {
      return;
    }
    const waitingForBreak = event.snapshot.phase === "waiting-for-break";
    const title = waitingForBreak ? "本轮专注已完成" : "休息结束";
    const body = waitingForBreak
      ? (automaticCommand ? "正在自动开始休息。" : "准备好后开始休息，下一阶段不会自动计时。")
      : (automaticCommand ? "正在自动开始下一轮专注。" : "准备好后开始下一轮专注。");
    try {
      Promise.resolve(window.deskpet.showFocusNotification?.({
        title,
        body,
        silent: !focusSoundEnabled,
      })).catch(() => null);
    } catch (_error) {
      // Desktop notifications are optional; the pet bubble remains available.
    }
  }

  function startCurrentBreak() {
    const snapshot = currentFocusSnapshot();
    return snapshot.phase === "waiting-for-break"
      ? focusSessionController?.startSuggestedBreak()
      : focusSessionController?.startBreak({ taskName: pendingTaskName });
  }

  function interruptCurrentFocus() {
    const snapshot = currentFocusSnapshot();
    if (snapshot.phase !== "focus") {
      return { success: false, code: "focus-not-active", message: "当前没有可提前结束的专注。" };
    }
    if (focusConfirmInterrupt && !window.confirm("提前结束会把本轮记录为中断，确定结束吗？")) {
      return { success: false, code: "cancelled", cancelled: true };
    }
    return focusSessionController?.interruptFocus();
  }

  function configureFocusSession(loadedSettings = {}) {
    let restoredCompletion = null;
    focusRuntime?.destroy?.();
    focusRuntime = new window.DeskpetFocusRuntime.FocusRuntime({
      createController: () => new window.DeskpetFocusSession.FocusSessionController({
        focusDurationMs: focusDurationMinutes * 60 * 1000,
        shortBreakDurationMs: breakDurationMinutes * 60 * 1000,
        longBreakDurationMs: longBreakDurationMinutes * 60 * 1000,
        roundsBeforeLongBreak: focusRoundsBeforeLongBreak,
        initialSession: loadedSettings.focusSession || null,
        initialRecords: focusRecords,
      }),
      onPersist: ({ snapshot, records }) => {
        focusSessionSnapshot = snapshot;
        focusRecords = records.slice(-500);
        saveFocusSettings();
        focusActive = snapshot.phase === "focus"
          && (snapshot.status === "running" || snapshot.status === "paused");
        updateFocusPanel();
      },
      onEvent: handleFocusSessionEvent,
      onRestoredCompletion: (snapshot) => { restoredCompletion = snapshot; },
    });
    focusRuntime.load({ ...loadedSettings, focusRecords });
    focusSessionController = focusRuntime.controller;
    const restored = focusRuntime.snapshot();
    focusSessionSnapshot = restored;
    if (restoredCompletion) {
      focusRecords = focusRuntime.records().slice(-500);
      saveFocusSettings();
      handleFocusSessionEvent({ type: "phase-completed-restored", snapshot: restoredCompletion });
    }
    focusActive = restored.phase === "focus"
      && (restored.status === "running" || restored.status === "paused");
    updateFocusPanel();
    if (restored.phase === "focus" && restored.status !== "waiting") {
      focusPetBridge.handleSessionEvent({
        type: restored.status === "paused" ? "phase-paused" : "focus-started",
        snapshot: restored,
      });
    }
  }

  let pendingSettings = null;
  let settingsFlushTimer = 0;
  function queueSettingsUpdate(partial) {
    pendingSettings = { ...(pendingSettings || {}), ...partial };
    if (settingsFlushTimer) {
      clearTimeout(settingsFlushTimer);
    }
    settingsFlushTimer = setTimeout(flushPendingSettings, 250);
  }

  function flushPendingSettings() {
    settingsFlushTimer = 0;
    if (!pendingSettings) return;
    const payload = pendingSettings;
    pendingSettings = null;
    window.deskpet.updateSettings?.(payload);
  }

  function syncSettingsPanel() {
    if (sizeInput) {
      sizeInput.value = String(sizePercent);
    }
    if (speedInput) {
      speedInput.value = String(speedPercent);
    }
    if (opacityInput) {
      opacityInput.value = String(opacityPercent);
    }
    if (autoBehaviorInput) {
      autoBehaviorInput.checked = autoBehaviorEnabled;
    }
    if (autoWalkInput) {
      autoWalkInput.checked = autoWalkEnabled;
    }
    if (mouseReactInput) {
      mouseReactInput.checked = mouseReactEnabled;
    }
    if (dailyGreetingInput) {
      dailyGreetingInput.checked = dailyGreetingEnabled;
    }
    if (clockEnabledInput) {
      clockEnabledInput.checked = clockEnabled;
    }
    if (clockOpacityInput) clockOpacityInput.value = String(clockOpacityPercent);
    if (clockDisplayModeInput) {
      clockDisplayModeInput.value = clockDisplayMode;
    }
    if (focusIndicatorEnabledInput) {
      focusIndicatorEnabledInput.checked = focusIndicatorEnabled;
    }
    if (focusDisplayModeInput) {
      focusDisplayModeInput.value = focusDisplayMode;
    }
    if (petClickThroughInput) {
      petClickThroughInput.checked = petClickThroughEnabled;
    }
    if (musicStatusClickThroughInput) {
      musicStatusClickThroughInput.checked = musicStatusClickThroughEnabled;
    }
    if (musicStatusOpacityInput) {
      musicStatusOpacityInput.value = String(musicStatusOpacityPercent);
    }
    setOutput(sizeOutput, sizePercent);
    setOutput(speedOutput, speedPercent);
    setOutput(opacityOutput, opacityPercent);
    setOutput(musicStatusOpacityOutput, musicStatusOpacityPercent);
    setOutput(clockOpacityOutput, clockOpacityPercent);
    renderCompactFocusSummary();
    updateStatusPanel();
  }

  function setText(element, value) {
    if (element) {
      element.textContent = String(value);
    }
  }

  function updateStatusPanel() {
    const state = petState.snapshot();
    setText(statusMood, state.mood);
    setText(statusEnergy, state.energy);
    setText(statusAffinity, state.affinity);
    setText(statusRelationship, "\u4eb2\u5bc6");
    setText(statusAction, animation.action);
    setText(statusCombo, petState.combo());
    setText(statusStreak, state.dailyState.streakDays);
  }

  function showMoodBubble(action) {
    if (!moodBubble || !moodBubbleApi) {
      return;
    }

    const text = moodBubbleApi.bubbleTextForAction(action);
    if (!text) {
      return;
    }

    moodBubble.textContent = text;
    moodBubble.hidden = false;
    requestAnimationFrame(() => {
      moodBubble.classList.add("is-visible");
      refreshPetShape();
    });
    clearTimeout(moodBubbleTimer);
    moodBubbleTimer = setTimeout(() => {
      moodBubble.classList.remove("is-visible");
      moodBubbleTimer = setTimeout(() => {
        moodBubble.hidden = true;
        refreshPetShape();
      }, 250);
    }, 900);
  }

  function showCustomBubble(text, durationMs) {
    if (!moodBubble) return;
    moodBubble.textContent = text;
    moodBubble.hidden = false;
    requestAnimationFrame(() => {
      moodBubble.classList.add("is-visible");
      refreshPetShape();
    });
    clearTimeout(moodBubbleTimer);
    moodBubbleTimer = setTimeout(() => {
      moodBubble.classList.remove("is-visible");
      moodBubbleTimer = setTimeout(() => {
        moodBubble.hidden = true;
        refreshPetShape();
      }, 250);
    }, Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 1500);
  }

  function pumpChatReplyBubble() {
    if (!chatReplyBubble || chatBubbleActive || !chatBubbleQueue.length) return;
    const next = chatBubbleQueue.shift();
    chatBubbleActive = true;
    chatReplyBubble.textContent = next.text;
    chatReplyBubble.hidden = false;
    requestAnimationFrame(() => {
      chatReplyBubble.classList.add("is-visible");
      refreshPetShape();
    });
    clearTimeout(chatBubbleTimer);
    chatBubbleTimer = setTimeout(() => {
      chatReplyBubble.classList.remove("is-visible");
      chatBubbleTimer = setTimeout(() => {
        chatReplyBubble.hidden = true;
        chatBubbleActive = false;
        refreshPetShape();
        pumpChatReplyBubble();
      }, 250);
    }, next.durationMs);
  }

  function showChatReplyBubble(text, durationMs = 4500) {
    const content = typeof text === "string" ? text.trim() : "";
    if (!content || !chatReplyBubble) return;
    chatBubbleQueue.push({
      text: content,
      durationMs: Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 4500,
    });
    chatBubbleQueue = chatBubbleQueue.slice(-3);
    pumpChatReplyBubble();
  }

  function applyOpacity() {
    applyRuntimeStyle(pet, "pet-presentation", {
      opacity: String(Math.max(0.2, Math.min(1, opacityPercent / 100))),
    });
  }

  function applyWalkFacing() {
    pet.classList.toggle("is-facing-left", walkFacingLeft);
  }

  // Position the bubble + clock widgets around the current sprite. The clock
  // still uses empty-margin / outside-pet anchoring, while the bubble uses a
  // dedicated pet-top-right anchor so long text expands away from the pet
  // instead of covering the face.
  const WIDGET_LAYOUT = {
    bubble: { width: 220, height: 84 },
    chatBubble: { width: 300, height: 132 },
    clock:  { width: 76, height: 50 },
  };
  function syncWidgetPositions(imageData) {
    if (!pet || !stage) return;
    const petRect = pet.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    if (petRect.width <= 0 || petRect.height <= 0) return;
    dockCollapsedMusicStatus(imageData);

    const imgW = imageData ? imageData.width : 0;
    const imgH = imageData ? (imageData.height || imageData.width) : 0;
    const fitScale = imgW > 0 && imgH > 0
      ? Math.min(petRect.width / imgW, petRect.height / imgH)
      : 1;
    const offsetX = (petRect.width - imgW * fitScale) / 2;
    const offsetY = (petRect.height - imgH * fitScale) / 2;

    const widgetAnchorApi = window.DeskpetWidgetAnchor;
    let bubbleAnchor = null;
    let clockAnchor = null;
    if (widgetAnchorApi && imageData && imageData.data) {
      const geometry = geometryForFrame(imageData);
      const { bbox } = geometry;
      const margins = geometry.margins ??= window.DeskpetPetHitTest.computeEmptyMargins(imageData);
      bubbleAnchor = widgetAnchorApi.computeWidgetAnchor({
        role: "bubble",
        widgetSize: WIDGET_LAYOUT.bubble,
        imageData,
        margins,
        bbox,
        padding: 4,
      });
      clockAnchor = widgetAnchorApi.computeWidgetAnchor({
        role: "clock",
        widgetSize: WIDGET_LAYOUT.clock,
        imageData,
        margins,
        bbox,
        padding: 6,
        excludeSide: bubbleAnchor ? bubbleAnchor.side : null,
      });
    }

    // Fallbacks when the image isn't ready. Keep the bubble near the pet's
    // top-right and the clock near the old upper-middle slot.
    if (!bubbleAnchor) {
      bubbleAnchor = { side: "fallback-top-right", x: petRect.width * 0.62, y: petRect.height * 0.15 };
    }
    if (!clockAnchor) {
      clockAnchor = { side: "fallback-centre", x: petRect.width / 2, y: petRect.height * 0.38 };
    }

    function place(el, anchor, { yOffset = 0 } = {}) {
      if (!el) return;
      let stageX;
      let stageY;
      if (anchor.side === "fallback-centre") {
        // CSS-pixel centre of pet rect. x is the centre (CSS handles translateX),
        // y is the relative top within the pet rect.
        stageX = petRect.left - stageRect.left + anchor.x;
        stageY = petRect.top - stageRect.top + anchor.y + yOffset;
      } else if (anchor.side === "fallback-top-right") {
        stageX = petRect.left - stageRect.left + anchor.x;
        stageY = petRect.top - stageRect.top + anchor.y + yOffset;
      } else if (String(anchor.side).startsWith("outside-")) {
        // Pet-relative outside corner: x is widget centre (CSS translates),
        // y is the widget's top-left in CSS pixels.
        stageX = petRect.left - stageRect.left + anchor.x;
        stageY = petRect.top - stageRect.top + anchor.y + yOffset;
      } else if (anchor.side === "pet-top-right") {
        // Bubble-specific image-space anchor. x/y are the widget's top-left in
        // image pixels, not a centered point.
        stageX = petRect.left - stageRect.left + offsetX + anchor.x * fitScale;
        stageY = petRect.top - stageRect.top + offsetY + anchor.y * fitScale + yOffset;
      } else {
        // Image-space anchor: x = widget centre in image px, y = widget top in image px.
        const imgX = anchor.x;
        const imgY = anchor.y;
        stageX = petRect.left - stageRect.left + offsetX + imgX * fitScale;
        stageY = petRect.top - stageRect.top + offsetY + imgY * fitScale + yOffset;
      }
      const measured = el.getBoundingClientRect();
      const width = measured.width || 220;
      const height = measured.height || 84;
      const stageWidth = stage.clientWidth || 512;
      const stageHeight = stage.clientHeight || 512;
      stageX = Math.max(4, Math.min(stageWidth - width - 4, stageX));
      stageY = Math.max(4, Math.min(stageHeight - height - 4, stageY));
      const styleId = el === moodBubble ? "bubble-position" : el === clockEl ? "clock-anchor" : "widget-position";
      applyRuntimeStyle(el, styleId, {
        left: `${stageX}px`,
        top: `${stageY}px`,
      });
    }

    // Both bubble types use the same top-right anchor. The short status bubble
    // must not be pushed below the sprite when no chat reply is visible.
    place(moodBubble, bubbleAnchor, { yOffset: 0 });
    place(chatReplyBubble, bubbleAnchor, { yOffset: 0 });
    if (isDraggingClock) {
      // Mid-drag: the drag handler owns clockEl.style. Don't touch
      // it — that was the source of the strobe between the drag
      // handler's per-move write and this re-application.
      coordinatePinnedWidgetPositions();
      return;
    }
    if (!clockEnabled || clockDisplayMode !== "floating") {
      clockEl.hidden = true;
      clockEl.classList.remove("is-visible");
    } else if (clockPosition) {
      // User dragged the clock — keep it pinned to the saved position
      // instead of letting the auto-anchor track the pet's bbox.
      applyClockPosition();
    } else {
      place(clockEl, clockAnchor);
    }
    coordinatePinnedWidgetPositions();
  }

  function publishDisplayedPetFrame() {
    if (!bridge || typeof bridge.reportPetVisualState !== "function") return;
    const state = {
      petSkinId: displayedPose?.petSkinId,
      action: animation.action,
      frame: animation.frame,
      facingLeft: pet.classList.contains("is-facing-left"),
      playing: animation.currentFps() > 0,
    };
    const key = JSON.stringify(state);
    if (key === lastPetVisualStateKey) return;
    lastPetVisualStateKey = key;
    bridge.reportPetVisualState({
      ...state,
      revision: ++petVisualRevision,
      updatedAt: Date.now(),
    }).catch(() => {});
  }

  let lastPoseLayoutKey = "";
  function renderFrame() {
    if (holdVisualLock.isLocked()) return;
    const action = animation.action;
    const frozen = action === "drag" || action === "land" ? heldPose : null;
    const skin = frozen?.petSkinId || petSkinId;
    const src = frozen?.src || framePathForAction(action, animation.frame, skin);
    const layoutAction = frozen?.layoutAction || action;
    const request = ++frameRequest;
    function present() {
      if (request !== frameRequest || holdVisualLock.isLocked()) return;
      if (displayedPose?.src !== src) pet.src = src;
      displayedPose = { src, action, layoutAction, petSkinId: skin };
      pet.dataset.action = action;
      pet.dataset.skin = skin;
      const stageSize = { width: stage.clientWidth || 512, height: stage.clientHeight || 512 };
      const scale = visibleScaleForStage() * (isCustomPetSkin(skin) ? 0.42 : 1);
      const pose = skin === defaultPetSkin ? actions[layoutAction]?.pose : undefined;
      const key = [stageSize.width, stageSize.height, scale, pose, opacityPercent].join(":");
      if (lastPoseLayoutKey !== key) {
        lastPoseLayoutKey = key;
        visualStyle.applyPetVisualStyle(pet, stageSize, scale, pose);
        applyOpacity();
      }
      applyWalkFacing();
      if (!isCustomPetSkin(skin) || skin === petSkinId) primeActionShape(layoutAction, skin);
      publishDisplayedPetFrame();
      updateStatusPanel();
      refreshPetShape();
    }
    if (framePreloader.isReady(src)) present();
    else framePreloader.preload(src).then(ready => { if (ready) present(); });
  }

  function scheduleFrames() {
    clearTimeout(frameTimer);
    const generation = ++frameGeneration;
    const strideWeights = [.55, .9, 1.25, 1.3, .55, .9, 1.25, 1.3];
    function next() {
      const delay = animation.frameDelay();
      if (!delay || holdVisualLock.isLocked()) return;
      frameTimer = setTimeout(async () => {
        if (generation !== frameGeneration || holdVisualLock.isLocked()) return;
        if (animation.action === "walk") {
          const step = await walkMovementRunner.stepFrame(strideWeights[animation.frame - 1], pet.offsetHeight / 512);
          if (generation !== frameGeneration || holdVisualLock.isLocked()) return;
          walkFacingLeft = walkMovementRunner.direction() < 0;
          if (!step.active) {
            if (step.skipped && walkEdgeOnly) showCustomBubble("把我拖到任务栏附近，再沿边走走。");
            play("land");
            return;
          }
        }
        const transition = animation.advance();
        if (transition?.completed) {
          heldPose = null;
          if (!actionToken || !focusPetBridge.completeAction(actionToken, currentFocusSnapshot())) recoverAmbientAction();
          return;
        }
        renderFrame();
        next();
      }, delay);
    }
    next();
  }

  function play(action, { token = null } = {}) {
    if ((holdVisualLock.isLocked() || petInteractionRuntime.dragging) && action !== "drag") return;
    stopWalkMovement();
    if (action !== "drag" && action !== "land") heldPose = null;
    actionToken = token;
    animation.start(action);
    renderFrame();
    scheduleFrames();
  }

  function resolveAmbientAction() {
    if (petState.sleeping) return "sleep";
    if (focusActive && focusPetReactionsEnabled) return "idle";
    if (previewListening || window.DeskpetAudioPlayer?.getState?.().playing) return "music";
    return "idle";
  }

  function recoverAmbientAction() {
    play(resolveAmbientAction());
  }

  function startWalkMovement({ edgeOnly = false } = {}) {
    if (holdVisualLock.isLocked() || petInteractionRuntime.dragging) return;
    walkEdgeOnly = edgeOnly;
    walkFacingLeft = walkMovementRunner.direction() < 0;
    play("walk");
    walkMovementRunner.start();
  }

  function syncAmbientMotion(playing, { force = false } = {}) {
    if (!force && playing === lastAudioMotionPlaying) return;
    lastAudioMotionPlaying = playing;
    if (playing) previewListening = false;
    if (!["idle", "music", "sleep", "music-out"].includes(animation.action)) return;
    const next = resolveAmbientAction();
    if (next !== animation.action) play(animation.action === "music" && next !== "music" ? "music-out" : next);
  }

  function stopWalkMovement() {
    walkMovementRunner.stop();
  }

  function saveVisibleSettings() {
    queueSettingsUpdate({ sizePercent });
  }

  function saveSpeedSettings(speedPercent) {
    queueSettingsUpdate({ speedPercent });
  }

  function saveBehaviorSettings() {
    queueSettingsUpdate({
      opacityPercent,
      autoBehaviorEnabled,
      autoWalkEnabled,
      mouseReactEnabled,
      dailyGreetingEnabled,
      clockEnabled,
      clockOpacityPercent,
      clockDisplayMode,
      focusIndicatorEnabled,
      focusDisplayMode,
      petClickThroughEnabled,
      musicStatusClickThroughEnabled,
      musicStatusOpacityPercent,
    });
  }

  function savePetState() {
    updateStatusPanel();
    queueSettingsUpdate({ petState: petState.snapshot() });
  }

  function restorePetStateFromCommand(command) {
    const encodedState = command.slice("pet-state:".length);
    try {
      petState.loadState(JSON.parse(decodeURIComponent(encodedState)));
      savePetState();
      if (petState.sleeping) {
        play("sleep");
      }
    } catch (_error) {
      savePetState();
    }
  }

  function scheduleBlink() {
    clearTimeout(blinkTimer);
    const delay = 3500 + Math.round(Math.random() * 4500);
    blinkTimer = setTimeout(() => {
      if (animation.action === "idle") play("blink");
      scheduleBlink();
    }, delay);
  }

  function scheduleIdleBehavior() {
    clearInterval(idleTimer);
    idleTimer = setInterval(() => {
      if (animation.action !== "idle" && animation.action !== "sleep") {
        return;
      }

      if (!autoBehaviorEnabled) {
        return;
      }

      const result = petState.tick({ focusActive });
      savePetState();
      if (result.action === "sleep" && animation.action !== "sleep") {
        if (!focusActive && !petClickThroughEnabled) showMoodBubble("sleep");
        play(focusActive ? "sleep" : "drowsy");
      } else if (result.action === "walk" && animation.action === "idle" && autoWalkEnabled) {
        if (!petClickThroughEnabled) startWalkMovement();
      } else if ((result.action === "happy" || result.action === "pout") && animation.action === "idle") {
        if (!petClickThroughEnabled) play(result.action);
      }
    }, 15000);
  }

  function runCommand(command) {
    if (command.startsWith("focus:host-control:")) {
      try {
        runFocusHostControl(JSON.parse(decodeURIComponent(command.slice("focus:host-control:".length))));
      } catch (_error) {
        showCustomBubble("专注控制请求无效。");
      }
      return;
    }

    if (command === "focus:reconcile") {
      focusSessionController?.tick();
      updateFocusPanel();
      return;
    }
    if (command.startsWith("chat-reply-bubble:")) {
      const encoded = command.slice("chat-reply-bubble:".length);
      try {
        const text = decodeURIComponent(encoded);
        if (text) showChatReplyBubble(text, 4500);
      } catch (_error) {
        // Bad encoding 闂?silently ignore.
      }
      return;
    }

    if (command.startsWith("music:audio-lyrics:")) {
      try {
        const payload = JSON.parse(decodeURIComponent(command.slice("music:audio-lyrics:".length)));
        window.DeskpetAudioPlayer?.setLyrics(payload);
      } catch { /* Lyrics are optional; malformed updates must not stop playback. */ }
      return;
    }

    if (command.startsWith("music:play-audio-url:")) {
      const encoded = command.slice("music:play-audio-url:".length);
      try {
        const payload = JSON.parse(decodeURIComponent(encoded));
        const reportAudioHostResult = (result) => {
          if (!payload.requestId || typeof bridge.reportAudioHostResult !== "function") return;
          bridge.reportAudioHostResult({
            requestId: payload.requestId,
            songId: payload.songId || "",
            success: !!(result && result.success),
            error: result && result.error,
          }).catch(() => {});
        };
        if (payload && typeof payload.url === "string" && window.DeskpetAudioPlayer) {
          ensureAudioStatusSubscription();
          window.DeskpetAudioPlayer.playUrl(payload.url, {
            songId: payload.songId || "",
            playbackId: payload.requestId,
            title: payload.title || "",
            artist: payload.artist || "",
            coverUrl: payload.coverUrl || "",
            liked: payload.liked === true,
            startTime: payload.startTime,
            lyric: payload.lyric || "",
            tlyric: payload.tlyric || "",
          }).then((result) => {
            if (result && result.success) {
              const title = payload.title || "网易云音乐";
              const artist = payload.artist ? ` · ${payload.artist}` : "";
              setMusicStatus(`${title}${artist}`, { playing: true });
              reportAudioHostResult({ success: true });
            } else {
              if (result?.error !== "playback-superseded") setMusicStatus("播放失败", { playing: false });
              reportAudioHostResult({
                success: false,
                error: (result && result.error) || "audio-host-failed",
              });
            }
          }).catch(() => {
            setMusicStatus("播放失败", { playing: false });
            reportAudioHostResult({ success: false, error: "audio-host-failed" });
          });
        } else {
          reportAudioHostResult({ success: false, error: "audio-host-failed" });
        }
      } catch (_error) {
        setMusicStatus("播放失败", { playing: false });
      }
      return;
    }

    if (command.startsWith("music:host-control:")) {
      const encoded = command.slice("music:host-control:".length);
      try {
        const control = JSON.parse(decodeURIComponent(encoded));
        if (control.action === "seek" && Number.isFinite(control.seconds)) {
          const result = window.DeskpetAudioPlayer?.seekTo?.(control.seconds);
          if (control.requestId) bridge.reportMusicControlResult?.({ requestId: control.requestId, success: !!result?.success, error: result?.error || (!result ? "no-song" : undefined) });
        } else if (typeof control.action === "string") {
          Promise.resolve(runMusicStatusAction(control.action, control)).then((result) => {
            if (control.requestId) return bridge.reportMusicControlResult?.({ requestId: control.requestId, success: result?.success !== false, error: result?.error });
          }).catch(() => {
            if (control.requestId) bridge.reportMusicControlResult?.({ requestId: control.requestId, success: false, error: "playback-failed" }).catch(() => {});
          });
        }
      } catch (_error) {
        setMusicStatus("播放器控制失败", { playing: musicStatusPlaying });
      }
      return;
    }

    if (command.startsWith("size:")) {
      sizePercent = settings.normalizePercent(command.slice("size:".length));
      renderFrame();
      syncSettingsPanel();
      saveVisibleSettings();
      return;
    }

    if (command.startsWith("speed:")) {
      speedPercent = settings.normalizePercent(command.slice("speed:".length));
      const multiplier = settings.speedPercentToMultiplier(speedPercent);
      animation.setSpeedMultiplier(multiplier);
      scheduleFrames();
      syncSettingsPanel();
      saveSpeedSettings(speedPercent);
      return;
    }

    if (command.startsWith("settings:")) {
      try {
        const loadedSettings = JSON.parse(decodeURIComponent(command.slice("settings:".length)));
        applyPetSkin(loadedSettings.petSkinId);
        sizePercent = settings.normalizePercent(loadedSettings.sizePercent);
        speedPercent = settings.normalizePercent(loadedSettings.speedPercent);
        opacityPercent = Math.max(20, Math.min(100, Number(loadedSettings.opacityPercent) || 100));
        autoBehaviorEnabled = loadedSettings.autoBehaviorEnabled !== false;
        autoWalkEnabled = loadedSettings.autoWalkEnabled !== false;
        mouseReactEnabled = loadedSettings.mouseReactEnabled !== false;
        dailyGreetingEnabled = loadedSettings.dailyGreetingEnabled !== false;
        clockEnabled = loadedSettings.clockEnabled !== false;
        clockOpacityPercent = normalizeMusicStatusOpacity(loadedSettings.clockOpacityPercent);
        clockDisplayMode = normalizeWidgetDisplayMode(loadedSettings.clockDisplayMode);
        focusIndicatorEnabled = loadedSettings.focusIndicatorEnabled !== false;
        focusDisplayMode = normalizeWidgetDisplayMode(loadedSettings.focusDisplayMode);
        petClickThroughEnabled = loadedSettings.petClickThroughEnabled === true;
        musicStatusClickThroughEnabled = loadedSettings.musicStatusClickThroughEnabled === true;
        musicStatusOpacityPercent = normalizeMusicStatusOpacity(loadedSettings.musicStatusOpacityPercent);
        focusDurationMinutes = clampFocusMinutes(loadedSettings.focusDurationMinutes, 25, 1, 180);
        breakDurationMinutes = clampFocusMinutes(loadedSettings.breakDurationMinutes, 5, 1, 60);
        longBreakDurationMinutes = clampFocusMinutes(loadedSettings.longBreakDurationMinutes, 15, 1, 120);
        focusRoundsBeforeLongBreak = clampFocusMinutes(loadedSettings.focusRoundsBeforeLongBreak, 4, 1, 12);
        focusNotificationsEnabled = loadedSettings.focusNotificationsEnabled !== false;
        focusSoundEnabled = loadedSettings.focusSoundEnabled === true;
        focusPetReactionsEnabled = loadedSettings.focusPetReactionsEnabled !== false;
        focusConfirmInterrupt = loadedSettings.focusConfirmInterrupt !== false;
        focusDailyGoalMinutes = clampFocusMinutes(loadedSettings.focusDailyGoalMinutes, 100, 1, 720);
        focusAutoStartBreaks = loadedSettings.focusAutoStartBreaks === true;
        focusAutoStartFocus = loadedSettings.focusAutoStartFocus === true;
        applyFocusTaskSettingsSnapshot(loadedSettings);
        if (!pendingFocusCommits) focusRecords = Array.isArray(loadedSettings.focusRecords)
          ? loadedSettings.focusRecords
              .filter((r) => r && typeof r === "object" && Number.isFinite(r.focusDurationMs))
              .slice(-500)
          : [];
        // User-saved widget positions. null means "no saved position"
        // — let the auto-anchor place the clock and let the music
        // panel fall back to its default.
        clockPosition = (loadedSettings.clockPosition
          && Number.isFinite(loadedSettings.clockPosition.x)
          && Number.isFinite(loadedSettings.clockPosition.y))
          ? clampClockPosition(loadedSettings.clockPosition)
          : null;
        if (clockPosition) applyClockPosition();
        focusIndicatorPosition = (loadedSettings.focusIndicatorPosition
          && Number.isFinite(loadedSettings.focusIndicatorPosition.x)
          && Number.isFinite(loadedSettings.focusIndicatorPosition.y))
          ? clampStageWidgetPosition(loadedSettings.focusIndicatorPosition, focusIndicator, 126, 34)
          : null;
        if (focusIndicatorPosition) applyFocusIndicatorPosition();
        else clearFocusIndicatorPosition();
        musicStatusPosition = (loadedSettings.musicStatusPosition
          && Number.isFinite(loadedSettings.musicStatusPosition.x)
          && Number.isFinite(loadedSettings.musicStatusPosition.y))
          ? loadedSettings.musicStatusPosition
          : null;
        loadWidgetRuntime(loadedSettings);
        if (musicStatusPosition) applyMusicStatusPosition();
        else clearMusicStatusPosition();
        applyMusicStatusPresentation();
        applyPetMouseEventsPolicy();
        applyMusicLyricStyle(loadedSettings.musicLyricStyle);
        if (window.DeskpetMusicPanel && typeof window.DeskpetMusicPanel.setPosition === "function") {
          window.DeskpetMusicPanel.setPosition(loadedSettings.musicPanelPosition || null);
        }
        animation.setSpeedMultiplier(settings.speedPercentToMultiplier(speedPercent));
        // Only startup reads a persisted timer; live preference updates must not revive an older phase.
        const liveSession = currentFocusSnapshot();
        const focusSession = !focusSettingsLoaded ? loadedSettings.focusSession
          : liveSession.phase === "idle" ? null : {
            ...liveSession,
            focusDurationMs: focusDurationMinutes * 60000,
            shortBreakDurationMs: breakDurationMinutes * 60000,
            longBreakDurationMs: longBreakDurationMinutes * 60000,
            roundsBeforeLongBreak: focusRoundsBeforeLongBreak,
          };
        focusSettingsLoaded = true;
        configureFocusSession({ ...loadedSettings, focusSession });
        updateClockWidget();
        syncSettingsPanel();
        renderFrame();
      } catch (_error) {
        syncSettingsPanel();
      }
      return;
    }

    if (command === "settings") {
      settingsPanel.hidden = !settingsPanel.hidden;
      syncSettingsPanel();
      requestAnimationFrame(refreshPetShape);
      return;
    }

    if (command === "focus:open-center" || command === "focus:create-task") {
      bridge.openFocusCenter?.({ quickAdd: command === "focus:create-task" }).catch(() => {
        showCustomBubble("专注中心暂时无法打开。");
      });
      return;
    }

    if (command === "music:open-panel" || command.startsWith("music:open-panel:")) {
      try {
        const view = command.startsWith("music:open-panel:") ? command.slice("music:open-panel:".length) : "home";
        if (window.DeskpetMusicPanel && typeof window.DeskpetMusicPanel.open === "function") {
          window.DeskpetMusicPanel.open(view);
        }
      } catch (_e) {
        // ignore
      }
      return;
    }

    if (command === "music:login-completed") {
      // The web-login popup finished successfully; reload the panel so the
      // user sees the logged-in UI immediately.
      try {
        if (window.DeskpetMusicPanel && typeof window.DeskpetMusicPanel.open === "function") {
          window.DeskpetMusicPanel.open("home");
        }
      } catch (_e) {
        // ignore
      }
      return;
    }

    if (command === "music:login-failed") {
      try {
        if (window.DeskpetMusicPanel && typeof window.DeskpetMusicPanel.notifyLoginFailed === "function") {
          window.DeskpetMusicPanel.notifyLoginFailed();
        }
      } catch (_e) {
        // ignore
      }
      return;
    }

    if (command.startsWith("pet-state:")) {
      restorePetStateFromCommand(command);
      return;
    }

    if (command === "restore-defaults") {
      sizePercent = 100;
      speedPercent = 100;
      opacityPercent = 100;
      autoBehaviorEnabled = true;
      autoWalkEnabled = true;
      focusDurationMinutes = 25;
      breakDurationMinutes = 5;
      longBreakDurationMinutes = 15;
      focusRoundsBeforeLongBreak = 4;
      focusNotificationsEnabled = true;
      focusSoundEnabled = false;
      focusPetReactionsEnabled = true;
      focusConfirmInterrupt = true;
      focusDailyGoalMinutes = 100;
      focusAutoStartBreaks = false;
      focusAutoStartFocus = false;
      pendingTaskName = "";
      focusTasks = [];
      currentFocusTaskId = "";
      focusRecords = [];
      clockEnabled = true;
      clockOpacityPercent = 100;
      clockDisplayMode = "floating";
      focusIndicatorEnabled = true;
      focusDisplayMode = "floating";
      petClickThroughEnabled = false;
      musicStatusClickThroughEnabled = false;
      musicStatusOpacityPercent = 100;
      configureFocusSession({ focusSession: null });
      animation.setSpeedMultiplier(1);
      petState.loadState({
        mood: 50,
        affinity: 0,
        energy: 100,
        sleeping: false,
      });
      play("idle");
      pendingSettings = {
        sizePercent: 100,
        speedPercent: 100,
        opacityPercent: 100,
        autoBehaviorEnabled: true,
        autoWalkEnabled: true,
        focusDurationMinutes: 25,
        breakDurationMinutes: 5,
        longBreakDurationMinutes: 15,
        focusRoundsBeforeLongBreak: 4,
        focusNotificationsEnabled: true,
        focusSoundEnabled: false,
        focusPetReactionsEnabled: true,
        focusConfirmInterrupt: true,
        focusDailyGoalMinutes: 100,
        focusAutoStartBreaks: false,
        focusAutoStartFocus: false,
        focusSession: null,
        pendingTaskName: "",
        focusRecords: [],
        clockEnabled: true,
        clockOpacityPercent: 100,
        clockDisplayMode: "floating",
        focusIndicatorEnabled: true,
        focusDisplayMode: "floating",
        petClickThroughEnabled: false,
        musicStatusClickThroughEnabled: false,
        musicStatusOpacityPercent: 100,
        petState: petState.snapshot(),
      };
      flushPendingSettings();
      applyMusicStatusPresentation();
      applyPetMouseEventsPolicy();
      syncSettingsPanel();
      return;
    }

    if (command === "idle") {
      previewListening = false;
      stopWalkMovement();
      petState.wake();
      savePetState();
      play("idle");
      return;
    }

    if (command === "sleep") {
      previewListening = false;
      stopWalkMovement();
      petState.forceSleep();
      savePetState();
      play("drowsy");
      return;
    }

    if (command === "walk" || command === "walk:edge") {
      petState.wake();
      savePetState();
      startWalkMovement({ edgeOnly: command === "walk:edge" });
      return;
    }

    if (command === "feed" || command === "pet") {
      const wasSleeping = petState.sleeping;
      petState.interact(command);
      savePetState();
      showMoodBubble(command);
      focusPetBridge.requestInteraction({ action: wasSleeping ? "wake" : command === "feed" ? "feeding" : "petting" });
      return;
    }

    if (command === "happy" || command === "pout") {
      const result = petState.interact(command);
      savePetState();
      showMoodBubble(result.action);
      focusPetBridge.requestInteraction({ action: result.action });
      return;
    }

    if (command === "gift") {
      const r = petState.interact("gift");
      savePetState();
      showMoodBubble("gift");
      focusPetBridge.requestInteraction({ action: r.action });
      return;
    }

    if (command === "milktea") {
      const r = petState.interact("milktea", { hour: new Date().getHours() });
      savePetState();
      if (r.lateNight) {
        showCustomBubble("\u8fd9\u4e48\u665a\u559d\u4f1a\u7761\u4e0d\u7740\u5427\u3002");
      } else {
        showMoodBubble("gift");
      }
      focusPetBridge.requestInteraction({ action: r.action });
      return;
    }

    if (command === "music:listen") {
      if (!window.DeskpetAudioPlayer?.getState?.().playing) {
        runMusicStatusAction("playPause").then(result => {
          if (result?.error === "no-song") return runMusicStatusAction("openLibrary");
        }).catch(() => showCustomBubble("暂时无法打开音乐。"));
      }
      return;
    }

    if (command === "music:toggle-lyrics") {
      rememberMusicStatusCollapsed(!musicStatusContent.hidden);
      return;
    }

    if (command === "music:preview-animation") {
      previewListening = true;
      play("music");
      clearTimeout(musicPreviewTimer);
      musicPreviewTimer = setTimeout(() => {
        if (!previewListening) return;
        previewListening = false;
        syncAmbientMotion(window.DeskpetAudioPlayer?.getState?.().playing === true, { force: true });
      }, 3200);
      return;
    }

    if (command === "rest") {
      if (petState.sleeping) {
        return;
      }
      petState.interact("rest");
      previewListening = false;
      savePetState();
      showCustomBubble("\u90a3\u6211\u4f11\u606f\u4e00\u4e0b\u3002");
      play("drowsy");
      return;
    }

    if (command === "wake") {
      if (!petState.sleeping) {
        return;
      }
      const r = petState.interact("wake");
      savePetState();
      if (r.bubble === "wake-sleepy") {
        showCustomBubble("\u8fd8\u60f3\u518d\u7761\u4e00\u4f1a\u513f\u3002");
        play("sleep");
      } else {
        showCustomBubble("\u55ef\u2026\u2026\u9192\u5566\u3002");
        play("wake");
      }
      return;
    }

    if (command === "focus:start") {
      startSelectedFocus();
      return;
    }

    if (command === "break:start") {
      startCurrentBreak();
      return;
    }

    if (command === "focus:toggle-pause") {
      const snapshot = currentFocusSnapshot();
      const result = snapshot.status === "paused"
        ? focusSessionController?.resume()
        : focusSessionController?.pause();
      if (result && !result.success) showCustomBubble(result.message);
      return;
    }

    if (command === "focus:reset") {
      focusSessionController?.reset();
      showCustomBubble("\u5df2\u91cd\u7f6e\u3002");
      return;
    }

    if (command === "focus:end") {
      const snapshot = currentFocusSnapshot();
      const result = snapshot.phase === "focus"
        ? interruptCurrentFocus()
        : snapshot.phase.includes("break") || snapshot.phase === "waiting-for-break"
          ? focusSessionController?.skipBreak()
          : null;
      if (result && !result.success && !result.cancelled) showCustomBubble(result.message);
      return;
    }

    if (command.startsWith("music:feedback:")) {
      const messages = {
        "music:feedback:play-pause": "\u97f3\u4e50\u5207\u4e00\u4e0b\u3002",
        "music:feedback:next": "\u6362\u4e00\u9996\u3002",
        "music:feedback:previous": "\u56de\u5230\u4e0a\u4e00\u9996\u3002",
        "music:feedback:open-success": "\u6253\u5f00\u7f51\u6613\u4e91\u97f3\u4e50\u3002",
        "music:feedback:open-failed": "\u6ca1\u6709\u627e\u5230\u7f51\u6613\u4e91\u97f3\u4e50\u3002",
        "music:feedback:login-success": "\u767b\u5f55\u6210\u529f\u3002",
        "music:feedback:qr-expired": "\u4e8c\u7ef4\u7801\u8fc7\u671f\u4e86\uff0c\u6362\u4e00\u4e2a\u5427\u3002",
        "music:feedback:open-song": "\u5e2e\u4f60\u6253\u5f00\u8fd9\u9996\u6b4c\u3002",
        "music:feedback:error": "\u597d\u50cf\u6ca1\u8fde\u4e0a\u3002",
        "music:feedback:failed": "\u63a7\u5236\u5931\u8d25\uff0c\u770b\u770b\u522b\u7684\u64ad\u653e\u5668\u3002",
      };
      const text = messages[command] || "\u97f3\u4e50\u63a7\u5236\u51fa\u9519\u4e86\u3002";
      showCustomBubble(text);
      return;
    }
  }

  function cancelHover() {
    hoveringPet = false;
    mouseReact.leave();
    hoverTimers.forEach(timer => clearTimeout(timer));
    hoverTimers = [];
  }

  function canReactToHover() {
    return mouseReactEnabled && !focusActive && !petClickThroughEnabled && activePointerId === null;
  }

  let hoveringPet = false;
  function trackHover(event) {
    const rect = pet.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const inside = canReactToHover() && event.target === pet && hitTester.isOpaqueAt(displayedPose?.src, rect, {
      x: walkFacingLeft ? rect.width - x : x,
      y: event.clientY - rect.top,
    });
    if (!inside) {
      if (hoveringPet) cancelHover();
      return;
    }
    if (hoveringPet) return;
    hoveringPet = true;
    mouseReact.enter();
    const react = () => {
      if (!canReactToHover()) { cancelHover(); return; }
      const reaction = mouseReact.poll({ mood: petState.snapshot().mood });
      if (animation.action !== "idle" || !reaction) return;
      if (reaction.kind === "notice") play("blink");
      else if (reaction.tone === "happy" || reaction.tone === "pout") play(reaction.tone);
      else play("tap");
    };
    hoverTimers = [setTimeout(react, mouseReact.shortHoverMs), setTimeout(react, mouseReact.longHoverMs)];
  }

  stage.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || activePointerId !== null) {
      return;
    }

    event.preventDefault();
    activePointerId = event.pointerId;
    heldPose = displayedPose;
    cancelHover();
    stage.setPointerCapture(event.pointerId);
    petInteractionRuntime.pointerDown(event);
    holdVisualLock.lock();
    clearTimeout(frameTimer);
    frameGeneration += 1;
    clearTimeout(blinkTimer);
    clearInterval(idleTimer);
  });

  stage.addEventListener("pointermove", (event) => {
    if (activePointerId === null) {
      trackHover(event);
      return;
    }
    if (event.pointerId !== activePointerId) return;
    const result = petInteractionRuntime.pointerMove(event);

    if (result.type === "drag-start") {
      lastPixelPetTap = -Infinity;
      petState.wake();
      savePetState();
      holdVisualLock.unlock();
      if (pointerPolicy.visualActionForPointerResult(result) === "drag") {
        clearTimeout(blinkTimer);
        clearInterval(idleTimer);
      }
      window.deskpet.moveBy(result.dx, result.dy).catch(() => {});
      return;
    }

    if (result.type === "drag-move") {
      window.deskpet.moveBy(result.dx, result.dy).catch(() => {});
    }
  });

  function finishPetPointer(event, cancelled = false) {
    if (activePointerId === null || event.pointerId !== activePointerId) return;
    activePointerId = null;
    if (stage.hasPointerCapture(event.pointerId)) {
      stage.releasePointerCapture(event.pointerId);
    }

    holdVisualLock.unlock();
    const result = cancelled ? petInteractionRuntime.cancel() : petInteractionRuntime.pointerUp(event);
    const releaseAction = pointerPolicy.visualActionForPointerResult(result);
    if (releaseAction === "idle") {
      petState.wake();
      savePetState();
    }
    if (animation.action !== "land") heldPose = null;
    if (cancelled && ["idle", "music", "sleep"].includes(animation.action)) recoverAmbientAction();
    renderFrame();
    scheduleFrames();
    scheduleBlink();
    scheduleIdleBehavior();
  }
  stage.addEventListener("pointerup", (event) => finishPetPointer(event));
  stage.addEventListener("pointercancel", (event) => finishPetPointer(event, true));
  stage.addEventListener("lostpointercapture", (event) => finishPetPointer(event, true));
  stage.addEventListener("pointerleave", cancelHover);

  stage.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    window.deskpet.showMenu();
  });

  settingsPanel?.addEventListener("pointerdown", (event) => {
    event.stopPropagation();
  });
  settingsPanel?.addEventListener("contextmenu", (event) => {
    event.stopPropagation();
  });
  musicStatusToggle?.addEventListener("pointerdown", (event) => event.stopPropagation());
  musicStatusToggle?.addEventListener("click", () => {
    if (musicStatusContent.hidden && !musicStatusBar.classList.contains("has-mini-track")) {
      runMusicStatusAction("openLibrary").catch(() => showCustomBubble("暂时无法打开音乐。"));
      return;
    }
    rememberMusicStatusCollapsed(!musicStatusContent.hidden);
  });
  musicStatusBar?.addEventListener("keydown", (event) => {
    if (!event.target.matches(".music-status-bar__progress") || event.altKey || event.ctrlKey || event.metaKey) return;
    const { currentTime, duration } = musicStatusState;
    if (!duration) return;
    const positions = {
      ArrowLeft: currentTime - 5, ArrowDown: currentTime - 5,
      ArrowRight: currentTime + 5, ArrowUp: currentTime + 5,
      Home: 0, End: duration,
    };
    if (!Object.hasOwn(positions, event.key)) return;
    event.preventDefault();
    window.DeskpetAudioPlayer?.seekTo?.(Math.max(0, Math.min(duration, positions[event.key])));
  });
  musicStatusBar?.addEventListener("pointerdown", (event) => {
    if (musicStatusContent?.hidden || event.target.closest?.("button, input")) {
      event.stopImmediatePropagation();
      return;
    }
    const progress = event.target.closest?.(".music-status-bar__progress");
    if (progress) {
      const position = progressPositionFromEvent(event);
      if (position) {
        event.preventDefault();
        event.stopImmediatePropagation();
        musicProgressSeeking = { pointerId: event.pointerId, duration: position.duration, seconds: position.seconds };
        musicStatusBar.setPointerCapture?.(event.pointerId);
        updateMusicProgressPreview(position.seconds, position.duration);
        return;
      }
    }
    event.stopPropagation();
  });
  musicStatusBar?.addEventListener("pointermove", (event) => {
    if (musicProgressSeeking && event.pointerId === musicProgressSeeking.pointerId) {
      const position = progressPositionFromEvent(event);
      if (position) {
        musicProgressSeeking.seconds = position.seconds;
        updateMusicProgressPreview(position.seconds, position.duration);
      }
      return;
    }
    const position = progressPositionFromEvent(event);
    if (position) {
      const label = position.progress.querySelector(".music-status-bar__progress-time");
      if (label) label.textContent = `${formatMusicTime(position.seconds)} / ${formatMusicTime(position.duration)}`;
    }
  });
  musicStatusBar?.addEventListener("pointerup", (event) => finishMusicProgressSeek(event));
  musicStatusBar?.addEventListener("pointercancel", (event) => finishMusicProgressSeek(event, { commit: false }));
  musicStatusBar?.addEventListener("contextmenu", (event) => {
    event.stopPropagation();
  });
  musicStatusBar?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-music-action]");
    if (!button || !musicStatusBar.contains(button)) return;
    event.preventDefault();
    const action = button.getAttribute("data-music-action");
    runMusicStatusAction(action === "playPause" && musicStatusState.chooseTrack ? "openLibrary" : action, { desktopInteraction: true });
  });

  sizeInput?.addEventListener("input", () => runCommand(`size:${sizeInput.value}`));
  speedInput?.addEventListener("input", () => runCommand(`speed:${speedInput.value}`));
  opacityInput?.addEventListener("input", () => {
    opacityPercent = Math.max(20, Math.min(100, Number(opacityInput.value) || 100));
    setOutput(opacityOutput, opacityPercent);
    applyOpacity();
    saveBehaviorSettings();
  });
  autoBehaviorInput?.addEventListener("change", () => {
    autoBehaviorEnabled = autoBehaviorInput.checked;
    saveBehaviorSettings();
  });
  autoWalkInput?.addEventListener("change", () => {
    autoWalkEnabled = autoWalkInput.checked;
    saveBehaviorSettings();
  });
  settingsClose?.addEventListener("click", () => {
    settingsPanel.hidden = true;
    refreshPetShape();
  });

  mouseReactInput?.addEventListener("change", () => {
    mouseReactEnabled = mouseReactInput.checked;
    saveBehaviorSettings();
  });

  dailyGreetingInput?.addEventListener("change", () => {
    dailyGreetingEnabled = dailyGreetingInput.checked;
    saveBehaviorSettings();
  });

  focusOpenCenter?.addEventListener("click", async () => {
    focusOpenCenter.disabled = true;
    focusOpenCenter.setAttribute("aria-busy", "true");
    try {
      const result = await bridge.openFocusCenter({});
      if (result?.success === false) throw new Error(result.error || "open-focus-center-failed");
      settingsPanel.hidden = true;
      requestAnimationFrame(refreshPetShape);
    } catch (_error) {
      showCustomBubble("专注中心暂时无法打开。");
    } finally {
      focusOpenCenter.disabled = false;
      focusOpenCenter.removeAttribute("aria-busy");
    }
  });

  clockEnabledInput?.addEventListener("change", () => {
    clockEnabled = clockEnabledInput.checked;
    updateClockWidget();
    saveBehaviorSettings();
  });

  clockOpacityInput?.addEventListener("input", () => {
    clockOpacityPercent = normalizeMusicStatusOpacity(clockOpacityInput.value);
    clockOpacityInput.value = String(clockOpacityPercent);
    setOutput(clockOpacityOutput, clockOpacityPercent);
    updateClockWidget();
    saveBehaviorSettings();
  });

  clockDisplayModeInput?.addEventListener("change", () => {
    clockDisplayMode = normalizeWidgetDisplayMode(clockDisplayModeInput.value);
    updateClockWidget();
    saveBehaviorSettings();
  });

  focusIndicatorEnabledInput?.addEventListener("change", () => {
    focusIndicatorEnabled = focusIndicatorEnabledInput.checked;
    updateFocusPanel();
    saveBehaviorSettings();
  });

  focusDisplayModeInput?.addEventListener("change", () => {
    focusDisplayMode = normalizeWidgetDisplayMode(focusDisplayModeInput.value);
    updateFocusPanel();
    saveBehaviorSettings();
  });

  petClickThroughInput?.addEventListener("change", () => {
    petClickThroughEnabled = petClickThroughInput.checked;
    applyPetMouseEventsPolicy();
    refreshPetShape();
    saveBehaviorSettings();
  });

  musicStatusClickThroughInput?.addEventListener("change", () => {
    musicStatusClickThroughEnabled = musicStatusClickThroughInput.checked;
    applyMusicStatusPresentation();
    applyPetMouseEventsPolicy();
    refreshPetShape();
    saveBehaviorSettings();
  });

  musicStatusOpacityInput?.addEventListener("input", () => {
    musicStatusOpacityPercent = normalizeMusicStatusOpacity(musicStatusOpacityInput.value);
    musicStatusOpacityInput.value = String(musicStatusOpacityPercent);
    setOutput(musicStatusOpacityOutput, musicStatusOpacityPercent);
    applyMusicStatusPresentation();
    saveBehaviorSettings();
  });

  window.addEventListener("beforeunload", () => {
    flushPendingSettings();
    unsubscribeSettingsChanged?.();
    unsubscribeSettingsChanged = null;
  });

  configureFocusSession({});

  function updateFocusPanel() {
    if (!focusPhaseEl || !focusRemainingEl) return;
    const snapshot = currentFocusSnapshot();
    const labels = {
      idle: "\u7a7a\u95f2",
      focus: "\u4e13\u6ce8\u4e2d",
      "short-break": "\u77ed\u4f11\u606f",
      "long-break": "\u957f\u4f11\u606f",
      "waiting-for-break": "\u7b49\u5f85\u4f11\u606f",
      "waiting-for-focus": "\u7b49\u5f85\u4e0b\u4e00\u8f6e",
    };
    const pausedLabel = snapshot.status === "paused" ? "\u5df2\u6682\u505c · " : "";
    focusPhaseEl.textContent = `${pausedLabel}${labels[snapshot.phase] || snapshot.phase}`;
    const total = Math.max(0, Math.ceil(snapshot.remainingMs / 1000));
    const mm = String(Math.floor(total / 60)).padStart(2, "0");
    const ss = String(total % 60).padStart(2, "0");
    focusRemainingEl.textContent = snapshot.status === "waiting" ? "\u5f85\u786e\u8ba4" : `${mm}:${ss}`;
    renderCompactFocusSummary();
    publishFocusLiveState();
    updateFocusIndicator();
  }

  function updateFocusIndicator() {
    if (!focusIndicator) return;
    const snapshot = currentFocusSnapshot();
    const phase = snapshot.phase;
    if (!focusIndicatorEnabled || focusDisplayMode !== "floating" || phase === "idle") {
      focusIndicator.hidden = true;
      focusIndicator.className = "focus-indicator";
      focusIndicator.innerHTML = "";
      setMusicStatus(musicStatusState, { playing: musicStatusPlaying });
      refreshPetShape();
      return;
    }
    const total = Math.max(0, Math.ceil(snapshot.remainingMs / 1000));
    const mm = String(Math.floor(total / 60)).padStart(2, "0");
    const ss = String(total % 60).padStart(2, "0");
    const isFocus = phase === "focus";
    const isBreak = phase === "short-break" || phase === "long-break";
    const isWaiting = snapshot.status === "waiting";
    const isPaused = snapshot.status === "paused";
    const icon = isWaiting ? "\u2713" : isFocus ? "T" : "B";
    const label = phase === "long-break"
      ? "\u957f\u4f11\u606f"
      : isBreak
        ? "\u4f11\u606f"
        : isWaiting
          ? "\u5f85\u786e\u8ba4"
          : "\u4e13\u6ce8";
    focusIndicator.className = `focus-indicator${isFocus ? " is-focus" : ""}${isBreak ? " is-break" : ""}${isPaused ? " is-paused" : ""}`;
    focusIndicator.innerHTML = `<span class="focus-indicator__icon">${icon}</span><span class="focus-indicator__label">${label}${isPaused ? "(\u5df2\u6682\u505c)" : ""}</span><span class="focus-indicator__time">${isWaiting ? `${snapshot.completedFocusRounds}/${snapshot.roundsBeforeLongBreak}` : `${mm}:${ss}`}</span>`;
    focusIndicator.hidden = false;
    if (focusIndicatorPosition) applyFocusIndicatorPosition();
    setMusicStatus(musicStatusState, { playing: musicStatusPlaying });
    requestAnimationFrame(refreshPetShape);
  }

  window.addEventListener("deskpet:shape-changed", () => {
    requestAnimationFrame(refreshPetShape);
  });

  setInterval(() => {
    focusSessionController?.tick();
    updateFocusPanel();
  }, 1000);

  window.deskpet.onCommand(runCommand);
  const volumeHost = document.querySelector("#music-status-volume");
  if (volumeHost && window.DeskpetMusicVolume) {
    volumeHost.innerHTML = window.DeskpetMusicVolume.markup({ compact: true });
    const cleanupVolume = window.DeskpetMusicVolume.mount(volumeHost, bridge, {
      applyAudio: window.DeskpetAudioPlayer?.setVolume,
      reportError: setMusicPlaybackStatus,
    });
    window.addEventListener("beforeunload", cleanupVolume, { once: true });
  }
  if (musicStatusBar && typeof ResizeObserver === "function") {
    const sizeObserver = new ResizeObserver(() => {
      applyMusicStatusPosition();
      requestAnimationFrame(refreshPetShape);
    });
    sizeObserver.observe(musicStatusBar);
    window.addEventListener("beforeunload", () => sizeObserver.disconnect(), { once: true });
  }
  unsubscribeSettingsChanged = window.deskpet.onSettingsChanged?.((nextSettings) => {
    applyPetSkin(nextSettings.petSkinId);
    applyFocusTaskSettingsSnapshot(nextSettings);
    publishFocusLiveState();
  }) || null;

  loadWidgetRuntime({});
  syncSettingsPanel();
  let startCollapsed = true;
  try {
    startCollapsed = window.localStorage.getItem("deskpet.musicStatusCollapsed") !== "false";
  } catch {}
  setMusicStatusCollapsed(startCollapsed);
  window.DeskpetMusicPlaybackService?.connectPlaybackState?.(bridge).then((state) => {
    if (!window.DeskpetAudioPlayer?.getState?.().source && !musicResumeRequest) showMusicStandby(state?.resume);
  }).catch(() => {});
  setMusicStatus("待命");
  renderFrame();
  scheduleFrames();
  scheduleBlink();
  scheduleIdleBehavior();
  startClockInterval();

  // Initial daily greeting + streak celebration. The welcome bubble shows
  // on every launch so the user always has visual feedback that the pet
  // is alive, even on the second launch of the same day. The first launch
  // of a new day also marks the daily greeting as delivered so we don't
  // re-fire the greeting logic in the same session.
  petState.dailyState.touch();
  if (dailyGreetingEnabled) {
    const hour = new Date().getHours();
    const isFirstGreetingToday = petState.dailyState.shouldGreet();
    showCustomBubble(moodBubbleApi.greetingTextForHour(hour), 4500);
    if (isFirstGreetingToday) {
      petState.dailyState.markGreeted();
      savePetState();
    }
  }
  const streakText = moodBubbleApi.streakTextForDays(petState.dailyState.snapshot().streakDays);
  if (streakText) {
    setTimeout(() => {
      showCustomBubble(streakText, 4500);
    }, 5200);
  }
})();






