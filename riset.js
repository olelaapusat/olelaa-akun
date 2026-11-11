/*
  Riset kompetitor dari link produk (Shopee / TikTok Shop / Tokopedia).
  - Halaman dibuka di jendela biasa yang terlihat (sesi terpisah "riset"), satu link setiap kali, atas permintaan pengguna.
  - Kalau marketplace minta login / verifikasi, pengguna menyelesaikannya sendiri di jendela itu lalu klik Ambil lagi.
  - Yang dibaca hanya teks yang tampil di halaman produk (judul, harga, terjual, bintang, promo, nama toko)
    dan potongan gambar utama untuk pratinjau. Tidak ada yang dikirim ke server lain.
*/
const { BrowserWindow, session } = require('electron');

const HOST_OK = /(^|\.)(shopee\.co\.id|shp\.ee|tiktok\.com|tokopedia\.com|tokopedia\.link)$/i;
let win = null;

function hostBoleh(u) {
  try {
    const x = new URL(u);
    if (process.env.OA_RISET_TEST && /^(localhost|127\.0\.0\.1)$/.test(x.hostname)) return true;
    return x.protocol === 'https:' && HOST_OK.test(x.hostname);
  } catch { return false; }
}

// dijalankan di halaman produk; hanya membaca teks & meta yang tampil
const BACA = `(() => {
  const angka = (t) => {
    if (t == null) return null;
    let s = String(t).toLowerCase().replace(/\\s/g, '');
    const m = /([\\d.,]+)(rb|k|jt|m)?/.exec(s); if (!m) return null;
    let n = m[1], kali = m[2] === 'rb' || m[2] === 'k' ? 1e3 : m[2] === 'jt' || m[2] === 'm' ? 1e6 : 1;
    if (kali > 1) n = n.replace(',', '.'); else if (/^\\d{1,3}([.,]\\d{3})+$/.test(n)) n = n.replace(/[.,]/g, ''); else n = n.replace(',', '.');
    const v = parseFloat(n) * kali; return isFinite(v) ? Math.round(v * 100) / 100 : null;
  };
  const meta = (p) => document.querySelector('meta[property="' + p + '"],meta[name="' + p + '"]')?.content || '';
  let ld = null;
  document.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    try { const j = JSON.parse(s.textContent); (Array.isArray(j) ? j : [j, ...(j['@graph'] || [])]).forEach((x) => { if (x && /product/i.test(x['@type'] || '')) ld = ld || x; }); } catch {}
  });
  const teks = (document.body?.innerText || '').slice(0, 60000);
  const baris = teks.split('\\n').map((x) => x.trim()).filter(Boolean);
  const off = ld ? (Array.isArray(ld.offers) ? ld.offers[0] : ld.offers) : null;
  let harga = angka(off?.lowPrice ?? off?.price), hargaMax = angka(off?.highPrice);
  if (!harga) {
    const m = /Rp\\s?([\\d.]+)(?:\\s?-\\s?Rp\\s?([\\d.]+))?/.exec(teks);
    if (m) { harga = angka(m[1]); hargaMax = angka(m[2]); }
  }
  let terjual = null; const mt = /([\\d.,]+\\s?(?:rb|RB|k|K|jt)?)\\+?\\s*(?:Terjual|terjual|sold)/.exec(teks) || /(?:Terjual|terjual)\\s*:?\\s*([\\d.,]+\\s?(?:rb|RB|k|K|jt)?)/.exec(teks);
  if (mt) terjual = angka(mt[1]);
  let rating = angka(ld?.aggregateRating?.ratingValue), ulasan = angka(ld?.aggregateRating?.ratingCount ?? ld?.aggregateRating?.reviewCount);
  if (!rating) { const m = /\\b([1-5][.,]\\d)\\s*(?:\\/\\s*5|dari 5)?\\s*(?:\\(|\\n|bintang|rating)/i.exec(teks); if (m) rating = angka(m[1]); }
  if (!ulasan) { const m = /([\\d.,]+\\s?(?:rb|RB|k|K)?)\\s*(?:Penilaian|penilaian|ulasan|Ulasan|reviews?|rating)/.exec(teks); if (m) ulasan = angka(m[1]); }
  let toko = off?.seller?.name || '';
  if (!toko) {
    const el = [...document.querySelectorAll('a,button,div,span')].find((e) => /^(Kunjungi Toko|Lihat Toko|Kunjungi toko|Visit shop|Visit Shop)$/.test((e.textContent || '').trim()));
    const judulH = (document.querySelector('h1')?.innerText || '').trim();
    let p = el; for (let i = 0; p && i < 4 && !toko; i++) { p = p.parentElement; if (!p) break;
      const l = [...p.querySelectorAll('*')].filter((e) => !e.children.length).map((e) => (e.textContent || '').trim())
        .filter((x) => x && x.length >= 3 && x.length < 40 && x !== judulH && !/^rp|toko|shop|chat|aktif|ikuti|follow|produk|penilaian|bergabung|pengikut|terjual|\\d+%|^\\d/i.test(x));
      if (l.length) toko = l[0]; }
  }
  const promo = [...new Set(baris.filter((x) => x.length >= 4 && x.length <= 60 && /(voucher|diskon|gratis ongkir|cashback|flash sale|potongan|promo|bonus|beli \\d+|xtra|garansi|\\d+% ?off|hemat)/i.test(x)))].slice(0, 6);
  // gambar utama: gambar terbesar yang terlihat
  let box = null, luas = 0;
  document.querySelectorAll('img').forEach((im) => { const r = im.getBoundingClientRect(); const a = r.width * r.height; if (r.width >= 160 && r.height >= 160 && r.top < innerHeight && r.bottom > 0 && a > luas) { luas = a; box = { x: Math.max(0, r.left), y: Math.max(0, r.top), width: Math.min(r.width, innerWidth), height: Math.min(r.height, innerHeight - Math.max(0, r.top)) }; } });
  const butuhMasuk = !harga && /(log ?in|masuk|daftar|verifikasi|captcha|slide|geser)/i.test(teks.slice(0, 3000));
  return { judul: (ld?.name || meta('og:title') || document.querySelector('h1')?.innerText || document.title || '').trim().slice(0, 120), harga, hargaMax, terjual, rating, ulasan, toko: String(toko).trim().slice(0, 40),
    promo, video: !!document.querySelector('video'), jumlahGambar: Array.isArray(ld?.image) ? ld.image.length : null, box, butuhMasuk, url: location.href };
})()`;

// halaman toko: kumpulkan kartu produk yang tampil (nama, harga, terjual, link)
const BACA_TOKO = `(() => {
  const angka = (t) => {
    if (t == null) return null;
    let s = String(t).toLowerCase().replace(/\\s/g, '');
    const m = /([\\d.,]+)(rb|k|jt|m)?/.exec(s); if (!m) return null;
    let n = m[1], kali = m[2] === 'rb' || m[2] === 'k' ? 1e3 : m[2] === 'jt' || m[2] === 'm' ? 1e6 : 1;
    if (kali > 1) n = n.replace(',', '.'); else if (/^\\d{1,3}([.,]\\d{3})+$/.test(n)) n = n.replace(/[.,]/g, ''); else n = n.replace(',', '.');
    const v = parseFloat(n) * kali; return isFinite(v) ? Math.round(v * 100) / 100 : null;
  };
  const isProduk = (h) => /-i\\.\\d+\\.\\d+|\\/product\\/\\d+\\/\\d+|\\/view\\/product\\/|\\/pdp\\/|\\/produk\\//.test(h) || /tokopedia\\.com\\/[^\\/]+\\/[^\\/?#]+$/.test(h);
  const seen = new Map();
  document.querySelectorAll('a[href]').forEach((a) => {
    const href = a.href.split('?')[0].split('#')[0];
    if (!isProduk(href) || seen.has(href)) return;
    const t = (a.innerText || '').split('\\n').map((x) => x.trim()).filter(Boolean);
    if (!t.length) return;
    const nama = t.filter((x) => x.length > 6 && !/^rp|terjual|sold|^\\d|%|ongkir|cod\\b|★|diskon|voucher|^ad$|^iklan$|star\\+/i.test(x)).sort((p, q) => q.length - p.length)[0] || '';
    const txt = t.join(' ');
    const mh = /Rp\\s?([\\d.]+)/.exec(txt);
    const mt = /([\\d.,]+\\s?(?:rb|RB|k|K|jt)?)\\+?\\s*(?:terjual|Terjual|sold)/.exec(txt);
    const mr = /(?:^|\\s|★)([1-5][.,]\\d)(?=\\s|$)/.exec(txt.replace(/Rp\\s?[\\d.]+/g, ''));
    seen.set(href, { nama: nama.slice(0, 120), harga: mh ? angka(mh[1]) : null, terjual: mt ? angka(mt[1]) : null, rating: mr ? angka(mr[1]) : null, url: href,
      promo: t.filter((x) => x.length <= 40 && /(diskon|cashback|gratis ongkir|voucher|\\d+% ?off|^-\\d+%)/i.test(x)).slice(0, 3) });
  });
  const judul = (document.querySelector('meta[property="og:title"]')?.content || document.querySelector('h1')?.innerText || document.title || '');
  const toko = judul.split(/[|\\-–]/)[0].replace(/^(toko online|toko)\\s+/i, '').replace(/\\s*(official shop|official store)$/i, '').trim().slice(0, 40);
  const teks = (document.body?.innerText || '').slice(0, 3000);
  return { toko, items: [...seen.values()].filter((x) => x.nama && x.harga), butuhMasuk: /(log ?in|masuk|daftar|verifikasi|captcha|geser)/i.test(teks), url: location.href };
})()`;

const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));

async function buka(url, jagaSesi) {
  if (!win || win.isDestroyed()) {
    const ses = session.fromPartition('persist:riset');
    if (jagaSesi) jagaSesi(ses);
    win = new BrowserWindow({ width: 1180, height: 860, title: 'Riset kompetitor', autoHideMenuBar: true, webPreferences: { session: ses, sandbox: true } });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e, u) => { if (!/^https?:/i.test(u)) e.preventDefault(); });
    win.on('page-title-updated', (e, t) => { e.preventDefault(); win.setTitle('Riset kompetitor · ' + t); });
  }
  const sekarang = win.webContents.getURL();
  if (sekarang !== url && !sekarang.startsWith(url.split('?')[0])) {
    try { await win.loadURL(url); } catch { /* halaman SPA kadang membatalkan muatan awal */ }
  }
}

async function ambil(url, jagaSesi) {
  if (!hostBoleh(url)) return { ok: false, pesan: 'Link harus dari Shopee, TikTok Shop, atau Tokopedia.' };
  await buka(url, jagaSesi);
  const wc = win.webContents;
  win.showInactive();
  let d = null;
  for (let i = 0; i < 8; i++) {
    await tunggu(i === 0 ? 2500 : 1500);
    if (win.isDestroyed()) return { ok: false, pesan: 'Jendela riset ditutup.' };
    try { d = await wc.executeJavaScript(BACA, true); } catch { d = null; }
    if (d?.harga) break;
    if (i === 2) { try { await wc.executeJavaScript('window.scrollTo(0, 400); setTimeout(() => window.scrollTo(0, 0), 600); true'); } catch {} }
  }
  if (!d || !d.harga) {
    win.show(); win.focus();
    return { ok: false, perluBantuan: true, pesan: d?.butuhMasuk
      ? 'Marketplace minta login atau verifikasi. Selesaikan di jendela "Riset kompetitor", lalu klik Ambil data lagi.'
      : 'Harga belum terbaca. Pastikan halaman produk sudah tampil penuh di jendela "Riset kompetitor", lalu klik Ambil data lagi.' };
  }
  let gambar = null;
  if (d.box && d.box.width > 0 && d.box.height > 0) {
    try {
      const img = await wc.capturePage({ x: Math.round(d.box.x), y: Math.round(d.box.y), width: Math.round(d.box.width), height: Math.round(d.box.height) });
      if (!img.isEmpty()) gambar = 'data:image/jpeg;base64,' + img.resize({ width: 220 }).toJPEG(72).toString('base64');
    } catch {}
  }
  const host = new URL(d.url || url).hostname;
  const platform = /shopee|shp\.ee/.test(host) ? 'Shopee' : /tokopedia/.test(host) ? 'Tokopedia' : 'TikTok Shop';
  delete d.box;
  return { ok: true, data: { ...d, gambar, platform, url: (d.url || url).split('?')[0].slice(0, 300) } };
}

async function ambilToko(url, jagaSesi) {
  if (!hostBoleh(url)) return { ok: false, pesan: 'Link harus dari Shopee, TikTok Shop, atau Tokopedia.' };
  await buka(url, jagaSesi);
  const wc = win.webContents;
  win.showInactive();
  const semua = new Map(); let d = null;
  await tunggu(3000);
  for (let i = 0; i < 7 && semua.size < 80; i++) {
    if (win.isDestroyed()) return { ok: false, pesan: 'Jendela riset ditutup.' };
    try { d = await wc.executeJavaScript(BACA_TOKO, true); } catch { d = null; }
    (d?.items || []).forEach((x) => { if (!semua.has(x.url)) semua.set(x.url, x); });
    if (i >= 1 && !semua.size && i >= 3) break;
    // gulir pelan supaya produk berikutnya dimuat (seperti orang menggulir)
    try { await wc.executeJavaScript('window.scrollBy(0, Math.round(innerHeight * 1.6)); true'); } catch {}
    await tunggu(1600);
  }
  if (!semua.size) {
    win.show(); win.focus();
    return { ok: false, pesan: d?.butuhMasuk
      ? 'Marketplace minta login atau verifikasi. Selesaikan di jendela "Riset kompetitor", lalu klik Lihat produk toko lagi.'
      : 'Daftar produk belum terbaca. Pastikan halaman toko sudah tampil (bagian Semua Produk) di jendela "Riset kompetitor", lalu coba lagi.' };
  }
  const host = new URL(d?.url || url).hostname;
  const platform = /shopee|shp\.ee/.test(host) ? 'Shopee' : /tokopedia/.test(host) ? 'Tokopedia' : 'TikTok Shop';
  return { ok: true, data: { toko: d?.toko || '', platform, items: [...semua.values()].slice(0, 80) } };
}

/* ---------- Pencarian otomatis (tab Kompetitor > Otomatis) ----------
  Memakai sesi "riset" yang sama: pengguna login SENDIRI sekali di jendela "Riset kompetitor" (akun riset Shopee & TikTok).
  Program membuka halaman pencarian satu per satu dengan jeda, membaca data yang dikirim halaman ke browser
  (respons JSON hasil pencarian), dan berhenti kalau diminta login / verifikasi / captcha. Tidak mengakali verifikasi. */
const POLA = { shopee: /\/api\/v4\/search\/search_items|\/api\/v4\/search\/search_user|\/api\/v4\/recommend/, tiktok: /creative_radar_api\/v1\/top_ads\/v2\/list/ };
const tangkap = { aktif: null, hasil: [] };
function pasangPenyadap(wc) {
  if (wc.__kpSadap) return;
  wc.__kpSadap = true;
  const minta = new Map();
  try { wc.debugger.attach('1.3'); } catch { return; }
  wc.debugger.sendCommand('Network.enable').catch(() => {});
  wc.debugger.on('message', async (e, method, p) => {
    if (!tangkap.aktif) return;
    if (method === 'Network.responseReceived' && tangkap.aktif.test(p.response?.url || '')) minta.set(p.requestId, p.response.url);
    if (method === 'Network.loadingFinished' && minta.has(p.requestId)) {
      const url = minta.get(p.requestId); minta.delete(p.requestId);
      try {
        const r = await wc.debugger.sendCommand('Network.getResponseBody', { requestId: p.requestId });
        const teks = r.base64Encoded ? Buffer.from(r.body, 'base64').toString('utf8') : r.body;
        tangkap.hasil.push({ url, data: JSON.parse(teks) });
      } catch { /* respons bukan JSON / sudah dibuang */ }
    }
  });
}
const CEK_BLOKIR = `(() => { const u = location.href, t = (document.body?.innerText || '').slice(0, 4000).toLowerCase();
  if (/\\/verify\\/|captcha|\\/buyer\\/login|\\/login\\b|passport/.test(u)) return 'blokir';
  if (/(verifikasi|geser untuk|slide to|captcha|masuk sekarang untuk|log in to|login untuk mengakses)/.test(t)) return 'blokir';
  return ''; })()`;

function cariItem(x, cocok, out = []) {
  if (Array.isArray(x)) x.forEach((y) => cariItem(y, cocok, out));
  else if (x && typeof x === 'object') { if (cocok(x)) out.push(x); else Object.values(x).forEach((y) => cariItem(y, cocok, out)); }
  return out;
}
const hargaShopee = (v) => { const n = Number(v); if (!isFinite(n) || n <= 0) return null; return n >= 1e7 ? Math.round(n / 1e5) : n; };
function itemShopee(it) {
  const b = it.item_basic || it.item || it;
  const id = b.itemid ?? b.item_id, shop = b.shopid ?? b.shop_id, nama = b.name || b.title;
  if (!id || !nama) return null;
  const harga = hargaShopee(b.price ?? b.price_min ?? b.item_card_display_price?.price);
  let normal = hargaShopee(b.price_before_discount ?? b.price_min_before_discount ?? b.item_card_display_price?.strikethrough_price);
  if (!normal || (harga && normal < harga)) normal = null;
  const rc = b.item_rating?.rating_count ?? b.rating_count ?? b.cmt_count;
  const ulasan = Array.isArray(rc) ? rc[0] : rc;
  // tanda iklan di data JSON Shopee: adsid/campaignid (lama), ads_keyword, ad_tags/is_ad/ad_info (versi baru)
  const iklan = !!(it.adsid || b.adsid || it.campaignid || b.campaignid || it.ads_keyword || b.ads_keyword || it.is_ad || b.is_ad
    || it.ad_info || (Array.isArray(it.ad_tags) && it.ad_tags.length) || (Array.isArray(b.ad_tags) && b.ad_tags.length));
  const flash = !!(b.flash_sale || b.is_on_flash_sale || b.flash_sale_stock || b.upcoming_flash_sale);
  return { nama: String(nama).trim().slice(0, 200), toko: String(b.shop_name || b.shop_info?.shop_name || '').trim().slice(0, 80) || null,
    harga, harga_normal: normal, rating: Number(b.item_rating?.rating_star ?? b.rating_star) || null, ulasan: Number(ulasan) || null,
    terjual: Number(b.historical_sold ?? b.sold ?? b.global_sold_count) || null, lokasi: b.shop_location || null,
    tipe: iklan ? 'iklan' : flash ? 'flash_sale' : 'organik', shopid: shop,
    url: shop ? `https://shopee.co.id/product/${shop}/${id}` : null };
}
function iklanTiktok(m) {
  const id = m.id || m.material_id; if (!id) return null;
  return { id: String(id), brand: String(m.brand_name || '').slice(0, 300) || null, teks: String(m.ad_title || '').slice(0, 300) || null,
    like: Number(m.like) || null, ctr: Number(m.ctr) || null, durasi: Number(m.video_info?.duration) || null,
    tujuan: m.objective_key || null, url: `https://ads.tiktok.com/business/creativecenter/topads/${id}/` };
}

async function siapkanJendela(jagaSesi) {
  if (!win || win.isDestroyed()) await buka('about:blank', jagaSesi);
  pasangPenyadap(win.webContents);
  return win.webContents;
}

// kartu produk di halaman hasil pencarian Shopee (cadangan kalau data JSON tidak terbaca)
const BACA_CARI = `(() => {
  const angka = (t) => {
    if (t == null) return null;
    let s = String(t).toLowerCase().replace(/\\s/g, '');
    const m = /([\\d.,]+)(rb|k|jt|m)?/.exec(s); if (!m) return null;
    let n = m[1], kali = m[2] === 'rb' || m[2] === 'k' ? 1e3 : m[2] === 'jt' || m[2] === 'm' ? 1e6 : 1;
    if (kali > 1) n = n.replace(',', '.'); else if (/^\\d{1,3}([.,]\\d{3})+$/.test(n)) n = n.replace(/[.,]/g, ''); else n = n.replace(',', '.');
    const v = parseFloat(n) * kali; return isFinite(v) ? Math.round(v * 100) / 100 : null;
  };
  const out = new Map();
  document.querySelectorAll('a[href]').forEach((a) => {
    const m = /-i\\.(\\d+)\\.(\\d+)/.exec(a.href) || /\\/product\\/(\\d+)\\/(\\d+)/.exec(a.href);
    if (!m) return;
    const key = m[1] + '.' + m[2]; if (out.has(key)) return;
    const t = (a.innerText || '').split('\\n').map((x) => x.trim()).filter(Boolean);
    if (!t.length) return;
    const nama = t.filter((x) => x.length > 6 && !/^rp|terjual|sold|^\\d|%|ongkir|cod\\b|★|diskon|voucher|^ad$|^iklan$|star\\+|^mall$|^ori$/i.test(x)).sort((p, q) => q.length - p.length)[0] || '';
    const txt = t.join(' ');
    const hs = [...txt.matchAll(/Rp\\s?([\\d.]+)/g)].map((x) => angka(x[1])).filter(Boolean);
    const mt = /([\\d.,]+\\s?(?:rb|RB|k|K|jt)?)\\+?\\s*(?:terjual|Terjual|sold)/.exec(txt);
    const mr = /(?:^|\\s|★)([1-5][.,]\\d)(?=\\s|$)/.exec(txt.replace(/Rp\\s?[\\d.]+/g, ''));
    const md = /-\\s?(\\d{1,2})%/.exec(txt);
    // label "Ad" bisa berupa teks, gambar, atribut, atau teks CSS ::before/::after di elemen kecil
    const kataIklan = /^(ad|ads|iklan|bersponsor|sponsored)$/i;
    const iklan = t.some((x) => kataIklan.test(x))
      || !!a.querySelector('[aria-label="Ad" i],[aria-label*="sponsor" i],[aria-label="Iklan" i],[data-sqe="ad"],[data-testid*="ad-label" i],[class*="ad-label" i],[class*="adLabel"]')
      || [...a.querySelectorAll('img')].some((im) => kataIklan.test((im.alt || '').trim()))
      || [...a.querySelectorAll('div,span')].filter((e) => !e.children.length && e.getBoundingClientRect().width < 60).some((e) => {
        const c = (getComputedStyle(e, '::before').content + getComputedStyle(e, '::after').content).replace(/["']|none|normal/g, '').trim();
        return kataIklan.test(c);
      });
    const flash = /flash sale/i.test(txt);
    const harga = hs.length ? Math.min(...hs) : null;
    const diskon = md ? +md[1] : null;
    const kota = t.length > 2 && /^(kota|kab\\.?|jakarta|surabaya|bandung|tangerang|bekasi|bogor|depok|semarang|medan|malang|sidoarjo|yogyakarta|bali|denpasar|makassar|jawa|banten|luar negeri)/i.test(t[t.length - 1]) ? t[t.length - 1] : null;
    out.set(key, { shopid: m[1], itemid: m[2], nama: nama.slice(0, 200), harga, harga_normal: diskon && harga ? Math.round(harga / (1 - diskon / 100)) : (hs.length > 1 ? Math.max(...hs) : null),
      terjual: mt ? angka(mt[1]) : null, rating: mr ? angka(mr[1]) : null, tipe: iklan ? 'iklan' : flash ? 'flash_sale' : 'organik', lokasi: kota,
      url: 'https://shopee.co.id/product/' + m[1] + '/' + m[2] });
  });
  return [...out.values()].filter((x) => x.nama && x.harga);
})()`;

// satu halaman pencarian Shopee: baca data JSON yang dikirim ke halaman + kartu produk yang tampil (digulir pelan)
async function cariShopee(keyword, halaman, jagaSesi) {
  const wc = await siapkanJendela(jagaSesi);
  win.showInactive();
  tangkap.aktif = /shopee\.co\.id\/api\/v[0-9]\//; tangkap.hasil = [];
  try { await win.loadURL(`https://shopee.co.id/search?keyword=${encodeURIComponent(keyword)}&page=${halaman}`); } catch {}
  let blokir = '';
  await tunggu(3000);
  const dom = new Map();
  for (let i = 0; i < 9; i++) {
    if (win.isDestroyed()) return { ok: false, pesan: 'Jendela riset ditutup.' };
    try { blokir = await wc.executeJavaScript(CEK_BLOKIR, true); } catch {}
    if (blokir) break;
    try { (await wc.executeJavaScript(BACA_CARI, true) || []).forEach((x) => { if (!dom.has(x.url)) dom.set(x.url, x); }); } catch {}
    // gulir pelan seperti orang membaca, supaya semua kartu dimuat
    try { await wc.executeJavaScript('window.scrollBy(0, Math.round(innerHeight * 0.9)); true'); } catch {}
    await tunggu(1300 + Math.random() * 700);
  }
  tangkap.aktif = null;
  const api = new Map();
  tangkap.hasil.filter((h) => /\/search\/|recommend/.test(h.url)).forEach((h) => cariItem(h.data, (o) => (o.item_basic || o.itemid) && (o.item_basic?.name || o.name))
    .forEach((o) => { const x = itemShopee(o); if (x && x.url && !api.has(x.url)) api.set(x.url, x); }));
  // gabung: urutan & data dari JSON kalau ada, kartu halaman sebagai pelengkap
  const items = new Map(api);
  dom.forEach((x, u) => {
    const a = items.get(u);
    if (!a) items.set(u, { ...x, toko: null, ulasan: null });
    else { if (!a.tipe || a.tipe === 'organik') a.tipe = x.tipe === 'organik' ? a.tipe : x.tipe; if (!a.terjual) a.terjual = x.terjual; }
  });
  const kunciIklan = new Set();
  tangkap.hasil.forEach((h) => cariItem(h.data, (o) => !!(o.item_basic || o.itemid)).slice(0, 60)
    .forEach((o) => Object.keys(o).concat(Object.keys(o.item_basic || {})).filter((k) => /(^|_)ads?(_|id|$)|campaign/i.test(k)).forEach((k) => kunciIklan.add(k))));
  const diag = { api: api.size, kartu: dom.size, iklanApi: [...api.values()].filter((x) => x.tipe === 'iklan').length,
    iklanKartu: [...dom.values()].filter((x) => x.tipe === 'iklan').length, kunciIklan: [...kunciIklan].slice(0, 10), jalur: [...new Set(tangkap.hasil.map((h) => { try { return new URL(h.url).pathname; } catch { return ''; } }))].slice(0, 12) };
  if (!items.size && blokir) { win.show(); win.focus(); return { ok: false, blokir: true, pesan: 'Shopee minta login atau verifikasi. Selesaikan sendiri di jendela "Riset kompetitor", lalu jalankan lagi.', diag }; }
  return { ok: true, items: [...items.values()], diag };
}

// nama toko dari shopid (dibaca dari halaman toko hanya kalau belum ada); dibatasi supaya tidak membuka banyak halaman
async function namaTokoShopee(shopid, jagaSesi) {
  const wc = await siapkanJendela(jagaSesi);
  tangkap.aktif = /\/api\/v4\/shop\/get_shop_base|\/api\/v4\/shop\/get_shop_detail/; tangkap.hasil = [];
  try { await win.loadURL(`https://shopee.co.id/shop/${shopid}`); } catch {}
  let nama = null;
  for (let i = 0; i < 6 && !nama; i++) {
    await tunggu(1500);
    const h = tangkap.hasil.map((x) => x.data?.data).find((d) => d && (d.name || d.account?.username));
    if (h) nama = h.name || h.account?.username;
    if (!nama) { try { if (await wc.executeJavaScript(CEK_BLOKIR, true)) break; } catch {} }
  }
  if (!nama) { try { nama = (await wc.executeJavaScript(`(document.querySelector('meta[property="og:title"]')?.content || '').split('|')[0].trim()`, true)) || null; } catch {} }
  tangkap.aktif = null;
  return nama ? String(nama).slice(0, 80) : null;
}

// Top Ads TikTok Creative Center: ketik keyword di kotak cari seperti pengguna biasa, baca daftar iklan hasil pencarian
async function cariTiktok(keyword, negara, jagaSesi) {
  const wc = await siapkanJendela(jagaSesi);
  win.showInactive();
  tangkap.aktif = POLA.tiktok; tangkap.hasil = [];
  try { await win.loadURL(`https://ads.tiktok.com/business/creativecenter/inspiration/topads/pc/id?period=30&region=${negara || 'ID'}`); } catch {}
  await tunggu(5000);
  if (win.isDestroyed()) return { ok: false, pesan: 'Jendela riset ditutup.' };
  const ketik = `(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const cari = () => [...document.querySelectorAll('input')].find((i) => /kata kunci|keyword|search/i.test(i.placeholder || ''));
    let k = cari();
    if (!k || !k.offsetParent) { const ikon = [...document.querySelectorAll('[class*="search" i]')].find((e) => e.querySelector('svg') && e.offsetParent); ikon?.click(); await new Promise((r) => setTimeout(r, 800)); k = cari(); }
    if (!k) return 'tanpa-kotak';
    k.focus();
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(k, ${JSON.stringify(String(keyword))});
    k.dispatchEvent(new Event('input', { bubbles: true }));
    k.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    k.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    return 'ok';
  })()`;
  let st = 'gagal'; try { st = await wc.executeJavaScript(ketik, true); } catch {}
  const adaHasil = () => tangkap.hasil.some((h) => /keyword=/.test(h.url));
  for (let i = 0; i < 8 && !adaHasil(); i++) await tunggu(1200);
  let teksHalaman = '';
  try { teksHalaman = await wc.executeJavaScript(`(document.body?.innerText || '').slice(0, 6000)`, true); } catch {}
  tangkap.aktif = null;
  const hasil = tangkap.hasil.filter((h) => /keyword=/.test(h.url));
  const ads = new Map();
  hasil.forEach((h) => (h.data?.data?.materials || []).forEach((m) => { const x = iklanTiktok(m); if (x && !ads.has(x.id)) ads.set(x.id, x); }));
  const terbatas = /login untuk mengakses|log in to (view|access)/i.test(teksHalaman);
  if (st !== 'ok' && !ads.size) return { ok: false, pesan: 'Kotak pencarian TikTok Creative Center tidak ditemukan (tampilannya mungkin berubah).' };
  return { ok: true, items: [...ads.values()], terbatas, nol: /0 hasil|no results|tidak ditemukan/i.test(teksHalaman) };
}

// Top Ads per industri (mis. Home Improvement): lebih berisi daripada cari keyword untuk kategori wallpaper
async function cariTiktokIndustri(industri, periode, jagaSesi) {
  const wc = await siapkanJendela(jagaSesi);
  win.showInactive();
  tangkap.aktif = POLA.tiktok; tangkap.hasil = [];
  const id = String(industri).replace(/\D/g, '');
  try { await win.loadURL(`https://ads.tiktok.com/business/creativecenter/inspiration/topads/pc/id?period=${periode}&region=ID&industry=${id}`); } catch {}
  const cocok = () => tangkap.hasil.filter((h) => new RegExp('industry=' + id + '(&|$)').test(h.url));
  for (let i = 0; i < 12 && !cocok().length; i++) await tunggu(1000);
  await tunggu(1500);
  // gulir supaya halaman berikutnya ikut dimuat (kalau akun sudah login, satu halaman berisi 20 iklan)
  for (let i = 0; i < 3; i++) { try { await wc.executeJavaScript('window.scrollBy(0, innerHeight * 1.5); true'); } catch {} await tunggu(1500); }
  let teks = ''; try { teks = await wc.executeJavaScript(`(document.body?.innerText || '').slice(0, 6000)`, true); } catch {}
  tangkap.aktif = null;
  const ads = new Map();
  cocok().forEach((h) => (h.data?.data?.materials || []).forEach((m) => { const x = iklanTiktok(m); if (x && !ads.has(x.id)) ads.set(x.id, x); }));
  return { ok: true, items: [...ads.values()], terbatas: /login untuk mengakses|log in to (view|access)/i.test(teks) };
}

// tombol "Login akun riset": membuka halaman login di jendela riset; pengguna mengetik sendiri
async function bukaLogin(platform, jagaSesi) {
  await siapkanJendela(jagaSesi);
  const url = platform === 'tiktok' ? 'https://ads.tiktok.com/business/creativecenter/inspiration/topads/pc/id' : 'https://shopee.co.id/buyer/login';
  try { await win.loadURL(url); } catch {}
  win.show(); win.focus();
  return { ok: true };
}

module.exports = { ambil, ambilToko, cariShopee, cariTiktok, cariTiktokIndustri, namaTokoShopee, bukaLogin };
