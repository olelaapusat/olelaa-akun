/*
  Tabel nilai (tabel pintar) untuk tugas harian yang butuh angka penilaian.
  - Tugas yang judulnya cocok (mis. "Cek iklan dan ROAS") dapat tombol "Isi tabel": isi angka mentah per baris
    (platform / toko / pelanggan), kolom hitungan & status Bagus / Cukup / Perlu perhatian terisi otomatis.
  - Simpan = data tersimpan di oa_nilai (satu lembar per jenis, per orang, per hari) + tugas otomatis dicentang
    dengan ringkasan singkat di catatan.
  - Tab "Tabel nilai": riwayat per jenis, bisa diurutkan, disaring, total otomatis, dibanding periode sebelumnya,
    dan ekspor CSV. Owner bisa mengubah batas Bagus/Cukup tiap ukuran.
*/
const NL_TOKO = ['TikTok Shop', 'Shopee', 'Instagram', 'Facebook', 'WhatsApp', 'Offline / reseller'];
const NL_KONTEN = ['TikTok', 'Instagram Reels', 'Facebook', 'Shopee Video', 'YouTube Shorts'];
const NL_PRODUK = ['Wallpaper', 'Wallfoam', 'Wallpanel', 'Linen rol', 'List & moulding', 'Lainnya'];
const nlBagi = (a, b) => (b ? a / b : null);

// t: rp | n (angka) | x (kali) | % ; nilai: b = batas Bagus, c = batas Cukup, naik = makin besar makin baik
// agg kolom input: 'jumlah' (default) | 'rata' | 'maks' — dipakai di baris total
const NL_JENIS = [
  { id: 'iklan', judul: 'Iklan & ROAS', cocok: /iklan|roas/i, akun: ['tiktokshop', 'shopee', 'tiktok', 'instagram', 'facebook'], ekstra: ['Google Ads'], baris: NL_TOKO, labelBaris: 'Platform',
    kolom: [{ k: 'biaya', l: 'Biaya iklan', t: 'rp', alias: 'biaya' }, { k: 'pesanan', l: 'Pesanan', t: 'n', alias: 'pesanan' }, { k: 'pendapatan', l: 'Pendapatan', t: 'rp', alias: 'pendapatan|omzet|gmv' }],
    hitung: [
      { k: 'bpp', l: 'Biaya per pesanan', t: 'rp', f: (r) => nlBagi(r.biaya, r.pesanan) },
      { k: 'roas', l: 'ROAS', t: 'x', f: (r) => nlBagi(r.pendapatan, r.biaya), nilai: { b: 8, c: 4, naik: true } },
      { k: 'acos', l: 'Biaya iklan / pendapatan', t: '%', f: (r) => nlBagi(r.biaya * 100, r.pendapatan), nilai: { b: 12.5, c: 25, naik: false } }],
    utama: 'roas', info: 'ROAS = pendapatan dibagi biaya iklan. Batas aman tergantung margin: kalau untung kotor 25% dari harga jual, ROAS minimal 4x supaya iklan tidak rugi.' },
  { id: 'chat', judul: 'Balas chat', cocok: /balas chat|skor chat/i, akun: ['tiktokshop', 'shopee', 'whatsapp', 'instagram', 'facebook', 'tiktok'], baris: NL_TOKO, labelBaris: 'Toko',
    kolom: [{ k: 'masuk', l: 'Chat masuk', t: 'n', alias: 'masuk' }, { k: 'dibalas', l: 'Dibalas', t: 'n', alias: 'dibalas|balas' },
      { k: 'menit', l: 'Rata-rata waktu balas (menit)', t: 'n', agg: 'rata', alias: 'menit|waktu', nilai: { b: 5, c: 15, naik: false } }],
    hitung: [{ k: 'persen', l: 'Chat dibalas', t: '%', f: (r) => nlBagi(r.dibalas * 100, r.masuk), nilai: { b: 95, c: 85, naik: true } }],
    utama: 'persen' },
  { id: 'pesanan', judul: 'Proses pesanan', cocok: /proses pesanan|cek pesanan/i, akun: ['tiktokshop', 'shopee'], ekstra: ['WhatsApp', 'Offline / reseller'], baris: NL_TOKO, labelBaris: 'Toko',
    kolom: [{ k: 'masuk', l: 'Pesanan masuk', t: 'n', alias: 'masuk|pesanan' }, { k: 'diproses', l: 'Sudah diproses', t: 'n', alias: 'proses' }, { k: 'batal', l: 'Batal / gagal', t: 'n', alias: 'batal' }],
    hitung: [{ k: 'proses', l: 'Terproses', t: '%', f: (r) => nlBagi(r.diproses * 100, r.masuk), nilai: { b: 98, c: 90, naik: true } },
      { k: 'batalp', l: 'Batal', t: '%', f: (r) => nlBagi(r.batal * 100, r.masuk), nilai: { b: 2, c: 5, naik: false } }],
    utama: 'proses' },
  { id: 'kirim', judul: 'Packing & kirim', cocok: /packing|serahkan paket|kurir/i, akun: ['tiktokshop', 'shopee'], ekstra: ['WhatsApp', 'Offline / reseller'], baris: NL_TOKO, labelBaris: 'Toko',
    kolom: [{ k: 'harus', l: 'Harus dikirim hari ini', t: 'n', alias: 'harus' }, { k: 'terkirim', l: 'Sudah ke kurir', t: 'n', alias: 'terkirim|kirim' }, { k: 'salah', l: 'Salah kirim / rusak', t: 'n', alias: 'salah|rusak' }],
    hitung: [{ k: 'tepat', l: 'Terkirim tepat hari', t: '%', f: (r) => nlBagi(r.terkirim * 100, r.harus), nilai: { b: 98, c: 90, naik: true } },
      { k: 'salahp', l: 'Salah / rusak', t: '%', f: (r) => nlBagi(r.salah * 100, r.terkirim), nilai: { b: 0.5, c: 2, naik: false } }],
    utama: 'tepat' },
  { id: 'opname', judul: 'Stock opname', cocok: /stock opname|stok opname/i, baris: NL_PRODUK, labelBaris: 'Kategori',
    kolom: [{ k: 'dicek', l: 'Item dicek', t: 'n', alias: 'dicek|cek' }, { k: 'selisih', l: 'Item selisih', t: 'n', alias: 'selisih' }, { k: 'rugi', l: 'Nilai selisih', t: 'rp', alias: 'nilai' }],
    hitung: [{ k: 'akurasi', l: 'Akurasi stok', t: '%', f: (r) => nlBagi((r.dicek - r.selisih) * 100, r.dicek), nilai: { b: 98, c: 95, naik: true } }],
    utama: 'akurasi' },
  { id: 'ulasan', judul: 'Retur, komplain & ulasan', cocok: /retur|komplain|ulasan/i, akun: ['tiktokshop', 'shopee'], baris: NL_TOKO, labelBaris: 'Toko',
    kolom: [{ k: 'pesanan', l: 'Pesanan selesai', t: 'n', alias: 'pesanan|selesai' }, { k: 'retur', l: 'Retur', t: 'n', alias: 'retur' }, { k: 'komplain', l: 'Komplain', t: 'n', alias: 'komplain' },
      { k: 'bintang', l: 'Rata-rata bintang', t: 'n', agg: 'rata', alias: 'bintang|rating', nilai: { b: 4.8, c: 4.5, naik: true } }],
    hitung: [{ k: 'returp', l: 'Retur', t: '%', f: (r) => nlBagi(r.retur * 100, r.pesanan), nilai: { b: 1, c: 3, naik: false } }],
    utama: 'bintang' },
  { id: 'konten', judul: 'Performa konten', cocok: /performa video|angka konten/i, akun: ['tiktok', 'instagram', 'facebook', 'tiktokshop', 'shopee'], ekstra: ['YouTube Shorts'], baris: NL_KONTEN, labelBaris: 'Platform',
    kolom: [{ k: 'video', l: 'Jumlah video', t: 'n', alias: 'video' }, { k: 'tayang', l: 'Penayangan', t: 'n', alias: 'tayang|views?' }, { k: 'suka', l: 'Suka', t: 'n', alias: 'suka|like' },
      { k: 'komentar', l: 'Komentar', t: 'n', alias: 'komen' }, { k: 'bagikan', l: 'Dibagikan', t: 'n', alias: 'bagi|share' }, { k: 'pesanan', l: 'Pesanan dari konten', t: 'n', alias: 'pesanan|order' }],
    hitung: [{ k: 'ratatayang', l: 'Tayang per video', t: 'n', f: (r) => nlBagi(r.tayang, r.video), nilai: { b: 1000, c: 300, naik: true } },
      { k: 'er', l: 'Interaksi', t: '%', f: (r) => nlBagi((r.suka + r.komentar + r.bagikan) * 100, r.tayang), nilai: { b: 5, c: 3, naik: true } },
      { k: 'konv', l: 'Pesanan per 1.000 tayang', t: 'n', f: (r) => nlBagi(r.pesanan * 1000, r.tayang) }],
    utama: 'er' },
  { id: 'broadcast', judul: 'Broadcast reseller', cocok: /broadcast/i, baris: ['Grup reseller 1', 'Grup reseller 2', 'Grup affiliate', 'Lainnya'], labelBaris: 'Grup',
    kolom: [{ k: 'penerima', l: 'Anggota grup', t: 'n', alias: 'anggota|penerima' }, { k: 'balas', l: 'Yang merespons', t: 'n', alias: 'respon|balas' }, { k: 'pesanan', l: 'Pesanan / PO', t: 'n', alias: 'pesanan|po' }],
    hitung: [{ k: 'respon', l: 'Respons', t: '%', f: (r) => nlBagi(r.balas * 100, r.penerima), nilai: { b: 10, c: 5, naik: true } },
      { k: 'konv', l: 'Jadi pesanan', t: '%', f: (r) => nlBagi(r.pesanan * 100, r.penerima), nilai: { b: 3, c: 1, naik: true } }],
    utama: 'respon' },
  { id: 'checkout', judul: 'Follow up belum checkout', cocok: /belum checkout/i, akun: ['tiktokshop', 'shopee'], baris: NL_TOKO, labelBaris: 'Toko',
    kolom: [{ k: 'difollow', l: 'Difollow up (chat toko)', t: 'n', alias: 'follow' }, { k: 'beli', l: 'Jadi beli', t: 'n', alias: 'beli' }],
    hitung: [{ k: 'konv', l: 'Konversi', t: '%', f: (r) => nlBagi(r.beli * 100, r.difollow), nilai: { b: 15, c: 5, naik: true } }],
    utama: 'konv' },
  { id: 'b2b', judul: 'Penawaran B2B', cocok: /penawaran b2b/i, baris: null, labelBaris: 'Hari ini',
    kolom: [{ k: 'kirim', l: 'Penawaran dikirim', t: 'n', alias: 'kirim|penawaran' }, { k: 'deal', l: 'Deal', t: 'n', alias: 'deal' }, { k: 'nilaideal', l: 'Nilai deal', t: 'rp', alias: 'nilai' }],
    hitung: [{ k: 'closing', l: 'Closing', t: '%', f: (r) => nlBagi(r.deal * 100, r.kirim), nilai: { b: 30, c: 15, naik: true } },
      { k: 'ratadeal', l: 'Rata-rata per deal', t: 'rp', f: (r) => nlBagi(r.nilaideal, r.deal) }],
    utama: 'closing' },
  { id: 'piutang', judul: 'Piutang B2B', cocok: /piutang/i, baris: [], labelBaris: 'Pelanggan',
    kolom: [{ k: 'tagihan', l: 'Tagihan', t: 'rp', alias: 'tagihan' }, { k: 'bayar', l: 'Sudah dibayar', t: 'rp', alias: 'bayar' },
      { k: 'telat', l: 'Hari lewat jatuh tempo', t: 'n', agg: 'maks', alias: 'telat|lewat', nilai: { b: 0, c: 14, naik: false } }],
    hitung: [{ k: 'sisa', l: 'Sisa piutang', t: 'rp', f: (r) => r.tagihan - r.bayar },
      { k: 'lunas', l: 'Terbayar', t: '%', f: (r) => nlBagi(r.bayar * 100, r.tagihan), nilai: { b: 100, c: 50, naik: true } }],
    utama: 'lunas' },
  { id: 'kas', judul: 'Kas harian', cocok: /rekap kas|kas harian/i, baris: null, labelBaris: 'Kas',
    kolom: [{ k: 'awal', l: 'Saldo awal', t: 'rp', alias: 'awal' }, { k: 'masuk', l: 'Uang masuk', t: 'rp', alias: 'masuk' }, { k: 'keluar', l: 'Uang keluar', t: 'rp', alias: 'keluar' },
      { k: 'nyata', l: 'Saldo nyata (hitung / cek bank)', t: 'rp', alias: 'nyata|akhir|fisik' }],
    hitung: [{ k: 'harus', l: 'Saldo seharusnya', t: 'rp', f: (r) => r.awal + r.masuk - r.keluar },
      { k: 'selisih', l: 'Selisih', t: 'rp', f: (r) => r.nyata - (r.awal + r.masuk - r.keluar), nilai: { b: 0, c: 50000, naik: false, abs: true } }],
    utama: 'selisih' },
  { id: 'laba', judul: 'Omzet & laba', cocok: /omzet & laba|omzet dan laba|keuangan mingguan/i, akun: ['tiktokshop', 'shopee'], ekstra: ['WhatsApp', 'Offline / reseller'], baris: NL_TOKO, labelBaris: 'Toko',
    kolom: [{ k: 'omzet', l: 'Omzet', t: 'rp', alias: 'omzet' }, { k: 'hpp', l: 'Modal barang (HPP)', t: 'rp', alias: 'hpp|modal' }, { k: 'iklan', l: 'Biaya iklan', t: 'rp', alias: 'iklan' },
      { k: 'ops', l: 'Biaya operasional', t: 'rp', alias: 'operasional|ops' }],
    hitung: [{ k: 'kotor', l: 'Laba kotor', t: 'rp', f: (r) => r.omzet - r.hpp },
      { k: 'bersih', l: 'Laba bersih', t: 'rp', f: (r) => r.omzet - r.hpp - r.iklan - r.ops },
      { k: 'margin', l: 'Margin bersih', t: '%', f: (r) => nlBagi((r.omzet - r.hpp - r.iklan - r.ops) * 100, r.omzet), nilai: { b: 15, c: 8, naik: true } }],
    utama: 'margin' }
];

// Analisa kompetitor: isi manual sambil melihat toko kompetitor (data publik). Tidak ada pengambilan data otomatis.
NL_JENIS.push({ id: 'kompetitor', judul: 'Analisa kompetitor', cocok: /kompetitor|pesaing/i, selalu: true, pesaing: true,
  akun: ['tiktokshop', 'shopee', 'tiktok', 'instagram', 'facebook'], ekstra: ['Tokopedia', 'Lazada', 'Facebook Marketplace', 'Toko offline'], labelBaris: 'Toko kompetitor',
  kolom: [
    { k: 'produk', l: 'Produk / motif', t: 'teks' },
    { k: 'harga', l: 'Harga mereka', t: 'rp', agg: 'rata', alias: 'harga' },
    { k: 'hargakita', l: 'Harga kita (produk setara)', t: 'rp', agg: 'rata', alias: 'kita' },
    { k: 'terjual', l: 'Terjual', t: 'n', agg: 'maks', alias: 'terjual|sold' },
    { k: 'rating', l: 'Bintang', t: 'n', agg: 'rata', alias: 'bintang|rating' },
    { k: 'thumb', l: 'Thumbnail (1-5)', t: 'skor', agg: 'rata' },
    { k: 'konten', l: 'Konten video (1-5)', t: 'skor', agg: 'rata' },
    { k: 'video', l: 'Video per minggu', t: 'n', agg: 'rata' },
    { k: 'promo', l: 'Promo / voucher', t: 'teks' },
    { k: 'tiru', l: 'Yang bisa kita tiru', t: 'teks' },
    { k: 'link', l: 'Link produk', t: 'teks' }],
  hitung: [
    { k: 'beda', l: 'Harga kita vs mereka', t: '%', f: (r) => (r.harga && r.hargakita ? (r.hargakita - r.harga) / r.harga * 100 : null),
      nilai: { b: 5, c: 15, naik: false }, st: { b: 'Bersaing', c: 'Sedikit mahal', k: 'Kemahalan' } },
    { k: 'kuat', l: 'Kekuatan tampilan mereka', t: 'n', f: (r) => { const v = [r.thumb, r.konten].filter((x) => x > 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; },
      nilai: { b: 2.5, c: 3.5, naik: false }, st: { b: 'Kita unggul', c: 'Seimbang', k: 'Mereka unggul' } }],
  utama: 'beda',
  info: 'Harga kita vs mereka: plus = kita lebih mahal, minus = kita lebih murah. Skor 1-5: 1 biasa saja, 3 rapi, 5 sangat menarik (foto jelas, ada teks harga/manfaat, warna mencolok, orang memakai produk). Isi sambil membuka toko kompetitor; data minggu lalu otomatis dimuat supaya tinggal cek ulang.' });

const NL = { jenis: null, per: '30', staff: '', baris: '', plat: '', akun: '', lihat: '', sort: null, data: null, prev: null, loading: false, buka: new Set(), draft: new Map(), batas: {} };
// ---- platform & akun ----
const NL_LUAR = /^(gudang|keuangan|dokumen penjualan)$/i;
const NL_PNAMA = { tiktok: 'TikTok', tiktokshop: 'TikTok Shop', shopee: 'Shopee', instagram: 'Instagram', facebook: 'Facebook', threads: 'Threads', whatsapp: 'WhatsApp' };
const nlPlatNama = (k) => NL_PNAMA[k] || (typeof platforms === 'object' && platforms[k]?.name) || k;
const nlRapiPlat = (n) => String(n || '').replace(/^Shopee Seller$/i, 'Shopee').replace(/^WhatsApp Web$/i, 'WhatsApp');
const nlPlatOf = (r) => nlRapiPlat(r.platform || r.label || '');
const nlAkunOf = (r) => r.platform ? (r.akun || '') : '';
const nlKunci = (r) => (nlPlatOf(r) + '|' + nlAkunOf(r)).toLowerCase();
// semua akun yang dikenal: akun di komputer ini + akun yang dibuka anggota tim (Mode tim)
function nlAkunList(j) {
  if (!j.akun) return [];
  if (j.pesaing) return NL.pesaing || [];
  const m = new Map();
  const tambah = (plat, nama) => {
    if (!j.akun.includes(plat) || !nama || NL_LUAR.test(nama)) return;
    const r = { platform: nlPlatNama(plat), akun: String(nama).trim().slice(0, 40) };
    if (!m.has(nlKunci(r))) m.set(nlKunci(r), r);
  };
  (typeof accounts !== 'undefined' ? accounts : []).forEach((a) => tambah(a.platform, a.name));
  [...(Team.statuses?.values?.() || [])].forEach((r) => tambah(r.platform, r.akun_nama));
  return [...m.values()].sort((a, b) => j.akun.indexOf(nlKeyPlat(a.platform)) - j.akun.indexOf(nlKeyPlat(b.platform)) || a.akun.localeCompare(b.akun));
}
const nlKeyPlat = (nama) => Object.keys(NL_PNAMA).find((k) => NL_PNAMA[k] === nama) || nama;
const nlPlatPilihan = (j) => [...j.akun.map(nlPlatNama), ...(j.ekstra || [])];
const nlLabel = (r) => nlAkunOf(r) ? `${nlPlatOf(r)} · ${nlAkunOf(r)}` : nlPlatOf(r);

// satu lembar per TUGAS: dua tugas sejenis di hari yang sama (mis. "Cek pesanan" pagi dan siang) punya isian sendiri-sendiri.
// Kunci = jenis + ':' + 8 huruf id tugas; isian dari tab Tabel nilai (tanpa tugas) memakai jenis saja.
const nlKunciLembar = (j, s) => (s && !s.pseudo ? j.id + ':' + String(s.id).slice(0, 8) : j.id);
const nlBase = (k) => String(k || '').split(':')[0];
const nlJenisOf = (judul) => NL_JENIS.find((j) => j.cocok.test(judul || ''));
const nlJenisId = (id) => NL_JENIS.find((j) => j.id === id);

/* ---------- angka ---------- */
function nlAngka(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v).replace(/[^\d,.-]/g, '');
  if (!s || s === '-') return null;
  // format Indonesia: titik = ribuan, koma = desimal. "16.53" (satu titik, 2 angka di belakang) dianggap desimal.
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d+\.\d{1,2}$/.test(s)) { /* desimal */ } else s = s.replace(/\./g, '');
  const n = Number(s);
  return isFinite(n) ? n : null;
}
function nlFmt(v, t) {
  if (v == null || !isFinite(v)) return '-';
  if (t === 'rp') return (v < 0 ? '-Rp' : 'Rp') + Math.round(Math.abs(v)).toLocaleString('id-ID');
  if (t === 'x') return (Math.round(v * 100) / 100).toLocaleString('id-ID') + 'x';
  if (t === '%') return (Math.round(v * 10) / 10).toLocaleString('id-ID') + '%';
  return (Math.round(v * 100) / 100).toLocaleString('id-ID');
}
function nlBatas(j, c) {
  const o = NL.batas[j.id]?.[c.k];
  return c.nilai ? { ...c.nilai, ...(o || {}) } : null;
}
// 'b' bagus | 'c' cukup | 'k' perlu perhatian | null
function nlStatus(j, c, v) {
  const n = nlBatas(j, c); if (!n || v == null || !isFinite(v)) return null;
  const x = n.abs ? Math.abs(v) : v;
  if (n.naik) return x >= n.b ? 'b' : x >= n.c ? 'c' : 'k';
  return x <= n.b ? 'b' : x <= n.c ? 'c' : 'k';
}
const NL_ST = { b: 'Bagus', c: 'Cukup', k: 'Perlu perhatian' };
const nlStTeks = (c, st) => (c?.st || NL_ST)[st];
const nlTeks = (c) => c.t === 'teks';
const nlUkur = (j) => [...j.kolom.filter((c) => c.nilai), ...j.hitung];

// isi nilai mentah + hasil hitungan satu baris
function nlHitungBaris(j, raw) {
  const r = {};
  j.kolom.forEach((c) => (r[c.k] = nlTeks(c) ? String(raw[c.k] ?? '') : nlAngka(raw[c.k]) ?? 0));
  j.hitung.forEach((h) => { const v = h.f(r); r[h.k] = v == null || !isFinite(v) ? null : v; });
  return r;
}
function nlTotal(j, rows) {
  const t = {};
  j.kolom.forEach((c) => {
    if (nlTeks(c)) { t[c.k] = ''; return; }
    const vs = rows.map((r) => nlAngka(r[c.k])).filter((v) => v != null && (c.t !== 'skor' || v > 0));
    t[c.k] = !vs.length ? 0 : c.agg === 'rata' ? vs.reduce((a, b) => a + b, 0) / vs.length : c.agg === 'maks' ? Math.max(...vs) : vs.reduce((a, b) => a + b, 0);
  });
  return nlHitungBaris(j, t);
}
const nlIsi = (j, r) => j.kolom.some((c) => !nlTeks(c) && nlAngka(r[c.k]) != null);
function nlRingkas(j, rows) {
  const isi = rows.filter((r) => nlIsi(j, r));
  if (!isi.length) return '';
  const t = nlTotal(j, isi), u = nlUkur(j).find((c) => c.k === j.utama);
  const st = nlStatus(j, u, t[u.k]);
  return `${u.l} ${nlFmt(t[u.k], u.t)}${st ? ' (' + nlStTeks(u, st) + ')' : ''} · ${isi.length} ${j.pesaing ? 'produk kompetitor' : j.akun ? 'akun' : j.labelBaris.toLowerCase()} · lihat Tabel nilai`.slice(0, 300);
}

// tebak isi dari catatan teks lama, mis. "tiktok - biaya: 257.223 - pesanan: 53 - pendapatan: 4.251.892"
function nlDariCatatan(j, teks) {
  if (!teks) return null;
  const r = { label: '' };
  const low = teks.toLowerCase();
  if (j.akun) {
    const plat = nlPlatPilihan(j).find((b) => low.includes(b.toLowerCase().split(' ')[0]));
    const daftar = nlAkunList(j).filter((a) => a.platform === plat);
    Object.assign(r, { platform: plat || '', akun: daftar.length === 1 ? daftar[0].akun : '' });
  } else {
    const lab = (j.baris || []).find((b) => low.includes(b.toLowerCase().split(' ')[0]));
    r.label = lab || (j.baris ? '' : j.labelBaris);
  }
  let ada = false;
  j.kolom.filter((c) => c.alias && !nlTeks(c)).forEach((c) => {
    const m = new RegExp('(?:' + c.alias + ')[a-z ]*[:=]?\\s*(?:rp\\.?\\s*)?([\\d.,]+)', 'i').exec(teks);
    if (m) { r[c.k] = m[1].replace(/[.,]$/, ''); ada = true; }
  });
  return ada ? r : null;
}

/* ---------- data ---------- */
async function nlMuatBatas() {
  const { data } = await Team.from('oa_pengaturan').select('*').like('kunci', 'nilai:%');
  (data || []).forEach((p) => { try { NL.batas[p.kunci.slice(6)] = JSON.parse(p.nilai) || {}; } catch {} });
}
async function nlTerakhir(jenis) {
  const { data } = await Team.from('oa_nilai').select('*').like('jenis', nlBase(jenis) + '%').eq('staff_id', Team.uid).lt('tanggal', hjTgl(new Date())).order('tanggal', { ascending: false }).limit(1);
  const l = (data || [])[0];
  if (l) { const m = new Map(); (l.data?.rows || []).forEach((r) => m.set(nlKunci(r), { platform: nlPlatOf(r), akun: nlAkunOf(r) })); NL.pesaing = [...m.values()]; }
  return l;
}
async function nlLembar(jenis, tanggal, uid) {
  const { data, error } = await Team.from('oa_nilai').select('*').eq('jenis', jenis).eq('staff_id', uid).eq('tanggal', tanggal).maybeSingle();
  if (error) throw new Error(nlErr(error));
  return data;
}
const nlErr = (e) => /oa_nilai|does not exist|schema cache/i.test(e?.message || '') ? 'Tabel nilai belum ada. Owner perlu menjalankan mode-tim.sql terbaru (versi 17) di Supabase.' : Team.friendly(e);

/* ---------- editor di Tugas saya ---------- */
// dipanggil dari hjSaya untuk setiap tugas; mengembalikan tombol atau null
function nlTombol(s) {
  const j = nlJenisOf(s.judul); if (!j) return null;
  const b = node('button', NL.buka.has(s.id) ? 'ghost sm' : 'primary sm', NL.buka.has(s.id) ? 'Tutup tabel' : 'Isi tabel'); b.type = 'button';
  b.onclick = () => { NL.buka.has(s.id) ? NL.buka.delete(s.id) : NL.buka.add(s.id); hjRender(); };
  return b;
}
function nlEditorUntuk(li, s, cek) {
  const j = s.jenisId ? nlJenisId(s.jenisId) : nlJenisOf(s.judul);
  if (!j || !NL.buka.has(s.id)) return;
  const wrap = node('div', 'nl-ed'); li.appendChild(wrap);
  const tgl = hjTgl(new Date()), key = s.id + '|' + tgl;
  const gambar = (rows, info) => nlGambarEditor(wrap, j, s, rows, info);
  if (NL.draft.has(key)) { gambar(NL.draft.get(key)); return; }
  wrap.appendChild(node('p', 'team-sum', 'Memuat tabel...'));
  nlLembar(nlKunciLembar(j, s), tgl, Team.uid).then(async (ada) => {
    let rows = ada?.data?.rows, info = '';
    if (!rows?.length) {
      const tebak = nlDariCatatan(j, cek?.catatan);
      rows = tebak ? [tebak] : [];
      if (tebak) info = 'Angka dari catatan kamu sudah dipindah ke tabel. Periksa lalu klik Simpan.';
      if (j.pesaing) {
        // muat daftar kompetitor dari isian terakhir; angka yang berubah (harga, terjual, promo) dicek ulang
        const lalu = await nlTerakhir(j.id);
        rows = (lalu?.data?.rows || []).map((r) => ({ platform: r.platform, akun: r.akun, produk: r.produk, link: r.link, hargakita: r.kita ? undefined : r.hargakita, kita: r.kita, grup: r.grup, _lalu: r }));
        if (rows.length) info = `Daftar kompetitor dari isian ${new Date(lalu.tanggal + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} sudah dimuat. Cek ulang harga, terjual, dan promonya.`;
        if (!rows.length) rows = [{ platform: nlPlatPilihan(j)[0], akun: '' }];
      } else if (j.akun) {
        // isi otomatis semua akun yang dikenal; baris yang tidak diisi angka tidak ikut disimpan
        const semua = nlAkunList(j).map((a) => ({ ...a }));
        if (tebak) { const i = semua.findIndex((a) => nlKunci(a) === nlKunci(tebak)); if (i >= 0) semua[i] = { ...semua[i], ...tebak }; else semua.unshift(tebak); rows = semua; }
        else rows = semua.length ? semua : [{ platform: nlPlatPilihan(j)[0], akun: '' }];
      }
      if (!rows.length) rows = j.baris ? (j.baris.length ? [{ label: j.baris[0] }] : [{ label: '' }]) : [{ label: j.labelBaris }];
    }
    NL.draft.set(key, rows);
    gambar(rows, info);
  }).catch((e) => { wrap.innerHTML = ''; wrap.appendChild(node('p', 'form-err', e.message)); });
}

function nlGambarEditor(wrap, j, s, rows, info) {
  wrap.innerHTML = '';
  if (info) wrap.appendChild(node('p', 'nl-info', info));
  if (j.info) wrap.appendChild(node('p', 'hint', j.info));
  if (j.pesaing) nlRisetPanel(wrap, j, s, rows);
  const t = node('table', 'tbl nl-tbl');
  const hr = node('tr');
  const kolomTampil = [...j.kolom.map((c) => ({ ...c, input: true })), ...j.hitung];
  const lead = j.pesaing ? ['Platform', 'Toko', 'Bandingkan dengan'] : j.akun ? ['Platform', 'Akun'] : [j.labelBaris];
  const kitaMap = nlKitaMap(rows);
  lead.forEach((h) => hr.appendChild(node('th', '', h)));
  kolomTampil.forEach((c) => hr.appendChild(node('th', (nlTeks(c) ? '' : 'num') + (c.input ? '' : ' nl-auto'), c.l)));
  hr.appendChild(node('th'));
  t.createTHead().appendChild(hr);
  const tb = t.createTBody(), tf = t.createTFoot();
  const isiHitung = (tr, raw) => {
    const r = nlHitungBaris(j, raw);
    j.hitung.forEach((h) => { const td = tr.querySelector(`[data-h="${h.k}"]`); nlSel(td, j, h, nlIsi(j, raw) ? r[h.k] : null); });
    j.kolom.filter((c) => c.nilai).forEach((c) => { const inp = tr.querySelector(`[data-k="${c.k}"]`); const st = nlIsi(j, raw) ? nlStatus(j, c, r[c.k]) : null; inp.className = 'nl-in' + (st ? ' nl-' + st : ''); });
  };
  const gambarTotal = () => {
    tf.innerHTML = '';
    const isi = rows.filter((r) => nlIsi(j, r));
    if (rows.length < 2 || !isi.length) return;
    const tot = nlTotal(j, isi), tr = node('tr', 'nl-total');
    tr.appendChild(node('td', '', 'Total'));
    if (j.akun) tr.appendChild(node('td', '', `${isi.length} ${j.pesaing ? 'baris' : 'akun'}`));
    j.kolom.forEach((c) => tr.appendChild(node('td', 'num', nlTeks(c) ? '' : nlFmt(tot[c.k], c.t) + (c.agg === 'rata' ? ' (rata-rata)' : c.agg === 'maks' ? ' (terbesar)' : ''))));
    j.hitung.forEach((h) => { const td = node('td', 'num'); nlSel(td, j, h, tot[h.k]); tr.appendChild(td); });
    tr.appendChild(node('td'));
    tf.appendChild(tr);
  };
  rows.forEach((raw, i) => {
    const tr = node('tr');
    const tdL = node('td');
    if (j.akun) {
      const sel = node('select', 'nl-plat'); sel.setAttribute('aria-label', 'Platform');
      const opsi = nlPlatPilihan(j); if (raw.platform && !opsi.includes(raw.platform)) opsi.push(raw.platform);
      opsi.forEach((o) => sel.appendChild(new Option(o, o)));
      sel.value = raw.platform || opsi[0]; raw.platform = sel.value;
      tdL.appendChild(sel); tr.appendChild(tdL);
      const tdA = node('td');
      const inp = node('input', 'nl-lab'); inp.value = raw.akun || ''; inp.maxLength = 40; inp.placeholder = j.pesaing ? 'Nama toko kompetitor' : 'Nama akun / toko'; inp.setAttribute('aria-label', 'Akun');
      const dl = node('datalist'); dl.id = 'nlDl-' + j.id + '-' + i;
      const isiDl = () => { dl.innerHTML = ''; nlAkunList(j).filter((a) => a.platform === sel.value).forEach((a) => dl.appendChild(new Option(a.akun, a.akun))); };
      isiDl(); inp.setAttribute('list', dl.id);
      sel.onchange = () => { raw.platform = sel.value; isiDl(); };
      inp.oninput = () => (raw.akun = inp.value);
      tdA.append(dl, inp);
      tr.appendChild(tdA);
      if (j.pesaing) {
        const tdG = node('td');
        if (raw.kita) {
          tr.classList.add('nl-kita');
          tdG.appendChild(node('span', 'nl-badge', 'Produk kita'));
          const g = node('input', 'nl-teks nl-grup'); g.value = raw.grup || ''; g.maxLength = 60; g.placeholder = 'nama singkat, mis. Bata 3D'; g.setAttribute('aria-label', 'Nama produk kita');
          g.onchange = () => { const lama = raw.grup; raw.grup = g.value.trim(); rows.forEach((x) => { if (!x.kita && x.grup === lama) x.grup = raw.grup; }); nlGambarEditor(wrap, j, s, rows); };
          tdG.appendChild(g);
        } else {
          const g = node('select', 'nl-grup'); g.setAttribute('aria-label', 'Bandingkan dengan produk kita');
          g.appendChild(new Option(kitaMap.size ? '— pilih produk kita —' : '— tempel link produk kita dulu —', ''));
          [...kitaMap.keys()].forEach((k) => g.appendChild(new Option(k, k)));
          g.value = kitaMap.has(raw.grup) ? raw.grup : '';
          g.onchange = () => { raw.grup = g.value; if (!g.value) delete raw.hargakita; nlGambarEditor(wrap, j, s, rows); };
          tdG.appendChild(g);
          const kr = kitaMap.get(raw.grup);
          if (kr && nlAngka(kr.harga) != null) raw.hargakita = kr.harga;
        }
        tr.appendChild(tdG);
      }
    } else if (j.baris === null) tdL.textContent = raw.label || j.labelBaris;
    else {
      const inp = node('input', 'nl-lab'); inp.value = raw.label || ''; inp.maxLength = 40; inp.placeholder = j.labelBaris;
      inp.setAttribute('aria-label', j.labelBaris);
      if (j.baris.length) { const dl = node('datalist'); dl.id = 'nlDl-' + j.id; j.baris.forEach((b) => dl.appendChild(new Option(b, b))); tdL.appendChild(dl); inp.setAttribute('list', dl.id); }
      inp.oninput = () => (raw.label = inp.value);
      tdL.appendChild(inp);
    }
    if (!j.akun) tr.appendChild(tdL);
    j.kolom.forEach((c) => {
      if (nlTeks(c)) {
        const td = node('td');
        const inp = node('input', 'nl-teks' + (c.k === 'link' ? ' nl-link' : '')); inp.dataset.k = c.k; inp.maxLength = c.k === 'link' ? 300 : 200;
        inp.value = raw[c.k] || ''; inp.placeholder = c.k === 'link' ? 'https://...' : c.k === 'promo' ? 'mis. diskon 10%, gratis ongkir' : '';
        inp.setAttribute('aria-label', c.l + ' ' + (raw.akun || raw.label || ''));
        inp.oninput = () => (raw[c.k] = inp.value);
        td.appendChild(inp); tr.appendChild(td); return;
      }
      if (c.t === 'skor') {
        const td = node('td', 'num');
        const sel = node('select', 'nl-skor'); sel.dataset.k = c.k; sel.setAttribute('aria-label', c.l + ' ' + (raw.akun || ''));
        [['', '-'], ['1', '1 biasa'], ['2', '2 kurang'], ['3', '3 rapi'], ['4', '4 menarik'], ['5', '5 sangat menarik']].forEach(([v, t]) => sel.appendChild(new Option(t, v)));
        sel.value = raw[c.k] != null ? String(raw[c.k]) : '';
        sel.onchange = () => { raw[c.k] = sel.value; isiHitung(tr, raw); gambarTotal(); };
        td.appendChild(sel); tr.appendChild(td); return;
      }
      const td = node('td', 'num');
      const inp = node('input', 'nl-in'); inp.dataset.k = c.k;
      if (j.pesaing && c.k === 'hargakita' && (raw.kita || kitaMap.has(raw.grup))) { inp.readOnly = true; inp.tabIndex = -1; inp.title = raw.kita ? 'Ini produk kita' : 'Diambil otomatis dari harga produk kita'; } inp.inputMode = 'decimal'; inp.setAttribute('aria-label', c.l + ' ' + (raw.label || ''));
      inp.value = raw[c.k] != null && raw[c.k] !== '' ? (c.t === 'rp' ? Math.round(nlAngka(raw[c.k])).toLocaleString('id-ID') : String(raw[c.k])) : '';
      inp.placeholder = c.t === 'rp' ? 'Rp' : '0';
      inp.oninput = () => { raw[c.k] = inp.value; isiHitung(tr, raw); gambarTotal(); };
      inp.onblur = () => { const v = nlAngka(inp.value); if (v != null && c.t === 'rp') inp.value = Math.round(v).toLocaleString('id-ID'); };
      td.appendChild(inp); tr.appendChild(td);
    });
    j.hitung.forEach((h) => { const td = node('td', 'num nl-auto'); td.dataset.h = h.k; tr.appendChild(td); });
    const tdX = node('td');
    if (rows.length > 1) {
      const x = node('button', 'ghost sm nl-x', '×'); x.type = 'button'; x.title = 'Buang baris ini dari isian'; x.setAttribute('aria-label', 'Buang baris ' + (raw.label || i + 1));
      x.onclick = () => { rows.splice(i, 1); nlGambarEditor(wrap, j, s, rows); };
      tdX.appendChild(x);
    }
    tr.appendChild(tdX);
    tb.appendChild(tr);
    isiHitung(tr, raw);
  });
  gambarTotal();
  const w = node('div', 'tbl-wrap'); w.appendChild(t); wrap.appendChild(w);
  const bar = node('div', 'nl-bar');
  const err = node('span', 'form-err'); err.hidden = true; err.setAttribute('role', 'alert');
  if (j.akun) {
    const tambah = node('button', 'ghost sm', '+ Baris'); tambah.type = 'button';
    tambah.onclick = () => { rows.push({ platform: nlPlatPilihan(j)[0], akun: '' }); nlGambarEditor(wrap, j, s, rows); };
    bar.appendChild(tambah);
    const ada = new Set(rows.map(nlKunci)), kurang = j.pesaing ? [] : nlAkunList(j).filter((a) => !ada.has(nlKunci(a)));
    if (kurang.length) {
      const semua = node('button', 'ghost sm', `+ Semua akun (${kurang.length})`); semua.type = 'button';
      semua.title = kurang.map(nlLabel).join(', ');
      semua.onclick = () => { kurang.forEach((a) => rows.push({ ...a })); nlGambarEditor(wrap, j, s, rows); };
      bar.appendChild(semua);
    }
    const sumber = NL_OTOMATIS[j.id];
    if (sumber) {
      const ambil = node('button', 'ghost sm', sumber.label); ambil.type = 'button';
      ambil.title = sumber.title;
      ambil.onclick = async () => {
        ambil.disabled = true; ambil.textContent = 'Mengambil...';
        const r = await sumber.ambil();
        ambil.disabled = false; ambil.textContent = sumber.label;
        if (r.error) { err.textContent = r.error; err.hidden = false; return; }
        r.rows.forEach((x) => {
          const ada = rows.find((y) => nlKunci(y) === nlKunci(x));
          const angka = Object.fromEntries(sumber.kolom.map((k) => [k, x[k]]));
          if (ada) Object.assign(ada, angka);
          else rows.push(x);
        });
        // baris kosong bawaan dibuang supaya tabel rapi
        for (let i = rows.length - 1; i >= 0; i--) if (!nlIsi(j, rows[i]) && rows.length > 1) rows.splice(i, 1);
        nlGambarEditor(wrap, j, s, rows, r.info + ' Cek lagi sebelum simpan.');
      };
      bar.appendChild(ambil);
    }
    const kosong = rows.filter((r) => !nlIsi(j, r)).length;
    if (kosong && rows.length > 1) bar.appendChild(node('small', 'hint', `${kosong} baris kosong tidak ikut disimpan.`));
  } else if (j.baris !== null) {
    const tambah = node('button', 'ghost sm', '+ ' + j.labelBaris); tambah.type = 'button';
    tambah.onclick = () => { const pakai = new Set(rows.map((r) => r.label)); rows.push({ label: (j.baris || []).find((b) => !pakai.has(b)) || '' }); nlGambarEditor(wrap, j, s, rows); };
    bar.appendChild(tambah);
  }
  const simpan = node('button', 'primary sm', s.pseudo ? 'Simpan' : 'Simpan & tandai selesai'); simpan.type = 'button';
  simpan.onclick = async () => {
    const isi = rows.filter((r) => nlIsi(j, r));
    if (!isi.length) { err.textContent = 'Isi minimal satu angka dulu.'; err.hidden = false; return; }
    if (j.akun && isi.some((r) => !String(r.platform || '').trim())) { err.textContent = 'Pilih platform di setiap baris.'; err.hidden = false; return; }
    if (j.pesaing) isi.forEach((r) => {
      if (r.kita) { r.akun = String(r.akun || '').trim() || 'Toko kita'; r.grup = String(r.grup || '').trim() || nlNamaPendek(r.produk); delete r.hargakita; }
      else { const kr = nlKitaMap(isi).get(r.grup); if (kr && nlAngka(kr.harga) != null) r.hargakita = kr.harga; }
    });
    if (j.pesaing && isi.some((r) => !String(r.akun || '').trim())) { err.textContent = 'Isi nama toko kompetitor di setiap baris.'; err.hidden = false; return; }
    if (isi.length > 60) { err.textContent = 'Maksimal 60 baris sekali simpan.'; err.hidden = false; return; }
    if (j.akun && !j.pesaing) { const k = isi.map(nlKunci); if (new Set(k).size !== k.length) { err.textContent = 'Ada akun yang dobel. Gabungkan jadi satu baris.'; err.hidden = false; return; } }
    if (!j.akun && j.baris !== null && isi.some((r) => !String(r.label || '').trim())) { err.textContent = `Isi nama ${j.labelBaris.toLowerCase()} di setiap baris.`; err.hidden = false; return; }
    simpan.disabled = true; simpan.textContent = 'Menyimpan...';
    const bersih = isi.map((r) => { const o = j.akun
      ? { platform: String(r.platform).trim().slice(0, 40), akun: String(r.akun || '').trim().slice(0, 40) }
      : { label: String(r.label || '').trim().slice(0, 40) };
      if (j.akun) o.label = nlLabel(o);
      if (j.pesaing) {
        if (r.kita) o.kita = true;
        if (r.grup) o.grup = String(r.grup).trim().slice(0, 60);
        if (r.vid != null) o.vid = !!r.vid;
        const ul = nlAngka(r.ulasan); if (ul != null) o.ulasan = ul;
      }
      j.kolom.forEach((c) => {
        if (nlTeks(c)) { const v = String(r[c.k] || '').trim(); if (v) o[c.k] = v.slice(0, c.k === 'link' ? 300 : 200); return; }
        const v = nlAngka(r[c.k]); if (v != null && (c.t !== 'skor' || v > 0)) o[c.k] = c.t === 'skor' ? Math.max(1, Math.min(5, Math.round(v))) : v;
      });
      return o; });
    const tgl = hjTgl(new Date());
    if (JSON.stringify(bersih).length > 18000) { simpan.disabled = false; simpan.textContent = 'Simpan'; err.textContent = 'Isian terlalu panjang. Bagi jadi dua hari atau perpendek catatannya.'; err.hidden = false; return; }
    const { error } = await Team.from('oa_nilai').upsert({ jenis: nlKunciLembar(j, s), staff_id: Team.uid, tanggal: tgl, sop_id: s.pseudo ? null : s.id, data: { rows: bersih } }, { onConflict: 'jenis,staff_id,tanggal' });
    simpan.disabled = false; simpan.textContent = s.pseudo ? 'Simpan' : 'Simpan & tandai selesai';
    if (error) { err.textContent = nlErr(error); err.hidden = false; return; }
    NL.draft.delete(s.id + '|' + tgl); NL.buka.delete(s.id); NL.data = null;
    if (s.pseudo) hjRender(); else await hjCentang(s, true, nlRingkas(j, bersih), null);
  };
  bar.append(err, simpan);
  wrap.appendChild(bar);
}

/* ---------- Iklan & ROAS: ambil dari Biaya Iklan di Keuangan (satu database) ---------- */
const NL_PLAT_KEU = { tiktok: 'TikTok Shop', 'tiktok shop': 'TikTok Shop', shopee: 'Shopee', instagram: 'Instagram', facebook: 'Facebook', meta: 'Facebook', 'google ads': 'Google Ads', google: 'Google Ads' };
async function nlAmbilIklan() {
  const hari = (n) => hjTgl(new Date(Date.now() - n * 86400000));
  const baca = async (tgl) => Team.from('fin_biaya_iklan').select('biaya,omzet_iklan,pesanan,akun:fin_accounts(name,platform)').eq('tanggal', tgl).limit(5000);
  try {
    let tanggal = hari(0), kemarin = false;
    let { data, error } = await baca(tanggal);
    if (error) throw error;
    if (!data?.length) { tanggal = hari(1); kemarin = true; ({ data, error } = await baca(tanggal)); if (error) throw error; }
    if (!data?.length) return { error: 'Belum ada data iklan hari ini atau kemarin. Upload dulu file iklannya di Keuangan > Biaya Iklan.' };
    const m = new Map();
    data.forEach((d) => {
      const plat = NL_PLAT_KEU[String(d.akun?.platform || '').toLowerCase()] || d.akun?.platform || 'Lainnya';
      const r = { platform: plat, akun: String(d.akun?.name || '').slice(0, 40) };
      const x = m.get(nlKunci(r)) || { ...r, biaya: 0, pesanan: 0, pendapatan: 0 };
      x.biaya += Number(d.biaya) || 0; x.pesanan += Number(d.pesanan) || 0; x.pendapatan += Number(d.omzet_iklan) || 0;
      m.set(nlKunci(r), x);
    });
    return { rows: [...m.values()].map((x) => ({ ...x, biaya: Math.round(x.biaya), pendapatan: Math.round(x.pendapatan) })),
      info: `Diisi dari Biaya Iklan tanggal ${tanggal}${kemarin ? ' (data hari ini belum di-upload, jadi pakai kemarin)' : ''}.` };
  } catch (e) {
    if (/fin_biaya_iklan|fin_accounts|does not exist|schema cache|relationship/i.test(e?.message || '')) return { error: 'Bisa dipakai setelah Mode tim pindah ke database Gudang/Keuangan.' };
    if (/permission|row-level/i.test(e?.message || '')) return { error: 'Hanya Owner/Admin Keuangan yang bisa mengambil data Biaya Iklan.' };
    return { error: Team.friendly(e) };
  }
}

/* ---------- Packing & kirim: ambil dari Pesanan Keluar di Gudang ---------- */
async function nlAmbilKirim() {
  const hari = hjTgl(new Date());
  const awal = new Date(hari + 'T00:00:00+07:00').toISOString(), akhir = new Date(Date.parse(awal) + 86400000).toISOString();
  const kolom = 'platform,account_id,akun:fin_accounts(name,platform)';
  try {
    const [kirim, tunggu] = await Promise.all([
      Team.from('out_orders').select(kolom).gte('shipped_at', awal).lt('shipped_at', akhir).limit(5000),
      Team.from('out_orders').select(kolom).eq('status', 'telah_diproses').limit(5000)
    ]);
    if (kirim.error) throw kirim.error;
    if (tunggu.error) throw tunggu.error;
    if (!kirim.data.length && !tunggu.data.length) return { error: 'Belum ada pesanan di Gudang hari ini (belum diimport atau belum discan).' };
    const m = new Map();
    const tambah = (o, k) => {
      const plat = NL_PLAT_KEU[String(o.akun?.platform || o.platform || '').toLowerCase()] || o.akun?.platform || o.platform || 'Lainnya';
      const r = { platform: plat, akun: String(o.akun?.name || '').slice(0, 40) };
      const x = m.get(nlKunci(r)) || { ...r, harus: 0, terkirim: 0 };
      x.harus++; if (k) x.terkirim++;
      m.set(nlKunci(r), x);
    };
    kirim.data.forEach((o) => tambah(o, true));
    tunggu.data.forEach((o) => tambah(o, false));
    return { rows: [...m.values()], info: `Diisi dari Pesanan Keluar Gudang: ${kirim.data.length} sudah discan kirim hari ini, ${tunggu.data.length} masih menunggu. "Salah kirim / rusak" isi sendiri.` };
  } catch (e) {
    if (/permission|row-level/i.test(e?.message || '')) return { error: 'Akun ini belum punya akses Gudang.' };
    if (/out_orders|does not exist|schema cache|relationship/i.test(e?.message || '')) return { error: 'Bisa dipakai setelah Mode tim pindah ke database Gudang/Keuangan.' };
    return { error: Team.friendly(e) };
  }
}

// tabel nilai yang angkanya bisa diambil otomatis dari aplikasi lain
const NL_OTOMATIS = {
  iklan: { label: 'Ambil dari Biaya Iklan (Keuangan)', title: 'Isi otomatis dari file iklan yang sudah di-upload di Keuangan > Biaya Iklan', ambil: () => nlAmbilIklan(), kolom: ['biaya', 'pesanan', 'pendapatan'] },
  kirim: { label: 'Ambil dari Gudang', title: 'Isi otomatis dari pesanan yang sudah discan kirim di Gudang hari ini', ambil: () => nlAmbilKirim(), kolom: ['harus', 'terkirim'] }
};

/* ---------- ambil data dari link produk (kita & kompetitor) ---------- */
NL.riset = { teks: '', teksK: '', grup: '', status: '', pratinjau: [], tokoK: '', toko: '', pilih: null, detail: false };
const nlNamaPendek = (t) => String(t || 'Produk').replace(/[\[\(].*?[\]\)]/g, '').split(/\s+/).filter(Boolean).slice(0, 4).join(' ').slice(0, 30) || 'Produk';
function nlKitaMap(rows) {
  const m = new Map();
  rows.filter((r) => r.kita).forEach((r) => { const g = String(r.grup || nlNamaPendek(r.produk)).trim(); if (!r.grup) r.grup = g; if (!m.has(g)) m.set(g, r); });
  return m;
}
function nlRisetPanel(wrap, j, s, rows) {
  const kitaMap = nlKitaMap(rows);
  const box = node('div', 'nl-riset');
  const st = node('span', 'hint nl-riset-st', NL.riset.status);
  let tombol = [];
  const jalan = async (links, opt) => {
    links = [...new Set(links.map((x) => x.trim()).filter((x) => /^https?:\/\//i.test(x)))].slice(0, 15);
    if (!links.length) { NL.riset.status = 'Tempel minimal satu link yang diawali https://'; st.textContent = NL.riset.status; return; }
    if (!window.api?.risetAmbil) { st.textContent = 'Fitur ini butuh Olelaa Akun versi terbaru.'; return; }
    tombol.forEach((b) => (b.disabled = true));
    const sisa = [...links], kunci = opt.kita ? 'teksK' : 'teks';
    for (let i = 0; i < links.length; i++) {
      st.textContent = `Membaca ${i + 1} dari ${links.length}... (jendela "Riset kompetitor" akan terbuka)`;
      const r = await window.api.risetAmbil(links[i]);
      if (!r.ok) { if (opt.ulang == null) NL.riset[kunci] = sisa.join('\n'); NL.riset.status = r.pesan + (sisa.length > 1 ? ` Sisa ${sisa.length} link.` : ''); break; }
      sisa.shift();
      nlRisetIsi(j, rows, r.data, opt);
      if (opt.ulang == null) NL.riset[kunci] = sisa.join('\n');
      NL.riset.status = `${i + 1} link terbaca.` + (sisa.length ? '' : ' Periksa angkanya, beri skor thumbnail & konten, lalu Simpan.');
      if (i < links.length - 1) await new Promise((ok) => setTimeout(ok, 2500)); // jeda supaya tidak membebani marketplace
    }
    nlGambarEditor(wrap, j, s, rows);
  };
  // link toko: baca daftar produk yang tampil di halaman toko, lalu pilih mana yang dipakai
  function nlTokoInput(sec, kita) {
    const row = node('div', 'nl-toko');
    row.appendChild(node('span', '', 'Link toko:'));
    const inp = node('input'); inp.placeholder = kita ? 'https://shopee.co.id/nama_toko_kita' : 'https://shopee.co.id/nama_toko_kompetitor';
    inp.value = NL.riset[kita ? 'tokoK' : 'toko']; inp.setAttribute('aria-label', kita ? 'Link toko kita' : 'Link toko kompetitor');
    inp.oninput = () => (NL.riset[kita ? 'tokoK' : 'toko'] = inp.value);
    const b = node('button', 'primary sm nl-toko-go', 'Lihat produk toko'); b.type = 'button';
    b.onclick = async () => {
      const u = inp.value.trim();
      if (!/^https?:\/\//i.test(u)) { st.textContent = 'Tempel link toko yang diawali https://'; return; }
      if (!window.api?.risetToko) { st.textContent = 'Fitur ini butuh Olelaa Akun versi terbaru.'; return; }
      tombol.forEach((x) => (x.disabled = true));
      st.textContent = 'Membaca daftar produk toko... (jendela "Riset kompetitor" akan terbuka dan menggulir sendiri)';
      const r = await window.api.risetToko(u);
      if (!r.ok) { NL.riset.status = r.pesan; nlGambarEditor(wrap, j, s, rows); return; }
      const items = r.data.items.sort((a, b) => (b.terjual || 0) - (a.terjual || 0)).map((x, i) => ({ ...x, pilih: kita ? i < 5 : false, grup: kita ? '' : nlCocokGrup(x.nama, kitaMap) }));
      if (!kita) items.forEach((x, i) => (x.pilih = !!x.grup && items.filter((y, k) => k < i && y.grup === x.grup).length < 3));
      NL.riset.pilih = { kita, toko: r.data.toko, platform: r.data.platform, items, cari: '' };
      NL.riset.status = `${items.length} produk terbaca dari toko ${r.data.toko || ''}. Centang yang mau dipakai.`;
      nlGambarEditor(wrap, j, s, rows);
    };
    row.append(inp, b);
    sec.appendChild(row);
  }
  // 1. produk kita
  const k1 = node('div', 'nl-riset-k');
  k1.appendChild(node('b', '', '1. Produk kita'));
  nlTokoInput(k1, true);
  k1.appendChild(node('small', 'hint', 'atau tempel link produk satu per satu (satu link per baris):'));
  const taK = node('textarea'); taK.rows = 2; taK.placeholder = 'https://shopee.co.id/... (produk Olelaa)'; taK.value = NL.riset.teksK;
  taK.setAttribute('aria-label', 'Link produk kita'); taK.oninput = () => (NL.riset.teksK = taK.value);
  const goK = node('button', 'ghost sm', 'Ambil data produk kita'); goK.type = 'button';
  goK.onclick = () => jalan(taK.value.split(/\s+/), { kita: true });
  k1.append(taK, goK);
  if (kitaMap.size) k1.appendChild(node('small', 'hint', 'Produk kita: ' + [...kitaMap.keys()].join(' · ')));
  // 2. kompetitor
  const k2 = node('div', 'nl-riset-k');
  k2.appendChild(node('b', '', '2. Kompetitor'));
  nlTokoInput(k2, false);
  k2.appendChild(node('small', 'hint', 'atau tempel link produk kompetitor satu per satu:'));
  const pil = node('label', 'inline');
  pil.append('Bandingkan dengan ');
  const sel = node('select'); sel.appendChild(new Option(kitaMap.size ? '— pilih produk kita —' : '— isi produk kita dulu —', ''));
  [...kitaMap.keys()].forEach((k) => sel.appendChild(new Option(k, k)));
  sel.value = kitaMap.has(NL.riset.grup) ? NL.riset.grup : (kitaMap.size === 1 ? [...kitaMap.keys()][0] : '');
  NL.riset.grup = sel.value; sel.onchange = () => (NL.riset.grup = sel.value);
  pil.appendChild(sel);
  const ta = node('textarea'); ta.rows = 2; ta.placeholder = 'https://shopee.co.id/...\nhttps://shop.tiktok.com/...'; ta.value = NL.riset.teks;
  ta.setAttribute('aria-label', 'Link produk kompetitor'); ta.oninput = () => (NL.riset.teks = ta.value);
  const go = node('button', 'ghost sm', 'Ambil data kompetitor'); go.type = 'button';
  go.onclick = () => jalan(ta.value.split(/\s+/), { kita: false, grup: sel.value });
  k2.append(pil, ta, go);
  box.append(k1, k2);
  if (NL.riset.pilih) nlPilihToko(box, j, s, rows, wrap, kitaMap, jalan);
  const bar = node('div', 'nl-bar');
  const linkLama = rows.filter((r) => /^https?:\/\//.test(r.link || '')).map((r) => r.link);
  const ulang = node('button', 'ghost sm', `Perbarui semua dari link (${linkLama.length})`); ulang.type = 'button';
  ulang.onclick = () => jalan(linkLama, { ulang: true });
  if (linkLama.length) bar.append(ulang);
  bar.append(st);
  box.appendChild(bar);
  tombol = [goK, go, ulang, ...box.querySelectorAll('.nl-toko-go')];
  if (NL.riset.pratinjau.length) {
    const pv = node('div', 'nl-pv');
    NL.riset.pratinjau.forEach((d) => {
      const c = node('div', 'nl-pv-c' + (d._kita ? ' nl-kita' : ''));
      if (d.gambar) { const im = node('img'); im.src = d.gambar; im.alt = 'Gambar utama ' + (d.judul || ''); c.appendChild(im); }
      const tx = node('div');
      tx.appendChild(node('b', '', (d._kita ? 'Kita: ' : '') + (d.judul || '(tanpa judul)')));
      tx.appendChild(node('small', '', [d.platform, d.toko, d.harga ? nlFmt(d.harga, 'rp') + (d.hargaMax ? ' - ' + nlFmt(d.hargaMax, 'rp') : '') : '', d.terjual ? d.terjual.toLocaleString('id-ID') + ' terjual' : '', d.rating ? '★ ' + d.rating : '',
        d.video ? 'ada video' : 'tanpa video'].filter(Boolean).join(' · ')));
      if (d.promo?.length) tx.appendChild(node('small', '', 'Promo: ' + d.promo.join(' · ')));
      c.appendChild(tx);
      pv.appendChild(c);
    });
    box.appendChild(pv);
    box.appendChild(node('p', 'hint', 'Gambar di atas hanya pratinjau untuk menilai thumbnail (tidak disimpan). Nama toko yang kosong diisi manual.'));
  }
  wrap.appendChild(box);
}
// tebak pasangan produk kompetitor dengan produk kita dari kata yang sama (bata, wallfoam, 3d, ...)
const NL_UMUM = new Set(['wallpaper', 'dinding', 'sticker', 'stiker', 'murah', 'premium', 'motif', 'kamar', 'ruang', 'tamu', 'rumah', 'dekorasi', 'roll', 'meter', 'ukuran', 'untuk', 'dengan', 'bisa', 'cod', 'ready', 'stock', 'stok', 'grosir', 'termurah', 'terlaris', 'original', 'bagus', 'tebal', 'warna', 'model', 'baru', 'aesthetic', 'estetik', 'tidur', 'anak', 'promo']);
const nlKata = (t) => new Set(String(t || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length >= 2 && !NL_UMUM.has(w) && !/^\d+$/.test(w)));
function nlCocokGrup(nama, kitaMap) {
  const a = nlKata(nama); let best = '', skor = 0;
  kitaMap.forEach((r, g) => { const b = nlKata(g + ' ' + (r.produk || '')); let n = 0; a.forEach((w) => { if (b.has(w)) n++; }); if (n > skor) { skor = n; best = g; } });
  return skor >= 1 ? best : '';
}
function nlPilihToko(box, j, s, rows, wrap, kitaMap, jalan) {
  const P = NL.riset.pilih;
  const pan = node('div', 'nl-pilih');
  const head = node('div', 'nl-bar');
  head.appendChild(node('b', '', `${P.kita ? 'Produk toko kita' : 'Produk toko kompetitor'}: ${P.toko || '(nama toko belum terbaca)'} · ${P.platform}`));
  const cari = node('input'); cari.placeholder = 'Cari produk...'; cari.value = P.cari; cari.setAttribute('aria-label', 'Cari produk');
  cari.oninput = () => { P.cari = cari.value; gambar(); };
  const tutup = node('button', 'ghost sm', 'Tutup'); tutup.type = 'button'; tutup.onclick = () => { NL.riset.pilih = null; nlGambarEditor(wrap, j, s, rows); };
  head.append(cari, tutup);
  pan.appendChild(head);
  if (!P.kita && !kitaMap.size) pan.appendChild(node('p', 'hint', 'Belum ada produk kita. Isi dulu produk kita (bagian 1) supaya kompetitor bisa dipasangkan.'));
  const list = node('div', 'nl-pilih-list');
  pan.appendChild(list);
  const kaki = node('div', 'nl-bar');
  const det = node('label', 'check'); const cb = node('input'); cb.type = 'checkbox'; cb.checked = NL.riset.detail; cb.onchange = () => (NL.riset.detail = cb.checked);
  det.append(cb, ' Baca detail tiap produk (promo, bintang, ulasan, video; lebih lama)');
  const tambah = node('button', 'primary sm'); tambah.type = 'button';
  const hitung = () => { const n = P.items.filter((x) => x.pilih).length; tambah.textContent = `Tambahkan ${n} produk`; tambah.disabled = !n; };
  tambah.onclick = async () => {
    const dipilih = P.items.filter((x) => x.pilih);
    NL.riset.pilih = null;
    if (NL.riset.detail) {
      // buka satu per satu (jeda di dalam jalan), pasangan tetap sesuai pilihan
      for (const x of dipilih) await jalan([x.url], { kita: P.kita, grup: x.grup });
      return;
    }
    dipilih.forEach((x) => nlRisetIsi(j, rows, { judul: x.nama, harga: x.harga, terjual: x.terjual, rating: x.rating, promo: x.promo, url: x.url, toko: P.toko, platform: P.platform }, { kita: P.kita, grup: x.grup }, true));
    NL.riset.status = `${dipilih.length} produk ditambahkan dari toko ${P.toko || ''}.`;
    nlGambarEditor(wrap, j, s, rows);
  };
  kaki.append(det, tambah);
  pan.appendChild(kaki);
  function gambar() {
    list.innerHTML = '';
    const q = P.cari.toLowerCase();
    P.items.filter((x) => !q || x.nama.toLowerCase().includes(q)).forEach((x) => {
      const r = node('label', 'nl-pilih-r');
      const c = node('input'); c.type = 'checkbox'; c.checked = x.pilih; c.onchange = () => { x.pilih = c.checked; hitung(); };
      const tx = node('span');
      tx.appendChild(node('b', '', x.nama));
      tx.appendChild(node('small', '', [nlFmt(x.harga, 'rp'), x.terjual ? x.terjual.toLocaleString('id-ID') + ' terjual' : '', x.rating ? '★ ' + x.rating : '', ...(x.promo || [])].filter(Boolean).join(' · ')));
      r.append(c, tx);
      if (!P.kita) {
        const g = node('select'); g.setAttribute('aria-label', 'Bandingkan dengan');
        g.appendChild(new Option('— bandingkan dengan —', ''));
        kitaMap.forEach((v, k) => g.appendChild(new Option(k, k)));
        g.value = x.grup || ''; g.onchange = () => { x.grup = g.value; if (g.value && !x.pilih) { x.pilih = c.checked = true; hitung(); } };
        r.appendChild(g);
      }
      list.appendChild(r);
    });
    hitung();
  }
  gambar();
  box.appendChild(pan);
}

function nlRisetIsi(j, rows, d, opt = {}, tanpaPratinjau) {
  const dasar = (u) => String(u || '').split('?')[0].replace(/\/$/, '').toLowerCase();
  let r = rows.find((x) => x.link && dasar(x.link) === dasar(d.url));
  if (!r) { r = rows.find((x) => !nlIsi(j, x) && !x.akun && !x.link && !x.kita); if (!r) { r = {}; rows.push(r); } }
  if (opt.kita) r.kita = true;
  Object.assign(r, {
    platform: nlPlatPilihan(j).includes(d.platform) ? d.platform : (r.platform || d.platform),
    akun: d.toko || r.akun || (r.kita ? 'Toko kita' : ''),
    produk: r.produk || (d.judul || '').slice(0, 80),
    harga: d.harga != null ? d.harga : r.harga,
    terjual: d.terjual != null ? d.terjual : r.terjual,
    rating: d.rating != null ? d.rating : r.rating,
    ulasan: d.ulasan != null ? d.ulasan : r.ulasan,
    vid: d.video != null ? d.video : r.vid,
    promo: d.promo?.length ? d.promo.join(' · ').slice(0, 200) : r.promo,
    link: d.url
  });
  if (r.kita) r.grup = r.grup || nlNamaPendek(d.judul);
  else if (opt.grup) r.grup = opt.grup;
  if (tanpaPratinjau) return;
  NL.riset.pratinjau = [{ ...d, _kita: !!r.kita }, ...NL.riset.pratinjau.filter((x) => dasar(x.url) !== dasar(d.url))].slice(0, 8);
}

function nlSel(td, j, c, v) {
  td.innerHTML = '';
  const st = nlStatus(j, c, v);
  const sp = node('span', 'nl-v' + (st ? ' nl-' + st : ''), nlFmt(v, c.t));
  if (st) sp.title = nlStTeks(c, st) + nlBatasTeks(j, c);
  td.appendChild(sp);
}
function nlBatasTeks(j, c) {
  const n = nlBatas(j, c); if (!n) return '';
  const f = (v) => nlFmt(v, c.t);
  return n.naik ? ` (Bagus ≥ ${f(n.b)}, Cukup ≥ ${f(n.c)})` : ` (Bagus ≤ ${f(n.b)}${n.abs ? ' plus/minus' : ''}, Cukup ≤ ${f(n.c)})`;
}

/* ---------- tab Tabel nilai ---------- */
function nlRange(per, mundur) {
  const end = new Date(); end.setHours(0, 0, 0, 0);
  let n = per === 'bulan' ? end.getDate() : Number(per);
  const start = new Date(end); start.setDate(start.getDate() - (n - 1));
  if (mundur) { end.setTime(start.getTime() - 86400e3); start.setDate(start.getDate() - n); }
  return { from: hjTgl(start), to: hjTgl(end), n };
}
async function nlLoad() {
  if (NL.loading) return;
  NL.loading = true;
  try {
    const r = nlRange(NL.per), p = nlRange(NL.per, true);
    const [a, b] = await Promise.all([
      Team.from('oa_nilai').select('*').gte('tanggal', r.from).lte('tanggal', r.to).limit(5000),
      Team.from('oa_nilai').select('jenis,staff_id,tanggal,data').gte('tanggal', p.from).lte('tanggal', p.to).limit(5000),
      nlMuatBatas().catch(() => {})
    ]);
    if (a.error) throw new Error(nlErr(a.error));
    NL.data = { rows: a.data || [], prev: b.error ? [] : (b.data || []), r, p };
  } catch (e) { NL.data = { error: e.message }; }
  NL.loading = false;
  hjRender();
}

function nlTab(box) {
  if (!NL.data) { box.appendChild(node('p', 'team-sum', 'Memuat tabel nilai...')); nlLoad(); return; }
  if (NL.data.error) { const e = node('div', 'empty'); e.appendChild(node('b', '', 'Tabel nilai belum bisa dimuat')); e.append(NL.data.error); box.appendChild(e); return; }
  const d = NL.data;
  // jenis yang relevan: yang punya data, atau cocok dengan tugas yang terlihat
  const sopJ = new Set(HJ.data.sop.filter((s) => s.aktif && (Team.isManager || (s.staff_id ? s.staff_id === Team.uid : s.divisi === hjDiv(Team.profile)))).map((s) => nlJenisOf(s.judul)?.id).filter(Boolean));
  const ada = new Set(d.rows.map((x) => nlBase(x.jenis)));
  const daftar = NL_JENIS.filter((j) => j.selalu || sopJ.has(j.id) || ada.has(j.id));
  if (!daftar.length) {
    box.appendChild(node('div', 'empty')).innerHTML = '<b>Belum ada tugas yang dinilai dengan angka</b>Tugas seperti "Cek iklan dan ROAS", "Balas chat", "Packing pesanan", atau "Rekap kas harian" otomatis punya tombol "Isi tabel" di Tugas saya.';
    return;
  }
  if (!NL.jenis || !daftar.some((j) => j.id === NL.jenis)) NL.jenis = (daftar.find((j) => ada.has(j.id)) || daftar[0]).id;
  const j = nlJenisId(NL.jenis);

  const chips = node('div', 'chips hj-divs');
  daftar.forEach((x) => {
    const n = d.rows.filter((r) => nlBase(r.jenis) === x.id).length;
    const b = node('button', x.id === NL.jenis ? 'on' : '', x.judul + (n ? ` · ${n}` : '')); b.type = 'button';
    b.onclick = () => { NL.jenis = x.id; NL.baris = ''; NL.plat = ''; NL.akun = ''; NL.sort = null; NL.lihat = ''; hjRender(); };
    chips.appendChild(b);
  });
  box.appendChild(chips);

  const bar = node('div', 'nl-bar nl-filter');
  const seg = node('div', 'seg');
  [['7', '7 hari'], ['30', '30 hari'], ['bulan', 'Bulan ini']].forEach(([v, t]) => {
    const b = node('button', v === NL.per ? 'on' : '', t); b.type = 'button'; b.setAttribute('aria-pressed', v === NL.per);
    b.onclick = () => { NL.per = v; NL.data = null; hjRender(); };
    seg.appendChild(b);
  });
  bar.appendChild(seg);
  let lembar = d.rows.filter((r) => nlBase(r.jenis) === j.id);
  if (Team.isManager) {
    const sel = node('select'); sel.setAttribute('aria-label', 'Staff');
    sel.appendChild(new Option('Semua orang', ''));
    [...new Set(lembar.map((r) => r.staff_id))].forEach((u) => sel.appendChild(new Option(Team.staff.get(u)?.nama || 'Staff', u)));
    sel.value = NL.staff; sel.onchange = () => { NL.staff = sel.value; hjRender(); };
    bar.appendChild(sel);
  }
  if (NL.staff) lembar = lembar.filter((r) => r.staff_id === NL.staff);
  // pecah lembar jadi baris tabel
  const cocokFilter = (x) => (!NL.plat || nlPlatOf(x) === NL.plat) && (!NL.akun || (x.kita ? 'Kita · ' : '') + nlAkunOf(x) === NL.akun) && (!NL.baris || x.label === NL.baris);
  let semuaBaris = [];
  const sesiOf = (l) => (String(l.jenis).includes(':') ? (HJ.data?.sop || []).find((x) => x.id === l.sop_id)?.judul || '' : '');
  lembar.forEach((l) => (l.data?.rows || []).forEach((x) => semuaBaris.push({ tanggal: l.tanggal, staff_id: l.staff_id, raw: x, sesi: sesiOf(l), ...nlHitungBaris(j, x), label: x.label, platform: nlPlatOf(x), akun: (x.kita ? 'Kita · ' : '') + nlAkunOf(x), kita: !!x.kita, grup: x.grup || '' })));
  if (j.akun) {
    const sp = node('select'); sp.setAttribute('aria-label', 'Platform');
    sp.appendChild(new Option('Semua platform', ''));
    [...new Set(semuaBaris.map((b) => b.platform))].sort().forEach((x) => sp.appendChild(new Option(x, x)));
    sp.value = NL.plat; sp.onchange = () => { NL.plat = sp.value; NL.akun = ''; hjRender(); };
    const sa = node('select'); sa.setAttribute('aria-label', 'Akun');
    sa.appendChild(new Option('Semua akun', ''));
    [...new Set(semuaBaris.filter((b) => !NL.plat || b.platform === NL.plat).map((b) => b.akun).filter(Boolean))].sort().forEach((x) => sa.appendChild(new Option(x, x)));
    sa.value = NL.akun; sa.onchange = () => { NL.akun = sa.value; hjRender(); };
    bar.append(sp, sa);
  } else if (j.baris !== null) {
    const sb = node('select'); sb.setAttribute('aria-label', j.labelBaris);
    sb.appendChild(new Option('Semua ' + j.labelBaris.toLowerCase(), ''));
    [...new Set(semuaBaris.map((b) => b.label))].sort().forEach((x) => sb.appendChild(new Option(x, x)));
    sb.value = NL.baris; sb.onchange = () => { NL.baris = sb.value; hjRender(); };
    bar.appendChild(sb);
  }
  let baris = semuaBaris.filter((b) => cocokFilter(b.raw));
  bar.appendChild(node('span', 'hrd-gap'));
  const seg2 = node('button', 'ghost sm', 'Segarkan'); seg2.type = 'button'; seg2.onclick = () => { NL.data = null; hjRender(); }; bar.appendChild(seg2);
  if (Team.isOwner && nlUkur(j).some((c) => c.nilai)) { const at = node('button', 'ghost sm', 'Atur batas nilai'); at.type = 'button'; at.onclick = () => nlAturBatas(j); bar.appendChild(at); }
  box.appendChild(bar);

  // isi langsung dari sini (dipakai juga kalau tugasnya belum dibuat di SOP)
  const today = hjTgl(new Date());
  const sopNya = hjSopFor(Team.profile, hjHariKe(today)).find((x) => nlJenisOf(x.judul)?.id === j.id);
  const sx = sopNya || { id: 'tab:' + j.id, judul: j.judul, jenisId: j.id, pseudo: true };
  const isiB = node('button', NL.buka.has(sx.id) ? 'ghost sm' : 'primary sm', NL.buka.has(sx.id) ? 'Tutup isian' : (j.pesaing ? '+ Isi analisa hari ini' : '+ Isi hari ini')); isiB.type = 'button';
  isiB.onclick = () => { NL.buka.has(sx.id) ? NL.buka.delete(sx.id) : NL.buka.add(sx.id); hjRender(); };
  box.appendChild(isiB);
  if (NL.buka.has(sx.id)) { const h = node('div'); box.appendChild(h); nlEditorUntuk(h, sx, HJ.data.cek.find((c) => c.sop_id === sx.id && c.staff_id === Team.uid && c.tanggal === today)); }

  // ringkasan vs periode sebelumnya
  const raws = baris.filter((b) => !b.kita).map((b) => b.raw);
  const prevRaw = [];
  d.prev.filter((l) => nlBase(l.jenis) === j.id && (!NL.staff || l.staff_id === NL.staff)).forEach((l) => (l.data?.rows || []).forEach((x) => { if (cocokFilter(x) && !x.kita) prevRaw.push(x); }));
  const kartu = node('div', 'nl-kartu');
  nlUkur(j).concat(j.pesaing ? [] : j.kolom.filter((c) => !c.nilai && c.t === 'rp').slice(0, 1)).forEach((c) => {
    const now = raws.length ? nlTotal(j, raws)[c.k] : null, lalu = prevRaw.length ? nlTotal(j, prevRaw)[c.k] : null;
    const st = nlStatus(j, c, now);
    const k = node('div', 'nl-card' + (c.k === j.utama ? ' utama' : ''));
    k.appendChild(node('span', '', c.l));
    k.appendChild(node('b', st ? 'nl-' + st : '', nlFmt(now, c.t)));
    if (st) k.appendChild(node('em', 'nl-' + st, nlStTeks(c, st)));
    if (lalu != null && now != null && isFinite(lalu)) {
      const naik = now > lalu, sama = Math.abs(now - lalu) < 1e-9;
      const baik = c.nilai ? (c.nilai.naik ? naik : !naik) : null;
      k.appendChild(node('small', sama ? '' : baik == null ? '' : baik ? 'nl-b' : 'nl-k', `${sama ? '=' : naik ? '▲' : '▼'} periode sebelumnya ${nlFmt(lalu, c.t)}`));
    }
    kartu.appendChild(k);
  });
  box.appendChild(kartu);

  if (j.pesaing && baris.length) nlInsightKompetitor(box, baris);
  if (!baris.length) {
    box.appendChild(node('p', 'team-sum', `Belum ada isian ${j.judul} di periode ini. Isi lewat tombol "Isi tabel" pada tugasnya di Tugas saya.`));
    return;
  }

  // cara lihat: per hari (rincian) / per akun / per platform (dijumlah selama periode)
  const lihatOpsi = j.pesaing ? [['banding', 'Bandingkan per produk'], ['hari', 'Rincian per hari'], ['akun', 'Per toko']] : j.akun ? [['hari', 'Rincian per hari'], ['akun', 'Per akun'], ['platform', 'Per platform']] : j.baris !== null ? [['hari', 'Rincian per hari'], ['label', 'Per ' + j.labelBaris.toLowerCase()]] : [['hari', 'Rincian per hari']];
  if (!lihatOpsi.some(([k]) => k === NL.lihat)) NL.lihat = lihatOpsi[0][0];
  if (lihatOpsi.length > 1) {
    const sl = node('div', 'seg nl-lihat');
    lihatOpsi.forEach(([k, t]) => { const b = node('button', k === NL.lihat ? 'on' : '', t); b.type = 'button'; b.setAttribute('aria-pressed', k === NL.lihat); b.onclick = () => { NL.lihat = k; NL.sort = null; hjRender(); }; sl.appendChild(b); });
    box.appendChild(sl);
  }
  if (NL.lihat === 'banding') { nlBanding(box, j, baris); return; }
  if (NL.lihat !== 'hari') {
    const kunci = (b) => NL.lihat === 'akun' ? b.platform + '|' + b.akun : NL.lihat === 'platform' ? b.platform : b.label;
    const g = new Map();
    baris.forEach((b) => {
      const k = kunci(b); if (!g.has(k)) g.set(k, { platform: b.platform, akun: NL.lihat === 'akun' ? b.akun : '', label: b.label, raws: [], hari: new Set(), teks: {}, tglTeks: {} });
      const x = g.get(k); x.raws.push(b.raw); x.hari.add(b.tanggal);
      // kolom teks: ambil isian terbaru
      j.kolom.filter(nlTeks).forEach((c) => { if (b.raw[c.k] && (!x.tglTeks[c.k] || b.tanggal >= x.tglTeks[c.k])) { x.teks[c.k] = b.raw[c.k]; x.tglTeks[c.k] = b.tanggal; } });
    });
    baris = [...g.values()].map((x) => ({ ...nlTotal(j, x.raws), ...x.teks, platform: x.platform, akun: x.akun, label: x.label, hari: x.hari.size, raw: null, _raws: x.raws }));
  }

  // tabel: bisa diurutkan dengan klik judul kolom
  const kolom = [];
  if (NL.lihat === 'hari') kolom.push({ k: 'tanggal', l: 'Tanggal' });
  if (NL.lihat === 'hari' && new Set(baris.map((b) => b.sesi)).size > 1) kolom.push({ k: 'sesi', l: 'Tugas' });
  if (NL.lihat === 'hari' && Team.isManager && !NL.staff) kolom.push({ k: 'staff', l: 'Staff' });
  if (j.akun) { kolom.push({ k: 'platform', l: 'Platform' }); if (NL.lihat !== 'platform') kolom.push({ k: 'akun', l: 'Akun' }); }
  else if (j.baris !== null) kolom.push({ k: 'label', l: j.labelBaris });
  if (NL.lihat !== 'hari') kolom.push({ k: 'hari', l: 'Hari diisi', num: true, t: 'n' });
  j.kolom.forEach((c) => kolom.push({ ...c, num: !nlTeks(c) }));
  j.hitung.forEach((c) => kolom.push({ ...c, num: true, auto: true }));
  const nilaiUrut = (b, k) => k === 'staff' ? (Team.staff.get(b.staff_id)?.nama || '') : b[k];
  const def = NL.lihat === 'hari' ? { k: 'tanggal', turun: true } : { k: j.utama, turun: true };
  const sort = NL.sort && kolom.some((c) => c.k === NL.sort.k) ? NL.sort : def;
  baris.sort((a, b) => {
    const x = nilaiUrut(a, sort.k), y = nilaiUrut(b, sort.k);
    const c = x == null || x === '' ? 1 : y == null || y === '' ? -1 : typeof x === 'number' ? x - y : String(x).localeCompare(String(y));
    return x == null || y == null ? c : sort.turun ? -c : c;
  });
  const csv = node('button', 'ghost sm nl-csv', 'Ekspor CSV'); csv.type = 'button'; csv.onclick = () => nlCSV(j, baris, kolom); box.appendChild(csv);
  const t = node('table', 'tbl nl-tbl nl-riwayat');
  const hr = node('tr');
  kolom.forEach((c) => {
    const th = node('th', (c.num ? 'num' : '') + (c.auto ? ' nl-auto' : ''));
    const b = node('button', 'nl-sort', c.l + (sort.k === c.k ? (sort.turun ? ' ▼' : ' ▲') : '')); b.type = 'button';
    b.title = 'Urutkan';
    b.onclick = () => { NL.sort = { k: c.k, turun: sort.k === c.k ? !sort.turun : !!c.num || c.k === 'tanggal' }; hjRender(); };
    th.setAttribute('aria-sort', sort.k === c.k ? (sort.turun ? 'descending' : 'ascending') : 'none');
    th.appendChild(b); hr.appendChild(th);
  });
  t.createTHead().appendChild(hr);
  const tb = t.createTBody();
  baris.forEach((b) => {
    const tr = node('tr');
    kolom.forEach((c) => {
      if (c.k === 'tanggal') tr.appendChild(node('td', '', new Date(b.tanggal + 'T00:00').toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })));
      else if (c.k === 'staff') tr.appendChild(node('td', '', Team.staff.get(b.staff_id)?.nama || 'Staff'));
      else if (c.k === 'link' && /^https?:\/\//i.test(b[c.k] || '')) { const td = node('td', 'nl-tekscell'); const a = node('a', '', b[c.k].replace(/^https?:\/\/(www\.)?/, '').slice(0, 28) + (b[c.k].length > 34 ? '…' : '')); a.href = b[c.k]; a.target = '_blank'; a.rel = 'noopener'; a.title = b[c.k]; td.appendChild(a); tr.appendChild(td); }
      else if (!c.num) { const td = node('td', nlTeks(c) ? 'nl-tekscell' : '', b[c.k] || '-'); if (nlTeks(c) && b[c.k]) td.title = b[c.k]; tr.appendChild(td); }
      else { const td = node('td', 'num'); if (c.nilai || c.auto) nlSel(td, j, c, b[c.k]); else td.textContent = nlFmt(b[c.k], c.t) + (NL.lihat !== 'hari' && c.agg === 'rata' ? ' rata-rata' : NL.lihat !== 'hari' && c.agg === 'maks' ? ' terbesar' : ''); tr.appendChild(td); }
    });
    tb.appendChild(tr);
  });
  const tot = nlTotal(j, raws), tf = t.createTFoot(), tr = node('tr', 'nl-total');
  kolom.forEach((c, i) => {
    if (c.k === 'hari') { tr.appendChild(node('td', 'num', String(new Set(semuaBaris.filter((b) => cocokFilter(b.raw)).map((b) => b.tanggal)).size))); return; }
    if (!c.num) { tr.appendChild(node('td', '', i === 0 && !nlTeks(c) ? `Total (${baris.length} ${NL.lihat === 'hari' ? 'baris' : NL.lihat === 'akun' ? 'akun' : NL.lihat === 'platform' ? 'platform' : j.labelBaris.toLowerCase()})` : '')); return; }
    const td = node('td', 'num');
    if (c.nilai || c.auto) nlSel(td, j, c, tot[c.k]); else td.textContent = nlFmt(tot[c.k], c.t) + (c.agg === 'rata' ? ' rata-rata' : c.agg === 'maks' ? ' terbesar' : '');
    tr.appendChild(td);
  });
  tf.appendChild(tr);
  const w = node('div', 'tbl-wrap'); w.appendChild(t); box.appendChild(w);
  box.appendChild(node('p', 'hint', `Kolom abu-abu dihitung otomatis. Total dihitung ulang dari jumlah angka mentah (bukan rata-rata persen). ${nlUkur(j).filter((c) => c.nilai).map((c) => c.l + nlBatasTeks(j, c)).join('; ')}.${j.info ? ' ' + j.info : ''}`));
}

// kesimpulan cepat dari isian kompetitor (dibaca dari baris yang sedang disaring)
function nlInsightKompetitor(box, baris) {
  // pakai isian terbaru untuk setiap toko + produk
  const m = new Map();
  [...baris].sort((a, b) => a.tanggal.localeCompare(b.tanggal)).forEach((b) => m.set(`${b.platform}|${b.akun}|${b.raw?.produk || ''}`.toLowerCase(), b));
  baris = [...m.values()];
  const kita = baris.filter((b) => b.kita);
  baris = baris.filter((b) => !b.kita);
  const nama = (b) => `${b.akun || '-'}${b.raw?.produk ? ' (' + b.raw.produk + ')' : ''} di ${b.platform}`;
  const out = [];
  kita.forEach((k) => {
    const lawan = baris.filter((b) => b.grup && b.grup === k.grup && b.harga > 0);
    if (!lawan.length) return;
    const rata = lawan.reduce((a, b) => a + b.harga, 0) / lawan.length, beda = k.harga ? (k.harga - rata) / rata * 100 : null;
    const top = [...lawan].sort((a, b) => (b.terjual || 0) - (a.terjual || 0))[0];
    const tKita = nlAngka(k.raw?.terjual), tTop = top?.terjual || 0;
    out.push([beda == null ? '' : beda > 15 ? 'k' : beda > 5 ? 'c' : 'b',
      `${k.grup}: harga kita ${nlFmt(k.harga, 'rp')} vs rata-rata ${lawan.length} kompetitor ${nlFmt(rata, 'rp')}${beda == null ? '' : ` (kita ${beda >= 0 ? '+' : ''}${Math.round(beda)}%)`}.`
      + (tTop ? ` Terjual kita ${tKita != null ? tKita.toLocaleString('id-ID') : '-'} vs tertinggi ${tTop.toLocaleString('id-ID')} (${top.akun}).` : '')
      + (k.raw?.vid === false && lawan.some((b) => b.raw?.vid) ? ' Kompetitor pakai video di halaman produk, kita belum.' : '')]);
  });
  const adaHarga = baris.filter((b) => b.beda != null);
  const mahal = [...new Map(adaHarga.filter((b) => b.beda > 15).map((b) => [b.akun + b.raw?.produk, b])).values()];
  if (mahal.length) out.push(['k', `Harga kita lebih mahal lebih dari 15% dibanding: ${mahal.slice(0, 5).map((b) => `${nama(b)} (+${Math.round(b.beda)}%)`).join(', ')}.`]);
  const murah = adaHarga.filter((b) => b.beda < -5);
  if (murah.length) out.push(['b', `Kita lebih murah di ${murah.length} produk. Tonjolkan harga ini di thumbnail dan broadcast.`]);
  const laris = baris.filter((b) => b.terjual > 0).sort((a, b) => b.terjual - a.terjual)[0];
  if (laris) out.push(['', `Paling laris: ${nama(laris)}, terjual ${laris.terjual.toLocaleString('id-ID')}${laris.harga ? ' dengan harga ' + nlFmt(laris.harga, 'rp') : ''}.`]);
  const thumb = baris.filter((b) => b.thumb >= 4);
  if (thumb.length) out.push(['c', `Thumbnail kompetitor yang kuat (skor 4-5): ${[...new Set(thumb.map((b) => b.akun))].slice(0, 5).join(', ')}. Lihat kolom "Yang bisa kita tiru".`]);
  const konten = baris.filter((b) => b.konten >= 4 || b.video >= 7);
  if (konten.length) out.push(['c', `Konten video kompetitor yang aktif / bagus: ${[...new Set(konten.map((b) => b.akun))].slice(0, 5).join(', ')}.`]);
  const promo = [...new Set(baris.map((b) => (b.raw?.promo || '').trim()).filter(Boolean))];
  if (promo.length) out.push(['', `Promo yang dipakai kompetitor: ${promo.slice(0, 8).join(' · ')}.`]);
  const tiru = [...new Set(baris.map((b) => (b.raw?.tiru || '').trim()).filter(Boolean))];
  if (tiru.length) out.push(['b', `Ide yang bisa dicoba: ${tiru.slice(0, 6).join(' · ')}.`]);
  if (!out.length) return;
  box.appendChild(node('h3', 'sub', 'Kesimpulan cepat'));
  const ul = node('ul', 'nl-insight');
  out.forEach(([st, t]) => ul.appendChild(node('li', st ? 'nl-i-' + st : '', t)));
  box.appendChild(ul);
}

// tampilan perbandingan: produk kita di atas, kompetitor setara di bawahnya (isian terbaru)
function nlBanding(box, j, baris) {
  const m = new Map();
  [...baris].sort((a, b) => a.tanggal.localeCompare(b.tanggal)).forEach((b) => m.set(`${b.platform}|${b.akun}|${b.raw?.produk || ''}|${b.grup}`.toLowerCase(), b));
  const akhir = [...m.values()];
  const grup = [...new Set(akhir.filter((b) => b.kita).map((b) => b.grup))];
  const tanpa = akhir.filter((b) => !b.kita && !grup.includes(b.grup));
  if (!grup.length) box.appendChild(node('p', 'team-sum', 'Belum ada produk kita. Klik "+ Isi analisa hari ini", tempel link produk kita di kotak nomor 1, lalu tempel link kompetitor dan pilih "Bandingkan dengan".'));
  const kol = [['Toko'], ['Platform'], ['Harga', 'num'], ['Selisih vs kita', 'num'], ['Terjual', 'num'], ['Bintang', 'num'], ['Ulasan', 'num'], ['Video', ''], ['Thumbnail', 'num'], ['Promo', '']];
  const gambarGrup = (judul, list, kita) => {
    box.appendChild(node('h3', 'sub', judul));
    const t = node('table', 'tbl nl-tbl nl-banding');
    const hr = node('tr'); kol.forEach(([h, c]) => hr.appendChild(node('th', c || '', h))); t.createTHead().appendChild(hr);
    const tb = t.createTBody();
    const semua = kita ? [kita, ...list] : list;
    const minH = Math.min(...semua.map((b) => b.harga || Infinity)), maxT = Math.max(...semua.map((b) => b.terjual || 0));
    semua.forEach((b) => {
      const tr = node('tr', b.kita ? 'nl-kita' : '');
      const tdT = node('td'); if (b.kita) tdT.appendChild(node('span', 'nl-badge', 'Kita')); tdT.append(' ' + String(b.akun).replace(/^Kita · /, ''));
      if (/^https?:\/\//i.test(b.raw?.link || '')) { const a = node('a', 'nl-buka', 'buka'); a.href = b.raw.link; a.target = '_blank'; a.rel = 'noopener'; tdT.append(' '); tdT.appendChild(a); }
      if (b.raw?.produk) { tdT.appendChild(node('br')); tdT.appendChild(node('small', 'nl-produk', b.raw.produk)); }
      tr.appendChild(tdT);
      tr.appendChild(node('td', '', b.platform));
      tr.appendChild(node('td', 'num' + (b.harga && b.harga === minH && semua.length > 1 ? ' nl-best' : ''), nlFmt(b.harga, 'rp')));
      const sel = node('td', 'num');
      if (!b.kita && kita?.harga && b.harga) { const v = (kita.harga - b.harga) / b.harga * 100; nlSel(sel, j, j.hitung[0], v); } else sel.textContent = b.kita ? '' : '-';
      tr.appendChild(sel);
      tr.appendChild(node('td', 'num' + (b.terjual && b.terjual === maxT && semua.length > 1 ? ' nl-best' : ''), b.terjual ? b.terjual.toLocaleString('id-ID') : '-'));
      tr.appendChild(node('td', 'num', b.rating ? String(b.rating).replace('.', ',') : '-'));
      tr.appendChild(node('td', 'num', b.raw?.ulasan ? nlAngka(b.raw.ulasan).toLocaleString('id-ID') : '-'));
      tr.appendChild(node('td', '', b.raw?.vid == null ? '-' : b.raw.vid ? 'Ada' : 'Tidak'));
      tr.appendChild(node('td', 'num', b.thumb ? b.thumb + '/5' : '-'));
      const tp = node('td', 'nl-tekscell', b.raw?.promo || '-'); if (b.raw?.promo) tp.title = b.raw.promo; tr.appendChild(tp);
      tb.appendChild(tr);
    });
    const w = node('div', 'tbl-wrap'); w.appendChild(t); box.appendChild(w);
  };
  grup.forEach((g) => {
    const kita = akhir.filter((b) => b.kita && b.grup === g).pop();
    const lawan = akhir.filter((b) => !b.kita && b.grup === g).sort((a, b) => (b.terjual || 0) - (a.terjual || 0));
    gambarGrup(`${g}${lawan.length ? ` · ${lawan.length} kompetitor` : ' · belum ada kompetitor'}`, lawan, kita);
  });
  if (tanpa.length) gambarGrup('Kompetitor yang belum dipasangkan dengan produk kita', tanpa, null);
  box.appendChild(node('p', 'hint', 'Memakai isian terbaru tiap produk. Tebal hijau = harga termurah / terjual terbanyak di kelompok itu. Selisih vs kita: plus = kita lebih mahal.'));
}

function nlAturBatas(j) {
  let dlg = document.getElementById('dlgNlBatas');
  if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'dlgNlBatas'; dlg.className = 'fp-dlg'; document.body.appendChild(dlg); }
  dlg.innerHTML = '';
  dlg.appendChild(node('h2', '', 'Batas nilai: ' + j.judul));
  dlg.appendChild(node('p', 'hint', 'Angka ini menentukan warna Bagus (hijau), Cukup (kuning), dan Perlu perhatian (merah) untuk semua orang.'));
  const t = node('table', 'tbl'); const hr = node('tr');
  ['Ukuran', 'Bagus kalau', 'Cukup kalau'].forEach((h) => hr.appendChild(node('th', '', h)));
  t.createTHead().appendChild(hr);
  const tb = t.createTBody(), inputs = [];
  nlUkur(j).filter((c) => c.nilai).forEach((c) => {
    const n = nlBatas(j, c), tr = node('tr');
    tr.appendChild(node('td', '', c.l + (c.t === '%' ? ' (%)' : c.t === 'x' ? ' (x)' : c.t === 'rp' ? ' (Rp)' : '')));
    const tanda = n.naik ? '≥' : '≤';
    [['b', n.b], ['c', n.c]].forEach(([k, v]) => {
      const td = node('td'); td.append(tanda + ' ');
      const inp = node('input'); inp.inputMode = 'decimal'; inp.value = String(v).replace('.', ','); inp.style.width = '8em';
      inp.setAttribute('aria-label', `${c.l} batas ${k === 'b' ? 'Bagus' : 'Cukup'}`);
      inputs.push({ c, k, inp }); td.appendChild(inp); tr.appendChild(td);
    });
    tb.appendChild(tr);
  });
  dlg.appendChild(t);
  const err = node('p', 'form-err'); err.hidden = true; dlg.appendChild(err);
  const row = node('div', 'row');
  const batal = node('button', 'ghost', 'Batal'); batal.type = 'button'; batal.onclick = () => dlg.close();
  const ok = node('button', 'primary', 'Simpan'); ok.type = 'button';
  ok.onclick = async () => {
    const o = {};
    for (const { c, k, inp } of inputs) {
      const v = nlAngka(inp.value);
      if (v == null) { err.textContent = 'Isi semua batas dengan angka.'; err.hidden = false; return; }
      (o[c.k] = o[c.k] || {})[k] = v;
    }
    const nilai = JSON.stringify(o);
    if (nilai.length > 500) { err.textContent = 'Terlalu banyak angka.'; err.hidden = false; return; }
    const { error } = await Team.from('oa_pengaturan').upsert({ kunci: 'nilai:' + j.id, nilai, updated_at: new Date().toISOString() });
    if (error) { err.textContent = Team.friendly(error); err.hidden = false; return; }
    NL.batas[j.id] = o; dlg.close(); hjRender();
  };
  row.append(batal, ok); dlg.appendChild(row);
  dlg.showModal();
}

function nlCSV(j, baris, kolom) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const num = (v) => (v == null || !isFinite(v) ? '' : String(Math.round(v * 100) / 100).replace('.', ','));
  const u = nlUkur(j).find((c) => c.k === j.utama);
  const lines = [[...kolom.map((c) => c.l), 'Status ' + u.l].map(q).join(';')];
  baris.forEach((b) => lines.push([...kolom.map((c) => c.k === 'staff' ? (Team.staff.get(b.staff_id)?.nama || '') : c.num ? num(b[c.k]) : (b[c.k] || '')), nlStTeks(u, nlStatus(j, u, b[u.k])) || ''].map(q).join(';')));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' }));
  a.download = `nilai-${j.id}-${NL.lihat}-${NL.data.r.from}_${NL.data.r.to}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
