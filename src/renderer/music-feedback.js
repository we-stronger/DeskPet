(function attachMusicFeedback(root) {
  const messages = {
    auth: "请先扫码登录网易云音乐。", "not-logged-in": "请先扫码登录网易云音乐。",
    "session-expired": "登录已过期，请重新扫码登录。", "api-401": "登录状态已失效，请重新扫码登录。",
    "api-406": "当前账号暂时无法执行此操作。", "api-462": "网易云请求被限制，请稍后再试。",
    forbidden: "歌曲暂不可播放，可能需要会员或受版权限制。", "not-found": "没有找到可用的音频资源。",
    network: "网络连接失败，请稍后重试。", "network-error": "网络连接失败，请稍后重试。",
    "no-song": "还没有正在播放的歌曲，请先从音乐面板选歌。", "no-queue": "播放队列为空，请先添加歌曲。",
    "song-not-in-queue": "歌曲已不在队列中，请刷新列表。", "current-song-locked": "当前歌曲会继续播放，可先切换歌曲再移除。",
    "invalid-queue-operation": "歌曲已在列表边缘，无法继续移动。", "music-host-timeout": "播放器响应超时，请重试。",
    "no-pet-window": "桌宠播放器未连接，请重新打开桌宠。", unsupported: "没有可用的音频来源。",
    cancelled: "操作已取消。", "playback-failed": "播放失败，请重新选择歌曲。",
  };
  function errorText(value, fallback = "操作失败，请稍后重试。") {
    const code = typeof value === "string" ? value : value?.error || value?.code || "";
    if (messages[code]) return messages[code];
    if (/timeout|network|econn|fetch/i.test(code)) return messages.network;
    return fallback;
  }
  const api = { errorText };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.DeskpetMusicFeedback = api;
})(typeof window !== "undefined" ? window : globalThis);
