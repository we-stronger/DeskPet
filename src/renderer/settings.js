// Settings window logic. Loads the current settings (via the IPC bridge
// exposed in preload.js) and dispatches save events back through the
// same bridge. Kept dependency-free — no framework, no bundler.
//
// Three tabs:
//   appearance — size/speed/opacity (auto-saves on slider release)
//   focus      — focus/break durations in minutes (auto-saves on change)
//   llm        — ZhipuAI / GLM credentials (explicit save button so we
//                never silently overwrite a working API key)

(function () {
  const bridge = window.deskpet;
  const statusEl = document.getElementById("settings-status");
  const feedbackHost = document.querySelector("[data-operation-feedback]");
  const feedback = typeof window.OperationFeedback === "function"
    ? new window.OperationFeedback({ host: feedbackHost })
    : null;
  let statusRevision = 0;
  if (statusEl) {
    statusEl.hidden = Boolean(feedback);
    statusEl.setAttribute("aria-live", feedback ? "off" : "polite");
  }

  function setStatus(message, tone) {
    statusRevision += 1;
    const revision = statusRevision;
    if (statusEl) {
      statusEl.textContent = message || "";
      if (tone) statusEl.dataset.tone = tone;
      else delete statusEl.dataset.tone;
    }

    if (!message) {
      feedback?.clear();
    } else if (tone === "success") {
      feedback?.success(message);
    } else if (tone === "error") {
      feedback?.error(message);
    } else if (tone === "info" && /^(正在|准备)/.test(message)) {
      feedback?.pending(message);
    } else {
      feedback?.info(message);
    }

    if (statusEl && message && tone === "success") {
      setTimeout(() => {
        if (statusRevision === revision && statusEl.textContent === message) {
          statusEl.textContent = "";
          delete statusEl.dataset.tone;
        }
      }, 1800);
    }
  }

  // ---- tab switching ---------------------------------------------------

  const tabs = Array.from(document.querySelectorAll(".settings-window__tab"));
  const panels = Array.from(document.querySelectorAll(".settings-window__panel"));
  const tabList = document.querySelector(".settings-window__nav");
  const compactNavigation = typeof window.matchMedia === "function"
    ? window.matchMedia("(max-width: 560px)")
    : null;

  function syncTabOrientation(matches = compactNavigation?.matches === true) {
    tabList?.setAttribute("aria-orientation", matches ? "horizontal" : "vertical");
  }

  syncTabOrientation();
  compactNavigation?.addEventListener?.("change", (event) => syncTabOrientation(event.matches));

  function showTab(name, { moveFocus = false } = {}) {
    const activeTab = tabs.find((tab) => tab.dataset.tab === name) || tabs[0];
    if (!activeTab) return;

    tabs.forEach((tab) => {
      const active = tab === activeTab;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
      tab.tabIndex = active ? 0 : -1;
    });
    panels.forEach((panel) => {
      const active = panel.dataset.panel === activeTab.dataset.tab;
      panel.classList.toggle("is-active", active);
      panel.hidden = !active;
    });
    if (moveFocus) activeTab.focus();
  }
  window.addEventListener?.("beforeunload", bridge.onShowAiSettings?.(() => showTab("llm", { moveFocus: true })) || (() => {}));
  window.addEventListener?.("beforeunload", bridge.onShowPetSettings?.(() => showTab("appearance", { moveFocus: true })) || (() => {}));

  function bindDataAction(id, run, success) {
    const button = document.getElementById(id);
    button?.addEventListener("click", async () => {
      if (button.disabled) return;
      button.disabled = true;
      try {
        const result = await run();
        if (result?.error === "cancelled") return;
        if (result?.success) setStatus(success, "success");
        else setStatus({
          "invalid-backup": "这个文件不是有效的 DeskPet 备份。",
          "active-session": "请先暂停音乐并结束本轮专注，再恢复备份。",
          busy: "已有文件对话框打开。",
        }[result?.error] || "操作失败，请重试。", "error");
      } catch {
        setStatus("操作失败，请重试。", "error");
      } finally { button.disabled = false; }
    });
  }
  bindDataAction("settings-open-data-directory", () => bridge.openDataDirectory(), "已打开数据目录");
  bindDataAction("settings-export-data", () => bridge.exportDataBackup(), "已导出备份");
  bindDataAction("settings-restore-data", async () => {
    const result = await bridge.previewDataBackup();
    if (!result?.success) return result;
    const { exportedAt, tasks, focusRecords, queue, history } = result.summary;
    const date = exportedAt ? new Date(exportedAt).toLocaleString("zh-CN") : "未知";
    if (!window.confirm(`备份时间：${date}\n任务 ${tasks} 项，专注记录 ${focusRecords} 条，播放队列 ${queue} 首，播放历史 ${history} 条。\n\n确认替换这些本地数据并重启？`)) {
      return { success: false, error: "cancelled" };
    }
    return bridge.restoreDataBackup();
  }, "即将重启并恢复备份");

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => showTab(tab.dataset.tab));
    tab.addEventListener("keydown", (event) => {
      const currentIndex = tabs.indexOf(tab);
      let targetIndex = currentIndex;

      const horizontal = tabList?.getAttribute("aria-orientation") === "horizontal";
      if ((horizontal && event.key === "ArrowLeft") || (!horizontal && event.key === "ArrowUp")) {
        targetIndex = (currentIndex - 1 + tabs.length) % tabs.length;
      } else if ((horizontal && event.key === "ArrowRight") || (!horizontal && event.key === "ArrowDown")) {
        targetIndex = (currentIndex + 1) % tabs.length;
      } else if (event.key === "Home") {
        targetIndex = 0;
      } else if (event.key === "End") {
        targetIndex = tabs.length - 1;
      } else if (event.key !== "Enter" && event.key !== " ") {
        return;
      }

      event.preventDefault();
      showTab(tabs[targetIndex].dataset.tab, { moveFocus: true });
    });
  });

  async function openMusicSurface(button, { successMessage, errorMessage, successTone = "info", view = "search" }) {
    if (button) {
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
    }
    setStatus("正在打开音乐面板…", "info");
    try {
      if (!bridge || typeof bridge.openMusicWindow !== "function") {
        throw new Error("music bridge unavailable");
      }
      const result = await bridge.openMusicWindow({ view });
      if (!result || result.success !== true) {
        throw new Error(result?.error || "music window did not confirm success");
      }
      setStatus(successMessage, successTone);
      return result;
    } catch (_error) {
      setStatus(errorMessage, "error");
      return null;
    } finally {
      if (button) {
        button.disabled = false;
        button.setAttribute("aria-busy", "false");
      }
    }
  }

  const openMusicButton = document.getElementById("settings-open-music");
  const openQueueButton = document.getElementById("settings-open-queue");
  const openHistoryButton = document.getElementById("settings-open-history");
  const openFocusCenterButton = document.getElementById("settings-open-focus-center");

  openMusicButton?.addEventListener("click", () => openMusicSurface(openMusicButton, {
    successMessage: "音乐面板已打开。",
    errorMessage: "音乐面板打开失败。",
    successTone: "success",
  }));
  openQueueButton?.addEventListener("click", () => openMusicSurface(openQueueButton, {
    view: "queue",
    successMessage: "播放队列已打开。",
    errorMessage: "音乐面板打开失败，请稍后重试。",
  }));
  openHistoryButton?.addEventListener("click", () => openMusicSurface(openHistoryButton, {
    view: "history",
    successMessage: "播放历史已打开。",
    errorMessage: "音乐面板打开失败，请稍后重试。",
  }));
  openFocusCenterButton?.addEventListener("click", async () => {
    openFocusCenterButton.disabled = true;
    openFocusCenterButton.setAttribute("aria-busy", "true");
    setStatus("正在打开专注中心…", "info");
    try {
      if (!bridge || typeof bridge.openFocusCenter !== "function") {
        throw new Error("focus center bridge unavailable");
      }
      const result = await bridge.openFocusCenter({});
      if (!result || result.success !== true) {
        throw new Error(result?.error || "focus center did not confirm success");
      }
      setStatus("专注中心已打开。", "success");
    } catch (_error) {
      setStatus("专注中心打开失败。", "error");
    } finally {
      openFocusCenterButton.disabled = false;
      openFocusCenterButton.setAttribute("aria-busy", "false");
    }
  });
  document.getElementById("settings-clear-history")?.addEventListener("click", async (event) => {
    if (!window.confirm("确定清空全部播放历史吗？")) return;
    const button = event.currentTarget;
    button.disabled = true;
    setStatus("正在清空播放历史…", "info");
    try {
      const result = bridge && typeof bridge.clearMusicHistory === "function"
        ? await bridge.clearMusicHistory().catch(() => null)
        : null;
      setStatus(result && result.success ? "播放历史已清空。" : "播放历史清空失败。", result && result.success ? "success" : "error");
    } finally {
      button.disabled = false;
    }
  });
  document.getElementById("settings-clear-chat-summary")?.addEventListener("click", async (event) => {
    if (!window.confirm("确定清空聊天摘要吗？")) return;
    const button = event.currentTarget;
    button.disabled = true;
    setStatus("正在清空聊天摘要…", "info");
    try {
      const result = bridge && typeof bridge.clearChatMemorySummary === "function"
        ? await bridge.clearChatMemorySummary().catch(() => null)
        : null;
      setStatus(result && result.success ? "聊天摘要已清空。" : "聊天摘要清空失败。", result && result.success ? "success" : "error");
    } finally {
      button.disabled = false;
    }
  });

  // ---- load + save helpers --------------------------------------------

  let cachedSettings = null;
  let lastSaveError = "";

  function clampInt(value, fallback, min, max) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  }

  function responseError(response) {
    if (!response || typeof response !== "object" || response.success !== false) return "";
    return String(response.error || response.message || "IPC 操作失败").slice(0, 120);
  }

  function setControlPending(control, pending) {
    if (!control) return;
    control.disabled = pending;
    control.setAttribute("aria-busy", pending ? "true" : "false");
  }

  async function loadSettings() {
    if (!bridge || typeof bridge.getSettings !== "function") {
      setStatus("无法读取设置（bridge 不可用）", "error");
      return null;
    }
    try {
      const settings = await bridge.getSettings();
      const error = responseError(settings);
      if (error) throw new Error(error);
      cachedSettings = settings || {};
      return cachedSettings;
    } catch (error) {
      setStatus(`无法读取设置：${(error && error.message) || "未知错误"}`, "error");
      return null;
    }
  }

  async function saveSettings(patch) {
    lastSaveError = "";
    if (!bridge || typeof bridge.updateSettings !== "function") {
      lastSaveError = "bridge 不可用";
      return null;
    }
    try {
      const updated = await bridge.updateSettings(patch || {});
      const error = responseError(updated);
      if (error) {
        lastSaveError = error === "secure-storage-unavailable" ? "系统安全存储暂不可用，密钥未保存" : error;
        return null;
      }
      cachedSettings = updated || cachedSettings;
      return updated;
    } catch (error) {
      lastSaveError = (error && error.message) || "未知错误";
      return null;
    }
  }

  async function saveWithFeedback(patch, {
    pendingMessage = "正在保存…",
    successMessage = "已保存",
    errorMessage = "保存失败",
  } = {}) {
    setStatus(pendingMessage, "info");
    const updated = await saveSettings(patch);
    setStatus(
      updated ? successMessage : `${errorMessage}${lastSaveError ? `：${lastSaveError}` : ""}`,
      updated ? "success" : "error",
    );
    return updated;
  }

  // ---- appearance tab -------------------------------------------------
  const petList = document.getElementById("pet-library-list");
  const petImport = document.getElementById("pet-library-import");
  let petActionPending = false;

  function markSelectedPet(id) {
    petList?.querySelectorAll("[data-pet-select]").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.petSelect === id));
    });
  }

  async function loadPetLibrary() {
    if (!petList || !bridge?.listPetSkins) return false;
    const result = await bridge.listPetSkins().catch(() => null);
    if (!result?.success) return false;
    const cards = result.pets.map(item => {
      const card = document.createElement("div");
      card.className = "pet-library__item";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pet-library__choice";
      button.dataset.petSelect = item.id;
      const preview = document.createElement("span");
      preview.className = "pet-library__preview";
      const image = document.createElement("img");
      image.alt = "";
      image.loading = "lazy";
      if (item.preview) image.src = item.preview;
      else bridge.getPetImage(item.id).then(src => { if (src) image.src = src; }).catch(() => {});
      const name = document.createElement("span");
      name.textContent = item.name;
      name.title = item.name;
      preview.append(image);
      button.append(preview, name);
      card.append(button);
      if (item.custom) {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "pet-library__remove";
        remove.dataset.petRemove = item.id;
        remove.dataset.petName = item.name;
        const label = `移除 ${item.name}`;
        remove.setAttribute("aria-label", label);
        remove.title = label;
        remove.textContent = "×";
        card.append(remove);
      }
      return card;
    });
    petList.replaceChildren(...cards);
    markSelectedPet(result.selectedId);
    return true;
  }

  async function runPetLibraryAction(action, { refresh = false, done = "已切换宠物" } = {}) {
    if (petActionPending) return;
    petActionPending = true;
    petImport.disabled = true;
    petList.setAttribute("aria-busy", "true");
    try {
      const result = await action();
      if (result?.error === "cancelled") return;
      if (!result?.success) {
        const messages = {
          "invalid-image": "请选择非空白的 PNG（不超过 2048 × 2048 像素、8 MB）。",
          "library-full": "最多可导入 24 个宠物，请先移除不再使用的图片。",
          "pet-not-found": "找不到这个宠物，请刷新设置窗口。",
        };
        setStatus(messages[result?.error] || "宠物操作失败，请重试。", "error");
        return;
      }
      if (refresh) await loadPetLibrary();
      else markSelectedPet(result.selectedId);
      setStatus(done, "success");
    } catch {
      setStatus("宠物操作失败，请重试。", "error");
    } finally {
      petActionPending = false;
      petImport.disabled = false;
      petList.removeAttribute("aria-busy");
    }
  }

  petImport?.addEventListener("click", () => runPetLibraryAction(() => bridge.importPetSkin(), {
    refresh: true, done: "已导入并切换宠物",
  }));
  petList?.addEventListener("click", (event) => {
    const select = event.target.closest("[data-pet-select]");
    if (select && select.getAttribute("aria-pressed") !== "true") {
      runPetLibraryAction(() => bridge.selectPetSkin(select.dataset.petSelect));
    }
    const remove = event.target.closest("[data-pet-remove]");
    if (remove && !petActionPending && window.confirm(`从宠物库移除「${remove.dataset.petName}」？`)) {
      runPetLibraryAction(() => bridge.removePetSkin(remove.dataset.petRemove), { refresh: true, done: "已移除宠物" })
        .then(() => petImport.focus());
    }
  });
  if (petList && bridge?.listPetSkins) {
    loadPetLibrary().then(ok => { if (!ok) setStatus("未能读取宠物库。", "error"); });
    const unsubscribePet = bridge.onSettingsChanged?.(next => {
      if (typeof next?.petSkinId === "string") markSelectedPet(next.petSkinId);
    });
    if (unsubscribePet) window.addEventListener("beforeunload", unsubscribePet, { once: true });
  }

  function bindSlider(inputId, valueId, key, min, max, fallback) {
    const input = document.getElementById(inputId);
    const valueEl = document.getElementById(valueId);
    if (!input) return;
    const apply = (raw) => {
      const n = clampInt(raw, fallback, min, max);
      if (valueEl) valueEl.textContent = `${n}%`;
      input.value = String(n);
      return n;
    };
    input.addEventListener("input", () => {
      apply(input.value);
    });
    input.addEventListener("change", async () => {
      const n = apply(input.value);
      await saveWithFeedback({ [key]: n });
    });
    return apply;
  }

  const applySize = bindSlider("settings-size", "settings-size-value", "sizePercent", 40, 200, 100);
  const applySpeed = bindSlider("settings-speed", "settings-speed-value", "speedPercent", 20, 200, 100);
  const applyOpacity = bindSlider("settings-opacity", "settings-opacity-value", "opacityPercent", 20, 100, 100);
  const lyricColorInput = document.getElementById("settings-lyric-color");
  const lyricColorValue = document.getElementById("settings-lyric-color-value");
  const lyricSizeInput = document.getElementById("settings-lyric-size");
  const lyricSizeValue = document.getElementById("settings-lyric-size-value");
  const controlSizeInput = document.getElementById("settings-control-size");
  const controlSizeValue = document.getElementById("settings-control-size-value");

  function normalizeLyricColor(value) {
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value.trim())
      ? value.trim()
      : "#243044";
  }

  function currentLyricStylePatch(extra = {}) {
    const current = (cachedSettings && cachedSettings.musicLyricStyle) || {};
    return {
      musicLyricStyle: {
        color: normalizeLyricColor(lyricColorInput ? lyricColorInput.value : current.color),
        fontSize: clampInt(
          extra.fontSize ?? current.fontSize,
          12,
          10,
          22,
        ),
        controlSize: clampInt(
          extra.controlSize ?? current.controlSize,
          31,
          24,
          44,
        ),
        ...extra,
      },
    };
  }

  if (lyricColorInput) {
    lyricColorInput.addEventListener("input", () => {
      const color = normalizeLyricColor(lyricColorInput.value);
      lyricColorInput.value = color;
      if (lyricColorValue) lyricColorValue.textContent = color;
    });
    lyricColorInput.addEventListener("change", async () => {
      const color = normalizeLyricColor(lyricColorInput.value);
      if (lyricColorValue) lyricColorValue.textContent = color;
      await saveWithFeedback(currentLyricStylePatch({ color }));
    });
  }

  if (lyricSizeInput) {
    lyricSizeInput.addEventListener("input", () => {
      const fontSize = clampInt(lyricSizeInput.value, 12, 10, 22);
      lyricSizeInput.value = String(fontSize);
      if (lyricSizeValue) lyricSizeValue.textContent = `${fontSize}px`;
    });
    lyricSizeInput.addEventListener("change", async () => {
      const fontSize = clampInt(lyricSizeInput.value, 12, 10, 22);
      lyricSizeInput.value = String(fontSize);
      if (lyricSizeValue) lyricSizeValue.textContent = `${fontSize}px`;
      await saveWithFeedback(currentLyricStylePatch({ fontSize }));
    });
  }

  if (controlSizeInput) {
    controlSizeInput.addEventListener("input", () => {
      const controlSize = clampInt(controlSizeInput.value, 31, 24, 44);
      controlSizeInput.value = String(controlSize);
      if (controlSizeValue) controlSizeValue.textContent = `${controlSize}px`;
    });
    controlSizeInput.addEventListener("change", async () => {
      const controlSize = clampInt(controlSizeInput.value, 31, 24, 44);
      controlSizeInput.value = String(controlSize);
      if (controlSizeValue) controlSizeValue.textContent = `${controlSize}px`;
      await saveWithFeedback(currentLyricStylePatch({ controlSize }));
    });
  }

  // ---- focus tab ------------------------------------------------------

  function bindNumber(inputId, key, min, max, fallback, onSaved) {
    const input = document.getElementById(inputId);
    if (!input) return;
    const apply = (raw) => {
      const n = clampInt(raw, fallback, min, max);
      input.value = String(n);
      return n;
    };
    input.addEventListener("change", async () => {
      if (input.disabled) return;
      const previous = clampInt(cachedSettings?.[key], fallback, min, max);
      const n = apply(input.value);
      setControlPending(input, true);
      try {
        const updated = await saveWithFeedback({ [key]: n });
        if (!updated) apply(previous);
        else if (typeof onSaved === "function") onSaved(updated);
      } finally {
        setControlPending(input, false);
      }
    });
    return apply;
  }

  const applyFocusMin = bindNumber("settings-focus-min", "focusDurationMinutes", 1, 180, 25);
  const applyBreakMin = bindNumber("settings-break-min", "breakDurationMinutes", 1, 60, 5);
  const applyLongBreakMin = bindNumber("settings-long-break-min", "longBreakDurationMinutes", 1, 120, 15);
  const applyFocusRounds = bindNumber("settings-focus-rounds", "focusRoundsBeforeLongBreak", 1, 12, 4);
  const applyFocusDailyGoal = bindNumber("settings-focus-daily-goal", "focusDailyGoalMinutes", 1, 720, 100);
  const clockOpacityInput = document.getElementById("settings-clock-opacity");
  const clockOpacityValue = document.getElementById("settings-clock-opacity-value");
  const autoBehaviorInput = document.getElementById("settings-auto-behavior");
  const autoWalkInput = document.getElementById("settings-auto-walk");
  const mouseReactInput = document.getElementById("settings-mouse-react");
  const dailyGreetingInput = document.getElementById("settings-daily-greeting");
  const focusNotificationsInput = document.getElementById("settings-focus-notifications");
  const focusSoundInput = document.getElementById("settings-focus-sound");
  const focusPetReactionsInput = document.getElementById("settings-focus-pet-reactions");
  const focusConfirmInterruptInput = document.getElementById("settings-focus-confirm-interrupt");
  const focusAutoBreaksInput = document.getElementById("settings-focus-auto-breaks");
  const focusAutoFocusInput = document.getElementById("settings-focus-auto-focus");
  const clockDisplayModeInput = document.getElementById("settings-clock-display-mode");
  const focusDisplayModeInput = document.getElementById("settings-focus-display-mode");
  const clockEnabledInput = document.getElementById("settings-clock-enabled");
  const focusIndicatorEnabledInput = document.getElementById("settings-focus-indicator-enabled");
  const petClickThroughInput = document.getElementById("settings-pet-click-through");
  const musicStatusClickThroughInput = document.getElementById("settings-music-status-click-through");
  const musicStatusOpacityInput = document.getElementById("settings-music-status-opacity");
  const musicStatusOpacityValue = document.getElementById("settings-music-status-opacity-value");
  const resetWidgetPositionsButton = document.getElementById("settings-reset-widget-positions");

  function normalizeWidgetDisplayMode(value) {
    return value === "music" || value === "hidden" ? value : "floating";
  }

  function bindSelect(input, key, normalize) {
    if (!input) return;
    input.addEventListener("change", async () => {
      if (input.disabled) return;
      const previous = normalize(cachedSettings?.[key]);
      const value = normalize(input.value);
      input.value = value;
      setControlPending(input, true);
      try {
        const updated = await saveWithFeedback({ [key]: value });
        if (!updated) input.value = previous;
      } finally {
        setControlPending(input, false);
      }
    });
  }

  function bindCheckbox(input, key, fallback = false) {
    if (!input) return;
    input.addEventListener("change", async () => {
      if (input.disabled) return;
      const previous = typeof cachedSettings?.[key] === "boolean"
        ? cachedSettings[key]
        : fallback;
      const value = input.checked;
      setControlPending(input, true);
      try {
        const updated = await saveWithFeedback({ [key]: value });
        if (!updated) input.checked = previous;
      } finally {
        setControlPending(input, false);
      }
    });
  }

  bindSelect(clockDisplayModeInput, "clockDisplayMode", normalizeWidgetDisplayMode);
  bindSelect(focusDisplayModeInput, "focusDisplayMode", normalizeWidgetDisplayMode);
  bindCheckbox(clockEnabledInput, "clockEnabled", true);
  bindCheckbox(focusIndicatorEnabledInput, "focusIndicatorEnabled", true);
  bindCheckbox(petClickThroughInput, "petClickThroughEnabled", false);
  bindCheckbox(musicStatusClickThroughInput, "musicStatusClickThroughEnabled", false);
  bindCheckbox(autoBehaviorInput, "autoBehaviorEnabled", true);
  bindCheckbox(autoWalkInput, "autoWalkEnabled", true);
  bindCheckbox(mouseReactInput, "mouseReactEnabled", true);
  bindCheckbox(dailyGreetingInput, "dailyGreetingEnabled", true);
  bindCheckbox(focusNotificationsInput, "focusNotificationsEnabled", true);
  bindCheckbox(focusSoundInput, "focusSoundEnabled", false);
  bindCheckbox(focusPetReactionsInput, "focusPetReactionsEnabled", true);
  bindCheckbox(focusConfirmInterruptInput, "focusConfirmInterrupt", true);
  bindCheckbox(focusAutoBreaksInput, "focusAutoStartBreaks", false);
  bindCheckbox(focusAutoFocusInput, "focusAutoStartFocus", false);

  if (clockOpacityInput) {
    const applyClockOpacity = (raw) => {
      const value = clampInt(raw, 100, 20, 100);
      clockOpacityInput.value = String(value);
      if (clockOpacityValue) clockOpacityValue.textContent = `${value}%`;
      return value;
    };
    clockOpacityInput.addEventListener("input", () => applyClockOpacity(clockOpacityInput.value));
    clockOpacityInput.addEventListener("change", async () => {
      const value = applyClockOpacity(clockOpacityInput.value);
      await saveWithFeedback({ clockOpacityPercent: value });
    });
  }

  resetWidgetPositionsButton?.addEventListener("click", async () => {
    await saveWithFeedback({
      musicPanelPosition: null,
      clockPosition: null,
      focusIndicatorPosition: null,
      musicStatusPosition: null,
    }, {
      pendingMessage: "正在重置组件位置…",
      successMessage: "组件位置已重置",
      errorMessage: "组件位置重置失败",
    });
  });

  if (musicStatusOpacityInput) {
    const applyMusicStatusOpacity = (raw) => {
      const value = clampInt(raw, 100, 20, 100);
      musicStatusOpacityInput.value = String(value);
      if (musicStatusOpacityValue) musicStatusOpacityValue.textContent = `${value}%`;
      return value;
    };
    musicStatusOpacityInput.addEventListener("input", () => {
      applyMusicStatusOpacity(musicStatusOpacityInput.value);
    });
    musicStatusOpacityInput.addEventListener("change", async () => {
      const value = applyMusicStatusOpacity(musicStatusOpacityInput.value);
      await saveWithFeedback({ musicStatusOpacityPercent: value });
    });
  }

  // ---- AI tab ---------------------------------------------------------

  const apiKeyInput = document.getElementById("settings-llm-apikey");
  const apiKeyToggle = document.getElementById("settings-llm-apikey-toggle");
  const modelInput = document.getElementById("settings-llm-model");
  const endpointInput = document.getElementById("settings-llm-endpoint");
  const promptInput = document.getElementById("settings-llm-prompt");
  const promptReset = document.getElementById("settings-llm-prompt-reset");
  const saveLlmButton = document.getElementById("settings-llm-save");
  const clearLlmButton = document.getElementById("settings-llm-clear");

  const DEFAULT_LLM = {
    model: "glm-4-flash",
    endpoint: "https://open.bigmodel.cn/api/paas/v4",
    systemPrompt: "",
  };

  if (apiKeyToggle && apiKeyInput) {
    apiKeyToggle.addEventListener("click", () => {
      apiKeyInput.type = apiKeyInput.type === "password" ? "text" : "password";
    });
  }

  if (promptReset && promptInput) {
    promptReset.addEventListener("click", () => {
      promptInput.value = "";
    });
  }

  function updateLlmCredentialField(llm) {
    apiKeyInput.value = "";
    apiKeyInput.type = "password";
    apiKeyInput.placeholder = llm?.hasApiKey ? "已保存 · 输入可替换" : "输入 API Key";
    clearLlmButton.disabled = !llm?.hasApiKey;
  }

  async function saveLlm({ clear = false } = {}) {
    saveLlmButton.disabled = true;
    clearLlmButton.disabled = true;
    try {
      const model = (modelInput && modelInput.value ? modelInput.value : "").trim() || DEFAULT_LLM.model;
      const endpoint = (endpointInput.value || "").trim() || DEFAULT_LLM.endpoint;
      const systemPrompt = promptInput.value || "";
      const apiKey = (apiKeyInput.value || "").trim();
      const updated = await saveWithFeedback({
        llm: { model, endpoint, systemPrompt, ...(clear ? { apiKey: "" } : apiKey ? { apiKey } : {}) },
      }, {
        pendingMessage: "正在保存 AI 设置…",
        successMessage: "AI 设置已保存",
        errorMessage: "AI 设置保存失败",
      });
      if (updated) updateLlmCredentialField(updated.llm);
    } finally {
      saveLlmButton.disabled = false;
      clearLlmButton.disabled = !cachedSettings?.llm?.hasApiKey;
    }
  }
  saveLlmButton?.addEventListener("click", () => saveLlm());
  clearLlmButton?.addEventListener("click", () => {
    if (window.confirm("清除已保存的 API Key？")) saveLlm({ clear: true });
  });

  // ---- initial populate ----------------------------------------------

  (async () => {
    const settings = await loadSettings();
    if (!settings) return;

    if (applySize) applySize(settings.sizePercent);
    if (applySpeed) applySpeed(settings.speedPercent);
    if (applyOpacity) applyOpacity(settings.opacityPercent);
    const lyricStyle = settings.musicLyricStyle || { color: "#243044", fontSize: 12, controlSize: 31 };
    const lyricColor = normalizeLyricColor(lyricStyle.color);
    const lyricFontSize = clampInt(lyricStyle.fontSize, 12, 10, 22);
    const controlSize = clampInt(lyricStyle.controlSize, 31, 24, 44);
    if (lyricColorInput) lyricColorInput.value = lyricColor;
    if (lyricColorValue) lyricColorValue.textContent = lyricColor;
    if (lyricSizeInput) lyricSizeInput.value = String(lyricFontSize);
    if (lyricSizeValue) lyricSizeValue.textContent = `${lyricFontSize}px`;
    if (controlSizeInput) controlSizeInput.value = String(controlSize);
    if (controlSizeValue) controlSizeValue.textContent = `${controlSize}px`;
    if (applyFocusMin) applyFocusMin(settings.focusDurationMinutes);
    if (applyBreakMin) applyBreakMin(settings.breakDurationMinutes);
    if (applyLongBreakMin) applyLongBreakMin(settings.longBreakDurationMinutes);
    if (applyFocusRounds) applyFocusRounds(settings.focusRoundsBeforeLongBreak);
    if (applyFocusDailyGoal) applyFocusDailyGoal(settings.focusDailyGoalMinutes);
    if (clockOpacityInput) {
      const opacity = clampInt(settings.clockOpacityPercent, 100, 20, 100);
      clockOpacityInput.value = String(opacity);
      if (clockOpacityValue) clockOpacityValue.textContent = `${opacity}%`;
    }
    if (clockDisplayModeInput) clockDisplayModeInput.value = normalizeWidgetDisplayMode(settings.clockDisplayMode);
    if (focusDisplayModeInput) focusDisplayModeInput.value = normalizeWidgetDisplayMode(settings.focusDisplayMode);
    if (clockEnabledInput) clockEnabledInput.checked = settings.clockEnabled !== false;
    if (focusIndicatorEnabledInput) focusIndicatorEnabledInput.checked = settings.focusIndicatorEnabled !== false;
    if (focusNotificationsInput) focusNotificationsInput.checked = settings.focusNotificationsEnabled !== false;
    if (focusSoundInput) focusSoundInput.checked = settings.focusSoundEnabled === true;
    if (focusPetReactionsInput) focusPetReactionsInput.checked = settings.focusPetReactionsEnabled !== false;
    if (focusConfirmInterruptInput) focusConfirmInterruptInput.checked = settings.focusConfirmInterrupt !== false;
    if (focusAutoBreaksInput) focusAutoBreaksInput.checked = settings.focusAutoStartBreaks === true;
    if (focusAutoFocusInput) focusAutoFocusInput.checked = settings.focusAutoStartFocus === true;
    if (petClickThroughInput) petClickThroughInput.checked = settings.petClickThroughEnabled === true;
    if (musicStatusClickThroughInput) musicStatusClickThroughInput.checked = settings.musicStatusClickThroughEnabled === true;
    if (musicStatusOpacityInput) {
      const opacity = clampInt(settings.musicStatusOpacityPercent, 100, 20, 100);
      musicStatusOpacityInput.value = String(opacity);
      if (musicStatusOpacityValue) musicStatusOpacityValue.textContent = `${opacity}%`;
    }
    if (autoBehaviorInput) autoBehaviorInput.checked = settings.autoBehaviorEnabled !== false;
    if (autoWalkInput) autoWalkInput.checked = settings.autoWalkEnabled !== false;
    if (mouseReactInput) mouseReactInput.checked = settings.mouseReactEnabled !== false;
    if (dailyGreetingInput) dailyGreetingInput.checked = settings.dailyGreetingEnabled !== false;

    const llm = settings.llm || DEFAULT_LLM;
    if (modelInput) modelInput.value = llm.model || DEFAULT_LLM.model;
    if (endpointInput) endpointInput.value = llm.endpoint || DEFAULT_LLM.endpoint;
    if (promptInput) promptInput.value = llm.systemPrompt || "";
    if (apiKeyInput && clearLlmButton) updateLlmCredentialField(llm);
  })();
})();
