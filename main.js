const { app, BrowserWindow, ipcMain, session, shell, dialog, safeStorage, clipboard } = require('electron');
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
  whatsapp: { name: 'WhatsApp Web', url: 'https://web.whatsapp.com/', shortcuts: [
    ['Chat', 'https://web.whatsapp.com/']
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

// User agent Chrome biasa, tanpa jejak "Electron" supaya marketplace tidak menolak.
function cleanUA() {
  return app.userAgentFallback
    .replace(/\s?Electron\/[\d.]+/, '')
    .replace(/\s?olelaa-akun\/[\d.]+/i, '')
    .replace(/\s?Olelaa Akun\/[\d.]+/i, '');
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
    webPreferences: { preload: path.join(__dirname, 'preload.js') }
  });
  dash.once('ready-to-show', () => dash.show());
  setTimeout(() => { if (dash && !dash.isDestroyed() && !dash.isVisible()) dash.show(); }, 4000);
  dash.removeMenu();
  dash.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  dash.on('closed', () => {
    dash = null;
    for (const w of wins.values()) if (!w.isDestroyed()) w.close();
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
    if (!live && !(thumbWant.view === 'kartu' && tick % 4 === 1)) return;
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

function openAccount(acc) {
  const existing = wins.get(acc.id);
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore();
    existing.focus();
    return;
  }

  // Tiap akun punya "kamar" sendiri: cookie, login, cache terpisah & tersimpan.
  const partition = 'persist:akun-' + acc.id;
  const ses = session.fromPartition(partition);
  ses.setUserAgent(cleanUA());
  sessions.set(ses.storagePath, acc.id);
  const webPreferences = { partition, contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'akun-preload.js') };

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
  wc.setWindowOpenHandler(({ url }) => {
    // Popup login (mis. Google/FB) tetap di sesi akun yang sama
    return { action: 'allow', overrideBrowserWindowOptions: { webPreferences } };
  });
  win.on('page-title-updated', (e, title) => {
    e.preventDefault();
    win.setTitle(`${acc.name} · ${title}`);
    if (!failed) log(acc.id, wc.isLoading() ? 'memuat' : 'aktif', 'Halaman: ' + title.slice(0, 60));
  });
  wc.on('did-start-loading', () => { failed = false; log(acc.id, 'memuat', 'Memuat halaman…'); });
  wc.on('did-stop-loading', () => { if (!failed) log(acc.id, 'aktif', 'Halaman siap'); });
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
  win.on('focus', () => send('acc-focus', { id: acc.id }));
  win.on('minimize', () => log(acc.id, 'jeda', 'Diminimalkan (live view jeda)'));
  win.on('restore', () => log(acc.id, 'aktif', 'Dibuka kembali'));
  win.on('closed', () => {
    stopLiveView(acc.id);
    wins.delete(acc.id);
    log(acc.id, 'mati', 'Jendela ditutup');
  });

  log(acc.id, 'memuat', 'Menyiapkan sesi terpisah…');
  win.loadURL(acc.url || PLATFORMS[acc.platform]?.url || 'https://www.google.com/');
  startLiveView(acc.id, win);
}

// Pintasan: arahkan jendela akun ke halaman tertentu (buka dulu kalau belum)
function gotoAccount(acc, label, url) {
  let win = wins.get(acc.id);
  if (!win || win.isDestroyed()) {
    openAccount({ ...acc, url });
  } else {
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
    log(id, 'aktif', 'Klik dulu kolom komen/chat di jendela akun, lalu pilih template lagi');
    send('acc-pulse', { id, label: 'Klik kolom komen dulu', kind: 'warn', st: 'ketik' });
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

/* ---------- Voiceover lewat VoiceStudio ----------
   Bawaan: VoiceStudio di komputer ini (127.0.0.1:3900).
   Komputer tanpa NVIDIA bisa memakai VoiceStudio di komputer lain sekantor:
   di komputer NVIDIA nyalakan Settings > Sharing & Remote Access, lalu isi alamat + PIN di sini. */
const VS_DEFAULT = 'http://127.0.0.1:3900';
function vsCfg() {
  const c = readJSON('voice.json', {});
  return { url: typeof c.url === 'string' && c.url ? c.url : VS_DEFAULT, pin: typeof c.pin === 'string' ? c.pin : '' };
}
const vsHeaders = (extra = {}) => { const { pin } = vsCfg(); return pin ? { ...extra, 'X-OmniVoice-Pin': pin } : extra; };
ipcMain.handle('vs:getCfg', () => { const c = vsCfg(); return { url: c.url, pin: c.pin, isDefault: c.url === VS_DEFAULT }; });
ipcMain.handle('vs:setCfg', (e, c) => {
  let url = String(c?.url || '').trim().replace(/\/+$/, '');
  if (!url) url = VS_DEFAULT;
  if (!/^https?:\/\//i.test(url)) url = 'http://' + url;
  try { const u = new URL(url); if (!u.port && u.protocol === 'http:') url = `${u.protocol}//${u.hostname}:3900`; } catch { return { ok: false, error: 'Alamat tidak valid. Contoh: 192.168.1.10' }; }
  const pin = String(c?.pin || '').replace(/\D/g, '').slice(0, 12);
  writeJSON('voice.json', { url, pin });
  return { ok: true, url };
});
const vsFriendly = (err) => {
  const m = String(err?.message || err || '');
  if (/ECONNREFUSED|fetch failed|ENOTFOUND|EHOSTUNREACH|connect/i.test(m)) return vsCfg().url === VS_DEFAULT
    ? 'VoiceStudio belum berjalan di komputer ini. Buka aplikasi VoiceStudio dulu, atau pakai VoiceStudio di komputer lain (isi alamatnya di bawah).'
    : `Tidak bisa menghubungi VoiceStudio di ${vsCfg().url}. Pastikan komputer itu menyala, VoiceStudio terbuka, Sharing & Remote Access aktif, dan kedua komputer di jaringan WiFi/LAN yang sama.`;
  if (/aborted|timeout/i.test(m)) return 'VoiceStudio terlalu lama menjawab. Naskah panjang butuh waktu lebih; coba bagi jadi beberapa bagian.';
  return m.slice(0, 200) || 'VoiceStudio mengembalikan kesalahan.';
};
ipcMain.handle('vs:status', async () => {
  try {
    const r = await fetch(vsCfg().url + '/v1/audio/voices', { headers: vsHeaders(), signal: AbortSignal.timeout(5000) });
    if (r.status === 401 || r.status === 403) return { ok: false, error: 'PIN VoiceStudio salah atau sudah berganti. PIN baru muncul tiap kali Sharing dinyalakan ulang di komputer VoiceStudio.' };
    if (!r.ok) return { ok: false, error: `VoiceStudio menjawab dengan kode ${r.status}.` };
    const j = await r.json();
    const voices = (j.voices || []).filter((v) => v.type === 'profile').map((v) => ({ id: v.voice_id, name: v.name, language: v.language }));
    return { ok: true, voices };
  } catch (err) { return { ok: false, error: vsFriendly(err) }; }
});
let lastVoice = null;  // { buf, format }
ipcMain.handle('vs:speak', async (e, req) => {
  const input = String(req?.text || '').trim();
  if (!input) return { ok: false, error: 'Naskah masih kosong.' };
  if (input.length > 4096) return { ok: false, error: 'Naskah lebih dari 4.096 karakter. Bagi jadi beberapa bagian.' };
  const format = ['mp3', 'wav'].includes(req.format) ? req.format : 'mp3';
  try {
    const r = await fetch(vsCfg().url + '/v1/audio/speech', {
      method: 'POST',
      headers: vsHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        input, voice: req.voice || 'default', language: req.language || 'id',
        response_format: format, speed: Math.min(2, Math.max(0.5, Number(req.speed) || 1))
      }),
      signal: AbortSignal.timeout(5 * 60 * 1000)
    });
    if (r.status === 401 || r.status === 403) return { ok: false, error: 'PIN VoiceStudio salah atau sudah berganti.' };
    if (!r.ok) {
      let msg = `VoiceStudio menjawab dengan kode ${r.status}.`;
      try { const j = await r.json(); msg = j?.error?.message || j?.detail || msg; } catch {}
      return { ok: false, error: String(msg).slice(0, 300) };
    }
    const buf = Buffer.from(await r.arrayBuffer());
    lastVoice = { buf, format };
    return { ok: true, format, bytes: buf.length, dataUrl: `data:audio/${format === 'mp3' ? 'mpeg' : 'wav'};base64,` + buf.toString('base64') };
  } catch (err) { return { ok: false, error: vsFriendly(err) }; }
});
ipcMain.handle('vs:save', async (e, name) => {
  if (!lastVoice) return { ok: false, error: 'Belum ada suara yang dibuat.' };
  const safe = String(name || 'voiceover').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'voiceover';
  const r = await dialog.showSaveDialog(dash, {
    title: 'Simpan voiceover',
    defaultPath: path.join(app.getPath('downloads'), `${safe}.${lastVoice.format}`),
    filters: [{ name: lastVoice.format.toUpperCase(), extensions: [lastVoice.format] }]
  });
  if (r.canceled || !r.filePath) return { ok: false, canceled: true };
  fs.writeFileSync(r.filePath, lastVoice.buf);
  return { ok: true, path: r.filePath };
});

/* ---------- AI teks (API kompatibel OpenAI: xKiro, OpenRouter, dll.) untuk naskah konten ----------
   Kunci API disimpan terenkripsi (safeStorage / DPAPI Windows) dan hanya dipakai di proses utama,
   tidak pernah dikirim ke tampilan maupun ke Supabase. */
function aiCfg() {
  const c = readJSON('ai.json', {});
  let key = '';
  try {
    if (c.keyEnc && safeStorage.isEncryptionAvailable()) key = safeStorage.decryptString(Buffer.from(c.keyEnc, 'base64'));
    else if (c.keyPlain) key = c.keyPlain;
  } catch { key = ''; }
  return { url: c.url || '', model: c.model || '', key, prov: c.prov === 'openai' ? 'openai' : (c.prov || (/anthropic\.com/i.test(c.url || '') ? 'claude' : 'openai')) };
}
const CLAUDE_URL = 'https://api.anthropic.com/v1';
const claudeHeaders = (key) => ({ 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' });
const aiBase = (u) => String(u || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
function aiUrlOk(u) {
  try { const x = new URL(u); return x.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(x.hostname); } catch { return false; }
}
function aiFriendly(status, body) {
  const m = String(body?.error?.message || body?.message || body?.detail || '').slice(0, 200);
  if (/credit balance|billing/i.test(m)) return 'Saldo API Claude habis atau belum diisi. Isi saldo di console Claude (menu Billing).';
  if (status === 401 || status === 403) return 'Kunci API ditolak. Cek lagi kunci di pengaturan AI.';
  if (status === 402) return 'Saldo atau kuota API habis. Isi ulang di dasbor penyedia API.';
  if (status === 404) return 'Alamat API atau nama model tidak ditemukan. Cek Base URL dan model.';
  if (status === 429) return 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.';
  if (status >= 500) return 'Server AI sedang bermasalah. Coba lagi beberapa menit lagi, atau ganti model.';
  return m || `Server AI menjawab dengan kode ${status}.`;
}
ipcMain.handle('ai:getCfg', () => { const c = aiCfg(); return { url: c.url, model: c.model, hasKey: !!c.key, prov: c.prov }; });
ipcMain.handle('ai:setCfg', (e, c) => {
  const prov = c?.prov === 'openai' ? 'openai' : 'claude';
  const url = prov === 'claude' && !String(c?.url || '').trim() ? CLAUDE_URL : aiBase(c?.url);
  if (!aiUrlOk(url)) return { ok: false, error: 'Base URL harus diawali https://, contoh: https://api.contoh.com/v1' };
  const model = String(c?.model || '').trim().slice(0, 120);
  if (!model) return { ok: false, error: 'Nama model wajib diisi.' };
  const old = readJSON('ai.json', {});
  const out = { url, model, prov };
  const key = typeof c?.key === 'string' ? c.key.trim() : '';
  if (key) {
    if (safeStorage.isEncryptionAvailable()) out.keyEnc = safeStorage.encryptString(key).toString('base64');
    else out.keyPlain = key;
  } else { if (old.keyEnc) out.keyEnc = old.keyEnc; if (old.keyPlain) out.keyPlain = old.keyPlain; }
  writeJSON('ai.json', out);
  return { ok: true };
});
ipcMain.handle('ai:models', async () => {
  const c = aiCfg();
  if (!c.url || !c.key) return { ok: false, error: 'Isi Base URL dan kunci API dulu.' };
  try {
    const r = await fetch(c.url + '/models' + (c.prov === 'claude' ? '?limit=100' : ''), { headers: c.prov === 'claude' ? claudeHeaders(c.key) : { Authorization: 'Bearer ' + c.key }, signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, error: aiFriendly(r.status, j) };
    return { ok: true, models: (j.data || []).map((m) => m.id).filter(Boolean).slice(0, 300) };
  } catch (err) { return { ok: false, error: /timeout|abort/i.test(String(err)) ? 'Server AI tidak menjawab.' : 'Tidak bisa menghubungi server AI. Cek internet dan Base URL.' }; }
});
ipcMain.handle('ai:chat', async (e, req) => {
  const c = aiCfg();
  if (!c.url || !c.key || !c.model) return { ok: false, error: 'Pengaturan AI belum lengkap. Isi Base URL, model, dan kunci API.' };
  const messages = Array.isArray(req?.messages) ? req.messages.slice(0, 20).map((m) => ({ role: m.role === 'system' ? 'system' : m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 20000) })) : [];
  if (!messages.length) return { ok: false, error: 'Permintaan kosong.' };
  if (c.prov === 'claude') {
    // Claude (Anthropic): pakai Messages API asli
    try {
      const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
      const msgs = messages.filter((m) => m.role !== 'system');
      const r = await fetch(c.url + '/messages', {
        method: 'POST', headers: claudeHeaders(c.key),
        body: JSON.stringify({ model: c.model, max_tokens: 4096, temperature: 0.8, system: system || undefined, messages: msgs }),
        signal: AbortSignal.timeout(180000)
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return { ok: false, error: aiFriendly(r.status, j) };
      let text = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
      if (!text.trim()) return { ok: false, error: 'AI tidak mengirim jawaban. Coba lagi atau ganti model.' };
      return { ok: true, text };
    } catch (err) { return { ok: false, error: /timeout|abort/i.test(String(err)) ? 'AI terlalu lama menjawab. Coba lagi.' : 'Tidak bisa menghubungi Claude. Cek internet.' }; }
  }
  const call = async (json) => {
    const body = { model: c.model, messages, temperature: 0.8 };
    if (json) body.response_format = { type: 'json_object' };
    const r = await fetch(c.url + '/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + c.key },
      body: JSON.stringify(body), signal: AbortSignal.timeout(180000)
    });
    const j = await r.json().catch(() => ({}));
    return { r, j };
  };
  try {
    let { r, j } = await call(!!req.json);
    if (!r.ok && req.json && r.status === 400) ({ r, j } = await call(false));   // model tidak mendukung mode JSON
    if (!r.ok) return { ok: false, error: aiFriendly(r.status, j) };
    const text = j?.choices?.[0]?.message?.content;
    if (!text) return { ok: false, error: 'AI tidak mengirim jawaban. Coba lagi atau ganti model.' };
    return { ok: true, text: String(text) };
  } catch (err) { return { ok: false, error: /timeout|abort/i.test(String(err)) ? 'AI terlalu lama menjawab. Coba lagi atau pilih model yang lebih cepat.' : 'Tidak bisa menghubungi server AI. Cek internet dan Base URL.' }; }
});
ipcMain.handle('clip:write', (e, t) => { clipboard.writeText(String(t || '').slice(0, 50000)); return true; });

ipcMain.handle('vs:openApp', () => shell.openExternal('https://github.com/debpalash/VoiceStudio/releases/latest'));

ipcMain.handle('accounts:list', () => ({ accounts: loadAccounts(), platforms: PLATFORMS, open: [...wins.keys()] }));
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
ipcMain.handle('accounts:save', (e, list) => { saveAccounts(list); return true; });
ipcMain.handle('accounts:open', (e, acc) => { openAccount(acc); return true; });
ipcMain.handle('accounts:close', (e, id) => { const w = wins.get(id); if (w && !w.isDestroyed()) w.close(); return true; });
ipcMain.handle('accounts:reload', (e, id) => { const w = wins.get(id); if (w && !w.isDestroyed()) w.webContents.reload(); return true; });
ipcMain.handle('accounts:clearSession', async (e, id) => {
  const w = wins.get(id); if (w && !w.isDestroyed()) w.close();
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
    webPreferences: { partition: 'persist:dokumen-penjualan', contextIsolation: true, sandbox: true }
  });
  dokWin.removeMenu();
  dokWin.once('ready-to-show', () => dokWin.show());
  dokWin.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  dokWin.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`http://localhost:${port}/`)) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  dokWin.on('page-title-updated', (e) => e.preventDefault());
  dokWin.on('closed', () => { dokWin = null; });
  await dokWin.loadURL(`http://localhost:${port}/`);
  return true;
}
ipcMain.handle('dok:open', async () => { try { return await openDokumen(); } catch { return false; } });

app.whenReady().then(createDashboard);
app.on('window-all-closed', () => app.quit());
