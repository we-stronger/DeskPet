(function attachPetInteractionRuntime(root) {
  class PetInteractionRuntime {
    constructor({ drag, petState, focusPetBridge, currentFocusSnapshot = () => ({}), resolveAction = (result) => result?.type, resolveTapKind = () => "tap", onTap = () => {} } = {}) {
      this.drag = drag;
      this.petState = petState;
      this.focusPetBridge = focusPetBridge;
      this.currentFocusSnapshot = currentFocusSnapshot;
      this.resolveAction = resolveAction;
      this.resolveTapKind = resolveTapKind;
      this.onTap = onTap;
      this.dragging = false;
    }
    pointerDown(event) { return this.drag?.pointerDown?.(event); }
    pointerMove(event) {
      const result = this.drag?.pointerMove?.(event) || {};
      if (result.type === "drag-start" && !this.dragging) { this.dragging = true; this.focusPetBridge?.beginDrag?.(); }
      return result;
    }
    pointerUp(event) {
      const result = this.drag?.pointerUp?.(event) || {};
      const action = this.resolveAction(result);
      if (this.dragging || result.type === "drag-end") { this.dragging = false; this.focusPetBridge?.endDrag?.(this.currentFocusSnapshot()); return result; }
      if (action === "tap") {
        const wasSleeping = this.petState?.sleeping === true;
        const kind = this.resolveTapKind(event);
        const feedback = this.petState?.interact?.(kind);
        if (feedback) {
          const pose = wasSleeping ? "wake" : kind === "pet" ? "petting" : this.petState.combo?.() === 1 ? "tap" : feedback.action;
          this.onTap({ ...feedback, action: pose, ...(kind === "pet" ? { gesture: "pet" } : {}) });
          this.focusPetBridge?.requestInteraction?.({ action: pose });
        }
      }
      return result;
    }
    cancel() {
      const result = this.drag?.cancel?.();
      const wasDragging = this.dragging;
      this.dragging = false;
      if (wasDragging) this.focusPetBridge?.endDrag?.(this.currentFocusSnapshot());
      return result;
    }
  }
  const api = { PetInteractionRuntime };
  if (root) root.DeskpetPetInteractionRuntime = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
