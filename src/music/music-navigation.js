const MUSIC_VIEWS = new Set(["search", "playlists", "daily", "charts", "fm", "queue", "history"]);

function normalizeMusicNavigation(value = {}) {
  const input = value && typeof value === "object" ? value : {};
  return {
    view: MUSIC_VIEWS.has(input.view) ? input.view : "search",
    query: typeof input.query === "string" ? input.query.trim().slice(0, 80) : "",
  };
}

module.exports = { normalizeMusicNavigation };
