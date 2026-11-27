const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("deskpet", {
  moveBy(dx, dy, walk) {
    return ipcRenderer.invoke("window:move-by", { dx, dy, walk });
  },
  setSize(size) {
    return ipcRenderer.invoke("window:set-size", { size });
  },
  setPetShape(rect) {
    return ipcRenderer.invoke("pet:set-shape", { rect: rect || null });
  },
  setPetMouseEventsIgnored(ignored) {
    return ipcRenderer.invoke("pet:set-mouse-events-ignored", { ignored: ignored === true });
  },
  showMenu() {
    return ipcRenderer.invoke("pet:show-menu");
  },
  updateSettings(settings) {
    return ipcRenderer.invoke("settings:update", settings);
  },
  getSettings() {
    return ipcRenderer.invoke("settings:get");
  },
  listPetSkins: () => ipcRenderer.invoke("pets:list"),
  selectPetSkin: (id) => ipcRenderer.invoke("pets:select", id),
  importPetSkin: () => ipcRenderer.invoke("pets:import"),
  getPetImage: (id) => ipcRenderer.invoke("pets:image", id),
  removePetSkin: (id) => ipcRenderer.invoke("pets:remove", id),
  openDataDirectory: () => ipcRenderer.invoke("data:open-directory"),
  exportDataBackup: () => ipcRenderer.invoke("data:export"),
  previewDataBackup: () => ipcRenderer.invoke("data:preview-restore"),
  restoreDataBackup: () => ipcRenderer.invoke("data:apply-restore"),
  getChatAiStatus() {
    return ipcRenderer.invoke("chat:ai-status");
  },
  openAiSettings() {
    return ipcRenderer.invoke("settings:open-ai");
  },
  setMusicVolume(patch) {
    return ipcRenderer.invoke("music:volume:set", patch);
  },
  onShowAiSettings(callback) {
    const listener = () => callback();
    ipcRenderer.on("settings:show-ai", listener);
    return () => ipcRenderer.off("settings:show-ai", listener);
  },
  onShowPetSettings(callback) {
    const listener = () => callback();
    ipcRenderer.on("settings:show-pets", listener);
    return () => ipcRenderer.off("settings:show-pets", listener);
  },
  showFocusNotification(payload) {
    return ipcRenderer.invoke("focus:notify", payload || {});
  },
  getFocusLiveState() {
    return ipcRenderer.invoke("focus:live-state:get");
  },
  getFocusTasks() {
    return ipcRenderer.invoke("focus:tasks:get");
  },
  getFocusWorkspace() {
    return ipcRenderer.invoke("focus:workspace:get");
  },
  mutateFocusWorkspace(operation) {
    return ipcRenderer.invoke("focus:workspace:mutate", operation);
  },
  openFocusCenter(options = {}) {
    return ipcRenderer.invoke("focus:center:open", { quickAdd: options.quickAdd === true });
  },
  openFocusImmersive() {
    return ipcRenderer.invoke("focus:open-immersive");
  },
  controlImmersiveWindow(action = "get") {
    return ipcRenderer.invoke("immersive:window", action);
  },
  reportFocusLiveState(payload) {
    return ipcRenderer.invoke("focus:live-state:update", payload || {});
  },
  commitFocusSession(payload) {
    return ipcRenderer.invoke("focus:session:commit", payload || {});
  },
  controlPetFocus(payload) {
    return ipcRenderer.invoke("focus:host-control", payload || {});
  },
  getPetVisualState() {
    return ipcRenderer.invoke("pet:visual-state:get");
  },
  reportPetVisualState(payload) {
    return ipcRenderer.invoke("pet:visual-state:update", payload || {});
  },
  searchMusic(keyword, limit = 20) {
    return ipcRenderer.invoke("music:search", { keyword, query: keyword, limit });
  },
  fetchSongUrl(id) {
    return ipcRenderer.invoke("music:fetch-song-url", { id });
  },
  openMusicSong(id) {
    return ipcRenderer.invoke("music:open-song", { id });
  },
  playSong(id) {
    return ipcRenderer.invoke("music:play-song", { id });
  },
  playAudioUrlInPet(payload) {
    return ipcRenderer.invoke("music:play-audio-url", payload || {});
  },
  webPlaySong(id) {
    return ipcRenderer.invoke("music:web-play-song", { id });
  },
  reportAudioHostResult(payload) {
    return ipcRenderer.invoke("music:audio-host-result", payload || {});
  },
  getMusicLiveState() {
    return ipcRenderer.invoke("music:live-state:get");
  },
  reportMusicLiveState(payload) {
    return ipcRenderer.invoke("music:live-state:update", payload || {});
  },
  controlPetMusic(payload) {
    return ipcRenderer.invoke("music:host-control", payload || {});
  },
  reportMusicControlResult(payload) {
    return ipcRenderer.invoke("music:host-control-result", payload || {});
  },
  openInNetEase(url) {
    return ipcRenderer.invoke("music:open-in-netease", { url });
  },
  openSearchInNetEase(query) {
    return ipcRenderer.invoke("music:open-search-in-netease", { query });
  },
  getMusicSessionStatus() {
    return ipcRenderer.invoke("music:get-session-status");
  },
  getUserPlaylists(userId) {
    return ipcRenderer.invoke("music:get-user-playlists", userId ? { userId } : {});
  },
  getPlaylistDetail(playlistId) {
    return ipcRenderer.invoke("music:get-playlist-detail", { playlistId });
  },
  getProfile() {
    return ipcRenderer.invoke("music:get-profile");
  },
  logoutMusic() {
    return ipcRenderer.invoke("music:logout");
  },
  createNeteaseQrKey() {
    return ipcRenderer.invoke("music:qr-create-key");
  },
  createNeteaseQrImage(key) {
    return ipcRenderer.invoke("music:qr-create-image", { key });
  },
  checkNeteaseQr(key) {
    return ipcRenderer.invoke("music:qr-check", { key });
  },
  getDailyRecommend() {
    return ipcRenderer.invoke("music:get-daily-recommend");
  },
  getTopCharts() {
    return ipcRenderer.invoke("music:get-top-charts");
  },
  getSongLyric(id) {
    return ipcRenderer.invoke("music:get-lyric", { id });
  },
  getFmSong() {
    return ipcRenderer.invoke("music:get-fm-song");
  },
  manipulatePlaylistTracks(payload) {
    return ipcRenderer.invoke("music:playlist-tracks", payload || {});
  },
  likeSong(id, like = true) {
    return ipcRenderer.invoke("music:like-song", { id, like });
  },
  checkLikedSongs(ids) {
    return ipcRenderer.invoke("music:check-liked-songs", { ids: Array.isArray(ids) ? ids : [ids] });
  },
  getMusicPlaybackState() {
    return ipcRenderer.invoke("music:playback-state:get");
  },
  mutateMusicQueue(operation) {
    return ipcRenderer.invoke("music:queue:mutate", operation);
  },
  updateMusicPlaybackState(state) {
    return ipcRenderer.invoke("music:playback-state:update", state || {});
  },
  removeMusicHistoryItem(id) {
    return ipcRenderer.invoke("music:playback-history:remove", { id });
  },
  clearMusicHistory() {
    return ipcRenderer.invoke("music:playback-history:clear");
  },
  getIntelligenceList(payload) {
    return ipcRenderer.invoke("music:get-intelligence-list", payload || {});
  },
  trashFmSong(id) {
    return ipcRenderer.invoke("music:fm-trash", { id });
  },
  openMusicWindow(options = {}) {
    return ipcRenderer.invoke("music:open-window", options);
  },
  onMusicNavigate(callback) {
    const listener = (_event, intent) => callback(intent);
    ipcRenderer.on("music:navigate", listener);
    return () => ipcRenderer.off("music:navigate", listener);
  },
  openImmersiveMusic(options = {}) {
    return ipcRenderer.invoke("music:open-immersive", options || {});
  },
  getMusicImmersiveMode() {
    return ipcRenderer.invoke("music:immersive-mode:get");
  },
  setMusicImmersiveMode(options = {}) {
    return ipcRenderer.invoke("music:immersive-mode:set", options || {});
  },
  controlMusic(action) {
    return ipcRenderer.invoke("music:control", { action });
  },
  openExternal(url) {
    return ipcRenderer.invoke("shell:open-external", { url });
  },
  findNetEaseExecutable() {
    return ipcRenderer.invoke("netease:find-exe");
  },
  testOpenNetEase(url, allowBareExe = true) {
    return ipcRenderer.invoke("netease:open-test", { url, allowBareExe });
  },
  chat(messages) {
    return ipcRenderer.invoke("llm:chat", { messages });
  },
  getChatState() {
    return ipcRenderer.invoke("chat:get-state");
  },
  setChatMode(mode) {
    return ipcRenderer.invoke("chat:set-mode", { mode });
  },
  sendChatMessage(payload) {
    return ipcRenderer.invoke("chat:send", payload || {});
  },
  clearRecentChatMemory() {
    return ipcRenderer.invoke("chat:clear-recent");
  },
  clearAllChatMemory() {
    return ipcRenderer.invoke("chat:clear-all");
  },
  getChatMemorySummary() {
    return ipcRenderer.invoke("chat:get-memory-summary");
  },
  listChatMemories(options) {
    return ipcRenderer.invoke("chat:list-memories", options || {});
  },
  createChatMemory(payload) {
    return ipcRenderer.invoke("chat:create-memory", payload || {});
  },
  updateChatMemory(payload) {
    return ipcRenderer.invoke("chat:update-memory", payload || {});
  },
  deleteChatMemory(id) {
    return ipcRenderer.invoke("chat:delete-memory", { id });
  },
  clearChatMemorySummary() {
    return ipcRenderer.invoke("chat:clear-summary");
  },
  showChatReplyInBubble(text) {
    return ipcRenderer.invoke("chat:bubble-show", { text });
  },
  onCommand(callback) {
    const listener = (_event, command) => callback(command);
    ipcRenderer.on("pet:command", listener);
    return () => ipcRenderer.off("pet:command", listener);
  },
  onMusicPlaybackStateChanged(callback) {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on("music:playback-state-changed", listener);
    return () => ipcRenderer.off("music:playback-state-changed", listener);
  },
  onMusicLiveStateChanged(callback) {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on("music:live-state-changed", listener);
    return () => ipcRenderer.off("music:live-state-changed", listener);
  },
  onMusicAuthStateChanged(callback) {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on("music:auth-state-changed", listener);
    return () => ipcRenderer.off("music:auth-state-changed", listener);
  },
  onFocusLiveStateChanged(callback) {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on("focus:live-state-changed", listener);
    return () => ipcRenderer.off("focus:live-state-changed", listener);
  },
  onPetVisualStateChanged(callback) {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on("pet:visual-state-changed", listener);
    return () => ipcRenderer.off("pet:visual-state-changed", listener);
  },
  onFocusWorkspaceChanged(callback) {
    const listener = (_event, workspace) => callback(workspace);
    ipcRenderer.on("focus:workspace-changed", listener);
    return () => ipcRenderer.off("focus:workspace-changed", listener);
  },
  onFocusCenterIntent(callback) {
    const listener = (_event, intent) => callback(intent);
    ipcRenderer.on("focus:center:intent", listener);
    return () => ipcRenderer.off("focus:center:intent", listener);
  },
  onSettingsChanged(callback) {
    const listener = (_event, settings) => callback(settings);
    ipcRenderer.on("settings:changed", listener);
    return () => ipcRenderer.off("settings:changed", listener);
  },
  onMusicImmersiveModeChanged(callback) {
    const listener = (_event, mode) => callback(mode);
    ipcRenderer.on("music:immersive-mode-changed", listener);
    return () => ipcRenderer.off("music:immersive-mode-changed", listener);
  },
  close() {
    return ipcRenderer.invoke("window:close");
  },
});
