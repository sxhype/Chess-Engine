(() => {
  const FILES = 'abcdefgh';

  function piecePlacementFromMap(map) {
    const rows = [];
    for (let rank = 8; rank >= 1; rank--) {
      let row = '';
      let empty = 0;
      for (let file = 0; file < 8; file++) {
        const square = FILES[file] + rank;
        const piece = map[square];
        if (!piece) {
          empty++;
        } else {
          if (empty) {
            row += empty;
            empty = 0;
          }
          row += piece;
        }
      }
      if (empty) row += empty;
      rows.push(row);
    }
    return rows.join('/');
  }

  function validateFen(fen) {
    if (!fen || typeof fen !== 'string') {
      return { ok: false, reason: 'Empty or invalid FEN.' };
    }
    const trimmed = fen.trim().replace(/\s+/g, ' ');
    const parts = trimmed.split(' ');
    if (parts.length < 4 || parts.length > 6) {
      return { ok: false, reason: 'FEN must contain 4 to 6 fields.' };
    }

    const [placement, turn, castling, ep] = parts;
    const rows = placement.split('/');
    if (rows.length !== 8) {
      return { ok: false, reason: 'Board must have 8 ranks.' };
    }

    let whiteKings = 0;
    let blackKings = 0;

    for (let rIdx = 0; rIdx < 8; rIdx++) {
      const row = rows[rIdx];
      let count = 0;
      let prevDigit = false;
      for (const ch of row) {
        if (/[1-8]/.test(ch)) {
          if (prevDigit) {
            return { ok: false, reason: 'Invalid consecutive digits in FEN.' };
          }
          count += Number(ch);
          prevDigit = true;
        } else if (/[pnbrqkPNBRQK]/.test(ch)) {
          prevDigit = false;
          if ((rIdx === 0 || rIdx === 7) && (ch === 'p' || ch === 'P')) {
            return { ok: false, reason: 'Pawn cannot be on rank 1 or 8.' };
          }
          if (ch === 'K') whiteKings++;
          if (ch === 'k') blackKings++;
          count += 1;
        } else {
          return { ok: false, reason: `Invalid FEN character: ${ch}` };
        }
      }
      if (count !== 8) {
        return { ok: false, reason: `Rank ${8 - rIdx} does not sum to 8 squares.` };
      }
    }

    if (whiteKings !== 1 || blackKings !== 1) {
      return { ok: false, reason: 'Invalid position: each side must have 1 king.' };
    }

    if (!/^[wb]$/.test(turn)) {
      return { ok: false, reason: 'Invalid turn in FEN.' };
    }

    if (castling !== '-' && !/^(?!.*(.).*\1)[KQkq]{1,4}$/.test(castling)) {
      return { ok: false, reason: 'Invalid castling rights in FEN.' };
    }

    if (ep !== '-' && !/^[a-h][36]$/.test(ep)) {
      return { ok: false, reason: 'Invalid en passant square in FEN.' };
    }

    const halfmove = parts[4] !== undefined ? Number(parts[4]) : 0;
    const fullmove = parts[5] !== undefined ? Number(parts[5]) : 1;
    if (!Number.isInteger(halfmove) || halfmove < 0 || !Number.isInteger(fullmove) || fullmove < 1) {
      return { ok: false, reason: 'Invalid move counters in FEN.' };
    }

    const normalized = `${placement} ${turn} ${castling} ${ep} ${halfmove} ${fullmove}`;
    return { ok: true, fen: normalized };
  }

  function parseFen(fen) {
    const check = validateFen(fen);
    if (!check.ok) return { ok: false, reason: check.reason };
    const [placement, turn, castling, ep, halfmove, fullmove] = check.fen.split(' ');
    const map = {};
    const rows = placement.split('/');
    for (let r = 0; r < 8; r++) {
      let f = 0;
      const rank = 8 - r;
      for (const ch of rows[r]) {
        if (/[1-8]/.test(ch)) {
          f += Number(ch);
        } else {
          map[FILES[f] + rank] = ch;
          f++;
        }
      }
    }
    return {
      ok: true,
      fen: check.fen,
      map,
      turn,
      castling,
      ep,
      halfmove: Number(halfmove),
      fullmove: Number(fullmove)
    };
  }

  const api = { FILES, piecePlacementFromMap, validateFen, parseFen };
  if (typeof window !== 'undefined') window.ChessFen = api;
  if (typeof globalThis !== 'undefined') globalThis.ChessFen = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
