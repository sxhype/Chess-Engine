(() => {
  let observer = null;
  let shadowObserver = null;
  let observedRoot = null;
  let timer = null;
  let poll = null;
  let lastKey = '';

  function stateKey(state) {
    if (!state?.ok) return 'no-board';
    const flip = state.flipped ? '1' : '0';
    if (state.fen) return `fen:${flip}:${state.fen}`;
    const pieces = state.pieces || {};
    const keys = Object.keys(pieces).sort();
    return `pcs:${flip}:${keys.map(k => k + pieces[k]).join(',')}:${state.board?.tagName || ''}`;
  }

  function check(callback, force = false) {
    const state = window.ChessBoardDetector.detect();
    const key = stateKey(state);
    if (force || key !== lastKey) {
      lastKey = key;
      callback(state);
    }
    return state;
  }

  function attachShadowObserver(callback) {
    const board = window.ChessBoardDetector.findBoard?.();
    if (!board) return false;
    const root = board.shadowRoot;
    if (!root) return false;
    if (observedRoot === root) return true;

    shadowObserver?.disconnect();
    observedRoot = root;
    shadowObserver = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => check(callback), 180);
    });
    shadowObserver.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style']
    });
    return true;
  }

  function start(callback) {
    stop();
    check(callback, true);
    attachShadowObserver(callback);

    observer = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        check(callback);
        attachShadowObserver(callback);
      }, 220);
    });
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true
    });

    poll = setInterval(() => {
      check(callback);
      attachShadowObserver(callback);
    }, 800);
  }

  function stop() {
    observer?.disconnect();
    observer = null;
    shadowObserver?.disconnect();
    shadowObserver = null;
    observedRoot = null;
    clearTimeout(timer);
    timer = null;
    if (poll) clearInterval(poll);
    poll = null;
    lastKey = '';
  }

  window.ChessBoardObserver = { start, stop };
})();
