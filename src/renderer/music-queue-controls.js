(function attachMusicQueueControls(root) {
  function attach({ element, bridge, feedback = () => {}, onChanged = () => {}, play = null }) {
    let busy = false;
    let dragSongId = "";
    async function mutate(operation, button = null) {
      if (busy) return;
      busy = true;
      if (button) { button.disabled = true; button.setAttribute("aria-busy", "true"); }
      feedback("正在更新队列…", "info");
      try {
        const result = await bridge.mutateMusicQueue(operation);
        if (!result?.success) throw result || {};
        await onChanged(result.state);
        feedback(operation.action === "clear" ? "待播列表已清空，当前歌曲继续播放。" : "播放队列已更新。", "ok");
      } catch (error) {
        feedback(root.DeskpetMusicFeedback?.errorText(error) || "队列更新失败，请重试。", "error");
      } finally {
        busy = false;
        if (button) { button.disabled = false; button.removeAttribute("aria-busy"); }
      }
    }
    function onClick(event) {
      const button = event.target.closest?.("[data-queue-action]");
      if (button && !button.disabled) {
        event.preventDefault();
        event.stopImmediatePropagation();
        mutate({ action: button.dataset.queueAction, songId: button.dataset.songId }, button);
        return;
      }
      const playButton = play && event.target.closest?.(".music-playback-play");
      if (playButton && !playButton.disabled) {
        event.stopImmediatePropagation();
        play(playButton.dataset.songId);
      }
    }
    function onDragStart(event) {
      const row = event.target.closest?.("[data-queue-index]");
      if (!row || event.target.closest?.("button, input, summary")) return;
      dragSongId = row.dataset.songId;
      event.dataTransfer?.setData("text/plain", dragSongId);
      if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
    }
    function onDragOver(event) {
      if (dragSongId && event.target.closest?.("[data-queue-index]")) event.preventDefault();
    }
    function onDrop(event) {
      const row = event.target.closest?.("[data-queue-index]");
      if (!row || !dragSongId) return;
      event.preventDefault();
      mutate({ action: "move", songId: dragSongId, toIndex: Number(row.dataset.queueIndex) });
      dragSongId = "";
    }
    const onDragEnd = () => { dragSongId = ""; };
    element.addEventListener("click", onClick, true);
    element.addEventListener("dragstart", onDragStart);
    element.addEventListener("dragover", onDragOver);
    element.addEventListener("drop", onDrop);
    element.addEventListener("dragend", onDragEnd);
    return () => {
      element.removeEventListener("click", onClick, true);
      element.removeEventListener("dragstart", onDragStart);
      element.removeEventListener("dragover", onDragOver);
      element.removeEventListener("drop", onDrop);
      element.removeEventListener("dragend", onDragEnd);
    };
  }
  if (root) root.DeskpetMusicQueueControls = { attach };
})(typeof window !== "undefined" ? window : globalThis);
