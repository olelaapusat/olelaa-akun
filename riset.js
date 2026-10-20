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

module.exports = { ambil, ambilToko };
