// Background Service Worker: manages Offscreen Document & tab Ports

const OFFSCREEN_PATH = 'offscreen/offscreen.html';
const ports = new Map();
let creatingOffscreen = null;
let portCounter = 0;

async function ensureOffscreen() {
  if (typeof chrome.offscreen === 'undefined') {
    throw new Error('API chrome.offscreen não suportada neste navegador.');
  }

  const contexts = await chrome.runtime.getContexts?.({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [chrome.runtime.getURL(OFFSCREEN_PATH)]
  });
  if (contexts && contexts.length > 0) return;

  if (creatingOffscreen) {
    await creatingOffscreen;
    return;
  }

  creatingOffscreen = chrome.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: ['WORKERS'],
    justification: 'Executar o motor Stockfish WebAssembly em Web Worker sem bloqueio de CSP.'
  });

  try {
    await creatingOffscreen;
  } finally {
    creatingOffscreen = null;
  }
}

async function sendToOffscreen(payload) {
  await ensureOffscreen();
  try {
    return await chrome.runtime.sendMessage({ target: 'offscreen', ...payload });
  } catch (err) {
    // Retry once if offscreen listener just initialized
    await new Promise(r => setTimeout(r, 80));
    return chrome.runtime.sendMessage({ target: 'offscreen', ...payload });
  }
}

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'chess-engine-port') return;

  const clientKey = `tab_${port.sender?.tab?.id ?? 'x'}_${++portCounter}`;
  ports.set(clientKey, port);

  port.onMessage.addListener(msg => {
    if (!msg || !msg.type) return;
    if (msg.type === 'ANALYZE' || msg.type === 'STOP' || msg.type === 'INIT') {
      sendToOffscreen({ clientKey, ...msg }).catch(err => {
        try {
          port.postMessage({
            type: 'ERROR',
            session: msg.session || 0,
            error: err?.message || 'Falha na comunicação com o motor.'
          });
        } catch (_) {}
      });
    }
  });

  port.onDisconnect.addListener(() => {
    ports.delete(clientKey);
    sendToOffscreen({ type: 'STOP', clientKey }).catch(() => {});
  });
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.target !== 'background') return false;
  const port = ports.get(msg.clientKey);
  if (port) {
    try {
      port.postMessage(msg);
    } catch (_) {
      ports.delete(msg.clientKey);
    }
  }
  sendResponse?.({ ok: true });
  return false;
});
