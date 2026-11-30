(() => {
  const PRESET_DEPTHS = ['5', '10', '15', '20', '25', '30', '35', '40'];

  function linePerspectiveScore(line, turn) {
    const sign = turn === 'b' ? -1 : 1;
    if (typeof line?.scoreMate === 'number' && line.scoreMate !== 0) {
      const m = line.scoreMate * sign;
      return m > 0 ? 50000 - Math.abs(m) * 100 : -50000 + Math.abs(m) * 100;
    }
    return (line?.scoreCp || 0) * sign;
  }

  function classifyMoveLines(lines = [], turn = 'w') {
    if (!lines.length) return [];
    const scores = lines.map(l => linePerspectiveScore(l, turn));
    const bestScore = scores[0];
    const secondScore = scores.length > 1 ? scores[1] : null;

    return lines.map((line, idx) => {
      const score = scores[idx];
      const diff = bestScore - score;

      if (idx === 0) {
        const isMateWin = typeof line.scoreMate === 'number' && (line.scoreMate * (turn === 'b' ? -1 : 1)) > 0;
        const hugeGap = secondScore !== null && (bestScore - secondScore) >= 200 && bestScore > -50;
        if (isMateWin || hugeGap) {
          return { label: 'Brilliant', cls: 'q-brilliant', color: '#06b6d4' };
        }
        return { label: 'Best', cls: 'q-best', color: '#22c55e' };
      }

      if (diff <= 15) {
        return { label: 'Excellent', cls: 'q-excellent', color: '#38bdf8' };
      }
      if (diff <= 80) {
        return { label: 'Good', cls: 'q-good', color: '#a3e635' };
      }
      return { label: 'Inaccuracy', cls: 'q-inaccuracy', color: '#f59e0b' };
    });
  }

  function formatEval(line) {
    if (!line) return { text: '0.00', isMate: false, barPct: 50 };
    if (typeof line.scoreMate === 'number' && line.scoreMate !== 0) {
      const m = line.scoreMate;
      return {
        text: m > 0 ? `MATE IN ${m}` : `-MATE IN ${Math.abs(m)}`,
        isMate: true,
        barPct: m > 0 ? 100 : 0
      };
    }
    const cp = line.scoreCp || 0;
    const pawns = cp / 100;
    const text = (pawns > 0 ? '+' : '') + pawns.toFixed(2);
    const sig = 50 + 50 * (2 / (1 + Math.exp(-0.004 * cp)) - 1);
    return {
      text,
      isMate: false,
      barPct: Math.max(4, Math.min(96, sig))
    };
  }

  function formatCompactNumber(n) {
    const val = Number(n) || 0;
    if (val >= 1e6) return `${(val / 1e6).toFixed(1)}M`;
    if (val >= 1e3) return `${(val / 1e3).toFixed(1)}k`;
    return String(val);
  }

  class ChessPanelUI {
    constructor(handlers) {
      this.handlers = handlers;
      this.host = null;
      this.shadow = null;
      this.settings = { ...window.ChessEngineSettings.DEFAULT_SETTINGS };
      this.collapsed = false;
      this.inSettings = false;
      this.currentTurn = 'w';
    }

    async mount() {
      if (this.host) return;
      const [htmlRes, cssRes] = await Promise.all([
        fetch(chrome.runtime.getURL('ui/panel.html')),
        fetch(chrome.runtime.getURL('ui/panel.css'))
      ]);
      const [htmlText, cssText] = await Promise.all([htmlRes.text(), cssRes.text()]);

      this.host = document.createElement('div');
      this.host.id = 'cca-pro-host';
      this.host.style.cssText = 'position:fixed;top:16px;right:16px;z-index:2147483645;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;';
      (document.body || document.documentElement).appendChild(this.host);

      this.shadow = this.host.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = cssText;
      const wrapper = document.createElement('div');
      wrapper.innerHTML = htmlText;
      this.shadow.append(style, wrapper);

      this.bindEvents();
    }

    $(id) {
      return this.shadow?.getElementById(id) || null;
    }

    bindEvents() {
      const fab = this.$('fab-toggle');
      const panel = this.$('panel');

      fab.onclick = () => {
        fab.classList.add('hidden');
        panel.classList.remove('hidden');
      };

      this.$('close-btn').onclick = () => {
        panel.classList.add('hidden');
        fab.classList.remove('hidden');
      };

      this.$('minimize-btn').onclick = () => {
        this.collapsed = !this.collapsed;
        this.$('body').classList.toggle('hidden', this.collapsed);
        this.$('minimize-btn').textContent = this.collapsed ? '+' : '−';
      };

      this.$('settings-btn').onclick = () => {
        this.inSettings = !this.inSettings;
        this.$('main-view').classList.toggle('hidden', this.inSettings);
        this.$('settings-view').classList.toggle('hidden', !this.inSettings);
        if (this.collapsed) {
          this.collapsed = false;
          this.$('body').classList.remove('hidden');
          this.$('minimize-btn').textContent = '−';
        }
      };

      this.$('save-settings-btn').onclick = () => {
        this.inSettings = false;
        this.$('settings-view').classList.add('hidden');
        this.$('main-view').classList.remove('hidden');
      };

      this.$('start-btn').onclick = () => this.handlers.onStart?.();
      this.$('stop-btn').onclick = () => this.handlers.onStop?.();
      this.$('clear-arrows-btn').onclick = () => this.handlers.onClearArrows?.();

      this.$('auto-btn').onclick = () => {
        this.updateSetting({ autoAnalyze: !this.settings.autoAnalyze });
      };

      this.$('arrows-btn').onclick = () => {
        this.updateSetting({ showArrows: !this.settings.showArrows });
      };

      this.$('quality-btn').onclick = () => {
        this.updateSetting({ classifyMoves: !this.settings.classifyMoves });
      };

      this.$('copy-fen-btn').onclick = async () => {
        const ok = await this.handlers.onCopyFen?.();
        if (ok) {
          const btn = this.$('copy-fen-btn');
          btn.textContent = 'Copied!';
          setTimeout(() => { btn.textContent = 'Copy FEN'; }, 1200);
        }
      };

      this.$('quick-depth-select').onchange = e => {
        const val = e.target.value;
        const customInput = this.$('quick-depth-custom');
        if (val === 'custom') {
          customInput.classList.remove('hidden');
          customInput.focus();
        } else {
          customInput.classList.add('hidden');
          this.updateSetting({ depth: Number(val) });
        }
      };

      this.$('quick-depth-custom').onchange = e => {
        const d = Math.max(1, Math.min(40, Number(e.target.value) || 15));
        this.updateSetting({ depth: d });
      };

      this.$('quick-mode-select').onchange = e => {
        this.updateSetting({ mode: e.target.value });
      };

      this.$('set-mode').onchange = e => this.updateSetting({ mode: e.target.value });
      this.$('set-depth').onchange = e => this.updateSetting({ depth: Math.max(1, Math.min(40, Number(e.target.value) || 15)) });
      this.$('set-movetime').onchange = e => this.updateSetting({ movetime: Math.max(200, Math.min(30000, Number(e.target.value) || 2000)) });
      this.$('set-multipv').onchange = e => this.updateSetting({ multiPv: Number(e.target.value) || 3 });
      this.$('set-hash').onchange = e => this.updateSetting({ hash: Number(e.target.value) || 32 });
      this.$('set-threads').onchange = e => this.updateSetting({ threads: Math.max(1, Math.min(4, Number(e.target.value) || 1)) });

      this.$('set-rating-preset').onchange = e => {
        const v = e.target.value;
        if (v === 'max') {
          this.updateSetting({ ratingPreset: 'max', limitStrength: false });
        } else {
          this.updateSetting({ ratingPreset: v, limitStrength: true, elo: Number(v) });
        }
      };

      this.$('set-best-color').onchange = e => this.updateSetting({ bestColor: e.target.value });
      this.$('set-alt-color').onchange = e => this.updateSetting({ altColor: e.target.value });

      this.$('set-opacity').oninput = e => {
        this.$('val-opacity').textContent = e.target.value;
        this.updateSetting({ opacity: Number(e.target.value) });
      };
      this.$('set-thickness').oninput = e => {
        this.$('val-thickness').textContent = e.target.value;
        this.updateSetting({ thickness: Number(e.target.value) });
      };

      this.$('set-classify').onchange = e => this.updateSetting({ classifyMoves: e.target.checked });
      this.$('set-only-best').onchange = e => this.updateSetting({ onlyBest: e.target.checked });
      this.$('set-auto').onchange = e => this.updateSetting({ autoAnalyze: e.target.checked });

      const handle = this.$('drag-handle');
      let dragging = false, startX = 0, startY = 0, startLeft = 0, startTop = 0;

      handle.addEventListener('mousedown', e => {
        if (e.target.closest('button')) return;
        dragging = true;
        const rect = this.host.getBoundingClientRect();
        startX = e.clientX;
        startY = e.clientY;
        startLeft = rect.left;
        startTop = rect.top;
        this.host.style.right = 'auto';
        this.host.style.left = `${startLeft}px`;
        this.host.style.top = `${startTop}px`;
      });

      this._onMouseMove = e => {
        if (!dragging) return;
        this.host.style.left = `${Math.max(0, startLeft + (e.clientX - startX))}px`;
        this.host.style.top = `${Math.max(0, startTop + (e.clientY - startY))}px`;
      };
      this._onMouseUp = () => { dragging = false; };

      window.addEventListener('mousemove', this._onMouseMove);
      window.addEventListener('mouseup', this._onMouseUp);
    }

    updateSetting(patch) {
      this.settings = { ...this.settings, ...patch };
      this.syncSettingsUI();
      this.handlers.onSettingsChange?.(this.settings, patch);
    }

    syncSettings(newSettings) {
      this.settings = { ...this.settings, ...newSettings };
      this.syncSettingsUI();
    }

    syncSettingsUI() {
      if (!this.shadow) return;
      const s = this.settings;

      const dStr = String(s.depth);
      if (PRESET_DEPTHS.includes(dStr)) {
        this.$('quick-depth-select').value = dStr;
        this.$('quick-depth-custom').classList.add('hidden');
      } else {
        this.$('quick-depth-select').value = 'custom';
        this.$('quick-depth-custom').classList.remove('hidden');
        this.$('quick-depth-custom').value = dStr;
      }

      this.$('quick-mode-select').value = s.mode;
      this.$('auto-btn').classList.toggle('active', s.autoAnalyze);
      this.$('auto-btn').textContent = `Auto-Analysis: ${s.autoAnalyze ? 'ON' : 'OFF'}`;
      this.$('arrows-btn').classList.toggle('active', s.showArrows);
      this.$('arrows-btn').textContent = `Arrows: ${s.showArrows ? 'ON' : 'OFF'}`;
      this.$('quality-btn').classList.toggle('active', s.classifyMoves);
      this.$('quality-btn').textContent = `Tags: ${s.classifyMoves ? 'ON' : 'OFF'}`;
      this.$('quality-note')?.classList.toggle('hidden', !s.classifyMoves);

      this.$('set-mode').value = s.mode;
      this.$('set-depth').value = s.depth;
      this.$('set-movetime').value = s.movetime;
      this.$('set-multipv').value = String(s.multiPv);
      this.$('set-hash').value = String(s.hash);
      this.$('set-threads').value = String(s.threads);
      this.$('set-rating-preset').value = s.limitStrength ? String(s.elo) : 'max';
      this.$('set-best-color').value = s.bestColor;
      this.$('set-alt-color').value = s.altColor;
      this.$('set-opacity').value = String(s.opacity);
      this.$('val-opacity').textContent = String(s.opacity);
      this.$('set-thickness').value = String(s.thickness);
      this.$('val-thickness').textContent = String(s.thickness);
      this.$('set-classify').checked = Boolean(s.classifyMoves);
      this.$('set-only-best').checked = Boolean(s.onlyBest);
      this.$('set-auto').checked = Boolean(s.autoAnalyze);
    }

    setStatus(text, tone = 'idle') {
      if (!this.shadow) return;
      this.$('status-text').textContent = text;
      const dot = this.$('dot');
      dot.className = 'dot' + (tone && tone !== 'idle' ? ` ${tone}` : '');
    }

    setTurn(turn) {
      this.currentTurn = turn || 'w';
      if (!this.shadow) return;
      this.$('turn-badge').textContent = turn === 'w' ? 'White' : (turn === 'b' ? 'Black' : '-');
    }

    updateAnalysis(lines = [], turn = this.currentTurn) {
      if (!this.shadow) return;
      const list = this.$('lines-list');
      list.innerHTML = '';

      if (!lines.length) {
        this.$('eval-score').textContent = '0.00';
        this.$('eval-score').classList.remove('mate');
        this.$('eval-bar-white').style.height = '50%';
        this.$('best-move-pill').textContent = '-';
        this.$('tel-depth').textContent = '0/0';
        this.$('tel-time').textContent = '0.0s';
        this.$('tel-nodes').textContent = '0';
        this.$('tel-nps').textContent = '0';
        return;
      }

      const best = lines[0];
      const ev = formatEval(best);
      const scoreEl = this.$('eval-score');
      scoreEl.textContent = ev.text;
      scoreEl.classList.toggle('mate', ev.isMate);
      this.$('eval-bar-white').style.height = `${ev.barPct}%`;
      this.$('best-move-pill').textContent = best.pv?.[0] || '-';

      this.$('tel-depth').textContent = `${best.depth || 0}/${best.seldepth || best.depth || 0}`;
      this.$('tel-time').textContent = `${((best.time || 0) / 1000).toFixed(1)}s`;
      this.$('tel-nodes').textContent = formatCompactNumber(best.nodes || 0);
      this.$('tel-nps').textContent = formatCompactNumber(best.nps || 0);

      const classifications = this.settings.classifyMoves ? classifyMoveLines(lines, turn) : [];

      lines.slice(0, this.settings.multiPv).forEach((line, idx) => {
        const item = document.createElement('div');
        item.className = 'line-item';

        const q = classifications[idx];
        item.style.borderLeftColor = q ? q.color : (idx === 0 ? this.settings.bestColor : this.settings.altColor);

        const lineEv = formatEval(line);
        const evalSpan = document.createElement('span');
        evalSpan.className = 'line-eval';
        evalSpan.textContent = lineEv.text;

        item.appendChild(evalSpan);

        if (q) {
          const qSpan = document.createElement('span');
          qSpan.className = `line-quality ${q.cls}`;
          qSpan.textContent = q.label;
          item.appendChild(qSpan);
        }

        const pvSpan = document.createElement('span');
        pvSpan.className = 'line-pv';
        pvSpan.textContent = (line.pv || []).slice(0, 5).join(' ');

        const dSpan = document.createElement('span');
        dSpan.className = 'line-depth';
        dSpan.textContent = `d${line.depth || 0}`;

        item.append(pvSpan, dSpan);
        list.appendChild(item);
      });
    }

    destroy() {
      if (this._onMouseMove) window.removeEventListener('mousemove', this._onMouseMove);
      if (this._onMouseUp) window.removeEventListener('mouseup', this._onMouseUp);
      this.host?.remove();
      this.host = null;
      this.shadow = null;
    }
  }

  window.ChessClassifyMoves = classifyMoveLines;
  window.ChessPanelUI = ChessPanelUI;
})();
