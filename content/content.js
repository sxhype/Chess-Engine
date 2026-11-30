(() => {
  if (window.__CHESS_ENGINE_PRO_V2__) return;
  window.__CHESS_ENGINE_PRO_V2__ = true;

  const SIDE_STORAGE_KEY = 'chess_engine_pro_side_mode';

  const state = {
    board: null,
    rawFen: null,
    fen: null,
    flipped: false,
    turn: 'w',
    sideMode: 'auto', // 'auto' | 'board' | 'w' | 'b'
    session: 0,
    lastLines: [],
    port: null,
    settings: { ...window.ChessEngineSettings.DEFAULT_SETTINGS }
  };

  function resolveTurn(detectedTurn, sideMode, flipped) {
    if (sideMode === 'w') return 'w';
    if (sideMode === 'b') return 'b';
    if (sideMode === 'board') return flipped ? 'b' : 'w';
    return detectedTurn || 'w';
  }

  function applySideOverride(rawFen, sideMode, flipped) {
    if (!rawFen) return null;
    const parts = rawFen.trim().split(/\s+/);
    if (parts.length < 4) return rawFen;
    const originalTurn = parts[1];
    const targetTurn = resolveTurn(originalTurn, sideMode, flipped);
    if (targetTurn !== originalTurn) {
      parts[1] = targetTurn;
      parts[3] = '-'; // Limpa en passant se o turno foi forçado manualmente
    }
    return parts.join(' ');
  }

  function injectSideSelector() {
    if (!panel.shadow || panel.$('cca-side-select')) return;
    const mainView = panel.$('main-view');
    const quickDepth = mainView?.querySelector('.quick-depth');
    if (!mainView || !quickDepth) return;

    const row = document.createElement('div');
    row.className = 'quick-depth';
    row.innerHTML = `
      <label for="cca-side-select">Analisar:</label>
      <select id="cca-side-select" style="flex:1;">
        <option value="auto">Automático (Vez atual)</option>
        <option value="board">Meu Lado (Tabuleiro)</option>
        <option value="w">Sempre Brancas</option>
        <option value="b">Sempre Pretas</option>
      </select>
    `;
    quickDepth.insertAdjacentElement('afterend', row);

    const select = panel.$('cca-side-select');
    select.value = state.sideMode;
    select.onchange = async e => {
      state.sideMode = e.target.value;
      try {
        await chrome.storage?.local?.set({ [SIDE_STORAGE_KEY]: state.sideMode });
      } catch (_) {}

      if (state.rawFen) {
        state.fen = applySideOverride(state.rawFen, state.sideMode, state.flipped);
        state.turn = state.fen.split(/\s+/)[1] || 'w';
        panel.setTurn(state.turn);
        state.lastLines = [];
        panel.updateAnalysis([]);
        window.ChessArrowRenderer.clear();
        if (state.settings.autoAnalyze) {
          startAnalysis();
        }
      }
    };
  }

  function connectPort() {
    if (state.port) return state.port;
    const port = chrome.runtime.connect({ name: 'chess-engine-port' });
    port.onMessage.addListener(handleEngineEvent);
    port.onDisconnect.addListener(() => {
      state.port = null;
    });
    state.port = port;
    return port;
  }

  function sendEngine(msg) {
    try {
      const port = connectPort();
      port.postMessage(msg);
    } catch (err) {
      panel.setStatus(`Erro ao conectar ao motor: ${err.message}`, 'error');
    }
  }

  function renderArrows() {
    if (!state.board) return;
    if (!state.settings.showArrows || !state.lastLines.length) {
      window.ChessArrowRenderer.clear();
      return;
    }
    const moves = state.lastLines.map(l => l.pv?.[0]).filter(Boolean);
    window.ChessArrowRenderer.render(state.board, moves, state.flipped, {
      showArrows: state.settings.showArrows,
      onlyBest: state.settings.onlyBest,
      bestColor: state.settings.bestColor,
      altColor: state.settings.altColor,
      opacity: state.settings.opacity,
      thickness: state.settings.thickness
    });
  }

  function handleEngineEvent(event) {
    if (!event) return;
    if (event.type === 'READY') {
      panel.setStatus('Stockfish 19 WASM pronto.', 'ok');
      return;
    }
    if (event.session && event.session !== state.session) {
      return;
    }
    if (event.type === 'ERROR') {
      panel.setStatus(event.error || 'Erro no Stockfish.', 'error');
      return;
    }
    if (event.type === 'INFO' || event.type === 'BESTMOVE') {
      const lines = event.lines || [];
      state.lastLines = lines;
      panel.updateAnalysis(lines);
      renderArrows();

      if (event.type === 'BESTMOVE') {
        const best = lines[0];
        const moveText = event.bestmove || best?.pv?.[0] || '—';
        panel.setStatus(`Análise concluída · Melhor: ${moveText} (d${best?.depth || 0})`, 'ok');
      } else if (lines[0]) {
        panel.setStatus(`Calculando Stockfish (depth ${lines[0].depth || 0})…`, 'working');
      }
    }
  }

  function startAnalysis() {
    if (!state.fen) {
      panel.setStatus('Nenhum tabuleiro válido detectado.', 'error');
      return;
    }
    state.session++;
    state.lastLines = [];
    window.ChessArrowRenderer.clear();
    panel.setStatus('Iniciando Stockfish…', 'working');

    sendEngine({
      type: 'ANALYZE',
      session: state.session,
      fen: state.fen,
      mode: state.settings.mode,
      depth: state.settings.depth,
      movetime: state.settings.movetime,
      options: {
        threads: state.settings.threads,
        hash: state.settings.hash,
        multiPv: state.settings.multiPv,
        limitStrength: state.settings.limitStrength,
        elo: state.settings.elo
      }
    });
  }

  function stopAnalysis() {
    sendEngine({ type: 'STOP', session: state.session });
    panel.setStatus('Análise interrompida.', 'idle');
  }

  function onBoardChange(detected) {
    if (!detected.ok) {
      state.board = null;
      state.rawFen = null;
      state.fen = null;
      state.lastLines = [];
      panel.setTurn(null);
      panel.setLimitation(null);
      panel.updateAnalysis([]);
      window.ChessArrowRenderer.destroy();
      panel.setStatus(detected.reason || 'Procurando tabuleiro do Chess.com…', 'idle');
      return;
    }

    state.board = detected.board;
    state.flipped = Boolean(detected.flipped);
    panel.setLimitation(detected.limitation || null);

    if (!detected.fen) {
      state.rawFen = null;
      state.fen = null;
      panel.setTurn(detected.turn || 'w');
      window.ChessArrowRenderer.clear();
      panel.setStatus(detected.reason || 'Aguardando peças…', 'idle');
      return;
    }

    state.rawFen = detected.fen;
    const effectiveFen = applySideOverride(detected.fen, state.sideMode, state.flipped);
    state.turn = effectiveFen.split(/\s+/)[1] || 'w';
    panel.setTurn(state.turn);

    const fenChanged = effectiveFen !== state.fen;
    state.fen = effectiveFen;

    if (fenChanged) {
      state.lastLines = [];
      panel.updateAnalysis([]);
      window.ChessArrowRenderer.clear();
      if (state.settings.autoAnalyze) {
        startAnalysis();
      } else {
        panel.setStatus(`Posição pronta (${detected.source})`, 'ok');
      }
    } else {
      renderArrows();
    }
  }

  const panel = new window.ChessPanelUI({
    onStart: () => startAnalysis(),
    onStop: () => stopAnalysis(),
    onClearArrows: () => {
      state.lastLines = [];
      window.ChessArrowRenderer.clear();
    },
    onCopyFen: async () => {
      if (!state.fen) return false;
      try {
        await navigator.clipboard.writeText(state.fen);
        return true;
      } catch (_) {
        return false;
      }
    },
    onSettingsChange: async (newSettings, patch) => {
      state.settings = await window.ChessEngineSettings.save(newSettings);
      const arrowOnlyKeys = ['showArrows', 'onlyBest', 'bestColor', 'altColor', 'opacity', 'thickness'];
      const changedKeys = Object.keys(patch || {});
      const isArrowOnly = changedKeys.length > 0 && changedKeys.every(k => arrowOnlyKeys.includes(k));

      renderArrows();
      if (!isArrowOnly && state.fen && state.settings.autoAnalyze) {
        startAnalysis();
      }
    }
  });

  async function bootstrap() {
    state.settings = await window.ChessEngineSettings.load();
    try {
      const saved = await chrome.storage?.local?.get(SIDE_STORAGE_KEY);
      if (saved && saved[SIDE_STORAGE_KEY]) {
        state.sideMode = saved[SIDE_STORAGE_KEY];
      }
    } catch (_) {}

    await panel.mount();
    injectSideSelector();
    panel.syncSettings(state.settings);
    connectPort();
    sendEngine({ type: 'INIT' });
    window.ChessBoardObserver.start(onBoardChange);
  }

  window.addEventListener('beforeunload', () => {
    window.ChessBoardObserver.stop();
    window.ChessArrowRenderer.destroy();
    sendEngine({ type: 'STOP', session: state.session });
    panel.destroy();
  });

  bootstrap().catch(err => {
    console.error('[Chess Engine Pro] Erro na inicialização:', err);
  });
})();