const assert = require('assert');
const path = require('path');
const { spawn } = require('child_process');

const fenParser = require('../content/fen-parser.js');
const { parseUciInfo, parseBestmove } = require('../engine/engine.js');

// 1. FEN Parser Tests
console.log('Running FEN parser tests...');
const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
assert.strictEqual(fenParser.validateFen(startFen).ok, true);
assert.strictEqual(fenParser.validateFen('8/8/8/8/8/8/8/8 w - - 0 1').ok, false, 'Missing kings must fail');
assert.strictEqual(fenParser.validateFen('Pnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1').ok, false, 'Pawn on rank 8 must fail');
assert.strictEqual(fenParser.validateFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR x KQkq - 0 1').ok, false, 'Invalid turn must fail');
assert.strictEqual(fenParser.validateFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq e4 0 1').ok, false, 'Invalid ep square must fail');
assert.strictEqual(fenParser.validateFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1').ok, true, 'Valid ep square e3 must pass');

const parsed = fenParser.parseFen(startFen);
assert.strictEqual(parsed.ok, true);
assert.strictEqual(parsed.map.e1, 'K');
assert.strictEqual(parsed.map.e8, 'k');
assert.strictEqual(fenParser.piecePlacementFromMap(parsed.map), 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR');

// 2. UCI Parser Tests
console.log('Running UCI parser tests...');
const uciLineWhite = 'info depth 18 seldepth 24 multipv 2 score cp 125 nodes 450000 nps 900000 time 500 pv e2e4 e7e5 g1f3';
const infoW = parseUciInfo(uciLineWhite, 'w');
assert.strictEqual(infoW.depth, 18);
assert.strictEqual(infoW.seldepth, 24);
assert.strictEqual(infoW.multipv, 2);
assert.strictEqual(infoW.scoreCp, 125);
assert.strictEqual(infoW.nodes, 450000);
assert.strictEqual(infoW.nps, 900000);
assert.strictEqual(infoW.time, 500);
assert.deepStrictEqual(infoW.pv, ['e2e4', 'e7e5', 'g1f3']);

// Perspective conversion for Black to move: +125 cp from Black's perspective = -125 cp (Black advantage)
const infoB = parseUciInfo(uciLineWhite, 'b');
assert.strictEqual(infoB.scoreCp, -125);

const mateLine = 'info depth 12 seldepth 10 multipv 1 score mate 3 nodes 12000 nps 120000 time 100 pv h5f7 e8d8 f7f8';
const infoMateB = parseUciInfo(mateLine, 'b');
assert.strictEqual(infoMateB.scoreMate, -3);

const bm = parseBestmove('bestmove e2e4 ponder e7e5');
assert.deepStrictEqual(bm, { bestmove: 'e2e4', ponder: 'e7e5' });

// 3. Board Detector Mock Shadow DOM Tests
console.log('Running Board Detector tests...');
global.window = { ChessFen: fenParser };
const fileMap = { a:1, b:2, c:3, d:4, e:5, f:6, g:7, h:8 };
const typeMap = { R:'wr', N:'wn', B:'wb', Q:'wq', K:'wk', P:'wp', r:'br', n:'bn', b:'bb', q:'bq', k:'bk', p:'bp' };
const mockPieces = Object.entries(parsed.map).map(([sq, code]) => ({
  classList: ['piece', typeMap[code], `square-${fileMap[sq[0]]}${sq[1]}`],
  getAttribute: () => null
}));
const mockBoard = {
  tagName: 'WC-CHESS-BOARD',
  classList: { contains: () => false },
  shadowRoot: { querySelectorAll: sel => sel.includes('.piece') ? mockPieces : [] },
  querySelectorAll: () => [],
  getBoundingClientRect: () => ({ width: 640, height: 640 })
};
global.document = {
  querySelectorAll: sel => sel.includes('wc-chess-board') ? [mockBoard] : [],
  querySelector: sel => sel === '.clock-bottom' ? { classList: { contains: c => c === 'clock-player-turn' } } : null
};

require('../content/board-detector.js');
const detected = window.ChessBoardDetector.detect();
assert.strictEqual(detected.ok, true);
assert.strictEqual(detected.pieceCount, 32);
assert.strictEqual(detected.fen, startFen);
assert.strictEqual(detected.flipped, false);

// 4. Real Stockfish 19 WASM Integration Test
console.log('Running Stockfish 19 WASM integration test...');
const sfPath = path.resolve(__dirname, '../engine/stockfish/stockfish.js');
const child = spawn(process.execPath, [sfPath], { stdio: ['pipe', 'pipe', 'pipe'] });

let output = '';
let done = false;

const timeout = setTimeout(() => {
  if (!done) {
    child.kill();
    assert.fail('Stockfish WASM test timed out');
  }
}, 10000);

child.stdout.on('data', chunk => {
  output += chunk.toString();
  if (!done && output.includes('bestmove ')) {
    done = true;
    clearTimeout(timeout);
    const bestLine = output.split(/\r?\n/).find(l => l.startsWith('bestmove '));
    console.log('Stockfish WASM bestmove:', bestLine);
    assert(bestLine && bestLine.includes('e1e8'), `Expected bestmove e1e8, got: ${bestLine}`);
    child.stdin.write('quit\n');
    console.log('ALL TESTS PASSED!');
    process.exit(0);
  }
});

child.stdin.write('uci\nisready\nposition fen 6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1\ngo depth 6\n');
