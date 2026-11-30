# Chess Engine Pro

Manifest V3 browser extension for **Chess.com** powered by **Stockfish 19 (WebAssembly)** running locally via Web Worker in an Offscreen Document.

## Features
- **Local Stockfish 19 WASM** (UCI, MultiPV 1-5, Depth 5-40 / Movetime / Infinite, Threads, Hash, ELO limit)
- **Side Perspective Selector** (Auto, Board Side, Always White, Always Black)
- **Resilient Board Detection** (Shadow DOM, flip, clocks, highlights, castling, en passant)
- **Live UI & SVG Arrows** (Vertical eval bar, mate display, customizable arrows)

## Installation
1. Download or clone this repository.
2. Open chrome://extensions (or opera://extensions in Opera GX).
3. Enable **Developer mode** -> **Load unpacked** and select this folder.

## License
Stockfish binaries are licensed under **GPLv3**.