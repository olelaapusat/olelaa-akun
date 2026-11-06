// Berjalan di jendela tiap akun. Hanya melaporkan JENIS tombol yang diklik
// (Suka, Komen, Kirim, dll.) ke dashboard. Isi chat/komen tidak dibaca.
const { ipcRenderer, contextBridge, webFrame } = require('electron');

// navigator.userAgentData: tampil sebagai Google Chrome (bukan "Chromium" saja), supaya situs seperti
// WhatsApp Web tidak menyuruh "update Google Chrome". Dijalankan sebelum skrip halaman.
const PATCH_UA = function () {
  try {
    const ua = navigator.userAgentData;
    if (!ua || ua.brands.some((b) => b.brand === 'Google Chrome')) return;
    const v = (ua.brands.find((b) => b.brand === 'Chromium') || {}).version || '152';
    const brands = [{ brand: 'Google Chrome', version: v }, ...ua.brands];
    const asli = ua.getHighEntropyValues.bind(ua);
    const palsu = {
      brands, mobile: ua.mobile, platform: ua.platform,
      getHighEntropyValues: async (hints) => {
        const r = await asli(hints);
        r.brands = brands;
        if (Array.isArray(r.fullVersionList)) { const cr = r.fullVersionList.find((b) => b.brand === 'Chromium'); if (cr) r.fullVersionList = [{ brand: 'Google Chrome', version: cr.version }, ...r.fullVersionList]; }
        return r;
      },
      toJSON: () => ({ brands, mobile: ua.mobile, platform: ua.platform })
    };
    Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => palsu, configurable: true });
    // window.chrome di Google Chrome asli punya app / csi / loadTimes; di Electron kosong
    const c = window.chrome || (window.chrome = {});
    if (!c.app) c.app = { isInstalled: false, InstallState: { DISABLED: 'disabled', INSTALLED: 'installed', NOT_INSTALLED: 'not_installed' }, RunningState: { CANNOT_RUN: 'cannot_run', READY_TO_RUN: 'ready_to_run', RUNNING: 'running' }, getDetails: () => null, getIsInstalled: () => false };
    if (!c.csi) c.csi = () => ({ onloadT: Date.now(), pageT: performance.now(), startE: Date.now(), tran: 15 });
    if (!c.loadTimes) c.loadTimes = () => ({ commitLoadTime: Date.now() / 1000, connectionInfo: 'h2', finishDocumentLoadTime: 0, finishLoadTime: 0, firstPaintAfterLoadTime: 0, firstPaintTime: 0, navigationType: 'Other', npnNegotiatedProtocol: 'h2', requestTime: Date.now() / 1000, startLoadTime: Date.now() / 1000, wasAlternateProtocolAvailable: false, wasFetchedViaSpdy: true, wasNpnNegotiated: true });
  } catch (e) { /* biarkan apa adanya */ }
};
try {
  if (!/(^|\.)whatsapp\.com$/i.test(location.hostname)) throw 0;   // hanya WhatsApp Web
  if (ipcRenderer.sendSync('wa:mode') !== 'chrome') throw 0;       // cara tampil "polos": tidak diubah
  if (contextBridge.executeInMainWorld) contextBridge.executeInMainWorld({ func: PATCH_UA });
  else webFrame.executeJavaScript('(' + PATCH_UA.toString() + ')()');
} catch (e) { /* abaikan */ }

// [pola nama tombol, label aksi, pos robot]
const RULES = [
  [/\b(unlike|batal suka|tidak suka lagi)\b/i, 'Batal suka', 'reaksi'],
  [/\b(like|suka|love|menyukai)\b/i, 'Suka', 'reaksi'],
  [/\b(reply|balas)\b/i, 'Balas komentar', 'komen'],
  [/\b(comment|komentar|komen)\b/i, 'Buka komentar', 'komen'],
  [/\b(send|kirim|post|posting|publish|unggah|upload)\b/i, 'Kirim', 'kirim'],
  [/\b(share|bagikan|repost)\b/i, 'Bagikan', 'reaksi'],
  [/\b(follow|ikuti)\b/i, 'Ikuti', 'reaksi'],
  [/\b(save|simpan)\b/i, 'Simpan', 'reaksi']
];

// Halaman membuat/mengunggah konten (TikTok Studio upload, Business Suite composer, Seller Center video, dll.).
// Di halaman ini tombol Post/Posting/Unggah/Publish dicatat sebagai "Posting konten", bukan "Kirim" chat.
const UPLOAD_PAGE = /upload|composer|\/create|creator|content\/(new|post)|video\/(new|upload|post)|reels?\/create|publish/i;
const POST_BUTTON = /\b(post|posting|posted|publish|publikasikan|terbitkan|unggah|upload|bagikan sekarang|share now|schedule|jadwalkan)\b/i;
const onUploadPage = () => UPLOAD_PAGE.test(location.pathname + location.search + location.hash);

function actionOf(el) {
  const raw = [el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('data-e2e'), (el.innerText || '').slice(0, 30)]
    .filter(Boolean).join(' ');
  if (onUploadPage() && POST_BUTTON.test(raw) && !/\b(reply|balas|comment|komen)/i.test(raw)) return { name: 'Posting konten', st: 'kirim' };
  for (const [re, name, st] of RULES) if (re.test(raw)) return { name, st };
  return null;
}

let last = { name: '', at: 0 };
function report(act) {
  const now = Date.now();
  if (act.name === last.name && now - last.at < 800) return;
  last = { name: act.name, at: now };
  ipcRenderer.send('acc-action', act);
}

window.addEventListener('click', (e) => {
  let el = e.target;
  for (let i = 0; el && i < 6; i++, el = el.parentElement) {
    if (!(el instanceof Element)) break;
    if (el.matches('button, a, [role="button"], [aria-label], [data-e2e]')) {
      const act = actionOf(el);
      if (act) return report(act);
    }
  }
}, true);

window.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
  const a = document.activeElement;
  if (a && (a.isContentEditable || a.tagName === 'TEXTAREA')) report({ name: 'Kirim (Enter)', st: 'kirim' });
}, true);

// Memilih file video/foto untuk diunggah. Hanya kejadiannya yang dicatat; nama dan isi file tidak dikirim.
window.addEventListener('change', (e) => {
  const el = e.target;
  if (el && el.tagName === 'INPUT' && el.type === 'file' && el.files && el.files.length) {
    report({ name: el.files.length > 1 ? `Pilih ${el.files.length} file konten` : 'Pilih file konten', st: 'ketik' });
  }
}, true);

// Performa chat toko: di halaman Seller Centre Shopee / TikTok Shop, baca ANGKA persentase chat dibalas
// dan waktu respons (bukan isi chat). Hanya angka itu yang dikirim ke dashboard.
const SELLER_HOST = /(^|\.)seller\.shopee\.co\.id$|^seller(-[a-z]+)?\.tiktok(shop)?\.com$|^seller(-[a-z]+)?\.tiktokglobalshop\.com$/i;
const LBL_RESP = /(persentase\s+chat(\s+(yang\s+)?dibalas)?|chat\s+dibalas|tingkat\s+respons(\s+chat)?(\s+(dalam\s+)?\d+\s*jam)?|tingkat\s+balasan(\s+chat)?|chat\s+response\s+rate|(\d+[- ]?(hour|jam)\s+)?response\s+rate)/i;
const LBL_TIME = /(waktu\s+(chat\s+dibalas|respons|balas(an)?(\s+chat)?)|kecepatan\s+(chat\s+dibalas|respons|balas(an)?)|rata-rata\s+waktu\s+respons|(avg\.?|average)\s+response\s+time|response\s+time)/i;
function chatAngka(text) {
  const out = {};
  const after = (re) => { const m = re.exec(text); return m ? text.slice(m.index + m[0].length, m.index + m[0].length + 160) : null; };
  const r = after(LBL_RESP);
  if (r) { const p = /(\d{1,3}(?:[.,]\d{1,2})?)\s?%/.exec(r); if (p) { const v = parseFloat(p[1].replace(',', '.')); if (v >= 0 && v <= 100) out.respons = v; } }
  const t = after(LBL_TIME);
  if (t) {
    const hms = /\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b/.exec(t);
    const u = /(\d+(?:[.,]\d+)?)\s*(jam|hours?|hrs?|menit|minutes?|mins?|detik|seconds?|secs?|hari|days?)\b/i.exec(t);
    if (u && (!hms || u.index < hms.index)) {
      const v = parseFloat(u[1].replace(',', '.')), s = u[2].toLowerCase();
      out.waktu = /^(jam|hour|hr)/.test(s) ? v * 60 : /^(detik|sec)/.test(s) ? v / 60 : /^(hari|day)/.test(s) ? v * 1440 : v;
    } else if (hms) out.waktu = (+hms[1]) * 60 + (+hms[2]) + (hms[3] ? +hms[3] / 60 : 0);
    if (out.waktu != null) out.waktu = Math.round(out.waktu * 10) / 10;
  }
  return out;
}
if (SELLER_HOST.test(location.hostname)) {
  let sent = '', tries = 0;
  const scan = () => {
    tries++;
    try {
      const a = chatAngka((document.body && document.body.innerText) || '');
      const key = `${location.pathname}|${a.respons}|${a.waktu}`;
      if (a.respons != null && key !== sent) { sent = key; ipcRenderer.send('acc-chat', { respons: a.respons, waktu: a.waktu ?? null }); }
    } catch {}
    if (tries < 30) setTimeout(scan, 3000);
  };
  window.addEventListener('load', () => setTimeout(scan, 2500));
  // halaman satu-laman (SPA): pindah menu tanpa memuat ulang
  let lastPath = location.pathname;
  setInterval(() => { if (location.pathname !== lastPath) { lastPath = location.pathname; tries = 0; setTimeout(scan, 2500); } }, 2000);
}
