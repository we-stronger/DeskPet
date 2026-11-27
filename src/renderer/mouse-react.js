(function attachMouseReact(root) {
  class MouseReact {
    constructor({
      cooldownMs = 20000,
      shortHoverMs = 500,
      longHoverMs = 2400,
      now = () => Date.now(),
    } = {}) {
      this.cooldownMs = cooldownMs;
      this.longHoverMs = longHoverMs;
      this.shortHoverMs = shortHoverMs;
      this.now = now;
      this.reset();
    }

    reset() {
      this._lastReactionAt = Number.NEGATIVE_INFINITY;
      this.leave();
    }

    enter() {
      if (this._firstSeenAt === null) this._firstSeenAt = this.now();
    }

    leave() {
      this._firstSeenAt = null;
      this._phase = 0;
    }

    poll({ mood = 50 } = {}) {
      const t = this.now();
      if (this._firstSeenAt === null || this._phase === 2) return null;
      const elapsed = t - this._firstSeenAt;
      if (this._phase === 0 && t - this._lastReactionAt < this.cooldownMs) return null;
      if (elapsed >= this.longHoverMs) {
        this._lastReactionAt = t;
        this._phase = 2;
        const tone = mood >= 70 ? "happy" : mood <= 30 ? "pout" : "neutral";
        return { kind: "escalate", tone };
      }
      if (elapsed >= this.shortHoverMs && this._phase === 0) {
        this._phase = 1;
        this._lastReactionAt = t;
        return { kind: "notice" };
      }
      return null;
    }
  }

  const api = { MouseReact };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.DeskpetMouseReact = api;
})(typeof window !== "undefined" ? window : globalThis);
