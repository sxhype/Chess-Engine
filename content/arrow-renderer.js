(() => {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  let overlaySvg = null;
  let currentBoard = null;
  let currentMoves = [];
  let currentFlipped = false;
  let currentStyle = {
    showArrows: true,
    onlyBest: false,
    bestColor: '#22c55e',
    altColor: '#f59e0b',
    moveColors: null,
    opacity: 0.85,
    thickness: 15
  };
  let listenersAttached = false;
  let resizeObs = null;

  function ensureSvg() {
    if (overlaySvg && document.documentElement.contains(overlaySvg)) return overlaySvg;

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 800 800');
    svg.style.cssText = [
      'position: fixed',
      'pointer-events: none',
      'z-index: 2147483640',
      'margin: 0',
      'padding: 0',
      'overflow: visible'
    ].join(';');

    const defs = document.createElementNS(SVG_NS, 'defs');
    for (let i = 0; i < 5; i++) {
      const marker = document.createElementNS(SVG_NS, 'marker');
      marker.setAttribute('id', `cca-marker-${i}`);
      marker.setAttribute('markerWidth', '4');
      marker.setAttribute('markerHeight', '4');
      marker.setAttribute('refX', '2.4');
      marker.setAttribute('refY', '2');
      marker.setAttribute('orient', 'auto');
      marker.setAttribute('markerUnits', 'strokeWidth');

      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', 'M0,0.4 L3.2,2 L0,3.6 Z');
      path.setAttribute('id', `cca-marker-path-${i}`);
      marker.appendChild(path);
      defs.appendChild(marker);
    }
    svg.appendChild(defs);

    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'cca-arrows-group');
    svg.appendChild(group);

    (document.body || document.documentElement).appendChild(svg);
    overlaySvg = svg;

    if (!listenersAttached) {
      listenersAttached = true;
      window.addEventListener('scroll', syncPosition, { passive: true, capture: true });
      window.addEventListener('resize', syncPosition, { passive: true });
    }
    return svg;
  }

  function observeBoardResize(board) {
    if (!board || typeof ResizeObserver === 'undefined') return;
    if (resizeObs) resizeObs.disconnect();
    resizeObs = new ResizeObserver(() => syncPosition());
    resizeObs.observe(board);
  }

  function syncPosition() {
    if (!overlaySvg || !currentBoard || !document.documentElement.contains(currentBoard)) {
      if (overlaySvg) overlaySvg.style.display = 'none';
      return;
    }
    const rect = currentBoard.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) {
      overlaySvg.style.display = 'none';
      return;
    }
    overlaySvg.style.display = 'block';
    overlaySvg.style.left = `${rect.left}px`;
    overlaySvg.style.top = `${rect.top}px`;
    overlaySvg.style.width = `${rect.width}px`;
    overlaySvg.style.height = `${rect.height}px`;
  }

  function squareCenter(sq, flipped) {
    const fileIdx = sq.charCodeAt(0) - 97;
    const rankNum = Number(sq[1]);
    const col = flipped ? (7 - fileIdx) : fileIdx;
    const row = flipped ? (rankNum - 1) : (8 - rankNum);
    return { x: col * 100 + 50, y: row * 100 + 50 };
  }

  function render(board, moves, flipped = false, styleOptions = {}) {
    if (currentBoard !== board) {
      currentBoard = board;
      observeBoardResize(board);
    }
    currentMoves = Array.isArray(moves) ? moves : [];
    currentFlipped = Boolean(flipped);
    currentStyle = { ...currentStyle, ...styleOptions };

    if (!board || !currentStyle.showArrows || !currentMoves.length) {
      clear();
      return;
    }

    const svg = ensureSvg();
    syncPosition();

    const group = svg.querySelector('#cca-arrows-group');
    group.innerHTML = '';

    const list = currentStyle.onlyBest ? currentMoves.slice(0, 1) : currentMoves.slice(0, 5);
    const seen = new Set();
    const uniqueItems = [];
    for (let idx = 0; idx < list.length; idx++) {
      const m = list[idx];
      if (!m || typeof m !== 'string' || m.length < 4) continue;
      const key = m.slice(0, 4);
      if (!seen.has(key)) {
        seen.add(key);
        const customColor = Array.isArray(currentStyle.moveColors) ? currentStyle.moveColors[idx] : null;
        uniqueItems.push({ move: key, idx: uniqueItems.length, customColor });
      }
    }

    for (let i = uniqueItems.length - 1; i >= 0; i--) {
      const item = uniqueItems[i];
      const fromSq = item.move.slice(0, 2);
      const toSq = item.move.slice(2, 4);
      if (!/^[a-h][1-8]$/.test(fromSq) || !/^[a-h][1-8]$/.test(toSq)) continue;

      const p1 = squareCenter(fromSq, currentFlipped);
      const p2 = squareCenter(toSq, currentFlipped);
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;

      const ux = dx / len;
      const uy = dy / len;
      const x1 = p1.x + ux * 14;
      const y1 = p1.y + uy * 14;
      const x2 = p2.x - ux * 22;
      const y2 = p2.y - uy * 22;

      const isBest = item.idx === 0;
      const color = item.customColor || (isBest ? currentStyle.bestColor : currentStyle.altColor);
      const markerPath = svg.querySelector(`#cca-marker-path-${item.idx}`);
      if (markerPath) markerPath.setAttribute('fill', color);

      const baseWidth = Number(currentStyle.thickness) || 15;
      const width = isBest ? baseWidth : Math.max(6, baseWidth * 0.72);
      const baseOpacity = Number(currentStyle.opacity) || 0.85;
      const opacity = isBest ? baseOpacity : Math.max(0.2, baseOpacity * 0.76);

      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', x1.toFixed(1));
      line.setAttribute('y1', y1.toFixed(1));
      line.setAttribute('x2', x2.toFixed(1));
      line.setAttribute('y2', y2.toFixed(1));
      line.setAttribute('stroke', color);
      line.setAttribute('stroke-width', String(width));
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('stroke-opacity', String(opacity.toFixed(2)));
      line.setAttribute('marker-end', `url(#cca-marker-${item.idx})`);
      group.appendChild(line);
    }
  }

  function clear() {
    currentMoves = [];
    if (overlaySvg) {
      const group = overlaySvg.querySelector('#cca-arrows-group');
      if (group) group.innerHTML = '';
    }
  }

  function destroy() {
    clear();
    if (resizeObs) {
      resizeObs.disconnect();
      resizeObs = null;
    }
    if (overlaySvg) {
      overlaySvg.remove();
      overlaySvg = null;
    }
    currentBoard = null;
  }

  window.ChessArrowRenderer = { render, clear, destroy, syncPosition };
})();
