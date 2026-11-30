(() => {
  const FILES = 'abcdefgh';
  const BOARD_SELECTORS = ['wc-chess-board', 'chess-board', '.board-layout-chessboard', '[data-board]'];
  const PIECE_SELECTORS = '.piece, [data-piece]';
  const START_PLACEMENT = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

  let trackedState = {
    boardRef: null,
    prevPieces: null,
    castling: { K: true, Q: true, k: true, q: true },
    hasFullHistory: false,
    halfmove: 0
  };

  function deepQueryAll(root, selector, output = [], seen = new Set()) {
    if (!root || seen.has(root)) return output;
    seen.add(root);

    try {
      output.push(...root.querySelectorAll(selector));
    } catch (_) {}

    if (root.shadowRoot && !seen.has(root.shadowRoot)) {
      deepQueryAll(root.shadowRoot, selector, output, seen);
    }

    let elements = [];
    try {
      elements = root.querySelectorAll('*');
    } catch (_) {}
    for (const el of elements) {
      if (el.shadowRoot && !seen.has(el.shadowRoot)) {
        deepQueryAll(el.shadowRoot, selector, output, seen);
      }
    }
    return output;
  }

  function deepChildren(root, output = [], seen = new Set()) {
    if (!root || seen.has(root)) return output;
    seen.add(root);

    if (root.shadowRoot) {
      deepChildren(root.shadowRoot, output, seen);
    }

    let elements = [];
    try {
      elements = root.querySelectorAll('*');
    } catch (_) {}
    for (const el of elements) {
      output.push(el);
      if (el.shadowRoot && !seen.has(el.shadowRoot)) {
        deepChildren(el.shadowRoot, output, seen);
      }
    }
    return output;
  }

  function findBoard() {
    const candidates = deepQueryAll(document, BOARD_SELECTORS.join(','));
    if (!candidates.length) return null;

    const scored = candidates.map(el => {
      const pieces = deepQueryAll(el, PIECE_SELECTORS);
      const rect = el.getBoundingClientRect?.();
      const area = rect ? rect.width * rect.height : 0;
      const isWc = el.tagName?.toLowerCase() === 'wc-chess-board' ? 1 : 0;
      return { el, pieceCount: pieces.length, area, isWc };
    });

    scored.sort((a, b) =>
      (b.pieceCount > 0) - (a.pieceCount > 0) ||
      b.isWc - a.isWc ||
      b.pieceCount - a.pieceCount ||
      b.area - a.area
    );

    return scored[0]?.el || null;
  }

  function isFlipped(board) {
    if (!board) return false;
    if (board.classList?.contains('flipped') || board.classList?.contains('orientation-black')) return true;
    const parent = board.parentElement;
    if (parent?.classList?.contains('flipped') || parent?.classList?.contains('orientation-black')) return true;
    return false;
  }

  function fenFromPage(board) {
    const nodes = [board, ...deepChildren(board)];
    for (const el of nodes) {
      for (const attr of ['data-fen', 'fen', 'data-position']) {
        const value = el.getAttribute?.(attr);
        if (value && value.trim().split(/\s+/).length >= 4) {
          const result = window.ChessFen.validateFen(value);
          if (result.ok) return { fen: result.fen, source: `atributo ${attr}` };
        }
      }
    }
    return null;
  }

  function visualPosition(board) {
    const map = {};
    const pieces = deepQueryAll(board, PIECE_SELECTORS);
    for (const el of pieces) {
      const cls = [...(el.classList || [])];
      let code = null;
      let square = el.getAttribute?.('data-square') || el.getAttribute?.('data-position') || null;
      if (square) square = square.trim().toLowerCase();

      const dataPiece = el.getAttribute?.('data-piece');
      if (dataPiece && /^[wb][pnbrqk]$/i.test(dataPiece)) {
        const c = dataPiece[0].toLowerCase();
        const p = dataPiece[1].toLowerCase();
        code = c === 'w' ? p.toUpperCase() : p;
      }

      for (const c of cls) {
        const m = c.match(/^(w|b)(p|n|b|r|q|k)$/i);
        if (m) {
          const color = m[1].toLowerCase();
          const piece = m[2].toLowerCase();
          code = color === 'w' ? piece.toUpperCase() : piece;
        }
        const sNum = c.match(/^square-([1-8])([1-8])$/);
        if (sNum) {
          square = FILES[Number(sNum[1]) - 1] + sNum[2];
        }
        const sAlg = c.match(/^(?:square-)?([a-h][1-8])$/i);
        if (sAlg) {
          square = sAlg[1].toLowerCase();
        }
      }

      if (code && square && /^[a-h][1-8]$/.test(square)) {
        map[square] = code;
      }
    }
    return map;
  }

  function getPlyCountFromMoveList() {
    const moveNodes = document.querySelectorAll(
      'wc-simple-move-list [data-ply], .move-list [data-ply], .vertical-move-list [data-ply], wc-simple-move-list .node, .move-list .node'
    );
    if (!moveNodes || !moveNodes.length) return null;
    let maxPly = 0;
    moveNodes.forEach(node => {
      const plyAttr = node.getAttribute?.('data-ply');
      if (plyAttr && !Number.isNaN(Number(plyAttr))) {
        maxPly = Math.max(maxPly, Number(plyAttr));
      }
    });
    return maxPly > 0 ? maxPly : moveNodes.length;
  }

  function getHighlightSquares(board) {
    const root = board.shadowRoot ?? board;
    const highlights = root.querySelectorAll('.highlight');
    const squares = [];
    for (const h of highlights) {
      for (const c of h.classList || []) {
        const m = c.match(/^square-([1-8])([1-8])$/);
        if (m) squares.push(FILES[Number(m[1]) - 1] + m[2]);
      }
    }
    return squares;
  }

  function detectTurn(board, piecesMap, plyCount) {
    const bottomActive = document.querySelector('.clock-bottom')?.classList?.contains('clock-player-turn');
    const topActive = document.querySelector('.clock-top')?.classList?.contains('clock-player-turn');

    if (bottomActive || topActive) {
      const flipped = isFlipped(board);
      const bottomColor = flipped ? 'black' : 'white';
      if (bottomActive) return bottomColor === 'white' ? 'w' : 'b';
      return bottomColor === 'white' ? 'b' : 'w';
    }

    const hlSquares = getHighlightSquares(board);
    if (hlSquares.length >= 2) {
      for (const sq of hlSquares) {
        const piece = piecesMap[sq];
        if (piece) {
          return piece === piece.toUpperCase() ? 'b' : 'w';
        }
      }
    }

    if (typeof plyCount === 'number' && plyCount > 0) {
      return plyCount % 2 === 0 ? 'w' : 'b';
    }

    return 'w';
  }

  function updateCastlingAndHalfmove(board, placement, pieces) {
    if (trackedState.boardRef !== board || placement === START_PLACEMENT) {
      trackedState.boardRef = board;
      trackedState.castling = {
        K: pieces.e1 === 'K' && pieces.h1 === 'R',
        Q: pieces.e1 === 'K' && pieces.a1 === 'R',
        k: pieces.e8 === 'k' && pieces.h8 === 'r',
        q: pieces.e8 === 'k' && pieces.a8 === 'r'
      };
      trackedState.hasFullHistory = (placement === START_PLACEMENT);
      trackedState.halfmove = 0;
      trackedState.prevPieces = { ...pieces };
    } else {
      if (pieces.e1 !== 'K') { trackedState.castling.K = false; trackedState.castling.Q = false; }
      if (pieces.h1 !== 'R') trackedState.castling.K = false;
      if (pieces.a1 !== 'R') trackedState.castling.Q = false;
      if (pieces.e8 !== 'k') { trackedState.castling.k = false; trackedState.castling.q = false; }
      if (pieces.h8 !== 'r') trackedState.castling.k = false;
      if (pieces.a8 !== 'r') trackedState.castling.q = false;
    }

    let castling = '';
    if (trackedState.castling.K) castling += 'K';
    if (trackedState.castling.Q) castling += 'Q';
    if (trackedState.castling.k) castling += 'k';
    if (trackedState.castling.q) castling += 'q';
    return castling || '-';
  }

  function detectEnPassant(board, pieces, turn) {
    const hl = getHighlightSquares(board);
    if (hl.length !== 2) return '-';
    const [sqA, sqB] = hl;
    if (sqA[0] !== sqB[0]) return '-';

    const rA = Number(sqA[1]);
    const rB = Number(sqB[1]);
    if (Math.abs(rA - rB) !== 2) return '-';

    const destSq = pieces[sqA] ? sqA : (pieces[sqB] ? sqB : null);
    if (!destSq) return '-';
    const piece = pieces[destSq];

    if (turn === 'b' && piece === 'P' && (rA === 2 || rB === 2) && (rA === 4 || rB === 4)) {
      return `${destSq[0]}3`;
    }
    if (turn === 'w' && piece === 'p' && (rA === 7 || rB === 7) && (rA === 5 || rB === 5)) {
      return `${destSq[0]}6`;
    }
    return '-';
  }

  function detect() {
    const board = findBoard();
    if (!board) {
      return { ok: false, reason: 'Procurando tabuleiro do Chess.com…' };
    }

    const flipped = isFlipped(board);
    const exact = fenFromPage(board);
    const pieces = visualPosition(board);
    const pieceCount = Object.keys(pieces).length;

    if (exact) {
      const turn = exact.fen.split(' ')[1] || 'w';
      return {
        ok: true,
        board,
        fen: exact.fen,
        source: exact.source,
        exact: true,
        limitation: null,
        pieces,
        pieceCount,
        flipped,
        turn,
        reason: ''
      };
    }

    if (pieceCount < 2) {
      return {
        ok: true,
        board,
        fen: null,
        source: null,
        exact: false,
        limitation: null,
        pieces,
        pieceCount,
        flipped,
        turn: 'w',
        reason: 'Tabuleiro localizado, aguardando peças carregarem…'
      };
    }

    const placement = window.ChessFen.piecePlacementFromMap(pieces);
    const plyCount = getPlyCountFromMoveList();
    const turn = detectTurn(board, pieces, plyCount);
    const castling = updateCastlingAndHalfmove(board, placement, pieces);
    const ep = detectEnPassant(board, pieces, turn);
    const fullmove = plyCount ? Math.floor(plyCount / 2) + 1 : 1;

    const rawFen = `${placement} ${turn} ${castling} ${ep} ${trackedState.halfmove} ${fullmove}`;
    const validated = window.ChessFen.validateFen(rawFen);

    if (!validated.ok) {
      return {
        ok: true,
        board,
        fen: null,
        source: null,
        exact: false,
        limitation: validated.reason,
        pieces,
        pieceCount,
        flipped,
        turn,
        reason: `Posição em transição ou inválida: ${validated.reason}`
      };
    }

    const limitation = trackedState.hasFullHistory
      ? null
      : 'Partida em andamento: roque estimado pela posição atual.';

    return {
      ok: true,
      board,
      fen: validated.fen,
      source: trackedState.hasFullHistory ? 'DOM + histórico completo' : 'DOM do tabuleiro',
      exact: trackedState.hasFullHistory,
      limitation,
      pieces,
      pieceCount,
      flipped,
      turn,
      reason: ''
    };
  }

  window.ChessBoardDetector = {
    findBoard,
    detect,
    visualPosition,
    isFlipped,
    deepQueryAll
  };
})();
