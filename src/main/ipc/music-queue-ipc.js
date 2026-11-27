const { editPlaybackQueue } = require("../../music/music-playback-store");

function registerMusicQueueIpc({ ipcMain, isAllowedSender, getState, persistState }) {
  ipcMain.handle("music:queue:mutate", (event, operation = {}) => {
    if (!isAllowedSender(event)) return { success: false, error: "invalid-sender" };
    const result = editPlaybackQueue(getState(), operation);
    if (!result.success) return result;
    return { success: true, state: persistState(result.state) };
  });
}

module.exports = { registerMusicQueueIpc };
