(function attachWalkMovement(root) {
  class WalkMovement {
    constructor({ stepPx = 3, maxDistancePx = 96, direction = 1 } = {}) {
      this.stepPx = stepPx;
      this.maxDistancePx = maxDistancePx;
      this.walkDirection = direction < 0 ? -1 : 1;
      this.distancePx = 0;
      this.active = false;
    }

    start() {
      this.distancePx = 0;
      this.active = true;
      return { dx: 0, dy: 0, active: this.active };
    }

    step(weight = 1) {
      if (!this.active) {
        return { dx: 0, dy: 0, active: false };
      }

      const remaining = this.maxDistancePx - this.distancePx;
      const distance = Math.min(this.stepPx * weight, Math.max(0, remaining));
      const dx = distance * this.walkDirection;
      this.distancePx += distance;
      this.active = this.distancePx < this.maxDistancePx;
      return { dx, dy: 0, active: this.active };
    }

    direction() {
      return this.walkDirection;
    }

    turnAround() {
      this.walkDirection *= -1;
      return this.walkDirection;
    }

    stop() {
      this.active = false;
      return { dx: 0, dy: 0, active: false };
    }
  }

  class WalkMovementRunner {
    constructor({
      movement = new WalkMovement(),
      moveBy,
    }) {
      this.movement = movement;
      this.moveBy = moveBy;
      this.generation = 0;
    }

    start() {
      this.stop();
      this.movement.start();
    }

    async stepFrame(weight, scale = 1) {
      const generation = this.generation;
      const result = this.movement.step(weight);
      if (!result.dx) return result;
      let move;
      try {
        move = await this.moveBy(Math.sign(result.dx) * Math.max(1, Math.round(Math.abs(result.dx) * scale)), 0);
      } catch (_error) {
        if (generation === this.generation) this.stop();
        return { ...result, active: false };
      }
      if (generation !== this.generation) return { ...result, active: false };
      if (move?.blockedX) {
        this.movement.turnAround();
        this.stop();
        return { ...result, active: false, turned: true };
      }
      if (move?.skipped) this.stop();
      return { ...result, active: result.active && !move?.skipped, skipped: Boolean(move?.skipped) };
    }

    stop() {
      this.generation += 1;
      this.movement.stop();
    }

    direction() {
      return this.movement.direction();
    }
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { WalkMovement, WalkMovementRunner };
  }
  root.WalkMovementRunner = WalkMovementRunner;
  root.WalkMovement = WalkMovement;
})(typeof window !== "undefined" ? window : globalThis);
