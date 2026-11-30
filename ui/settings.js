(() => {
  const STORAGE_KEY = 'chess_engine_pro_settings_v3';

  const DEFAULT_SETTINGS = {
    mode: 'depth',
    depth: 15,
    movetime: 2000,
    threads: 1,
    hash: 32,
    multiPv: 3,
    ratingPreset: 'max',
    limitStrength: false,
    elo: 1500,
    autoAnalyze: true,
    showArrows: true,
    classifyMoves: false,
    onlyBest: false,
    bestColor: '#22c55e',
    altColor: '#f59e0b',
    opacity: 0.85,
    thickness: 15
  };

  async function load() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        const res = await chrome.storage.local.get(STORAGE_KEY);
        return { ...DEFAULT_SETTINGS, ...(res[STORAGE_KEY] || {}) };
      }
    } catch (_) {}
    return { ...DEFAULT_SETTINGS };
  }

  async function save(settings) {
    const clean = { ...DEFAULT_SETTINGS, ...settings };
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        await chrome.storage.local.set({ [STORAGE_KEY]: clean });
      }
    } catch (_) {}
    return clean;
  }

  window.ChessEngineSettings = {
    DEFAULT_SETTINGS,
    load,
    save
  };
})();
