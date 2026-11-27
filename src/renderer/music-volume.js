(function attachMusicVolume(root) {
  function speakerIcon() {
    return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H3v6h3l5 4z"/><path data-volume-on d="M15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/><path data-volume-off d="m16 9 5 6m0-6-5 6" hidden/>
    </svg>`;
  }

  function markup({ compact = false } = {}) {
    const controls = `<div class="music-volume${compact ? " music-volume--popover" : ""}" data-music-volume${compact ? ' id="desktop-volume-popover" hidden' : ""}>
      <button type="button" data-volume-mute aria-label="静音" title="静音" aria-pressed="false">
        ${speakerIcon()}
      </button>
      <input type="range" data-volume-level min="0" max="100" step="1" value="100" aria-label="应用内音乐音量">
      <output data-volume-value>100%</output>
    </div>`;
    return compact
      ? `<button class="music-volume__trigger" type="button" data-volume-trigger aria-label="音量" title="音量" aria-expanded="false" aria-controls="desktop-volume-popover">${speakerIcon()}</button>${controls}`
      : controls;
  }

  function mount(container, bridge, { applyAudio, reportError } = {}) {
    if (!container || !bridge?.setMusicVolume) return () => {};
    const level = container.querySelector("[data-volume-level]");
    const mute = container.querySelector("[data-volume-mute]");
    const output = container.querySelector("[data-volume-value]");
    const trigger = container.querySelector("[data-volume-trigger]");
    const popover = trigger && container.querySelector("[data-music-volume]");
    let settings = { musicVolumePercent: 100, musicMuted: false };
    let revision = 0;
    let received = false;
    let dead = false;
    let pending = false;
    function render() {
      const silenced = settings.musicMuted;
      const title = silenced ? "取消静音" : "静音";
      mute.setAttribute("aria-pressed", String(silenced));
      mute.setAttribute("aria-label", title);
      mute.title = title;
      for (const control of [mute, trigger].filter(Boolean)) {
        control.querySelector("[data-volume-on]").toggleAttribute("hidden", silenced);
        control.querySelector("[data-volume-off]").toggleAttribute("hidden", !silenced);
      }
      if (trigger) {
        const label = silenced ? "音量（已静音）" : `音量 ${settings.musicVolumePercent}%`;
        trigger.setAttribute("aria-label", label);
        trigger.title = label;
      }
      if (!level.matches(":active")) level.value = String(silenced ? 0 : settings.musicVolumePercent);
      output.textContent = `${level.value}%`;
    }
    function sync(next) {
      if (dead || !Number.isInteger(next?.musicVolumePercent)) return;
      settings = { musicVolumePercent: next.musicVolumePercent, musicMuted: next.musicMuted === true };
      applyAudio?.(settings.musicVolumePercent, settings.musicMuted);
      if (!pending) render();
    }
    async function change(patch) {
      const token = ++revision;
      pending = true;
      try {
        const result = await bridge.setMusicVolume(patch);
        if (token !== revision || dead) return;
        if (!result?.success) throw new Error("volume-save-failed");
        sync(result);
      } catch (_error) {
        if (token === revision && !dead) reportError?.("音量未能保存，请重试。");
      } finally {
        if (token === revision && !dead) { pending = false; render(); }
      }
    }
    const onInput = () => { output.textContent = `${level.value}%`; };
    const onChange = () => change({ percent: Number(level.value) });
    const onMute = () => change({ muted: !settings.musicMuted });
    const setOpen = (open) => {
      if (!popover) return;
      popover.hidden = !open;
      trigger.setAttribute("aria-expanded", String(open));
    };
    const onToggle = event => {
      const open = popover.hidden;
      setOpen(open);
      if (open && event.detail === 0) level.focus();
    };
    const onOutside = event => { if (!container.contains(event.target)) setOpen(false); };
    const onBlur = () => setOpen(false);
    const onEscape = event => {
      if (event.key === "Escape" && !popover.hidden) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        trigger.focus();
      }
    };
    const stopDrag = event => event.stopPropagation();
    container.addEventListener("pointerdown", stopDrag);
    level.addEventListener("input", onInput);
    level.addEventListener("change", onChange);
    mute.addEventListener("click", onMute);
    if (trigger) {
      trigger.addEventListener("click", onToggle);
      root.document.addEventListener("pointerdown", onOutside, true);
      container.addEventListener("keydown", onEscape);
      root.addEventListener("blur", onBlur);
    }
    const unsubscribe = bridge.onSettingsChanged?.(next => {
      if (!Number.isInteger(next?.musicVolumePercent)) return;
      received = true;
      sync(next);
    });
    bridge.getSettings?.().then(next => { if (!received) sync(next); }).catch(() => {});
    return () => {
      dead = true;
      unsubscribe?.();
      container.removeEventListener("pointerdown", stopDrag);
      level.removeEventListener("input", onInput);
      level.removeEventListener("change", onChange);
      mute.removeEventListener("click", onMute);
      if (trigger) {
        trigger.removeEventListener("click", onToggle);
        root.document.removeEventListener("pointerdown", onOutside, true);
        container.removeEventListener("keydown", onEscape);
        root.removeEventListener("blur", onBlur);
      }
    };
  }
  root.DeskpetMusicVolume = { markup, mount };
})(typeof window !== "undefined" ? window : globalThis);
