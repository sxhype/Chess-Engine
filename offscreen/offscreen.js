(() => {
  let activeClientKey = null;

  const engine = new globalThis.StockfishUciEngine(event => {
    chrome.runtime.sendMessage({
      target: 'background',
      clientKey: activeClientKey,
      ...event
    }).catch(() => {});
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || msg.target !== 'offscreen') return false;

    if (msg.type === 'ANALYZE') {
      activeClientKey = msg.clientKey;
      engine.analyze({
        session: msg.session,
        fen: msg.fen,
        depth: msg.depth,
        movetime: msg.movetime,
        mode: msg.mode,
        newGame: msg.newGame,
        options: msg.options
      }).catch(err => {
        chrome.runtime.sendMessage({
          target: 'background',
          clientKey: activeClientKey,
          type: 'ERROR',
          session: msg.session,
          error: err?.message || 'Falha ao iniciar análise'
        }).catch(() => {});
      });
      sendResponse({ ok: true });
      return false;
    }

    if (msg.type === 'STOP') {
      if (!msg.clientKey || msg.clientKey === activeClientKey) {
        engine.stop(msg.session);
      }
      sendResponse({ ok: true });
      return false;
    }

    if (msg.type === 'INIT') {
      engine.init()
        .then(() => sendResponse({ ok: true }))
        .catch(err => sendResponse({ ok: false, error: err?.message }));
      return true;
    }

    return false;
  });
})();
