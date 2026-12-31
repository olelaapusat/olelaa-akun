const { app, BrowserWindow, ipcMain, session, shell, dialog, safeStorage, clipboard, Menu } = require('electron');
const APP_ICON = require('path').join(__dirname, 'renderer', 'assets', 'icon.png');
const path = require('path');
const fs = require('fs');

// Pintasan bawaan per platform. Bisa diubah per akun di form akun.
const PLATFORMS = {
  tiktok: { name: 'TikTok', url: 'https://www.tiktok.com/', shortcuts: [
    ['Beranda', 'https://www.tiktok.com/'],
    ['Komen masuk', 'https://www.tiktok.com/tiktokstudio/comment'],
    ['Upload', 'https://www.tiktok.com/tiktokstudio/upload'],
    ['Pesan', 'https://www.tiktok.com/messages']
  ] },
  tiktokshop: { name: 'TikTok Shop', url: 'https://seller-id.tiktok.com/', shortcuts: [
    ['Beranda', 'https://seller-id.tiktok.com/homepage'],
    ['Pesanan', 'https://seller-id.tiktok.com/order']
  ] },
  shopee: { name: 'Shopee Seller', url: 'https://seller.shopee.co.id/', shortcuts: [
    ['Pesanan', 'https://seller.shopee.co.id/portal/sale/order'],
    ['Produk', 'https://seller.shopee.co.id/portal/product/list/all'],
    ['Chat', 'https://seller.shopee.co.id/webchat/conversations']
  ] },
  instagram: { name: 'Instagram', url: 'https://www.instagram.com/', shortcuts: [
    ['Beranda', 'https://www.instagram.com/'],
    ['Notifikasi', 'https://www.instagram.com/notifications/'],
    ['DM', 'https://www.instagram.com/direct/inbox/']
  ] },
  facebook: { name: 'Facebook', url: 'https://www.facebook.com/', shortcuts: [
    ['Beranda', 'https://www.facebook.com/'],
    ['Notifikasi', 'https://www.facebook.com/notifications'],
    ['Marketplace', 'https://www.facebook.com/marketplace/you/selling'],
    ['Pesan', 'https://www.facebook.com/messages/']
  ] },
  threads: { name: 'Threads', url: 'https://www.threads.com/', shortcuts: [
    ['Beranda', 'https://www.threads.com/'],
    ['Aktivitas', 'https://www.threads.com/activity'],
    ['Tulis', 'https://www.threads.com/intent/post']
  ] },
  whatsapp: { name: 'WhatsApp Web', url: 'https://web.whatsapp.com/', shortcuts: [
    ['Chat', 'https://web.whatsapp.com/']
  ] },
  gmail: { name: 'Gmail', url: 'https://mail.google.com/', shortcuts: [
    ['Kotak masuk', 'https://mail.google.com/mail/u/0/#inbox'],
    ['Tulis email', 'https://mail.google.com/mail/u/0/#inbox?compose=new'],
    ['Akun Google', 'https://myaccount.google.com/'],
    ['Buat akun baru', 'https://accounts.google.com/signup']
  ] },
  chatgpt: { name: 'ChatGPT', url: 'https://chatgpt.com/', shortcuts: [
    ['Chat baru', 'https://chatgpt.com/'],
    ['Masuk', 'https://chatgpt.com/auth/login']
  ] },
  flow: { name: 'Google Flow', url: 'https://labs.google/fx/tools/flow', shortcuts: [
    ['Proyek Flow', 'https://labs.google/fx/tools/flow'],
    ['Akun Google', 'https://myaccount.google.com/']
  ] },
  lainnya: { name: 'Lainnya', url: 'https://www.google.com/', shortcuts: [] }
};

// Format: "# Kategori" lalu beberapa variasi kalimat, satu per baris. Variasi dipakai bergiliran.
const DEFAULT_TEMPLATES = [
  '# Stok ready',
  'Ready kak, motif ini masih ada. Langsung cek keranjang kuning ya',
  'Masih ada kak, stoknya aman. Boleh langsung checkout di keranjang kuning',
  'Ada kak, silakan klik keranjang kuning untuk pesan ya',
  '# Ukuran dan motif',
  'Halo kak, ukuran dan motif lainnya bisa dicek di etalase kami ya',
  'Pilihan ukuran dan motif lengkap ada di etalase toko kak, silakan dicek',
  'Untuk ukuran lain ada kak, cek etalase atau tanya lewat chat ya',
  '# Sudah dibalas di chat',
  'Siap kak, sudah kami balas lewat chat ya',
  'Sudah kami jawab di chat kak, silakan dicek',
  '# Terima kasih',
  'Makasih banyak kak atas ulasannya, semoga betah dengan dinding barunya',
  'Terima kasih sudah belanja kak, ditunggu orderan berikutnya',
  'Senang sekali kakak suka, terima kasih sudah mampir'
].join('\n');

let dash = null;
const wins = new Map();    // id -> BrowserWindow
const timers = new Map();  // id -> interval live view

/* ---------- Mode hemat (laptop RAM kecil) ----------
   Tiap akun = satu jendela Chrome sendiri (±200–400 MB). Di laptop 4 GB itu cepat penuh, jadi:
   - akun yang tidak disentuh beberapa menit "ditidurkan" (jendelanya ditutup, login tetap tersimpan,
     dibuka lagi tepat di halaman terakhir)
   - jumlah akun yang terbuka bersamaan dibatasi; kalau penuh, yang paling lama tidak dipakai ditidurkan
   - gambar layar mini lebih jarang, pemeriksa ejaan dimatikan
   Otomatis nyala kalau RAM laptop 8 GB atau kurang. Bisa dipaksa nyala/mati dari tombol di atas. */
const RAM_GB = Math.round(require('os').totalmem() / 2 ** 30);
const lastActive = new Map();   // id -> waktu terakhir dipakai
const tidurUrl = new Map();     // id -> halaman terakhir sebelum ditidurkan
const sedangDitidurkan = new Set();
let hematMode = null;   // dibaca sekali dari hemat.json, lalu disimpan di memori
function hematCfg() {
  if (hematMode === null) { const m = readJSON('hemat.json', {}).mode; hematMode = ['otomatis', 'nyala', 'mati'].includes(m) ? m : 'otomatis'; }
  const mode = hematMode;
  const aktif = mode === 'nyala' || (mode === 'otomatis' && RAM_GB <= 8);
  const kecil = RAM_GB <= 6;
  return {
    mode, aktif, ramGb: RAM_GB,
    maxBuka: aktif ? (kecil ? 3 : 6) : 0,          // 0 = tanpa batas
    tidurMenit: aktif ? (kecil ? 10 : 20) : 0,      // 0 = tidak pernah ditidurkan
    thumbKartuDetik: aktif ? 12 : 4
  };
}
const tandaiAktif = (id) => lastActive.set(id, Date.now());
function tidurkan(id, alasan) {
  const w = wins.get(id);
  if (!w || w.isDestroyed()) return false;
  try { const u = w.webContents.getURL(); if (/^https?:/i.test(u)) tidurUrl.set(id, u); } catch {}
  sedangDitidurkan.add(id);
  w.close();
  log(id, 'mati', alasan);
  return true;
}
// akun yang paling lama tidak dipakai (bukan yang sedang dilihat)
function akunTerlamaDiam(kecuali) {
  let pilih = null, t = Infinity;
  for (const [id, w] of wins) {
    if (id === kecuali || w.isDestroyed() || w.isFocused()) continue;
    const la = lastActive.get(id) || 0;
    if (la < t) { t = la; pilih = id; }
  }
  return pilih;
}
setInterval(() => {
  const c = hematCfg();
  if (!c.tidurMenit) return;
  const batas = Date.now() - c.tidurMenit * 60000;
  for (const [id, w] of [...wins]) {
    if (w.isDestroyed() || w.isFocused()) continue;
    if ((lastActive.get(id) || 0) < batas) tidurkan(id, `Ditidurkan (mode hemat, ${c.tidurMenit} menit tidak dipakai). Klik Buka untuk lanjut, login tetap tersimpan.`);
  }
}, 60000);

const sessions = new Map(); // session -> account id (untuk melacak klik, termasuk popup)

const fileOf = (n) => path.join(app.getPath('userData'), n);
function readJSON(n, def) {
  try { return JSON.parse(fs.readFileSync(fileOf(n), 'utf8')); } catch { return def; }
}
function writeJSON(n, data) {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(fileOf(n), JSON.stringify(data, null, 2));
}
const loadAccounts = () => readJSON('akun.json', []);
const saveAccounts = (list) => writeJSON('akun.json', list);
// Id acak laptop ini (bukan data pribadi): menandai "laptop rumah" tiap akun supaya akun tamu bisa dibersihkan.
function perangkatId() {
  const f = readJSON('perangkat.json', null);
  if (f && typeof f.id === 'string' && f.id.length >= 16) return f.id;
  const id = require('crypto').randomUUID();
  writeJSON('perangkat.json', { id });
  return id;
}

// User agent Chrome biasa, tanpa jejak "Electron" supaya marketplace tidak menolak.
function cleanUA() {
  // Electron menambah "Electron/44.x" dan nama aplikasi tanpa spasi ("OlelaaAkun/1.40.x"). Dua-duanya dibuang
  // supaya persis seperti Google Chrome: "... (KHTML, like Gecko) Chrome/152... Safari/537.36".
  return app.userAgentFallback
    .replace(/\s?Electron\/[\d.]+/, '')
    .replace(/\(KHTML, like Gecko\)(?: [^\s/]+\/[\d.]+)*? Chrome\//, '(KHTML, like Gecko) Chrome/');
}
// Service worker & worker (dipakai WhatsApp Web) TIDAK ikut session.setUserAgent, tapi memakai
// userAgentFallback. Tanpa ini WhatsApp melihat "Electron/.." di worker lalu menyuruh "update Chrome".
app.userAgentFallback = cleanUA();

// Client hints (Sec-CH-UA) seperti Google Chrome asli. Tanpa ini sebagian situs (mis. WhatsApp Web)
// melihat merek "Chromium" saja lalu menyuruh "update Google Chrome".
// WhatsApp punya dua cara tampil: "polos" (merek Chromium apa adanya, seperti browser bawaan Claude yang
// terbukti bisa membuka WhatsApp) dan "chrome" (ditambah merek Google Chrome). Yang dipakai per akun disimpan
// di wa-mode.json; kalau WhatsApp menolak, aplikasi mencoba cara yang lain sendiri.
const waModeSes = new WeakMap();   // session -> id akun
const waMode = (accId) => (readJSON('wa-mode.json', {})[accId] === 'chrome' ? 'chrome' : 'polos');
function setWaMode(accId, mode) { const m = readJSON('wa-mode.json', {}); m[accId] = mode; writeJSON('wa-mode.json', m); }
ipcMain.on('wa:mode', (e) => { const id = waModeSes.get(e.sender.session); e.returnValue = id ? waMode(id) : 'polos'; });
const chDijaga = new WeakSet();
function jagaClientHints(ses) {
  if (chDijaga.has(ses)) return;
  chDijaga.add(ses);
  ses.webRequest.onBeforeSendHeaders((d, cb) => {
    const h = d.requestHeaders;
    const id = waModeSes.get(ses);
    if (id && waMode(id) !== 'chrome') return cb({ requestHeaders: h });
    // tambahkan merek Google Chrome di depan daftar asli (urutannya sama dengan navigator.userAgentData di akun-preload.js)
    for (const k of Object.keys(h)) {
      const l = k.toLowerCase();
      if ((l === 'sec-ch-ua' || l === 'sec-ch-ua-full-version-list') && !/Google Chrome/.test(h[k])) {
        const m = /"Chromium";v="([^"]+)"/.exec(h[k]);
        if (m) h[k] = `"Google Chrome";v="${m[1]}", ` + h[k];
      }
    }
    cb({ requestHeaders: h });
  });
}

// Unduhan dari jendela akun (mis. resi / dokumen pengiriman PDF dari Shopee & TikTok Shop):
// disimpan otomatis ke Downloads/Olelaa Resi/<nama akun>, lalu PDF langsung dibuka di aplikasi PDF bawaan Windows untuk dicetak.
const unduhDijaga = new WeakSet();
function jagaUnduhan(ses, acc) {
  if (unduhDijaga.has(ses)) return;
  unduhDijaga.add(ses);
  ses.on('will-download', (e, item, wcUnduh) => {
    // jendela popup yang hanya dipakai untuk mengunduh (kosong) ditutup, seperti di Chrome
    try {
      const w = wcUnduh && BrowserWindow.fromWebContents(wcUnduh);
      if (w && w !== wins.get(acc.id) && !/^https?:/i.test(wcUnduh.getURL())) setTimeout(() => { if (!w.isDestroyed()) w.close(); }, 1500);
    } catch {}
    const aman = (t) => String(t || '').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'akun';
    const dir = path.join(app.getPath('downloads'), 'Olelaa Resi', aman(acc.name));
    fs.mkdirSync(dir, { recursive: true });
    const name = aman(item.getFilename()) || 'dokumen.pdf';
    const ext = path.extname(name), base = path.basename(name, ext);
    let file = path.join(dir, name);
    for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, `${base} (${i})${ext}`);
    item.setSavePath(file);
    log(acc.id, 'memuat', 'Mengunduh ' + path.basename(file));
    item.once('done', (ev, state) => {
      if (state !== 'completed') { log(acc.id, 'aktif', 'Unduhan gagal: ' + path.basename(file)); return; }
      log(acc.id, 'aktif', 'Tersimpan di Downloads/Olelaa Resi: ' + path.basename(file));
      if (/\.pdf$/i.test(file)) shell.openPath(file).catch(() => {});
      else shell.showItemInFolder(file);
    });
  });
}

function send(channel, payload) {
  if (dash && !dash.isDestroyed()) dash.webContents.send(channel, payload);
}
function log(id, status, text) {
  send('acc-event', { id, status, text, at: Date.now() });
}

function createDashboard() {
  dash = new BrowserWindow({
    width: 1280, height: 820, minWidth: 900, minHeight: 600,
    title: 'Olelaa Akun', backgroundColor: '#0f1115', icon: APP_ICON,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), webviewTag: true }
  });
  dash.once('ready-to-show', () => dash.show());
  let webviewAsal = '';
  // Panel Kesehatan Bisnis (webview): hanya https, sesi sama dengan jendela Keuangan, tanpa akses Node/preload.
  dash.webContents.on('will-attach-webview', (e, prefs, params) => {
    let ok = false;
    try { ok = new URL(params.src).protocol === 'https:'; } catch {}
    if (!ok) { e.preventDefault(); return; }
    delete prefs.preload;
    prefs.nodeIntegration = false; prefs.contextIsolation = true; prefs.sandbox = true;
    prefs.partition = 'persist:web-keuangan';
    params.partition = 'persist:web-keuangan';
    webviewAsal = new URL(params.src).origin;
  });
  dash.webContents.on('did-attach-webview', (e, wc) => {
    // asal = alamat awal panel (bukan about:blank, yang origin-nya "null" sehingga semua pindah halaman dibuka di browser luar)
    const asal = webviewAsal;
    wc.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
    wc.on('will-navigate', (ev, tujuan) => {
      let o = ''; try { o = new URL(tujuan).origin; } catch {}
      if (o !== asal) { ev.preventDefault(); if (/^https:/.test(tujuan)) shell.openExternal(tujuan); }
    });
  });
  // Unduhan dari aplikasi (bahan konten) langsung disimpan ke Downloads/Olelaa Bahan
  dash.webContents.session.on('will-download', (e, item) => {
    const dir = path.join(app.getPath('downloads'), 'Olelaa Bahan');
    fs.mkdirSync(dir, { recursive: true });
    const name = item.getFilename().replace(/[\\/:*?"<>|]+/g, '_') || 'bahan';
    const ext = path.extname(name), base = path.basename(name, ext);
    let file = path.join(dir, name);
    for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, `${base} (${i})${ext}`);
    item.setSavePath(file);
    item.once('done', (ev, state) => send('dl-done', { ok: state === 'completed', file, name: path.basename(file) }));
  });
  setTimeout(() => { if (dash && !dash.isDestroyed() && !dash.isVisible()) dash.show(); }, 4000);
  // tautan dari dashboard (mis. link produk kompetitor) dibuka di browser biasa, bukan jendela aplikasi
  dash.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  dash.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:\/\//i.test(url)) shell.openExternal(url); } });
  dash.removeMenu();
  dash.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  dash.on('closed', () => {
    dash = null;
    for (const w of wins.values()) if (!w.isDestroyed()) w.close();
    for (const w of webWins.values()) if (!w.isDestroyed()) w.close();
  });
}

// Gambar layar akun hanya diambil kalau memang sedang dilihat:
// - jendela "lihat layar" terbuka untuk akun itu: tiap 1 detik, ukuran besar
// - tampilan Kartu: tiap 4 detik, ukuran kecil
// Selain itu tidak mengambil apa-apa, supaya PC tetap ringan.
let thumbWant = { view: 'kantor', liveId: null };
ipcMain.on('thumb:want', (e, w) => { thumbWant = { view: String(w?.view || ''), liveId: w?.liveId || null }; });
function startLiveView(id, win) {
  stopLiveView(id);
  let tick = 0, busy = false;
  const t = setInterval(async () => {
    tick++;
    if (busy || win.isDestroyed() || win.isMinimized()) return;
    if (!dash || dash.isDestroyed() || dash.isMinimized() || !dash.isVisible()) return;
    const live = thumbWant.liveId === id;
    if (!live && !(thumbWant.view === 'kartu' && tick % hematCfg().thumbKartuDetik === 1)) return;
    busy = true;
    try {
      const img = await win.webContents.capturePage();
      if (!img.isEmpty()) send('acc-thumb', { id, data: img.resize({ width: live ? 1100 : 480 }).toJPEG(live ? 72 : 60).toString('base64') });
    } catch {} finally { busy = false; }
  }, 1000);
  timers.set(id, t);
}
function stopLiveView(id) {
  clearInterval(timers.get(id));
  timers.delete(id);
}

// Halaman web kadang mencoba membuka aplikasi lain (mis. tautan bytedance:// atau tiktok:// dari TikTok Shop),
// sehingga Windows memunculkan "You'll need a new app to open this link" terus-menerus. Ditolak diam-diam:
// halamannya tetap lanjut versi web.
const sesiDijaga = new WeakSet();
function jagaSesi(ses) {
  if (sesiDijaga.has(ses)) return;
  sesiDijaga.add(ses);
  ses.setPermissionRequestHandler((wc, izin, cb) => cb(izin !== 'openExternal'));
}
const webBiasa = (u) => /^(https?:|about:blank|blob:|data:)/i.test(u || '');

/* ---------- Gmail / akun Google: dibuka di jendela Chrome (atau Edge) milik akun itu sendiri ----------
   Google menolak login dari browser di dalam aplikasi ("This browser or app may not be secure"), jadi akun Google
   dibuka sebagai jendela aplikasi Chrome dengan profil terpisah per akun (folder sendiri di data Olelaa Akun).
   Banyak Gmail tetap terpisah satu sama lain, dan login dilakukan di Chrome asli sehingga diizinkan Google. */
const { spawn } = require('child_process');
const chromeJalan = new Map();
const BROWSER_NAMA = { chrome: 'Google Chrome', edge: 'Microsoft Edge', firefox: 'Firefox' };
function daftarBrowser() {
  const e = process.env;
  const win = (rel) => [e.PROGRAMFILES, e['PROGRAMFILES(X86)'], e.LOCALAPPDATA].filter(Boolean).map((a) => path.join(a, rel));
  const calon = process.platform === 'win32' ? {
    chrome: win('Google\\Chrome\\Application\\chrome.exe'),
    edge: win('Microsoft\\Edge\\Application\\msedge.exe'),
    firefox: win('Mozilla Firefox\\firefox.exe'),
  } : process.platform === 'darwin' ? {
    chrome: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
    edge: ['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
    firefox: ['/Applications/Firefox.app/Contents/MacOS/firefox'],
  } : {
    chrome: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'],
    edge: ['/usr/bin/microsoft-edge'],
    firefox: ['/usr/bin/firefox'],
  };
  const ada = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };
  const out = {};
  for (const [id, fs_] of Object.entries(calon)) { const f = fs_.find(ada) || dariRegistry(id); if (f && ada(f)) out[id] = f; }
  return out;
}
// Browser yang dipasang di lokasi tidak biasa (mis. drive D:) tetap ketemu lewat catatan Windows "App Paths".
const regCache = {};
function dariRegistry(id) {
  if (process.platform !== 'win32') return null;
  if (id in regCache) return regCache[id];
  const exe = { chrome: 'chrome.exe', edge: 'msedge.exe', firefox: 'firefox.exe' }[id];
  let hasil = null;
  for (const akar of ['HKCU', 'HKLM']) {
    try {
      const out = require('child_process').execFileSync('reg', ['query', `${akar}\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${exe}`, '/ve'], { encoding: 'utf8', windowsHide: true, timeout: 3000 });
      const m = /REG_(?:EXPAND_)?SZ\s+(.+)/.exec(out);
      if (m) { hasil = m[1].trim().replace(/^"|"$/g, '').replace(/%([^%]+)%/g, (_, v) => process.env[v] || ''); break; }
    } catch {}
  }
  regCache[id] = hasil;
  return hasil;
}
// Profil browser akun bisa terkunci kalau browser sebelumnya tertutup paksa (listrik mati, laptop dimatikan).
// Kunci basi dibuang; kalau browser akun itu memang masih terbuka, Windows menolak penghapusan dan tidak ada yang berubah.
function bukaKunciProfil(dir) {
  if (process.platform !== 'win32') return;   // di Windows file kunci yang masih dipakai tidak bisa dihapus
  for (const f of ['lockfile', 'parent.lock']) {
    try { fs.rmSync(path.join(dir, f), { force: true }); } catch {}
  }
}
// pilihan browser untuk akun Google: "otomatis" = Chrome, lalu Edge, lalu Firefox
function browserCfg() {
  const ada = daftarBrowser();
  const pakai = readJSON('browser.json', {}).pakai || 'otomatis';
  const dipakai = (pakai !== 'otomatis' && ada[pakai]) ? pakai : ['chrome', 'edge', 'firefox'].find((b) => ada[b]) || null;
  return { pakai, ada: Object.keys(ada), dipakai, exe: dipakai ? ada[dipakai] : null };
}
function cariChrome() { return browserCfg().exe; }

/* Akun yang dibuka di Chrome: Gmail, dan akun lain yang login-nya lewat Google (mis. ChatGPT "Continue with Google").
   Google menolak login di dalam aplikasi ("This browser or app may not be secure"), jadi begitu akun lain
   membuka halaman login Google, akun itu dipindah otomatis ke jendela Chrome khusus akun tsb & diingat. */
const FILE_CHROME = () => path.join(app.getPath('userData'), 'akun-chrome.json');
let akunChrome = null;
function setAkunChrome() {
  if (!akunChrome) { try { akunChrome = new Set(JSON.parse(fs.readFileSync(FILE_CHROME(), 'utf8'))); } catch { akunChrome = new Set(); } }
  return akunChrome;
}
function tandaiChrome(id, ya) {
  const s = setAkunChrome();
  if (ya) s.add(String(id)); else s.delete(String(id));
  try { fs.writeFileSync(FILE_CHROME(), JSON.stringify([...s])); } catch {}
}
const akunGoogle = (acc) => !!acc && (acc.platform === 'gmail' || setAkunChrome().has(String(acc.id)));
const loginGoogle = (url) => /^https:\/\/accounts\.google\.com\/(v3\/)?(signin|o\/oauth2|ServiceLogin|AccountChooser|InteractiveLogin)/i.test(url || '') || /^https:\/\/accounts\.google\.com\/.*(oauth|signin)/i.test(url || '');
function bukaDiChrome(acc, url, cadangan) {
  const b = browserCfg();
  if (cadangan) { b.dipakai = cadangan; b.exe = daftarBrowser()[cadangan]; }
  const exe = b.exe;
  if (!exe) { log(acc.id, 'error', 'Google Chrome, Microsoft Edge, atau Firefox tidak ditemukan di laptop ini. Pasang salah satunya dulu.'); return; }
  const nama = BROWSER_NAMA[b.dipakai] || 'browser';
  const idAman = String(acc.id).replace(/[^\w-]/g, '').slice(0, 60);
  const tujuan = acc.platform === 'gmail'
    ? (/^https:\/\/([a-z0-9-]+\.)*google\.com\//i.test(url || '') ? url : PLATFORMS.gmail.url)
    : (/^https:\/\//i.test(url || '') ? url : (PLATFORMS[acc.platform]?.url || PLATFORMS.gmail.url));
  let args;
  if (b.dipakai === 'firefox') {
    // Firefox: profil terpisah per akun. Kalau jendela akun ini masih terbuka, jangan dibuka dobel.
    const lama = chromeJalan.get(acc.id);
    if (lama && lama.exitCode === null) { log(acc.id, 'aktif', 'Jendela Firefox akun ini sudah terbuka.'); return; }
    const dir = path.join(app.getPath('userData'), 'firefox-akun', idAman);
    try { fs.mkdirSync(dir, { recursive: true }); } catch {}
    bukaKunciProfil(dir);
    args = ['-profile', dir, '-no-remote', '-new-instance', tujuan];
  } else {
    const dir = path.join(app.getPath('userData'), 'chrome-akun', idAman);
    try { fs.mkdirSync(dir, { recursive: true }); } catch {}
    bukaKunciProfil(dir);
    args = ['--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', '--app=' + tujuan];
  }
  // kalau browser ini gagal, coba browser lain yang terpasang (sekali saja)
  const lain = () => (cadangan ? null : ['chrome', 'edge', 'firefox'].find((x) => x !== b.dipakai && daftarBrowser()[x]));
  try {
    const mulai = Date.now();
    const p = spawn(exe, args, { detached: true, stdio: 'ignore' });
    chromeJalan.set(acc.id, p);
    let gagal = false;
    const gagalBuka = (alasan) => {
      if (gagal) return;
      gagal = true;
      if (chromeJalan.get(acc.id) === p) chromeJalan.delete(acc.id);
      const ganti = lain();
      if (ganti) {
        log(acc.id, 'memuat', `${nama} gagal dibuka (${alasan}). Mencoba ${BROWSER_NAMA[ganti]}…`);
        setTimeout(() => bukaDiChrome(acc, url, ganti), 300);
      } else {
        log(acc.id, 'error', `${nama} gagal dibuka (${alasan}). Tutup semua jendela ${nama} lalu klik Buka lagi; kalau tetap gagal, pasang ulang ${nama}.`);
      }
    };
    p.on('exit', (code) => {
      if (chromeJalan.get(acc.id) !== p) return;
      // keluar cepat dengan kode 0 = jendela diserahkan ke browser akun ini yang sudah terbuka; bukan berarti ditutup.
      // keluar cepat dengan kode lain = browser gagal jalan (profil rusak/terkunci, file browser rusak).
      if (Date.now() - mulai <= 4000 && code) return gagalBuka('kode ' + code);
      chromeJalan.delete(acc.id);
      if (Date.now() - mulai > 4000) log(acc.id, 'mati', `Jendela ${nama} akun ini ditutup.`);
    });
    p.on('error', (e) => gagalBuka(e?.code || 'tidak bisa dijalankan'));
    p.unref();
    tandaiAktif(acc.id);
    log(acc.id, 'aktif', `Terbuka di jendela ${nama} khusus akun ini (Google tidak mengizinkan login di dalam aplikasi).`);
    recordActivity(acc.id, 'buka', 'Buka di ' + nama);
  } catch {
    const ganti = lain();
    if (ganti) bukaDiChrome(acc, url, ganti);
    else log(acc.id, 'error', `${nama} tidak bisa dibuka.`);
  }
}

/* Jendela akun tidak punya menu/tombol browser, jadi navigasi disediakan lewat:
   - keyboard: F5 / Ctrl+R muat ulang, Ctrl+Shift+R / Ctrl+F5 muat ulang total, Alt+← kembali, Alt+→ maju
   - klik kanan: Kembali, Maju, Muat ulang, Muat ulang total, plus Salin/Tempel */
function navigasiJendela(wc) {
  const riwayat = () => wc.navigationHistory;
  const muat = (total) => (total ? wc.reloadIgnoringCache() : wc.reload());
  wc.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    const k = (i.key || '').toLowerCase();
    if (k === 'f5' || ((i.control || i.meta) && k === 'r')) { e.preventDefault(); muat(i.shift || i.control && k === 'f5'); return; }
    if (i.alt && k === 'arrowleft' && riwayat()?.canGoBack()) { e.preventDefault(); riwayat().goBack(); return; }
    if (i.alt && k === 'arrowright' && riwayat()?.canGoForward()) { e.preventDefault(); riwayat().goForward(); }
  });
  wc.on('context-menu', (e, p) => {
    const item = [];
    if (p.isEditable) {
      item.push({ label: 'Potong', role: 'cut', enabled: p.editFlags.canCut }, { label: 'Salin', role: 'copy', enabled: p.editFlags.canCopy },
        { label: 'Tempel', role: 'paste', enabled: p.editFlags.canPaste }, { label: 'Pilih semua', role: 'selectAll' }, { type: 'separator' });
    } else if (p.selectionText && p.selectionText.trim()) {
      item.push({ label: 'Salin', role: 'copy' }, { type: 'separator' });
    }
    if (p.linkURL && webBiasa(p.linkURL)) item.push({ label: 'Salin alamat link', click: () => clipboard.writeText(p.linkURL) }, { type: 'separator' });
    item.push(
      { label: 'Kembali', accelerator: 'Alt+Left', enabled: Boolean(riwayat()?.canGoBack()), click: () => riwayat().goBack() },
      { label: 'Maju', accelerator: 'Alt+Right', enabled: Boolean(riwayat()?.canGoForward()), click: () => riwayat().goForward() },
      { label: 'Muat ulang', accelerator: 'F5', click: () => muat(false) },
      { label: 'Muat ulang total (kalau halaman macet)', accelerator: 'Ctrl+Shift+R', click: () => muat(true) },
    );
    const w = BrowserWindow.fromWebContents(wc);
    Menu.buildFromTemplate(item).popup(w ? { window: w } : {});
  });
}

function openAccount(acc) {
  if (akunGoogle(acc)) return bukaDiChrome(acc, acc.url);
  const existing = wins.get(acc.id);
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore();
    existing.focus();
    return;
  }

  const hemat = hematCfg();
  if (hemat.maxBuka && wins.size >= hemat.maxBuka) {
    const korban = akunTerlamaDiam(acc.id);
    if (korban) tidurkan(korban, `Ditidurkan supaya laptop tetap ringan (mode hemat: maksimal ${hemat.maxBuka} akun terbuka). Klik Buka untuk lanjut.`);
  }
  tandaiAktif(acc.id);

  // Tiap akun punya "kamar" sendiri: cookie, login, cache terpisah & tersimpan.
  const partition = 'persist:akun-' + acc.id;
  const ses = session.fromPartition(partition);
  ses.setUserAgent(cleanUA());
  jagaSesi(ses);
  // hanya WhatsApp yang menolak merek "Chromium"; situs lain (TikTok Seller dll.) dibiarkan apa adanya
  if (acc.platform === 'whatsapp') { waModeSes.set(ses, acc.id); jagaClientHints(ses); }
  sessions.set(ses.storagePath, acc.id);
  jagaUnduhan(ses, acc);
  // WhatsApp Web: buang cache halaman lama sekali saja (halaman "update Chrome" bisa tersimpan di service worker).
  // Login WhatsApp tidak ikut terhapus.
  if (acc.platform === 'whatsapp') {
    const tanda = path.join(app.getPath('userData'), 'wa-cache-v3-' + String(acc.id).replace(/[^\w-]/g, ''));
    if (!fs.existsSync(tanda)) {
      ses.clearStorageData({ origin: 'https://web.whatsapp.com', storages: ['serviceworkers', 'cachestorage'] }).catch(() => {}).finally(() => { try { fs.writeFileSync(tanda, '1'); } catch {} });
    }
  }
  const webPreferences = { partition, contextIsolation: true, sandbox: true, plugins: true, spellcheck: !hemat.aktif, preload: path.join(__dirname, 'akun-preload.js') };

  const win = new BrowserWindow({
    width: 1200, height: 800,
    title: `${acc.name} · ${PLATFORMS[acc.platform]?.name || ''}`,
    icon: APP_ICON,
    webPreferences
  });
  win.removeMenu();
  wins.set(acc.id, win);

  const wc = win.webContents;
  let failed = false;
  let pindah = false;
  const keChrome = () => {
    if (pindah) return;
    pindah = true;
    tandaiChrome(acc.id, true);
    log(acc.id, 'memuat', 'Login Google tidak diizinkan di dalam aplikasi. Akun ini dipindah ke jendela browser khususnya (Chrome/Edge/Firefox), silakan login di sana.');
    setTimeout(() => { if (!win.isDestroyed()) win.close(); bukaDiChrome(acc, acc.url); }, 50);
  };
  wc.on('did-start-navigation', (e) => { if (e.isMainFrame !== false && loginGoogle(e.url)) keChrome(); });
  wc.setWindowOpenHandler(({ url }) => {
    if (loginGoogle(url)) { keChrome(); return { action: 'deny' }; }   // popup "Continue with Google"
    if (!webBiasa(url)) return { action: 'deny' };   // tautan pembuka aplikasi (bytedance://, intent://, dll.)
    // Popup login (mis. Google/FB) tetap di sesi akun yang sama
    return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences } };
  });
  wc.on('will-navigate', (e, url) => { if (!webBiasa(url)) e.preventDefault(); });
  wc.on('will-frame-navigate', (e) => { if (!webBiasa(e.url)) e.preventDefault(); });
  navigasiJendela(wc);
  wc.on('did-create-window', (child) => {
    navigasiJendela(child.webContents);
    child.webContents.on('will-navigate', (e, url) => { if (!webBiasa(url)) e.preventDefault(); });
    child.webContents.setWindowOpenHandler(({ url }) => webBiasa(url) ? { action: 'allow', overrideBrowserWindowOptions: { webPreferences } } : { action: 'deny' });
  });
  win.on('page-title-updated', (e, title) => {
    e.preventDefault();
    win.setTitle(`${acc.name} · ${title}`);
    if (!failed) log(acc.id, wc.isLoading() ? 'memuat' : 'aktif', 'Halaman: ' + title.slice(0, 60));
  });
  wc.on('did-start-loading', () => { failed = false; log(acc.id, 'memuat', 'Memuat halaman…'); });
  wc.on('did-stop-loading', () => { if (!failed) log(acc.id, 'aktif', 'Halaman siap'); });
  // WhatsApp kadang menolak ("WhatsApp dapat digunakan di Google Chrome 100+") dan menyimpan halaman itu di cache.
  // Langkah otomatis, sekali per buka: 1) buang cache WhatsApp + muat ulang, 2) ganti cara tampil (polos <-> chrome)
  // + muat ulang, 3) catat data browser di aktivitas akun supaya bisa diperiksa. Login WhatsApp tidak hilang.
  if (acc.platform === 'whatsapp') {
    let langkah = 0;
    wc.on('did-stop-loading', async () => {
      if (langkah >= 3) return;
      try {
        const kena = await wc.executeJavaScript(`/Google Chrome \\d+\\+|perbarui google chrome|update google chrome/i.test(document.body ? document.body.innerText : '')`);
        if (!kena) { if (langkah > 0) log(acc.id, 'aktif', `WhatsApp terbuka normal (cara tampil: ${waMode(acc.id)})`); langkah = 3; return; }
        langkah++;
        if (langkah === 3) {
          const info = await wc.executeJavaScript(`JSON.stringify({ua: navigator.userAgent, brands: navigator.userAgentData && navigator.userAgentData.brands})`).catch(() => '');
          log(acc.id, 'error', `WhatsApp masih menolak. Kirim foto ini ke admin: ${info}`);
          return;
        }
        if (langkah === 2) setWaMode(acc.id, waMode(acc.id) === 'chrome' ? 'polos' : 'chrome');
        log(acc.id, 'memuat', langkah === 1 ? 'WhatsApp minta update Chrome: membersihkan cache WhatsApp lalu muat ulang…' : `Masih ditolak: mencoba cara tampil "${waMode(acc.id)}"…`);
        await ses.clearStorageData({ origin: 'https://web.whatsapp.com', storages: ['serviceworkers', 'cachestorage'] }).catch(() => {});
        await ses.clearCache().catch(() => {});
        if (wc.isDestroyed()) return;
        // cara tampil "chrome" dipasang lewat preload: perlu muat ulang penuh
        wc.reloadIgnoringCache();
      } catch { /* halaman berganti, abaikan */ }
    });
  }
  wc.on('did-navigate', (e, url) => {
    const host = url.startsWith('http') ? new URL(url).hostname : '';
    if (host) log(acc.id, 'memuat', 'Buka ' + host);
  });
  wc.on('did-fail-load', (e, code, desc, url, isMain) => {
    if (code === -3 || !isMain) return;
    failed = true;
    const pesan = /INTERNET|TUNNEL|NAME_NOT_RESOLVED|CONNECTION/.test(desc) ? 'Tidak ada koneksi internet' : desc;
    log(acc.id, 'error', 'Gagal memuat: ' + pesan);
  });
  wc.on('render-process-gone', () => log(acc.id, 'error', 'Tab crash, coba buka ulang'));
  win.on('focus', () => { tandaiAktif(acc.id); send('acc-focus', { id: acc.id }); });
  wc.on('before-input-event', () => tandaiAktif(acc.id));
  win.on('minimize', () => log(acc.id, 'jeda', 'Diminimalkan (live view jeda)'));
  win.on('restore', () => log(acc.id, 'aktif', 'Dibuka kembali'));
  win.on('closed', () => {
    stopLiveView(acc.id);
    wins.delete(acc.id);
    if (sedangDitidurkan.delete(acc.id)) return;   // pesan "ditidurkan" sudah dikirim
    tidurUrl.delete(acc.id);
    log(acc.id, 'mati', 'Jendela ditutup');
  });

  log(acc.id, 'memuat', 'Menyiapkan sesi terpisah…');
  const lanjut = tidurUrl.get(acc.id);
  tidurUrl.delete(acc.id);
  win.loadURL(acc.url || lanjut || PLATFORMS[acc.platform]?.url || 'https://www.google.com/');
  startLiveView(acc.id, win);
}

// Pintasan: arahkan jendela akun ke halaman tertentu (buka dulu kalau belum)
function gotoAccount(acc, label, url) {
  if (akunGoogle(acc)) { bukaDiChrome(acc, url); send('acc-pulse', { id: acc.id, label: 'Buka ' + label, kind: 'ok', st: 'buka' }); return; }
  let win = wins.get(acc.id);
  if (!win || win.isDestroyed()) {
    openAccount({ ...acc, url });
  } else {
    tandaiAktif(acc.id);
    if (win.isMinimized()) win.restore();
    win.focus();
    win.loadURL(url);
  }
  log(acc.id, 'memuat', `Pintasan: membuka ${label}…`);
  send('acc-pulse', { id: acc.id, label: 'Buka ' + label, kind: 'ok', st: 'buka' });
  recordActivity(acc.id, 'buka', 'Buka ' + label);
}

// Template: ketik teks ke kolom yang sedang aktif di jendela akun. Tombol Kirim tetap ditekan sendiri.
async function typeTemplate(id, text) {
  const win = wins.get(id);
  if (!win || win.isDestroyed()) { log(id, 'mati', 'Buka akunnya dulu, lalu klik kolom komen/chat'); return false; }
  if (win.isMinimized()) win.restore();
  win.focus();
  const wc = win.webContents;
  const editable = await wc.executeJavaScript(
    `(() => { const a = document.activeElement; return !!a && (a.isContentEditable || a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /text|search/.test(a.type))); })()`
  ).catch(() => false);
  if (!editable) {
    log(id, 'aktif', 'Klik dulu kolom ketik (komen/chat/prompt) di jendela akun, lalu pilih lagi');
    send('acc-pulse', { id, label: 'Klik kolom ketik dulu', kind: 'warn', st: 'ketik' });
    return false;
  }
  log(id, 'memuat', 'Mengetik balasan template…');
  send('acc-pulse', { id, label: 'Mengetik balasan', kind: 'ok', st: 'ketik' });
  await wc.insertText(text);
  recordActivity(id, 'ketik', 'Template balasan');
  setTimeout(() => log(id, 'aktif', 'Teks siap, tinggal tekan Kirim'), 500);
  return true;
}

// Laporan klik dari jendela akun (akun-preload.js)
const STATIONS = ['buka', 'komen', 'reaksi', 'ketik', 'kirim'];
ipcMain.on('acc-action', (e, act) => {
  const id = sessions.get(e.sender.session.storagePath);
  if (!id || !act || typeof act.name !== 'string') return;
  const text = act.name.slice(0, 40);
  const st = STATIONS.includes(act.st) ? act.st : 'reaksi';
  log(id, 'aktif', 'Aksi: ' + text);
  send('acc-pulse', { id, label: text, kind: 'ok', st });
  recordActivity(id, st, text);
});

/* ---------- Performa chat toko (angka dari halaman Kesehatan Toko) ----------
   akun-preload.js hanya mengirim angka persentase chat dibalas & waktu respons.
   Alamat halaman tempat angka ditemukan diingat, supaya besok bisa dibaca ulang di latar. */
const chatUrls = () => readJSON('chat-url.json', {});
const chatWaiters = new Map(); // id akun -> fungsi selesai (baca latar)
ipcMain.on('acc-chat', (e, d) => {
  const id = sessions.get(e.sender.session.storagePath);
  if (!id || !d || typeof d.respons !== 'number' || d.respons < 0 || d.respons > 100) return;
  const waktu = typeof d.waktu === 'number' && d.waktu >= 0 && d.waktu < 100000 ? d.waktu : null;
  try {
    const url = e.sender.getURL();
    if (/^https:\/\//.test(url)) { const m = chatUrls(); if (m[id] !== url) { m[id] = url; writeJSON('chat-url.json', m); } }
  } catch {}
  send('acc-chat', { id, respons: d.respons, waktu });
  const done = chatWaiters.get(id); if (done) done('ok');
});
// Baca performa chat tanpa menampilkan jendela (sekali sehari). Butuh: akun pernah membuka halaman Kesehatan Toko.
ipcMain.handle('chat:latar', (e, acc) => new Promise((resolve) => {
  if (!acc || !acc.id) return resolve('gagal');
  const url = chatUrls()[acc.id];
  if (!url) return resolve('tanpa-url');
  if (chatWaiters.has(acc.id)) return resolve('sedang');
  const partition = 'persist:akun-' + acc.id;
  const ses = session.fromPartition(partition);
  ses.setUserAgent(cleanUA());
  sessions.set(ses.storagePath, acc.id);
  const w = new BrowserWindow({ show: false, width: 1280, height: 900,
    webPreferences: { partition, contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'akun-preload.js'), backgroundThrottling: false } });
  w.webContents.setAudioMuted(true);
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  let selesai = false;
  const finish = (hasil) => {
    if (selesai) return; selesai = true;
    clearTimeout(t); chatWaiters.delete(acc.id);
    setTimeout(() => { if (!w.isDestroyed()) w.destroy(); }, 500);
    resolve(hasil);
  };
  const t = setTimeout(() => finish('tidak-ketemu'), 60000);
  chatWaiters.set(acc.id, finish);
  w.loadURL(url).catch(() => finish('gagal'));
}));

/* ---------- Catatan aktivitas (bahan analitik) ----------
   Satu baris JSON per aksi nyata: waktu, id akun, pos, nama aksi. Isi chat/komen tidak pernah dicatat. */
const actFile = () => fileOf('aktivitas.jsonl');
function recordActivity(id, pos, aksi) {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.appendFileSync(actFile(), JSON.stringify({ t: Date.now(), id, pos, aksi: String(aksi).slice(0, 40) }) + '\n');
  } catch { /* gagal mencatat tidak boleh mengganggu kerja akun */ }
}
function readActivity(days = 120) {
  const since = Date.now() - days * 864e5;
  try {
    return fs.readFileSync(actFile(), 'utf8').split('\n').filter(Boolean).map((l) => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter((r) => r && r.t >= since);
  } catch { return []; }
}
ipcMain.handle('activity:get', (e, days) => readActivity(days));

/* ---------- Data performa hasil impor ---------- */
// Riset kompetitor dari link produk (lihat riset.js)
const riset = require('./riset');
let risetJalan = false;
ipcMain.handle('riset:ambil', async (e, url) => {
  if (risetJalan) return { ok: false, pesan: 'Masih membaca link sebelumnya.' };
  risetJalan = true;
  try { return await riset.ambil(String(url || '').trim(), jagaSesi); }
  catch { return { ok: false, pesan: 'Halaman tidak bisa dibaca. Coba lagi.' }; }
  finally { risetJalan = false; }
});
ipcMain.handle('riset:toko', async (e, url) => {
  if (risetJalan) return { ok: false, pesan: 'Masih membaca link sebelumnya.' };
  risetJalan = true;
  try { return await riset.ambilToko(String(url || '').trim(), jagaSesi); }
  catch { return { ok: false, pesan: 'Halaman toko tidak bisa dibaca. Coba lagi.' }; }
  finally { risetJalan = false; }
});
// Data Kompetitor > Otomatis: satu pencarian per panggilan; renderer yang mengatur jeda, kuota & urutan
ipcMain.handle('riset:cari', async (e, o) => {
  if (risetJalan) return { ok: false, pesan: 'Jendela riset sedang dipakai. Tunggu sebentar.' };
  risetJalan = true;
  try {
    const kw = String(o?.keyword || '').trim().slice(0, 80);
    if (o?.platform === 'login') return await riset.bukaLogin(o.untuk === 'tiktok' ? 'tiktok' : 'shopee', jagaSesi);
    if (o?.platform === 'toko') return { ok: true, nama: await riset.namaTokoShopee(String(o.shopid || '').replace(/\D/g, ''), jagaSesi) };
    if (o?.platform === 'tiktok-industri') return await riset.cariTiktokIndustri(o.industri, [7, 30, 180].includes(+o.periode) ? +o.periode : 30, jagaSesi);
    if (!kw) return { ok: false, pesan: 'Keyword kosong.' };
    if (o?.platform === 'tiktok') return await riset.cariTiktok(kw, 'ID', jagaSesi);
    return await riset.cariShopee(kw, Math.max(0, Math.min(4, Number(o?.halaman) || 0)), jagaSesi);
  } catch { return { ok: false, pesan: 'Halaman tidak bisa dibaca. Coba lagi nanti.' }; }
  finally { risetJalan = false; }
});
ipcMain.handle('perf:get', () => readJSON('performa.json', {}));
ipcMain.handle('perf:save', (e, data) => { writeJSON('performa.json', data); return true; });
ipcMain.handle('perf:pickFile', async () => {
  const r = await dialog.showOpenDialog(dash, {
    title: 'Pilih file ekspor analitik',
    filters: [{ name: 'Data (CSV atau Excel)', extensions: ['csv', 'xlsx', 'xls'] }],
    properties: ['openFile']
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const file = r.filePaths[0];
  const stat = fs.statSync(file);
  if (stat.size > 20 * 1024 * 1024) return { error: 'File lebih dari 20 MB. Ekspor rentang tanggal yang lebih pendek.' };
  return { name: path.basename(file), ext: path.extname(file).slice(1).toLowerCase(), base64: fs.readFileSync(file).toString('base64') };
});

/* ---------- Unduhan bahan & salin teks ---------- */
ipcMain.handle('dl:show', (e, file) => { const dir = path.join(app.getPath('downloads'), 'Olelaa Bahan'); if (typeof file === 'string' && path.resolve(file).startsWith(dir)) shell.showItemInFolder(file); else shell.openPath(dir); return true; });
ipcMain.handle('clip:write', (e, t) => { clipboard.writeText(String(t || '').slice(0, 50000)); return true; });

ipcMain.handle('accounts:list', () => ({ accounts: loadAccounts(), platforms: PLATFORMS, open: [...wins.keys()], perangkat: perangkatId() }));
ipcMain.handle('accounts:goto', (e, acc, label, url) => { gotoAccount(acc, label, url); return true; });
ipcMain.handle('accounts:type', (e, id, text) => typeTemplate(id, text));
ipcMain.handle('team:get', () => readJSON('tim.json', null));
ipcMain.handle('team:save', (e, c) => { writeJSON('tim.json', { url: String(c.url || ''), key: String(c.key || '') }); return true; });
ipcMain.handle('layout:get', () => readJSON('kantor.json', { bg: null, seats: {}, stations: {} }));
ipcMain.handle('layout:save', (e, l) => { writeJSON('kantor.json', l); return true; });
ipcMain.handle('layout:pickBg', async () => {
  const r = await dialog.showOpenDialog(dash, {
    title: 'Pilih gambar kantor',
    filters: [{ name: 'Gambar', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
    properties: ['openFile']
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const file = r.filePaths[0];
  const ext = path.extname(file).slice(1).toLowerCase().replace('jpg', 'jpeg');
  return `data:image/${ext};base64,` + fs.readFileSync(file).toString('base64');
});
ipcMain.handle('templates:get', () => readJSON('template.json', DEFAULT_TEMPLATES));
ipcMain.handle('templates:save', (e, teks) => {
  if (typeof teks !== 'string' || teks.length > 20000) return false;
  writeJSON('template.json', teks);
  return true;
});
/* ---------- Upload Facebook (lihat facebook.js) ---------- */
const fb = require('./facebook').buatFacebook({
  baca: () => readJSON('facebook.json', {}),
  simpan: (d) => writeJSON('facebook.json', d),
  enkripsi: (t) => { if (!safeStorage.isEncryptionAvailable()) throw new Error('Penyimpanan aman Windows tidak tersedia di laptop ini.'); return safeStorage.encryptString(t).toString('base64'); },
  dekripsi: (t) => { try { return safeStorage.decryptString(Buffer.from(t, 'base64')); } catch { throw new Error('Izin tersimpan tidak terbaca di laptop ini. Hubungkan ulang.'); } }
});
const fbVideo = new Map();   // kotak ('h:<id Halaman>' / 'a:<id akun>') -> jalur file. Hanya diisi dari dialog pilih file, bukan dari tampilan
const fbNama = () => Object.fromEntries([...fbVideo].map(([k, f]) => [k, path.basename(f)]));
const fbCoba = (fn) => async (e, ...a) => {
  if (!dash || e.sender !== dash.webContents) return { galat: 'ditolak' };
  try { return await fn(...a); } catch (err) { return { galat: String(err?.message || 'Gagal').slice(0, 400) }; }
};
ipcMain.handle('fb:status', fbCoba(() => ({ ...fb.status(), video: fbNama() })));
ipcMain.handle('fb:hubungkan', fbCoba((o) => fb.hubungkan(o || {})));
ipcMain.handle('fb:lepas', fbCoba((id) => fb.lepas(id)));
// Satu kotak = satu video. Beberapa kotak = boleh pilih banyak video, dibagikan urut nama file.
ipcMain.handle('fb:pilih', fbCoba(async (kotak) => {
  kotak = (Array.isArray(kotak) ? kotak : []).map(String).filter((k) => /^[ha]:/.test(k)).slice(0, 200);
  if (!kotak.length) return { video: fbNama() };
  const r = await dialog.showOpenDialog(dash, { title: kotak.length > 1 ? 'Pilih beberapa video sekaligus' : 'Pilih video', properties: kotak.length > 1 ? ['openFile', 'multiSelections'] : ['openFile'], filters: [{ name: 'Video', extensions: ['mp4', 'mov'] }] });
  const file = r.canceled ? [] : [...r.filePaths].sort((x, y) => x.localeCompare(y, 'id', { numeric: true }));
  file.slice(0, kotak.length).forEach((f, i) => fbVideo.set(kotak[i], f));
  return { video: fbNama(), dipilih: file.length };
}));
ipcMain.handle('fb:kosongkan', fbCoba((kotak) => { (Array.isArray(kotak) ? kotak : []).forEach((k) => fbVideo.delete(String(k))); return { video: fbNama() }; }));
ipcMain.handle('fb:upload', fbCoba((o) => fb.upload({
  tujuan: (o?.tujuan || []).map((t) => ({ id: t.id, caption: t.caption, file: fbVideo.get('h:' + t.id) })), komentar: o?.komentar, jadwal: o?.jadwal
}, (k) => send('fb-kemajuan', k))));
// Akun pribadi: caption disalin, folder video & halaman buat Reels dibuka. Memilih file dan klik Post dilakukan orangnya.
ipcMain.handle('fb:siapkan', fbCoba((id, caption) => {
  const acc = loadAccounts().find((a) => a.id === id && a.platform === 'facebook');
  if (!acc) throw new Error('Akun tidak ditemukan di laptop ini.');
  const video = fbVideo.get('a:' + id);
  if (!video || !fs.existsSync(video)) throw new Error(`Pilih video untuk ${acc.name} dulu.`);
  clipboard.writeText(String(caption || '').slice(0, 5000));
  gotoAccount(acc, 'Buat Reels', 'https://www.facebook.com/reels/create');
  shell.showItemInFolder(video);
  return { ok: true };
}));
/* ---------- Broadcast setengah otomatis (lihat broadcast.js) ----------
   Aplikasi hanya membuka halaman, menyalin teks, dan menunjukkan file. Klik Post selalu dilakukan orangnya. */
const BC = require('./broadcast');
let bcMedia = [];   // jalur file hanya dari dialog, tampilan cuma menerima namanya
const bcData = () => BC.rapikan(readJSON('broadcast.json', {}));
const bcStatus = () => ({ ...bcData(), media: bcMedia.map((f) => path.basename(f)) });
ipcMain.handle('bc:status', fbCoba(bcStatus));
ipcMain.handle('bc:grup', fbCoba((teks, akun) => {
  if (!loadAccounts().some((a) => a.id === akun && a.platform === 'facebook')) throw new Error('Pilih akun Facebook yang memegang grup ini.');
  const d = bcData(), r = BC.tambahGrup(d, teks, akun);
  writeJSON('broadcast.json', d);
  return { ...bcStatus(), ...r };
}));
ipcMain.handle('bc:hapusGrup', fbCoba((id) => { const d = bcData(); d.grup = d.grup.filter((g) => g.id !== id); writeJSON('broadcast.json', d); return bcStatus(); }));
ipcMain.handle('bc:media', fbCoba(async (kosongkan) => {
  if (kosongkan) { bcMedia = []; return bcStatus(); }
  const r = await dialog.showOpenDialog(dash, { title: 'Pilih foto atau video', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Foto & video', extensions: ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'mov'] }] });
  if (!r.canceled) bcMedia = [...r.filePaths].sort((x, y) => x.localeCompare(y, 'id', { numeric: true })).slice(0, 50);
  return bcStatus();
}));
ipcMain.handle('bc:siapkan', fbCoba(async (o) => {
  const grup = o?.jenis === 'grup' ? bcData().grup.find((g) => g.id === o.id) : null;
  if (o?.jenis === 'grup' && !grup) throw new Error('Grup tidak ditemukan.');
  const acc = loadAccounts().find((a) => a.id === (grup ? grup.akun : o?.id));
  if (!acc) throw new Error('Akunnya tidak ada di laptop ini.');
  const media = Number.isInteger(o.media) ? bcMedia[o.media] : null;
  if (media && !fs.existsSync(media)) throw new Error('File ' + path.basename(media) + ' sudah tidak ada. Pilih ulang.');
  const teks = String(o.teks || '').slice(0, 5000);
  const url = grup ? grup.url : BC.alamat(acc.platform, teks, media);
  if (!url) throw new Error('Platform ini belum didukung.');
  await clipboard.writeText(teks);
  gotoAccount(acc, grup ? 'Grup ' + grup.nama : 'Buat posting', url);
  if (media) shell.showItemInFolder(media);
  return { ok: true };
}));
ipcMain.handle('bc:selesai', fbCoba((kunci) => { const d = bcData(); BC.catat(d, String(kunci)); writeJSON('broadcast.json', d); return bcStatus(); }));
ipcMain.handle('accounts:save', (e, list) => { saveAccounts(list); return true; });
ipcMain.handle('hemat:get', () => hematCfg());
ipcMain.handle('browser:get', () => { const c = browserCfg(); return { pakai: c.pakai, ada: c.ada, dipakai: c.dipakai }; });
ipcMain.handle('browser:set', (e, pakai) => {
  if (!['otomatis', 'chrome', 'edge', 'firefox'].includes(pakai)) return null;
  writeJSON('browser.json', { pakai });
  const c = browserCfg(); return { pakai: c.pakai, ada: c.ada, dipakai: c.dipakai };
});
ipcMain.handle('hemat:set', (e, mode) => {
  if (['otomatis', 'nyala', 'mati'].includes(mode)) { writeJSON('hemat.json', { mode }); hematMode = mode; }
  return hematCfg();
});
ipcMain.handle('accounts:open', (e, acc) => { openAccount(acc); return true; });
ipcMain.handle('accounts:close', (e, id) => { const w = wins.get(id); if (w && !w.isDestroyed()) w.close(); const cp = chromeJalan.get(id); if (cp) { try { cp.kill(); } catch {} } return true; });
ipcMain.handle('accounts:reload', (e, id) => { const w = wins.get(id); if (w && !w.isDestroyed()) w.webContents.reload(); return true; });
ipcMain.handle('accounts:clearSession', async (e, id) => {
  const w = wins.get(id); if (w && !w.isDestroyed()) w.close();
  const cp = chromeJalan.get(id); if (cp) { try { cp.kill(); } catch {} chromeJalan.delete(id); }
  try { fs.rmSync(path.join(app.getPath('userData'), 'chrome-akun', String(id).replace(/[^\w-]/g, '').slice(0, 60)), { recursive: true, force: true }); } catch {}
  try { fs.rmSync(path.join(app.getPath('userData'), 'firefox-akun', String(id).replace(/[^\w-]/g, '').slice(0, 60)), { recursive: true, force: true }); } catch {}
  tandaiChrome(id, false);
  await session.fromPartition('persist:akun-' + id).clearStorageData();
  log(id, 'mati', 'Data login dihapus');
  return true;
});
ipcMain.handle('open-external', (e, url) => shell.openExternal(url));

/* ---------- Dokumen Penjualan (surat jalan, invoice, penawaran) ----------
   Aplikasi yang sama dengan Dokumen Penjualan Olelaa (exe & link HP), dibuka di jendela terpisah
   dari akun dan konten. Datanya tetap di Firebase milik toko, jadi sama dengan exe dan HP. */
const http = require('http');
const DOK_DIR = path.join(__dirname, 'dokumen');
const DOK_TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/json' };
let dokPort = 0, dokWin = null, dokServer = null;
function dokServe() {
  if (dokPort) return Promise.resolve(dokPort);
  return new Promise((resolve, reject) => {
    dokServer = http.createServer((req, res) => {
      let p = decodeURIComponent(String(req.url || '/').split('?')[0]);
      if (p === '/') p = '/index.html';
      const file = path.normalize(path.join(DOK_DIR, p));
      if (!file.startsWith(DOK_DIR + path.sep)) { res.writeHead(403); return res.end(); }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': DOK_TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        res.end(data);
      });
    });
    // port tetap supaya kode koneksi Firebase yang sudah ditempel tetap tersimpan
    const tryListen = (port) => {
      dokServer.once('error', (e) => { if (port) tryListen(0); else reject(e); });
      dokServer.listen(port, '127.0.0.1', () => { dokPort = dokServer.address().port; resolve(dokPort); });
    };
    tryListen(48714);
  });
}
async function openDokumen() {
  if (dokWin && !dokWin.isDestroyed()) { if (dokWin.isMinimized()) dokWin.restore(); dokWin.focus(); return true; }
  const port = await dokServe();
  dokWin = new BrowserWindow({
    width: 1280, height: 860, minWidth: 960, minHeight: 640, title: 'Dokumen Penjualan Olelaa', icon: APP_ICON,
    backgroundColor: '#eef2f9', show: false,
    webPreferences: { partition: 'persist:dokumen-penjualan', contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'dokumen-preload.js') }
  });
  dokWin.removeMenu();
  dokWin.once('ready-to-show', () => dokWin.show());
  dokWin.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  dokWin.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`http://localhost:${port}/`)) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  dokWin.on('page-title-updated', (e) => e.preventDefault());
  dokWin.on('closed', () => { dokWin = null; send('dok-status', { open: false }); });
  send('dok-status', { open: true });
  await dokWin.loadURL(`http://localhost:${port}/`);
  return true;
}
/* ---------- Editor offline (yft-design MIT), cadangan untuk hapus latar ----------
   Dari folder "desain" (tanpa internet); port tetap supaya simpanan IndexedDB tidak hilang. */
const DESAIN_DIR = path.join(__dirname, 'desain');
const DESAIN_TYPES = { ...DOK_TYPES, '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.onnx': 'application/octet-stream' };
let desainPort = 0, desainWin = null, desainServer = null;
function desainServe() {
  if (desainPort) return Promise.resolve(desainPort);
  return new Promise((resolve, reject) => {
    desainServer = http.createServer((req, res) => {
      let p = decodeURIComponent(String(req.url || '/').split('?')[0]);
      let file = path.normalize(path.join(DESAIN_DIR, p));
      if (!file.startsWith(DESAIN_DIR + path.sep) && file !== DESAIN_DIR) { res.writeHead(403); return res.end(); }
      // aplikasi satu halaman: alamat yang bukan file dikembalikan ke index.html
      if (!path.extname(file)) file = path.join(DESAIN_DIR, 'index.html');
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); return res.end(); }
        const imut = /[\\/]assets[\\/]/.test(file);
        res.writeHead(200, { 'Content-Type': DESAIN_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': imut ? 'max-age=31536000, immutable' : 'no-cache' });
        res.end(data);
      });
    });
    const tryListen = (port) => {
      desainServer.once('error', (e) => { if (port) tryListen(0); else reject(e); });
      desainServer.listen(port, '127.0.0.1', () => { desainPort = desainServer.address().port; resolve(desainPort); });
    };
    tryListen(48715);
  });
}
const desainUnduhDijaga = new WeakSet();
function jagaUnduhDesain(ses) {
  if (desainUnduhDijaga.has(ses)) return;
  desainUnduhDijaga.add(ses);
  ses.on('will-download', (e, item) => {
    const dir = path.join(app.getPath('downloads'), 'Olelaa Desain');
    fs.mkdirSync(dir, { recursive: true });
    const name = String(item.getFilename() || 'desain.png').replace(/[\\/:*?"<>|]+/g, '_');
    const ext = path.extname(name), base = path.basename(name, ext);
    let file = path.join(dir, name);
    for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, `${base} (${i})${ext}`);
    item.setSavePath(file);
    item.once('done', (ev, state) => { if (state === 'completed') shell.showItemInFolder(file); });
  });
}
// Editor offline (cadangan): dipakai untuk hapus latar foto gratis tanpa internet
let editorWin = null;
async function openEditorOffline() {
  if (editorWin && !editorWin.isDestroyed()) { if (editorWin.isMinimized()) editorWin.restore(); editorWin.focus(); return true; }
  if (!fs.existsSync(path.join(DESAIN_DIR, 'index.html'))) return false;
  const port = await desainServe();
  editorWin = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 680, title: 'Hapus Latar - Olelaa', icon: APP_ICON,
    backgroundColor: '#ffffff', show: false,
    webPreferences: { partition: 'persist:desain', contextIsolation: true, sandbox: true, spellcheck: false }
  });
  editorWin.removeMenu();
  editorWin.maximize();
  editorWin.once('ready-to-show', () => editorWin.show());
  const asal = `http://localhost:${port}/`;
  editorWin.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  editorWin.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(asal)) e.preventDefault(); });
  editorWin.on('page-title-updated', (e) => e.preventDefault());
  editorWin.on('closed', () => { editorWin = null; });
  jagaUnduhDesain(editorWin.webContents.session);
  await editorWin.loadURL(asal);
  return true;
}
ipcMain.handle('editor:open', async () => { try { return await openEditorOffline(); } catch { return false; } });

/* ---------- Desain = Canva ----------
   Tiap staf login Canva sekali (tersimpan di laptop ini, partition persist:canva). Unduhan masuk Downloads/Olelaa Desain.
   Halaman di luar Canva (bantuan, tautan lain) dibuka di browser biasa. */
const CANVA_URL = 'https://www.canva.com/';
const hostCanva = (u) => { try { const h = new URL(u).hostname; return h === 'canva.com' || h.endsWith('.canva.com'); } catch { return false; } };
// Canva dibuka di Chrome (profil khusus "desain" milik Olelaa Akun, tersimpan) supaya login Google/passkey berjalan normal.
// Kalau tidak ada Chrome/Edge/Firefox di laptop ini, baru pakai jendela di dalam aplikasi.
async function openDesain() {
  if (cariChrome()) {
    bukaDiChrome({ id: 'desain', name: 'Canva', platform: 'lainnya' }, CANVA_URL);
    send('desain-status', { open: true });
    return true;
  }
  if (desainWin && !desainWin.isDestroyed()) { if (desainWin.isMinimized()) desainWin.restore(); desainWin.focus(); return true; }
  desainWin = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1000, minHeight: 640, title: 'Canva - Olelaa', icon: APP_ICON,
    backgroundColor: '#ffffff', show: false,
    webPreferences: { partition: 'persist:canva', contextIsolation: true, sandbox: true, spellcheck: false }
  });
  desainWin.removeMenu();
  desainWin.maximize();
  desainWin.once('ready-to-show', () => desainWin.show());
  // Tanpa tanda "Electron" supaya Canva menganggap ini Chrome biasa (mesinnya memang Chromium); berlaku juga untuk jendela login
  desainWin.webContents.session.setUserAgent(cleanUA());
  desainWin.webContents.setUserAgent(cleanUA());
  const bukaLuar = (url) => { if (/^https?:/.test(url)) shell.openExternal(url); };
  desainWin.webContents.setWindowOpenHandler(({ url }) => {
    if (hostCanva(url)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, icon: APP_ICON, webPreferences: { partition: 'persist:canva', contextIsolation: true, sandbox: true } } };
    bukaLuar(url);
    return { action: 'deny' };
  });
  desainWin.webContents.on('will-navigate', (e, url) => { if (!hostCanva(url)) { e.preventDefault(); bukaLuar(url); } });
  desainWin.on('closed', () => { desainWin = null; send('desain-status', { open: false }); });
  jagaUnduhDesain(desainWin.webContents.session);
  send('desain-status', { open: true });
  await desainWin.loadURL(CANVA_URL);
  return true;
}
ipcMain.handle('desain:open', async () => { try { return await openDesain(); } catch { return false; } });

// Kode koneksi Firebase untuk jendela Dokumen Penjualan (disimpan di komputer ini, diisi dari Mode tim)
const DOK_CFG_KEYS = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];
function dokCfgBersih(c) {
  if (!c || typeof c !== 'object') return null;
  const o = {}; DOK_CFG_KEYS.forEach((k) => { if (typeof c[k] === 'string' && c[k].length <= 200) o[k] = c[k]; });
  return o.apiKey && o.projectId && o.appId ? o : null;
}
ipcMain.on('dok:cfg', (e) => { const d = readJSON('dok-cfg.json', {}); e.returnValue = { cfg: dokCfgBersih(d.cfg), nama: typeof d.nama === 'string' ? d.nama.slice(0, 60) : '', owner: !!d.owner }; });
ipcMain.on('dok:cfg-simpan', (e, c) => {
  if (!dokWin || e.sender !== dokWin.webContents) return;
  const cfg = dokCfgBersih(c); if (!cfg) return;
  const d = readJSON('dok-cfg.json', {}); writeJSON('dok-cfg.json', { ...d, cfg });
  send('dok-cfg', cfg);
});
ipcMain.handle('dok:cfg-set', (e, d) => {
  const cur = readJSON('dok-cfg.json', {});
  const cfg = dokCfgBersih(d?.cfg) || cur.cfg || null;
  writeJSON('dok-cfg.json', { cfg, nama: typeof d?.nama === 'string' ? d.nama.slice(0, 60) : cur.nama || '', owner: !!d?.owner });
  return true;
});
ipcMain.on('dok:aksi', (e, a) => {
  if (!dokWin || e.sender !== dokWin.webContents) return;
  send('dok-aksi', { label: String(a?.label || '').slice(0, 60), pos: a?.pos === 'kirim' ? 'kirim' : 'ketik' });
});
// buka link Google Drive di browser (hanya alamat Drive/Docs)
// Google Drive dibuka di jendela Olelaa Akun sendiri (login Google cukup sekali), bukan di browser lain
ipcMain.handle('link:open', (e, url) => {
  if (typeof url === 'string' && /^https:\/\/(drive|docs)\.google\.com\//.test(url)) return bukaWeb('drive', url);
  return false;
});
// OlelaaKeuangan / OlelaaGudang (Lovable) dibuka di jendela Olelaa Akun sendiri; login tersimpan per aplikasi
const webWins = new Map(), webSesi = new Set();
const WEB_JUDUL = { keuangan: 'OlelaaKeuangan', gudang: 'OlelaaGudang', drive: 'Google Drive', marketing: 'OlelaaMarketing', kendali: 'Pusat Kendali' };
const googleHost = (h) => /(^|\.)(google\.com|googleusercontent\.com|gstatic\.com)$/.test(h);
function bukaWeb(jenis, url, pindah = false) {
  let u; try { u = new URL(url); } catch { return false; }
  if (u.protocol !== 'https:' || !WEB_JUDUL[jenis]) return false;
  const ada = webWins.get(jenis);
  if (ada && !ada.isDestroyed()) {
    let asal = ''; try { asal = new URL(ada.webContents.getURL()).origin; } catch {}
    if (pindah || (jenis === 'drive' ? ada.webContents.getURL() !== u.href : asal !== u.origin)) ada.loadURL(u.href);
    if (ada.isMinimized()) ada.restore(); ada.focus(); return true;
  }
  const w = new BrowserWindow({
    width: 1360, height: 880, minWidth: 900, minHeight: 600, title: WEB_JUDUL[jenis], icon: APP_ICON, show: false,
    webPreferences: { partition: 'persist:web-' + jenis, contextIsolation: true, sandbox: true }
  });
  w.removeMenu();
  w.once('ready-to-show', () => w.show());
  setTimeout(() => { if (!w.isDestroyed() && !w.isVisible()) w.show(); }, 4000);
  // tautan ke situs lain dibuka di browser; halaman dari aplikasinya sendiri tetap di jendela ini
  w.webContents.setWindowOpenHandler(({ url: tujuan }) => {
    // Drive: file/Docs/Sheets yang dibuka di tab baru tetap di jendela Olelaa Akun (sesi login yang sama)
    try { if (jenis === 'drive' && googleHost(new URL(tujuan).hostname)) return { action: 'allow', overrideBrowserWindowOptions: { width: 1280, height: 860, icon: APP_ICON, autoHideMenuBar: true } }; } catch {}
    try { if (new URL(tujuan).origin === new URL(w.webContents.getURL()).origin) { w.loadURL(tujuan); return { action: 'deny' }; } } catch {}
    if (/^https?:/.test(tujuan)) shell.openExternal(tujuan);
    return { action: 'deny' };
  });
  w.webContents.on('will-navigate', (e, tujuan) => { if (!/^https?:/.test(tujuan)) e.preventDefault(); });
  // unduhan (export Excel/PDF) masuk ke folder Downloads
  // Chrome biasa: Google menolak login di browser "Electron". Halaman Olelaa sendiri diberi tanda "OlelaaAkun"
  // supaya tidak ikut memunculkan notifikasi browser (kabar sistem sudah tampil sebagai notifikasi Windows dari aplikasi ini).
  const uaWeb = jenis === 'drive' ? cleanUA() : cleanUA() + ' OlelaaAkun';
  w.webContents.setUserAgent(uaWeb);
  if (!webSesi.has(jenis)) w.webContents.session.setUserAgent(uaWeb);
  jagaSesi(w.webContents.session);
  if (!webSesi.has(jenis)) webSesi.add(jenis), w.webContents.session.on('will-download', (e, item) => {
    const dir = app.getPath('downloads');
    const name = item.getFilename().replace(/[\\/:*?"<>|]+/g, '_') || 'unduhan';
    const ext = path.extname(name), base = path.basename(name, ext);
    let file = path.join(dir, name);
    for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, `${base} (${i})${ext}`);
    item.setSavePath(file);
    item.once('done', (ev, state) => { if (state === 'completed') shell.showItemInFolder(file); });
  });
  // Ctrl+R / F5 muat ulang, Ctrl+F tidak perlu
  w.webContents.on('before-input-event', (e, i) => {
    if (i.type === 'keyDown' && (i.key === 'F5' || (i.control && i.key.toLowerCase() === 'r'))) { e.preventDefault(); w.webContents.reload(); }
    if (i.type === 'keyDown' && i.alt && i.key === 'ArrowLeft' && w.webContents.navigationHistory?.canGoBack()) { e.preventDefault(); w.webContents.navigationHistory.goBack(); }
  });
  if (jenis === 'gudang' || jenis === 'keuangan') {
    send('web-status', { jenis, open: true });
    let jalurTerakhir = '', waktuTerakhir = 0;
    const lapor = (alamat) => {
      let jalur = ''; try { jalur = new URL(alamat).pathname; } catch { return; }
      if (jalur === jalurTerakhir || Date.now() - waktuTerakhir < 8000) return;
      jalurTerakhir = jalur; waktuTerakhir = Date.now();
      send('web-aksi', { jenis, jalur: jalur.slice(0, 80) });
    };
    w.webContents.on('did-navigate', (e, alamat) => lapor(alamat));
    w.webContents.on('did-navigate-in-page', (e, alamat, utama) => { if (utama) lapor(alamat); });
    w.on('closed', () => send('web-status', { jenis, open: false }));
  }
  w.on('closed', () => webWins.delete(jenis));
  webWins.set(jenis, w);
  w.loadURL(u.href).catch(() => {});
  return true;
}
ipcMain.handle('keu:open', (e, url) => bukaWeb('keuangan', url));
ipcMain.handle('app:versi', () => app.getVersion());
/* Jendela Gudang/Keuangan yang sudah terbuka & sudah login: pindah halaman di dalam aplikasinya (tanpa memuat ulang
   dan tanpa login ulang lewat tiket). Jauh lebih cepat daripada membuka /masuk lagi. false = belum bisa, pakai cara biasa. */
ipcMain.handle('web:pindah', async (e, jenis, jalur) => {
  const w = webWins.get(jenis);
  if (!w || w.isDestroyed() || w.webContents.isLoading()) return false;
  if (typeof jalur !== 'string' || !/^\/[A-Za-z0-9/_\-?=&.%]*$/.test(jalur) || jalur.length > 200) return false;
  let kini; try { kini = new URL(w.webContents.getURL()); } catch { return false; }
  if (kini.protocol !== 'https:' || /^\/(masuk|auth|login)\b/.test(kini.pathname)) return false;
  try {
    const ok = await w.webContents.executeJavaScript(`(() => {
      const s = history.state || {};
      history.pushState({ ...s, __TSR_index: (Number(s.__TSR_index) || 0) + 1, key: Math.random().toString(36).slice(2) }, '', ${JSON.stringify(jalur)});
      return location.pathname + location.search;
    })()`);
    if (typeof ok !== 'string') return false;
  } catch { return false; }
  if (w.isMinimized()) w.restore();
  w.show(); w.focus();
  return true;
});
ipcMain.handle('web:open', (e, jenis, url, pindah) => bukaWeb(['gudang', 'marketing', 'kendali'].includes(jenis) ? jenis : 'keuangan', url, pindah === true));
// Cetak lewat aplikasi PDF Windows: PDF disimpan sementara lalu dibuka di aplikasi PDF bawaan (sama seperti unduh lalu cetak)
ipcMain.handle('dok:buka-pdf', async (e, data, nama) => {
  if (!dokWin || e.sender !== dokWin.webContents) return 'ditolak';
  try {
    const buf = Buffer.from(data instanceof ArrayBuffer ? new Uint8Array(data) : data);
    if (buf.length < 5 || buf.length > 30e6 || buf.slice(0, 5).toString() !== '%PDF-') return 'bukan-pdf';
    const dir = path.join(app.getPath('temp'), 'OlelaaCetak');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, (String(nama || 'dokumen').replace(/[^\w.-]+/g, '_').replace(/\.pdf$/i, '').slice(0, 80) || 'dokumen') + '.pdf');
    fs.writeFileSync(file, buf);
    return await shell.openPath(file);   // '' = berhasil
  } catch (err) { return 'gagal'; }
});
// Cetak langsung ke printer pilihan (tanpa jendela print), dari jendela Dokumen Penjualan
ipcMain.handle('dok:printers', async (e) => {
  if (!dokWin || e.sender !== dokWin.webContents) return [];
  try { return (await e.sender.getPrintersAsync()).map((p) => ({ name: p.name, label: p.displayName || p.name, utama: !!p.isDefault })); } catch { return []; }
});
ipcMain.handle('dok:cetak', async (e, o) => {
  if (!dokWin || e.sender !== dokWin.webContents) return { ok: false, alasan: 'ditolak' };
  const nama = String(o?.printer || '');
  let ada = false; try { ada = (await e.sender.getPrintersAsync()).some((p) => p.name === nama); } catch {}
  if (!ada) return { ok: false, alasan: 'printer-hilang' };
  const mm = (v, min, max) => Math.round(Math.min(max, Math.max(min, Number(v) || 0)) * 1000);
  return new Promise((ok) => {
    e.sender.print({ silent: true, deviceName: nama, printBackground: true, margins: { marginType: 'none' }, copies: 1,
      landscape: false, pageSize: ['A4', 'A5'].includes(o?.kertas) ? o.kertas : { width: mm(o.w, 50, 600), height: mm(o.h, 50, 900) } },
    (sukses, alasan) => ok({ ok: !!sukses, alasan: sukses ? '' : String(alasan || 'gagal') }));
  });
});
ipcMain.handle('dok:open', async () => { try { return await openDokumen(); } catch { return false; } });

// Notifikasi Windows perlu identitas aplikasi yang sama dengan pemasang
if (process.platform === 'win32') app.setAppUserModelId('id.olelaa.akun');
// Kunci tugas terlambat: jendela utama tetap di depan dan tidak bisa diperkecil sampai staff mengerjakan
ipcMain.on('app:kunci', (e, on) => {
  if (!dash || dash.isDestroyed()) return;
  on = !!on;
  dash.setAlwaysOnTop(on, 'floating');
  dash.setMinimizable(!on);
  if (on) { if (dash.isMinimized()) dash.restore(); dash.show(); dash.focus(); }
});
ipcMain.on('app:fokus', () => { if (dash && !dash.isDestroyed()) { if (dash.isMinimized()) dash.restore(); dash.show(); dash.focus(); } });
// ===== Update otomatis =====
// Versi Setup: cek rilis baru di GitHub saat dibuka & tiap 2 jam, unduh diam-diam, lalu pasang saat
// staf klik "Mulai ulang" (atau otomatis saat aplikasi ditutup). Versi Portable tidak bisa memperbarui
// dirinya sendiri: cukup diberi tahu ada versi baru + tautan unduh Setup.
const PORTABLE = !!process.env.PORTABLE_EXECUTABLE_DIR;
const RILIS_URL = 'https://github.com/olelaapusat/olelaa-akun/releases/latest';
let updStatus = null;
let updater = null;
function updKirim(st) { updStatus = st; send('upd', st); }
function versiLebihBaru(a, b) {
  const x = String(a).replace(/^v/, '').split('.').map(Number), y = String(b).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
  return false;
}
async function cekPortable() {
  try {
    const r = await fetch('https://api.github.com/repos/olelaapusat/olelaa-akun/releases/latest', { headers: { 'User-Agent': 'olelaa-akun' } });
    if (!r.ok) return;
    const tag = (await r.json()).tag_name;
    if (tag && versiLebihBaru(tag, app.getVersion())) updKirim({ tahap: 'portable', versi: String(tag).replace(/^v/, '') });
  } catch {}
}
function mulaiUpdate() {
  if (!app.isPackaged) return;
  if (PORTABLE) { setTimeout(cekPortable, 15000); setInterval(cekPortable, 3 * 3600e3); return; }
  try { ({ autoUpdater: updater } = require('electron-updater')); } catch { return; }
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.on('update-available', (i) => updKirim({ tahap: 'unduh', versi: i.version, persen: 0 }));
  updater.on('download-progress', (p) => updKirim({ ...(updStatus || {}), tahap: 'unduh', persen: Math.round(p.percent || 0) }));
  updater.on('update-downloaded', (i) => { updKirim({ tahap: 'siap', versi: i.version }); pasangSaatDiam(); });
  updater.on('error', () => { if (updStatus?.tahap === 'unduh') updKirim(null); });
  const cek = () => { if (updStatus?.tahap !== 'siap') updater.checkForUpdates().catch(() => {}); };
  setTimeout(cek, 10000);
  setInterval(cek, 30 * 60e3);
}
// Pasang sendiri tanpa diklik: begitu komputer tidak disentuh (mouse/keyboard) 3 menit, aplikasi
// memasang update & membuka diri lagi. Kalau komputer dipakai terus, update terpasang saat aplikasi ditutup.
const DIAM_DETIK = 180;
let diamTimer = null;
function pasangSaatDiam() {
  if (diamTimer || !updater) return;
  const { powerMonitor } = require('electron');
  diamTimer = setInterval(() => {
    if (updStatus?.tahap !== 'siap' || fb.sibuk()) return;   // jangan mulai ulang di tengah upload
    let diam = 0; try { diam = powerMonitor.getSystemIdleTime(); } catch {}
    if (diam >= DIAM_DETIK) { clearInterval(diamTimer); updater.quitAndInstall(true, true); }
  }, 20000);
}
ipcMain.handle('upd:status', () => updStatus);
// Tombol "Cek update": cek sekarang juga. Sudah terunduh -> langsung pasang (diminta sendiri oleh pemakai).
ipcMain.handle('upd:cek', async () => {
  if (!app.isPackaged) return { tahap: 'gagal', pesan: 'Mode pengembangan: update tidak dicek.' };
  if (PORTABLE) { await cekPortable(); return updStatus || { tahap: 'terbaru', versi: app.getVersion() }; }
  if (!updater) return { tahap: 'gagal', pesan: 'Fitur update tidak tersedia.' };
  if (updStatus?.tahap === 'siap') { setImmediate(() => updater.quitAndInstall(true, true)); return updStatus; }
  if (updStatus?.tahap === 'unduh') return updStatus;
  try {
    const r = await updater.checkForUpdates();
    const baru = r?.updateInfo?.version;
    if (baru && versiLebihBaru(baru, app.getVersion())) return updStatus || { tahap: 'unduh', versi: baru, persen: 0 };
    return { tahap: 'terbaru', versi: app.getVersion() };
  } catch {
    return { tahap: 'gagal', pesan: 'Gagal mengecek update. Cek internet lalu coba lagi.' };
  }
});
ipcMain.handle('upd:pasang', () => {
  if (updStatus?.tahap === 'siap' && updater) setImmediate(() => updater.quitAndInstall(true, true));
  else if (updStatus?.tahap === 'portable') shell.openExternal(RILIS_URL);
});
app.whenReady().then(() => { createDashboard(); mulaiUpdate(); });
app.on('window-all-closed', () => app.quit());
