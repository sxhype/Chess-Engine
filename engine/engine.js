(() => {
  function parseUciInfo(line, turn = 'w') {
    if (typeof line !== 'string' || !line.startsWith('info ')) return null;
    const tokens = line.trim().split(/\s+/);
    const info = {
      depth: null,
      seldepth: null,
      multipv: 1,
      scoreCp: null,
      scoreMate: null,
      nodes: null,
      nps: null,
      time: null,
      pv: []
    };

    let i = 1;
    while (i < tokens.length) {
      const tok = tokens[i];
      if (tok === 'depth' && i + 1 < tokens.length) {
        info.depth = Number(tokens[++i]);
      } else if (tok === 'seldepth' && i + 1 < tokens.length) {
        info.seldepth = Number(tokens[++i]);
      } else if (tok === 'multipv' && i + 1 < tokens.length) {
        info.multipv = Number(tokens[++i]);
      } else if (tok === 'nodes' && i + 1 < tokens.length) {
        info.nodes = Number(tokens[++i]);
      } else if (tok === 'nps' && i + 1 < tokens.length) {
        info.nps = Number(tokens[++i]);
      } else if (tok === 'time' && i + 1 < tokens.length) {
        info.time = Number(tokens[++i]);
      } else if (tok === 'score' && i + 2 < tokens.length) {
        const kind = tokens[++i];
        const val = Number(tokens[++i]);
        const sign = turn === 'b' ? -1 : 1; // Convert to White's perspective
        if (kind === 'cp' && !Number.isNaN(val)) {
          info.scoreCp = val * sign;
        } else if (kind === 'mate' && !Number.isNaN(val)) {
          info.scoreMate = val * sign;
        }
      } else if (tok === 'pv') {
        info.pv = tokens.slice(i + 1);
        break;
      }
      i++;
    }

    if (info.depth === null && info.pv.length === 0) return null;
    return info;
  }

  function parseBestmove(line) {
    if (typeof line !== 'string' || !line.startsWith('bestmove ')) return null;
    const parts = line.trim().split(/\s+/);
    const bestmove = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
    const ponderIdx = parts.indexOf('ponder');
    const ponder = ponderIdx !== -1 && parts[ponderIdx + 1] ? parts[ponderIdx + 1] : null;
    return { bestmove, ponder };
  }

  class StockfishUciEngine {
    constructor(onEvent) {
      this.onEvent = onEvent;
      this.worker = null;
      this.ready = false;
      this.uciOk = false;
      this.initPromise = null;
      this.currentSession = 0;
      this.currentTurn = 'w';
      this.searching = false;
      this.pendingStart = null;
      this.linesByPv = new Map();
      this.lastOptions = {};
      this.readyWaiters = [];
      this.lastEmitTs = 0;
      this.emitTimer = null;
    }

    getWorkerUrl() {
      const wasmUrl = chrome.runtime.getURL('engine/stockfish/stockfish.wasm');
      const workerBase = chrome.runtime.getURL('engine/stockfish.worker.js');
      return `${workerBase}#${encodeURIComponent(wasmUrl)}`;
    }

    init() {
      if (this.initPromise) return this.initPromise;
      this.initPromise = new Promise((resolve, reject) => {
        try {
          const url = this.getWorkerUrl();
          this.worker = new Worker(url);
        } catch (err) {
          this.initPromise = null;
          reject(err);
          return;
        }

        const timeout = setTimeout(() => {
          if (!this.ready) {
            reject(new Error('Tempo esgotado ao inicializar Stockfish WASM.'));
          }
        }, 15000);

        this.worker.onmessage = e => {
          const raw = typeof e.data === 'string' ? e.data : String(e.data || '');
          for (const line of raw.split(/\r?\n/)) {
            if (!line.trim()) continue;
            this.handleUciLine(line.trim(), () => {
              clearTimeout(timeout);
              resolve();
            });
          }
        };

        this.worker.onerror = err => {
          clearTimeout(timeout);
          this.onEvent?.({
            type: 'ERROR',
            session: this.currentSession,
            error: `Erro no Worker Stockfish: ${err.message || 'falha desconhecida'}`
          });
          this.restartWorker();
        };

        this.send('uci');
      });
      return this.initPromise;
    }

    restartWorker() {
      this.terminate();
      this.init().catch(err => {
        this.onEvent?.({
          type: 'ERROR',
          session: this.currentSession,
          error: err.message
        });
      });
    }

    send(cmd) {
      if (!this.worker) return;
      this.worker.postMessage(cmd);
    }

    waitForReady() {
      return new Promise(resolve => {
        this.readyWaiters.push(resolve);
        this.send('isready');
      });
    }

    handleUciLine(line, onInitialReady) {
      if (line === 'uciok') {
        this.uciOk = true;
        this.send('isready');
        return;
      }

      if (line === 'readyok') {
        if (!this.ready) {
          this.ready = true;
          onInitialReady?.();
          this.onEvent?.({ type: 'READY' });
        }
        while (this.readyWaiters.length) {
          const fn = this.readyWaiters.shift();
          fn();
        }
        if (this.pendingStart) {
          const job = this.pendingStart;
          this.pendingStart = null;
          this.executeSearch(job);
        }
        return;
      }

      const bm = parseBestmove(line);
      if (bm) {
        this.searching = false;
        clearTimeout(this.emitTimer);
        this.emitTimer = null;
        this.emitUpdate(true, bm.bestmove);

        if (this.pendingStart) {
          const job = this.pendingStart;
          this.pendingStart = null;
          this.executeSearch(job);
        }
        return;
      }

      const info = parseUciInfo(line, this.currentTurn);
      if (info && this.searching) {
        const existing = this.linesByPv.get(info.multipv) || {};
        this.linesByPv.set(info.multipv, {
          multipv: info.multipv,
          depth: info.depth ?? existing.depth ?? 0,
          seldepth: info.seldepth ?? existing.seldepth ?? 0,
          scoreCp: info.scoreCp !== null ? info.scoreCp : (info.scoreMate !== null ? null : existing.scoreCp ?? 0),
          scoreMate: info.scoreMate !== null ? info.scoreMate : (info.scoreCp !== null ? null : existing.scoreMate ?? null),
          nodes: info.nodes ?? existing.nodes ?? 0,
          nps: info.nps ?? existing.nps ?? 0,
          time: info.time ?? existing.time ?? 0,
          pv: info.pv.length ? info.pv : (existing.pv || [])
        });

        const now = Date.now();
        if (now - this.lastEmitTs >= 80) {
          this.lastEmitTs = now;
          this.emitUpdate(false, null);
        } else if (!this.emitTimer) {
          this.emitTimer = setTimeout(() => {
            this.emitTimer = null;
            this.lastEmitTs = Date.now();
            this.emitUpdate(false, null);
          }, 80);
        }
      }
    }

    emitUpdate(done, bestmove) {
      const sorted = Array.from(this.linesByPv.values()).sort((a, b) => a.multipv - b.multipv);
      this.onEvent?.({
        type: done ? 'BESTMOVE' : 'INFO',
        session: this.currentSession,
        bestmove: bestmove || sorted[0]?.pv?.[0] || null,
        lines: sorted
      });
    }

    applyOptions(options = {}) {
      const threads = Math.max(1, Math.min(4, Number(options.threads) || 1));
      const hash = Math.max(16, Math.min(256, Number(options.hash) || 32));
      const multiPv = Math.max(1, Math.min(5, Number(options.multiPv) || 3));
      const limitStrength = Boolean(options.limitStrength);
      const elo = Math.max(1320, Math.min(3190, Number(options.elo) || 1500));

      if (this.lastOptions.threads !== threads) {
        this.send(`setoption name Threads value ${threads}`);
        this.lastOptions.threads = threads;
      }
      if (this.lastOptions.hash !== hash) {
        this.send(`setoption name Hash value ${hash}`);
        this.lastOptions.hash = hash;
      }
      if (this.lastOptions.multiPv !== multiPv) {
        this.send(`setoption name MultiPV value ${multiPv}`);
        this.lastOptions.multiPv = multiPv;
      }
      if (this.lastOptions.limitStrength !== limitStrength) {
        this.send(`setoption name UCI_LimitStrength value ${limitStrength ? 'true' : 'false'}`);
        this.lastOptions.limitStrength = limitStrength;
      }
      if (limitStrength && this.lastOptions.elo !== elo) {
        this.send(`setoption name UCI_Elo value ${elo}`);
        this.lastOptions.elo = elo;
      }
    }

    async analyze(job) {
      this.currentSession = job.session;
      this.pendingStart = job;

      await this.init();

      if (this.searching) {
        this.send('stop');
      } else {
        const nextJob = this.pendingStart;
        if (nextJob && nextJob.session === this.currentSession) {
          this.pendingStart = null;
          this.executeSearch(nextJob);
        }
      }
    }

    executeSearch(job) {
      if (job.session !== this.currentSession) return;
      this.linesByPv.clear();
      this.currentTurn = (job.fen.split(/\s+/)[1] === 'b') ? 'b' : 'w';
      this.applyOptions(job.options || {});

      if (job.newGame) {
        this.send('ucinewgame');
      }

      this.send(`position fen ${job.fen}`);
      this.searching = true;

      const mode = job.mode || 'depth';
      if (mode === 'infinite') {
        this.send('go infinite');
      } else if (mode === 'movetime') {
        const ms = Math.max(200, Math.min(30000, Number(job.movetime) || 2000));
        this.send(`go movetime ${ms}`);
      } else {
        const depth = Math.max(1, Math.min(40, Number(job.depth) || 15));
        this.send(`go depth ${depth}`);
      }
    }

    stop(session) {
      if (session && session !== this.currentSession) return;
      this.pendingStart = null;
      if (this.searching) {
        this.send('stop');
      }
    }

    terminate() {
      clearTimeout(this.emitTimer);
      this.emitTimer = null;
      if (this.worker) {
        try { this.send('quit'); } catch (_) {}
        try { this.worker.terminate(); } catch (_) {}
        this.worker = null;
      }
      this.ready = false;
      this.uciOk = false;
      this.searching = false;
      this.initPromise = null;
      this.lastOptions = {};
    }
  }

  if (typeof globalThis !== 'undefined') {
    globalThis.StockfishUciEngine = StockfishUciEngine;
    globalThis.parseUciInfo = parseUciInfo;
    globalThis.parseBestmove = parseBestmove;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { StockfishUciEngine, parseUciInfo, parseBestmove };
  }
})();
