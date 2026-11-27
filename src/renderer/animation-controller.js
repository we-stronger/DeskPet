(function attachAnimationController(root) {
  const { frameAssetPath } = typeof module !== "undefined" && module.exports
    ? require("./action-config") : root.DeskpetActionConfig;
  class AnimationController {
    constructor({ actions, assetRoot, initialAction = "idle" }) {
      if (!actions || !actions[initialAction]) {
        throw new Error(`Unknown initial action: ${initialAction}`);
      }

      this.actions = actions;
      this.assetRoot = assetRoot.replace(/[\\/]$/, "");
      // -1 = playing intro frames (1..frames). >=0 = cycling through
      // loopFrames[index], used by actions that want to play the intro
      // once and then alternate a subset of frames forever (e.g. music:
      // play 1..6 once, then alternate 3 and 5).
      this.speedMultiplier = 1;
      this.start(initialAction);
    }

    start(action) {
      if (!this.actions[action]) {
        throw new Error(`Unknown action: ${action}`);
      }
      this.action = action;
      this.sequenceIndex = 0;
      this.frame = this.actions[action].sequence?.[0] || 1;
      this.loopFrameIndex = -1;
    }

    requestBlink() {
      if (this.action !== "idle") {
        return false;
      }
      this.start("blink");
      return true;
    }

    advance() {
      const config = this.actions[this.action];

      // Mode 1: cycling through the loopFrames array (post-intro loop)
      if (this.loopFrameIndex >= 0) {
        this.loopFrameIndex = (this.loopFrameIndex + 1) % config.loopFrames.length;
        this.frame = config.loopFrames[this.loopFrameIndex];
        return;
      }

      // Mode 2: playing intro frames 1..frames
      if (config.sequence && this.sequenceIndex + 1 < config.sequence.length) {
        this.frame = config.sequence[++this.sequenceIndex];
        return;
      }
      if (!config.sequence && this.frame < config.frames) {
        this.frame += 1;
        return;
      }

      // Just finished frame N. Decide what's next.
      if (config.loop && Array.isArray(config.loopFrames) && config.loopFrames.length > 0) {
        // Start cycling through loopFrames starting from index 0.
        this.loopFrameIndex = 0;
        this.frame = config.loopFrames[0];
        return;
      }

      if (config.loop) {
        this.sequenceIndex = 0;
        this.frame = config.sequence?.[0] || 1;
        return;
      }

      const completed = this.action;
      this.start(config.next || "idle");
      return { completed };
    }

    currentFramePath() {
      return frameAssetPath(this.assetRoot, this.actions[this.action], this.action, this.frame);
    }

    frameDelay() {
      if (this.currentFps() <= 0) return 0;
      const duration = this.actions[this.action].frameMs?.[this.frame];
      return duration ? duration / this.speedMultiplier : 1000 / this.currentFps();
    }

    setSpeedMultiplier(multiplier) {
      if (!Number.isFinite(multiplier) || multiplier < 0) {
        this.speedMultiplier = 1;
        return;
      }
      this.speedMultiplier = multiplier;
    }

    currentFps() {
      return this.actions[this.action].fps * this.speedMultiplier;
    }
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { AnimationController };
  }
  root.AnimationController = AnimationController;
})(typeof window !== "undefined" ? window : globalThis);
