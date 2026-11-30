<div align="center">

# ♞ Chess Engine Pro

**Real-time Stockfish 19 WASM analyzer for Chess.com**

<p>
  <a href="https://developer.chrome.com/docs/extensions/mv3/intro/"><img src="https://img.shields.io/badge/Manifest-V3-22c55e?style=flat-square" alt="Manifest V3" /></a>
  <a href="https://github.com/nmrugg/stockfish.js"><img src="https://img.shields.io/badge/Engine-Stockfish%2019%20WASM-blue?style=flat-square" alt="Stockfish 19 WASM" /></a>
  <a href="#installation"><img src="https://img.shields.io/badge/Browser-Opera%20GX%20(Chromium)-orange?style=flat-square" alt="Opera GX and Chromium" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPLv3-lightgrey?style=flat-square" alt="License GPLv3" /></a>
</p>

<p>
  <a href="#english">English</a> · <a href="#portugues-brasil">Português (Brasil)</a>
</p>

</div>

<a id="english"></a>
## English

**Chess Engine Pro** is a Manifest V3 browser extension for Chess.com that runs **Stockfish 19 (WebAssembly)** locally inside your browser. All calculations happen offline through a Web Worker in an Offscreen Document, avoiding external servers and page CSP restrictions.

### Features

- **Local Stockfish 19 WASM**: Full UCI support with configurable Depth (5 to 40 or custom), Move Time, and Continuous (`infinite`) analysis.
- **Engine Strength & MultiPV**: Adjust Threads, Hash Memory, MultiPV (1, 2, 3, or 5 lines), and ELO rating limits (`UCI_LimitStrength` / `UCI_Elo`).
- **Side Perspective Selector**: Analyze automatically based on whose turn it is, lock to your board orientation, or force White/Black move suggestions.
- **Resilient Board Detection**: Reads `wc-chess-board` (including Shadow DOM), board orientation, active clocks, last-move highlights, castling rights, and en passant.
- **Floating UI & SVG Arrows**: Vertical evaluation bar, forced mate indicator (`MATE IN N`), real-time Depth, SelDepth, Nodes, and NPS, plus customizable SVG arrows (colors, opacity, thickness, and best-move-only mode).

### Installation

1. Download this repository (click **Code → Download ZIP** or download a release) and extract the folder.
2. Open `opera://extensions` in Opera GX (or `chrome://extensions` in other Chromium browsers).
3. Turn on **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the extracted folder (where `manifest.json` is located).
5. Open any game, analysis board, or puzzle on `https://www.chess.com/` and the panel will appear automatically.

> **Compatibility:** Tested on Opera GX. It has not been tested on other browsers (such as Chrome, Edge, or Brave), though it may work on any Chromium-based browser that supports Manifest V3 and the Offscreen API.

### Automated Tests

If you have Node.js installed, you can run the FEN parser, UCI parser, and Stockfish WASM integration tests with `node tests/test.js`.

### License & Credits

The bundled `stockfish.js` and `stockfish.wasm` binaries are licensed under **GPLv3**, based on [official-stockfish/Stockfish](https://github.com/official-stockfish/Stockfish) and [nmrugg/stockfish.js](https://github.com/nmrugg/stockfish.js).

> **Note:** This project was built with the assistance of Artificial Intelligence.

<a id="portugues-brasil"></a>
## Português (Brasil)

O **Chess Engine Pro** é uma extensão Manifest V3 para o Chess.com que roda o **Stockfish 19 (WebAssembly)** localmente no navegador. Toda a análise acontece offline em um Web Worker dentro de um Offscreen Document, sem depender de servidores externos e sem sofrer bloqueios de CSP da página.

### Recursos

- **Stockfish 19 WASM local**: Suporte completo ao protocolo UCI, com profundidade configurável (Depth de 5 a 40 ou valor personalizado), análise por tempo e modo contínuo (`infinite`).
- **Opções do motor e MultiPV**: Ajuste de Threads, memória Hash, quantidade de linhas (MultiPV 1, 2, 3 ou 5) e limite de força por ELO (`UCI_LimitStrength` / `UCI_Elo`).
- **Seletor de lado**: Escolha entre analisar automaticamente pela vez atual, travar no lado do seu tabuleiro ou forçar sugestões apenas para as Brancas ou para as Pretas.
- **Reconhecimento estável do tabuleiro**: Lê o `wc-chess-board` (incluindo Shadow DOM), orientação invertida, relógios ativos, destaques do último lance, direitos de roque e en passant.
- **Painel flutuante e setas SVG**: Barra vertical de avaliação, aviso de mate forçado (`MATE IN N`), telemetria em tempo real (Depth, SelDepth, Nodes e NPS) e setas personalizáveis em cor, opacidade, espessura e modo de melhor lance único.

### Como instalar

1. Baixe este repositório (em **Code → Download ZIP** ou na aba **Releases**) e extraia a pasta no seu computador.
2. Abra `opera://extensions` no Opera GX (ou `chrome://extensions` em outros navegadores Chromium).
3. Ative o **Modo do desenvolvedor** no canto superior direito.
4. Clique em **Carregar sem compactação** e selecione a pasta extraída (onde fica o arquivo `manifest.json`).
5. Abra qualquer partida, tabuleiro de análise ou problema em `https://www.chess.com/` para o painel aparecer automaticamente.

> **Compatibilidade:** Testado apenas no Opera GX. Não foi testado em outros navegadores (como Chrome, Edge ou Brave), mas talvez funcione normalmente em qualquer navegador baseado em Chromium com suporte a Manifest V3 e à API Offscreen.

### Testes automatizados

Caso tenha o Node.js instalado, você pode validar o parser de FEN, o interpretador UCI e o funcionamento do Stockfish WASM rodando `node tests/test.js`.

### Licença e créditos

Os arquivos `stockfish.js` e `stockfish.wasm` incluídos no projeto seguem a licença **GPLv3**, com base em [official-stockfish/Stockfish](https://github.com/official-stockfish/Stockfish) e [nmrugg/stockfish.js](https://github.com/nmrugg/stockfish.js).

> **Aviso:** Este projeto foi desenvolvido com o auxílio de Inteligência Artificial.
