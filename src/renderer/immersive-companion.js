(function attachImmersiveCompanion(root) {
  function chatError(code) {
    const messages = {
      "missing-api-key": "尚未配置 AI，请先在设置中填写端点、模型和 API Key。",
      "auth-failed": "AI 认证失败，请检查本地 API Key。",
      "rate-limited": "请求过于频繁，请稍后重试。",
      "request-timeout": "回复超时，请重试。", "network-error": "网络连接失败，请稍后重试。",
      "server-error": "AI 服务暂时不可用，请稍后重试。",
    };
    return messages[code] || "消息发送失败，请重试。";
  }

  function createConversation({ bridge, onChange = () => {} }) {
    let remembered = [];
    let temporary = [];
    let mode = "remembered";
    let pending = false;
    let pendingText = "";
    let error = "";
    let disposed = false;
    let revision = 0;
    const normalize = list => (Array.isArray(list) ? list : []).filter(item => ["user", "assistant"].includes(item?.role) && typeof item.content === "string").map(item => ({ role: item.role, content: item.content }));
    function snapshot() { return { mode, pending, pendingText, error, messages: [...(mode === "temporary" ? temporary : remembered)] }; }
    function notify() { if (!disposed) onChange(snapshot()); }
    async function load() {
      if (pending || disposed) return;
      const token = ++revision;
      try {
        const result = await bridge.getChatState();
        if (disposed || token !== revision) return;
        if (!result?.success) throw new Error("load-failed");
        remembered = normalize(result.state?.recentMessages);
        notify();
      } catch (_error) {
        if (!disposed && token === revision) { error = "聊天记录加载失败，可重新打开聊天窗重试。"; notify(); }
      }
    }
    function setMode(value) {
      if (pending || !["remembered", "temporary"].includes(value)) return;
      mode = value; error = ""; notify();
      if (mode === "remembered") return load();
    }
    async function send(value) {
      const text = String(value || "").trim();
      if (disposed || pending || !text || text.length > 2000) return { success: false };
      revision++;
      pending = true; pendingText = text; error = ""; notify();
      let result;
      try {
        result = await bridge.sendChatMessage({ mode, text, temporaryMessages: mode === "temporary" ? temporary : [] });
        if (!result?.success || typeof result.content !== "string") throw new Error(result?.error || "chat-failed");
        if (mode === "temporary") temporary = [...temporary, { role: "user", content: text }, { role: "assistant", content: result.content }];
        else remembered = result.state?.recentMessages ? normalize(result.state.recentMessages) : [...remembered, { role: "user", content: text }, { role: "assistant", content: result.content }];
      } catch (failure) { error = chatError(failure.message); result = { success: false }; }
      finally { pending = false; pendingText = ""; notify(); }
      return result;
    }
    return { load, send, setMode, snapshot, dispose: () => { disposed = true; revision++; } };
  }

  function mount({ bridge, toolbar, petImage = null }) {
    const document = root.document;
    const panel = document.createElement("aside");
    panel.className = "immersive-companion";
    panel.setAttribute("aria-label", "桌宠与聊天");
    panel.innerHTML = `<div class="immersive-companion__avatar"></div>
      <section class="companion-chat" aria-label="桌宠聊天">
        <header><strong>桌宠聊天</strong><button type="button" data-companion-action="chat" aria-label="隐藏聊天" title="隐藏聊天">×</button></header>
        <label class="companion-chat__mode">对话模式<select aria-label="对话模式"><option value="remembered">记忆对话</option><option value="temporary">临时对话</option></select></label>
        <ol class="companion-chat__log" role="log" aria-live="polite"></ol>
        <p class="companion-chat__status" role="status"></p>
        <form><textarea aria-label="聊天消息" maxlength="2000" rows="2" placeholder="说点什么…"></textarea><button type="submit" title="发送" aria-label="发送">➤</button></form>
      </section>`;
    document.body.appendChild(panel);
    const avatar = panel.querySelector(".immersive-companion__avatar");
    const chat = panel.querySelector(".companion-chat");
    const log = panel.querySelector("ol");
    const input = panel.querySelector("textarea");
    const sendButton = panel.querySelector('[type="submit"]');
    const modeSelect = panel.querySelector("select");
    const status = panel.querySelector('[role="status"]');
    const controls = [];
    const disposers = [];
    let petHidden = false;
    let chatHidden = false;
    let settingsEvent = false;
    let disposed = false;
    let logKey = "";
    try { chatHidden = root.localStorage.getItem("deskpet.immersive.chat.hidden") === "true"; } catch (_error) { /* Optional local preference. */ }
    function addControl(action, icon, label) {
      const button = document.createElement("button");
      button.type = "button"; button.dataset.companionAction = action;
      button.className = "companion-tool"; button.textContent = icon;
      button.title = label; button.setAttribute("aria-label", label);
      toolbar.insertBefore(button, toolbar.lastElementChild);
      controls.push(button);
      return button;
    }
    const chatToggle = addControl("chat", "▤", "显示或隐藏聊天");
    const originalPetToggle = toolbar.querySelector('[data-focus-action="togglePet"]');
    const petToggle = originalPetToggle || addControl("pet", "◉", "显示或隐藏桌宠");
    const fullscreenToggle = addControl("fullscreen", "⛶", "切换全屏");
    if (!petImage) {
      petImage = document.createElement("img");
      petImage.src = "../../frames/idle/idle_01.png";
      petImage.alt = "桌宠";
      const loader = root.DeskpetFramePreload.createFramePreloader();
      const presenter = root.DeskpetFocusImmersivePet.createImmersivePetPresenter({ image: petImage, preload: src => loader.preload(src) });
      let petEvent = false;
      disposers.push(bridge.onPetVisualStateChanged(state => { petEvent = true; presenter.present(state).catch(() => {}); }));
      bridge.getPetVisualState().then(result => { if (!disposed && !petEvent) presenter.present(result.state || result).catch(() => {}); }).catch(() => {});
      disposers.push(() => presenter.dispose());
    }
    petImage.classList.add("immersive-companion__pet");
    avatar.appendChild(petImage);
    function syncVisibility() {
      avatar.hidden = petHidden; chat.hidden = chatHidden;
      panel.hidden = petHidden && chatHidden;
      document.body.classList.toggle("has-companion", !panel.hidden);
      document.body.classList.toggle("has-companion-chat", !chatHidden);
      chatToggle.setAttribute("aria-pressed", String(!chatHidden));
      petToggle.setAttribute("aria-pressed", String(!petHidden));
      chatToggle.title = chatHidden ? "显示聊天" : "隐藏聊天";
      petToggle.title = petHidden ? "显示桌宠" : "隐藏桌宠";
      chatToggle.setAttribute("aria-label", chatToggle.title);
      petToggle.setAttribute("aria-label", petToggle.title);
    }
    const conversation = createConversation({ bridge, onChange(state) {
      if (disposed) return;
      const messages = state.pending ? [...state.messages, { role: "user", content: state.pendingText }] : state.messages;
      const key = JSON.stringify(messages);
      if (key !== logKey) {
        logKey = key; log.replaceChildren();
        for (const message of messages) {
          const item = document.createElement("li");
          item.className = `companion-chat__message is-${message.role}`;
          item.textContent = message.content;
          item.setAttribute("aria-label", `${message.role === "user" ? "你" : "桌宠"}：${message.content}`);
          log.appendChild(item);
        }
        log.scrollTop = log.scrollHeight;
      }
      sendButton.disabled = state.pending; modeSelect.disabled = state.pending;
      status.textContent = state.error || (state.pending ? "正在回复…" : state.mode === "temporary" ? "临时对话" : "记忆对话");
      status.dataset.tone = state.error ? "error" : "info";
    } });
    async function onSubmit(event) {
      event.preventDefault();
      if (conversation.snapshot().pending || !input.value.trim()) return;
      const text = input.value;
      input.value = "";
      const result = await conversation.send(text);
      if (disposed) return;
      if (!result?.success && !input.value) input.value = text;
      if (!chatHidden) input.focus();
    }
    const onMode = () => conversation.setMode(modeSelect.value);
    const onInputKey = event => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) { event.preventDefault(); panel.querySelector("form").requestSubmit(); }
    };
    async function onClick(event) {
      const button = event.target.closest?.("[data-companion-action]");
      if (!button || button.disabled) return;
      const action = button.dataset.companionAction;
      if (action === "chat") {
        chatHidden = !chatHidden; syncVisibility();
        try { root.localStorage.setItem("deskpet.immersive.chat.hidden", String(chatHidden)); } catch (_error) { /* Optional local preference. */ }
        if (!chatHidden) { conversation.load(); input.focus(); }
      } else if (action === "pet") {
        button.disabled = true;
        try {
          const result = await bridge.updateSettings({ focusImmersivePetMode: petHidden ? "embedded" : "hidden" });
          if (result?.success === false) throw Error("save-failed");
          petHidden = result.focusImmersivePetMode === "hidden"; syncVisibility();
        } catch (_error) { status.textContent = "桌宠显示设置保存失败，请重试。"; }
        finally { button.disabled = false; }
      } else if (action === "fullscreen") {
        await bridge.controlImmersiveWindow("toggle-fullscreen").catch(() => { status.textContent = "窗口切换失败，请重试。"; });
      }
    }
    const onWindowKey = event => {
      if (event.key !== "F11" || event.repeat) return;
      event.preventDefault(); event.stopImmediatePropagation();
      bridge.controlImmersiveWindow("toggle-fullscreen").catch(() => {});
    };
    const onSettings = settings => {
      if (!settings || disposed) return;
      settingsEvent = true;
      petHidden = settings.focusImmersivePetMode === "hidden"; syncVisibility();
    };
    disposers.push(bridge.onSettingsChanged(onSettings));
    bridge.getSettings().then(settings => { if (!disposed && !settingsEvent) { petHidden = settings.focusImmersivePetMode === "hidden"; syncVisibility(); } }).catch(() => {});
    panel.querySelector("form").addEventListener("submit", onSubmit);
    input.addEventListener("keydown", onInputKey);
    modeSelect.addEventListener("change", onMode);
    document.addEventListener("click", onClick);
    root.addEventListener("keydown", onWindowKey, true);
    syncVisibility(); conversation.load();
    function dispose() {
      if (disposed) return;
      disposed = true; conversation.dispose();
      disposers.forEach(cleanup => cleanup?.());
      document.removeEventListener("click", onClick);
      root.removeEventListener("keydown", onWindowKey, true);
      controls.forEach(button => button.remove());
      panel.remove();
      document.body.classList.remove("has-companion", "has-companion-chat");
    }
    return { dispose, conversation };
  }
  const api = { createConversation, mount, chatError };
  if (root) root.DeskpetImmersiveCompanion = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
