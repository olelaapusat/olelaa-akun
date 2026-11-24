/*
  Data Kompetitor (semi-otomatis mingguan).
  - Admin mengisi produk Shopee & iklan TikTok kompetitor lewat form atau tempel dari Excel.
  - Baris yang salah tidak disimpan; ditampilkan dengan alasannya supaya diperbaiki (pengganti "karantina").
  - Laporan mingguan: perubahan harga, produk baru, terjual & ulasan bertambah, iklan baru, insight, rekomendasi.
  - Yang boleh membuka: Owner/Ketua + staff yang diberi akses Owner (tab Akses). Staff tidak bisa menghapus data.
  Data hanya dari tampilan publik Shopee/TikTok. Tidak ada data pembeli.
*/
const KP = { boleh: false, terima: false, tampilan: 'lengkap', adaCatatan: false, cek: false, data: null, loading: false, at: 0, tab: 'laporan', minggu: null, edit: null, tempel: null };
const KP_KEYWORD = ['wallpaper dinding 10 meter', 'wallpaper sticker dinding motif kayu', 'wallfoam 3d', 'wallpanel pvc dinding', 'list foam dinding'];
const KP_TIPE = { iklan: 'Iklan', flash_sale: 'Flash sale', organik: 'Organik' };
const KP_TIPE_ALIAS = { iklan: 'iklan', ads: 'iklan', ad: 'iklan', sponsor: 'iklan', bersponsor: 'iklan', 'flash sale': 'flash_sale', flash_sale: 'flash_sale',
  flashsale: 'flash_sale', fs: 'flash_sale', organik: 'organik', organic: 'organik', biasa: 'organik' };
const KP_BELUM = 'belum diisi';
const KP_KOLOM_S = ['tanggal', 'keyword', 'nama_toko', 'nama_produk', 'harga_normal', 'harga_jual', 'diskon_persen', 'rating', 'jumlah_ulasan', 'terjual', 'varian',
  'link_produk', 'tipe_listing', 'poin_review', 'catatan'];
const KP_KOLOM_T = ['tanggal', 'brand', 'nama_toko', 'keyword', 'link_video', 'hook_3_detik', 'angle', 'format', 'offer', 'cta', 'catatan'];
const KP_LABEL_T = ['hook_3_detik', 'angle', 'format', 'offer', 'cta'];
const KP_TEMA = { 'mudah dipasang': /mudah|gampang|pasang sendiri|praktis|tinggal tempel/, ketebalan: /tebal|tipis/, aroma: /bau|aroma|wangi|menyengat/,
  'ketahanan / lem': /awet|tahan|lem|lengket|ngelupas|mengelupas|copot|lepas|jamur|lembab/, 'hasil visual': /bagus|cantik|mewah|rapi|warna|motif|sesuai (?:foto|gambar)|estetik|elegan/ };
const KP_HOOK = { 'before-after': /before|after|sebelum|sesudah/, 'harga murah': /murah|hemat|cuma|hanya rp|diskon|promo|\d+ ?(?:rb|ribu|k)\b/,
  'transformasi ruangan': /transformasi|makeover|berubah|mewah|tanpa renovasi|kamar|ruang/, 'tutorial pasang': /tutorial|cara pasang|cara masang|step|langkah|pasang sendiri/ };
const KP_PELUANG = { 'wallpaper sewa / kontrakan': /sewa|kontrak|kos\b|bisa dilepas/, 'wallpaper custom': /custom|kustom|foto sendiri|desain sendiri|request/,
  'jasa pemasangan': /jasa pasang|pemasangan|tukang|terima pasang|pasang di tempat/, 'bundle alat pasang': /bundle|paket|alat pasang|kape|cutter|lem tambahan|free alat/ };
const kpBox = () => $('#kompetitor');
const kpRp = (v) => v == null || isNaN(v) ? '-' : (v < 0 ? '-' : '') + 'Rp' + Math.round(Math.abs(v)).toLocaleString('id-ID');
const kpAngkaTampil = (v) => v == null || isNaN(v) ? '-' : Math.round(v).toLocaleString('id-ID');
const kpTglTeks = (t) => t ? new Date(t + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';

/* ---------- angka & validasi (sama dengan competitor-intel) ---------- */
function kpAngka(v) {
  if (v == null) return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v).trim().toLowerCase();
  if (!s || s === '-') return null;
  const neg = /^-\s*(rp)?\s*\d/.test(s);
  let kali = 1;
  if (/(rb|ribu)\+?|\dk\b/.test(s)) kali = 1000; else if (/(jt|juta)\+?/.test(s)) kali = 1e6;
  s = s.replace(/rp|terjual|sold|\+|ribu|rb|juta|jt|%|\s/g, '').replace(/[^0-9.,]/g, '');
  if (!s) return null;
  if (kali > 1) { s = s.replace(',', '.'); const n = (s.match(/\./g) || []).length; if (n > 1) s = s.replace(/\./g, (m, i) => i === s.lastIndexOf('.') ? '.' : ''); }
  else if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else s = s.replace(',', '.');
  const x = parseFloat(s);
  if (isNaN(x)) return null;
  return (neg ? -1 : 1) * x * kali;
}
function kpTanggalOk(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '')) return false;
  const d = new Date(v + 'T00:00'); return !isNaN(d) && pjTgl(d) === v;
}
function kpKunci(link, toko, nama) {
  const l = String(link || '').split('?')[0].replace(/\/+$/, '').toLowerCase();
  const m = l.match(/i\.(\d+)\.(\d+)|product\/(\d+)\/(\d+)/);
  if (m) return m[1] ? `${m[1]}.${m[2]}` : `${m[3]}.${m[4]}`;
  if (l && !l.endsWith('...')) return l;
  return `${String(toko).trim().toLowerCase()}|${String(nama).trim().toLowerCase()}`;
}
const kpLinkVideo = (l) => String(l || '').split('?')[0].replace(/\/+$/, '').toLowerCase();

function kpCekShopee(r) {
  const a = [], t = (k) => String(r[k] ?? '').trim();
  ['tanggal', 'keyword', 'nama_toko', 'nama_produk', 'harga_jual', 'link_produk'].forEach((k) => { if (!t(k)) a.push(`${k} kosong`); });
  if (t('tanggal') && !kpTanggalOk(t('tanggal'))) a.push('tanggal harus YYYY-MM-DD');
  const hn = kpAngka(t('harga_normal')), hj = kpAngka(t('harga_jual'));
  if (t('harga_jual') && hj == null) a.push('harga_jual bukan angka');
  if (hn != null && hn < 0) a.push('harga_normal negatif');
  if (hj != null && hj < 0) a.push('harga_jual negatif');
  let dsk = t('diskon_persen') ? kpAngka(t('diskon_persen')) : null;
  if (dsk == null && hn > 0 && hj != null && hj <= hn) dsk = Math.round((1 - hj / hn) * 1000) / 10;
  if (dsk != null && (dsk < 0 || dsk > 100)) a.push('diskon_persen harus 0-100');
  const rt = t('rating') ? kpAngka(t('rating')) : null;
  if (rt != null && (rt < 0 || rt > 5)) a.push('rating harus 0-5');
  if (t('link_produk') && !/shopee\.co\.id/i.test(t('link_produk'))) a.push('link_produk harus link shopee.co.id');
  const tr = t('tipe_listing').toLowerCase(), tipe = tr ? KP_TIPE_ALIAS[tr] : null;
  if (tr && !tipe) a.push('tipe_listing harus iklan / flash_sale / organik');
  const bulat = (v) => v == null ? null : Math.max(0, Math.round(v));
  return { alasan: a, data: a.length ? null : {
    tanggal: t('tanggal'), keyword: t('keyword').slice(0, 80), nama_toko: t('nama_toko').slice(0, 80), nama_produk: t('nama_produk').slice(0, 200),
    harga_normal: hn, harga_jual: hj, diskon_persen: dsk, rating: rt, jumlah_ulasan: bulat(kpAngka(t('jumlah_ulasan'))), terjual: bulat(kpAngka(t('terjual'))),
    varian: t('varian').slice(0, 200) || null, link_produk: t('link_produk').slice(0, 1000), tipe_listing: tipe,
    poin_review: t('poin_review').slice(0, 300) || null, catatan: t('catatan').slice(0, 300) || null,
    kunci: kpKunci(t('link_produk'), t('nama_toko'), t('nama_produk')).slice(0, 300) } };
}
function kpCekTiktok(r) {
  const a = [], t = (k) => String(r[k] ?? '').trim();
  if (!t('tanggal')) a.push('tanggal kosong'); else if (!kpTanggalOk(t('tanggal'))) a.push('tanggal harus YYYY-MM-DD');
  if (!t('link_video')) a.push('link_video kosong'); else if (!/tiktok\.com/i.test(t('link_video'))) a.push('link_video harus link tiktok.com');
  const d = {};
  KP_KOLOM_T.forEach((k) => { d[k] = t(k).slice(0, k === 'link_video' ? 1000 : 300) || null; });
  return { alasan: a, data: a.length ? null : d };
}

/* ---------- tempel dari Excel / CSV ---------- */
function kpUraiTeks(teks) {
  const baris = String(teks || '').replace(/\r/g, '').split('\n').filter((x) => x.trim());
  if (!baris.length) return [];
  const pemisah = baris[0].includes('\t') ? '\t' : (baris[0].split(';').length > baris[0].split(',').length ? ';' : ',');
  const pecah = (s) => {
    if (pemisah === '\t') return s.split('\t');
    const out = []; let cur = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '"' && s[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true; else if (c === pemisah) { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur); return out;
  };
  return baris.map(pecah);
}
function kpBarisDariTeks(teks, kolom) {
  const rows = kpUraiTeks(teks);
  if (!rows.length) return [];
  let head = kolom, mulai = 0;
  const h0 = rows[0].map((x) => x.trim().toLowerCase().replace(/\s+/g, '_'));
  if (h0.includes('tanggal')) { head = h0; mulai = 1; }
  return rows.slice(mulai).map((r, i) => {
    const o = { _baris: i + mulai + 1 };
    head.forEach((k, j) => { o[k] = (r[j] ?? '').trim(); });
    return o;
  });
}

/* ---------- akses & muat data ---------- */
async function kpAkses() {
  const btn = $('#viewKompetitor');
  KP.terima = false;
  if (!Team.connected) { KP.boleh = false; KP.cek = false; KP.data = null; }
  else {
    let { data, error } = await Team.from('oa_kp_akses').select('staff_id,terima_info,tampilan').eq('staff_id', Team.uid).maybeSingle();
    if (error && /tampilan/.test(error.message || '')) ({ data, error } = await Team.from('oa_kp_akses').select('staff_id,terima_info').eq('staff_id', Team.uid).maybeSingle());
    KP.boleh = Team.isManager || (!error && !!data);
    KP.terima = !error && !!data?.terima_info;
    KP.tampilan = !Team.isManager && data?.tampilan === 'konten' ? 'konten' : 'lengkap';
    const c = await Team.from('oa_agent_catatan').select('id').limit(1);
    KP.adaCatatan = !c.error && !!(c.data || []).length;
  }
  KP.cek = true;
  if (btn) btn.hidden = !(KP.boleh || KP.adaCatatan);
  if (!KP.boleh && !KP.adaCatatan && document.body.dataset.view === 'kompetitor') applyView('harian');
  if (document.body.dataset.view === 'kompetitor' || KP.terima || KP.adaCatatan) kpLoad(true);
}

async function kpLoad(force) {
  if (!Team.connected || !(KP.boleh || KP.adaCatatan)) { kpRender(); return; }
  if (KP.loading || (!force && KP.data && Date.now() - KP.at < 20000)) { kpRender(); return; }
  KP.loading = true;
  try {
    const dari = pjTambahHari(pjSenin(), -7 * 16), kosong = Promise.resolve({ data: [] });
    const [s, t, ak, cat] = await Promise.all([
      KP.boleh ? Team.from('oa_kp_shopee').select('*').gte('tanggal', dari).order('tanggal').limit(20000) : kosong,
      KP.boleh ? Team.from('oa_kp_tiktok').select('*').gte('tanggal', dari).order('tanggal').limit(10000) : kosong,
      Team.isManager ? Team.from('oa_kp_akses').select('*') : kosong,
      Team.from('oa_agent_catatan').select('*').order('created_at', { ascending: false }).limit(60)
    ]);
    KP.catatan = cat.error ? [] : (cat.data || []);
    const err = s.error || t.error;
    if (err) throw new Error(/oa_kp_|does not exist|schema cache/i.test(err.message || '')
      ? 'Tabel Data Kompetitor belum ada. Owner perlu menjalankan data-kompetitor.sql (versi 21) di Supabase.' : Team.friendly(err));
    KP.data = { shopee: s.data || [], tiktok: t.data || [], akses: ak.data || [], error: null };
  } catch (e) { KP.data = { error: e.message }; }
  KP.loading = false; KP.at = Date.now();
  kpRender();
  kpCekInfo();
}

/* ---------- info terbaru untuk penerima (mis. Dillah): muncul di bar pengingat + notifikasi Windows ---------- */
const kpKunciLihat = () => 'kp-lihat-' + Team.uid;
function kpInfoCatatan() {
  if (!KP.catatan?.length) return [];
  let lihat = ''; try { lihat = localStorage.getItem('kp-lihat-claude-' + Team.uid) || ''; } catch {}
  const baru = KP.catatan.filter((c) => String(c.created_at) > lihat && ((c.untuk || []).includes(Team.uid) || (Team.isManager && !(c.untuk || []).length)));
  if (!baru.length) return [];
  return [{ id: 'kpclaude:' + baru[0].created_at, lvl: 'sekarang', jenis: 'Catatan Claude', judul: baru.length > 1 ? `${baru.length} catatan baru dari Claude` : baru[0].judul,
    ket: baru.length > 1 ? baru.slice(0, 3).map((c) => c.judul).join(' · ') : String(baru[0].isi).slice(0, 140) + '…', akhir: String(baru[0].created_at), claude: true }];
}
function kpInfoSaya() {
  const cat = kpInfoCatatan();
  if (!KP.terima || !KP.data || KP.data.error) return cat;
  let lihat = ''; try { lihat = localStorage.getItem(kpKunciLihat()) || ''; } catch {}
  const baru = (rows) => rows.filter((r) => r.dibuat_oleh !== Team.uid && String(r.created_at) > lihat);
  const s = baru(KP.data.shopee), t = baru(KP.data.tiktok);
  if (!s.length && !t.length) return cat;
  const daftar = kpDaftarMinggu(), ini = daftar[0], lalu = daftar[1];
  const perub = ini && lalu ? kpPerubahan(ini, lalu) : [];
  const iklan = ini ? kpIklanBaru(ini).length : 0;
  const bagian = [];
  const turun = perub.filter((x) => x.jenis === 'harga turun').length, pb = perub.filter((x) => x.jenis === 'produk baru').length;
  if (turun) bagian.push(`${turun} harga turun`);
  if (pb) bagian.push(`${pb} produk baru`);
  if (iklan) bagian.push(`${iklan} iklan TikTok baru`);
  const akhir = [...s, ...t].map((r) => String(r.created_at)).sort().pop();
  if (KP.tampilan === 'konten') return [...cat, { id: 'kpinfo:' + akhir, lvl: 'sekarang', jenis: 'Info kompetitor', judul: 'Ada ide konten baru',
    ket: `${t.length ? t.length + ' konten/iklan TikTok kompetitor baru dicatat.' : 'Data ulasan kompetitor diperbarui.'} Buka Kompetitor > Ide konten.`, akhir }];
  return [...cat, { id: 'kpinfo:' + akhir, lvl: 'sekarang', jenis: 'Info kompetitor', judul: 'Ada info kompetitor terbaru',
    ket: `Masuk ${s.length ? s.length + ' produk Shopee' : ''}${s.length && t.length ? ' & ' : ''}${t.length ? t.length + ' iklan TikTok' : ''}.` +
      `${bagian.length ? ' Minggu ini: ' + bagian.join(', ') + '.' : ''} Buka laporan & rekomendasi untuk ide konten.`, akhir }];
}
function kpTandaiDilihat() {
  if (!KP.terima || !KP.data || KP.data.error) return;
  const akhir = [...KP.data.shopee, ...KP.data.tiktok].map((r) => String(r.created_at)).sort().pop();
  if (!akhir) return;
  try { localStorage.setItem(kpKunciLihat(), akhir); } catch {}
  if (typeof pwPaint === 'function') setTimeout(pwPaint, 0);
}
function kpCekInfo() {
  if (typeof pwPaint === 'function') pwPaint();
  kpInfoSaya().forEach(kpNotifSekali);
}
function kpNotifSekali(i) {
  const kunci = 'kp-notif-' + (i.claude ? 'c-' : '') + Team.uid;
  let sudah = ''; try { sudah = localStorage.getItem(kunci) || ''; } catch {}
  if (sudah >= i.akhir || typeof Notification === 'undefined') return;
  try { localStorage.setItem(kunci, i.akhir); } catch {}
  try {
    const n = new Notification(i.claude ? 'Olelaa Akun: catatan baru dari Claude' : 'Olelaa Akun: info kompetitor terbaru', { body: (i.claude ? i.judul + '\n' : '') + i.ket });
    n.onclick = () => { window.api?.fokus?.(); KP.tab = i.claude ? 'claude' : 'laporan'; applyView('kompetitor'); try { localStorage.setItem('tampilan', 'kompetitor'); } catch {} kpLoad(true); };
  } catch {}
}

function kpToast(m, ok) {
  const box = kpBox(); let t = box.querySelector('.pj-toast');
  if (!t) { t = node('p', 'pj-toast'); t.setAttribute('role', 'status'); box.prepend(t); }
  t.className = 'pj-toast ' + (ok ? 'ok' : 'form-err'); t.textContent = m;
  clearTimeout(kpToast.t); kpToast.t = setTimeout(() => t.remove(), 5000);
}
const kpErr = (e) => kpToast(/harus|tidak boleh|hanya/i.test(e?.message || '') ? e.message : Team.friendly(e));
const kpBisaUbah = (r) => Team.isManager || (r.dibuat_oleh === Team.uid && Date.now() - new Date(r.created_at).getTime() < 7 * 864e5);

/* ---------- analisa mingguan ---------- */
const kpMingguDari = (tgl) => pjSenin(new Date(tgl + 'T00:00'));
function kpDaftarMinggu() {
  const set = new Set([...(KP.data?.shopee || []), ...(KP.data?.tiktok || [])].map((r) => kpMingguDari(r.tanggal)));
  return [...set].sort().reverse();
}
function kpSnapshot(rows, minggu) {
  const m = new Map();
  rows.filter((r) => kpMingguDari(r.tanggal) === minggu).sort((a, b) => a.tanggal.localeCompare(b.tanggal)).forEach((r) => m.set(r.kunci, r));
  return m;
}
function kpPerubahan(ini, lalu) {
  const S = KP.data.shopee, A = kpSnapshot(S, lalu), B = kpSnapshot(S, ini), out = [];
  const tambah = (jenis, r, sebelum, sesudah, selisih) => out.push({ jenis, r, sebelum, sesudah, selisih });
  B.forEach((b, k) => {
    const a = A.get(k);
    if (!a) return tambah('produk baru', b, null, b.harga_jual, null);
    if (a.harga_jual != null && b.harga_jual != null && +b.harga_jual !== +a.harga_jual) tambah(+b.harga_jual > +a.harga_jual ? 'harga naik' : 'harga turun', b, +a.harga_jual, +b.harga_jual, b.harga_jual - a.harga_jual);
    if (a.terjual != null && b.terjual != null && b.terjual > a.terjual) tambah('terjual bertambah', b, a.terjual, b.terjual, b.terjual - a.terjual);
    if (a.jumlah_ulasan != null && b.jumlah_ulasan != null && b.jumlah_ulasan > a.jumlah_ulasan) tambah('ulasan bertambah', b, a.jumlah_ulasan, b.jumlah_ulasan, b.jumlah_ulasan - a.jumlah_ulasan);
  });
  A.forEach((a, k) => { if (!B.has(k)) tambah('tidak muncul lagi', a, a.harga_jual, null, null); });
  const urut = ['harga turun', 'harga naik', 'produk baru', 'terjual bertambah', 'ulasan bertambah', 'tidak muncul lagi'];
  return out.sort((x, y) => urut.indexOf(x.jenis) - urut.indexOf(y.jenis) || Math.abs(y.selisih || 0) - Math.abs(x.selisih || 0));
}
function kpTiktokMinggu(minggu) {
  const lihat = new Set(), rows = [];
  KP.data.tiktok.slice().sort((a, b) => a.tanggal.localeCompare(b.tanggal) || String(a.created_at).localeCompare(String(b.created_at))).forEach((r) => {
    const k = kpLinkVideo(r.link_video) + '|' + r.tanggal;
    const dup = lihat.has(k); lihat.add(k);
    if (kpMingguDari(r.tanggal) === minggu) rows.push({ ...r, duplikat: dup });
  });
  return rows;
}
function kpIklanBaru(minggu) {
  const pertama = new Map();
  KP.data.tiktok.forEach((r) => { const k = kpLinkVideo(r.link_video), m = kpMingguDari(r.tanggal); if (!pertama.has(k) || m < pertama.get(k)) pertama.set(k, m); });
  const sudah = new Set();
  return kpTiktokMinggu(minggu).filter((r) => { const k = kpLinkVideo(r.link_video); if (r.duplikat || sudah.has(k) || pertama.get(k) !== minggu) return false; sudah.add(k); return true; });
}
const kpHitung = (teks, pola) => Object.entries(pola).map(([k, re]) => [k, teks.filter((t) => re.test(t)).length]).sort((a, b) => b[1] - a[1]);
const kpTop = (arr) => { const m = new Map(); arr.filter(Boolean).forEach((v) => { const k = String(v).toLowerCase(); m.set(k, (m.get(k) || 0) + 1); }); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 5); };
const KP_BAND = [[0, 25e3, '< Rp25rb'], [25e3, 50e3, 'Rp25–50rb'], [50e3, 100e3, 'Rp50–100rb'], [100e3, 200e3, 'Rp100–200rb'], [200e3, Infinity, '> Rp200rb']];
function kpInsight(minggu) {
  const snap = [...kpSnapshot(KP.data.shopee, minggu).values()];
  const tk = kpTiktokMinggu(minggu).filter((r) => !r.duplikat);
  const sum = (a, k) => a.reduce((s, r) => s + (+r[k] || 0), 0);
  const median = (a) => { const x = a.filter((v) => v != null && !isNaN(v)).map(Number).sort((p, q) => p - q); if (!x.length) return null; const h = x.length >> 1; return x.length % 2 ? x[h] : (x[h - 1] + x[h]) / 2; };
  const perKw = new Map(); snap.forEach((r) => { if (!perKw.has(r.keyword)) perKw.set(r.keyword, []); perKw.get(r.keyword).push(r); });
  const keyword = [...perKw].map(([k, a]) => ({ k, n: a.length, terjual: sum(a, 'terjual'), harga: median(a.map((r) => r.harga_jual)), diskon: median(a.map((r) => r.diskon_persen)) }))
    .sort((a, b) => b.terjual - a.terjual);
  const band = KP_BAND.map(([lo, hi, l]) => { const a = snap.filter((r) => r.harga_jual >= lo && r.harga_jual < hi); return { l, n: a.length, terjual: sum(a, 'terjual') }; });
  const adaDiskon = snap.filter((r) => +r.diskon_persen > 0);
  const tipe = ['iklan', 'flash_sale', 'organik', null].map((t) => { const a = snap.filter((r) => (r.tipe_listing || null) === t); return { t: t ? KP_TIPE[t] : KP_BELUM, n: a.length, terjual: sum(a, 'terjual') }; }).filter((x) => x.n);
  const teksReview = snap.map((r) => `${r.poin_review || ''} ${r.catatan || ''}`.toLowerCase());
  const hookTeks = tk.map((r) => `${r.hook_3_detik || ''} ${r.angle || ''} ${r.format || ''}`.toLowerCase());
  const peluangTeks = snap.map((r) => `${r.nama_produk} ${r.varian || ''} ${r.catatan || ''}`.toLowerCase()).concat(tk.map((r) => `${r.hook_3_detik || ''} ${r.offer || ''} ${r.catatan || ''}`.toLowerCase()));
  return {
    snap, tk, keyword, band, tipe,
    pctDiskon: snap.length ? adaDiskon.length / snap.length : 0, medDiskon: median(adaDiskon.map((r) => r.diskon_persen)),
    tema: kpHitung(teksReview, KP_TEMA), hook: kpHitung(hookTeks, KP_HOOK), peluang: kpHitung(peluangTeks, KP_PELUANG),
    angle: kpTop(tk.map((r) => r.angle)), format: kpTop(tk.map((r) => r.format)), offer: kpTop(tk.map((r) => r.offer)), cta: kpTop(tk.map((r) => r.cta)),
    brand: kpTop(tk.map((r) => r.brand)),
    belum: Object.fromEntries(KP_LABEL_T.map((k) => [k, tk.filter((r) => !r[k]).length]))
  };
}
/* Ringkasan 1 menit: tiga kotak bahasa sehari-hari. Detail angka tetap ada di bawah (dilipat). */
function kpRingkas(box, ins, perub, baru, lalu) {
  const rp = (v) => (v == null ? '-' : kpRp(v));
  const wrap = node('section', 'kp-ringkas');
  wrap.setAttribute('aria-label', 'Ringkasan minggu ini');
  const kotak = (judul, isi) => { const d = node('div', 'kp-rk'); d.appendChild(node('h3', '', judul)); isi.forEach((x) => { const p = node('p'); p.appendChild(kpMd(x)); d.appendChild(p); }); wrap.appendChild(d); return d; };

  // 1. Pasar: apa yang paling dibeli orang
  const kw = ins.keyword[0], bb = ins.band.slice().sort((a, b) => b.terjual - a.terjual)[0];
  const pasar = [];
  if (kw) pasar.push(`Paling banyak terjual: pencarian **${kw.k}**, harga tengahnya **${rp(kw.harga)}**.`);
  if (bb && bb.terjual > 0) pasar.push(`Harga yang paling laku: **${bb.l}** per produk.`);
  if (ins.snap.length) pasar.push(`${Math.round(ins.pctDiskon * 100)}% kompetitor pasang diskon${ins.medDiskon == null ? '' : `, rata-rata **${Math.round(ins.medDiskon)}%**`}.`);
  kotak('1. Yang dicari pembeli', pasar.length ? pasar : ['Belum ada data Shopee minggu ini.']);

  // 2. Kompetitor: apa yang berubah dari minggu lalu
  const gerak = [];
  if (!lalu) gerak.push('Belum ada minggu sebelumnya untuk dibandingkan. Muncul minggu depan.');
  else {
    const turun = perub.filter((x) => x.jenis === 'harga turun'), pb = perub.filter((x) => x.jenis === 'produk baru');
    const naik = perub.filter((x) => x.jenis === 'terjual bertambah').sort((a, b) => b.selisih - a.selisih);
    gerak.push(turun.length ? `**${turun.length} produk turun harga**. Terbesar: ${turun[0].r.nama_toko} (${rp(turun[0].sebelum)} jadi ${rp(turun[0].sesudah)}).` : 'Tidak ada kompetitor yang menurunkan harga.');
    if (naik.length) gerak.push(`Paling cepat lakunya: **${naik[0].r.nama_toko}**, bertambah ${kpAngkaTampil(naik[0].selisih)} terjual dalam seminggu.`);
    if (pb.length) gerak.push(`${pb.length} produk baru masuk daftar teratas.`);
  }
  if (ins.tk.length) gerak.push(`Iklan TikTok terpantau: ${ins.tk.length}${baru.length ? `, ${baru.length} di antaranya baru` : ''}.`);
  kotak('2. Gerakan kompetitor', gerak);

  // 3. Tugas minggu ini, sudah dibagi ke orangnya
  const aksi = [];
  if (kw) aksi.push(`**Syahril**: cek judul, stok & iklan untuk pencarian "${kw.k}"${bb && bb.terjual > 0 ? `; pastikan ada produk di harga ${bb.l}` : ''}.`);
  const turun = perub.filter((x) => x.jenis === 'harga turun');
  if (turun.length) aksi.push(`**Syahril**: bandingkan harga kita dengan ${turun[0].r.nama_toko}. Tidak wajib ikut turun; boleh tonjolkan kualitas atau bonus.`);
  if (ins.tema[0]?.[1] > 0) aksi.push(`**Dillah**: buat foto/video yang menjawab hal yang paling sering dibahas pembeli: **${ins.tema[0][0]}**.`);
  if (ins.hook[0]?.[1] > 0) aksi.push(`**Dillah**: coba hook yang jarang dipakai kompetitor: **${ins.hook[ins.hook.length - 1][0]}**, supaya tampil beda.`);
  const kosong = ins.peluang.filter((x) => x[1] === 0).map((x) => x[0]);
  if (ins.snap.length && kosong.length) aksi.push(`**Dillah**: ide konten yang belum dipakai kompetitor: **${kosong.slice(0, 2).join(', ')}**.`);
  kotak('3. Yang kita kerjakan minggu ini', aksi.length ? aksi.slice(0, 4) : ['Data minggu ini belum cukup untuk saran. Jalankan pengambilan data dulu.']);
  box.appendChild(wrap);
}

function kpRekomendasi(ins, perub, baru) {
  const r = [];
  if (ins.keyword[0]) r.push(`Prioritaskan stok, judul, dan iklan untuk keyword **${ins.keyword[0].k}** (terjual terbanyak, harga median ${kpRp(ins.keyword[0].harga)}).`);
  const bb = ins.band.slice().sort((a, b) => b.terjual - a.terjual)[0];
  if (bb && bb.terjual > 0) r.push(`Band harga paling laku: **${bb.l}**. Pastikan minimal satu produk Olelaa ada di band ini.`);
  const turun = perub.filter((x) => x.jenis === 'harga turun');
  if (turun.length) r.push(`${turun.length} produk kompetitor turun harga; terbesar **${turun[0].r.nama_toko} – ${turun[0].r.nama_produk}** (${kpRp(turun[0].sebelum)} → ${kpRp(turun[0].sesudah)}). Cek perlu promo atau cukup tonjolkan kualitas.`);
  const naik = perub.filter((x) => x.jenis === 'terjual bertambah').sort((a, b) => b.selisih - a.selisih);
  if (naik.length) r.push(`Pertumbuhan terjual tercepat: **${naik[0].r.nama_toko} – ${naik[0].r.nama_produk}** (+${kpAngkaTampil(naik[0].selisih)}). Pelajari foto, judul, dan harganya.`);
  const pb = perub.filter((x) => x.jenis === 'produk baru');
  if (pb.length) r.push(`${pb.length} produk baru masuk daftar teratas. Pantau minggu depan apakah bertahan.`);
  if (ins.tema[0]?.[1] > 0) r.push(`Hal yang paling sering dibahas di ulasan: **${ins.tema[0][0]}**. Jadikan poin utama di foto pertama & caption.`);
  if (ins.hook[0]?.[1] > 0) r.push(`Hook TikTok kompetitor paling sering: **${ins.hook[0][0]}**. Uji juga **${ins.hook[ins.hook.length - 1][0]}** yang jarang dipakai supaya tampil beda.`);
  if (baru.length) r.push(`${baru.length} iklan TikTok baru minggu ini. Tonton, dan cek minggu depan mana yang masih tayang (tanda iklannya untung).`);
  const kosong = ins.peluang.filter((x) => x[1] === 0).map((x) => `**${x[0]}**`);
  if (ins.snap.length && kosong.length) r.push(`Peluang konten yang belum digarap kompetitor: ${kosong.join(', ')}.`);
  const ramai = ins.peluang.filter((x) => x[1] >= 2).slice(0, 2).map((x) => x[0]);
  if (ramai.length) r.push(`Sudah ramai dipakai kompetitor: ${ramai.join(', ')}. Masuk hanya kalau punya pembeda.`);
  const belum = ins.tipe.find((x) => x.t === KP_BELUM);
  if (belum) r.push(`${belum.n} produk belum ditandai iklan / flash sale / organik. Lengkapi supaya analisis iklan vs organik akurat.`);
  if (!r.length) r.push('Data minggu ini belum cukup. Isi minimal 20 produk per keyword di tab Isi Shopee.');
  return r;
}

/* ---------- tampilan ---------- */
function kpRender() {
  const box = kpBox(); if (!box) return;
  if (document.body.dataset.view !== 'kompetitor') return;
  const keep = box.querySelector('.pj-toast');
  box.innerHTML = '';
  if (keep) box.appendChild(keep);
  if (!Team.connected) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Hubungkan Mode tim dulu</b>Data kompetitor disimpan lewat Supabase. Klik tombol "Tim" di atas lalu login.'; return; }
  if (!KP.cek) { box.appendChild(node('p', 'team-sum', 'Memeriksa akses...')); return; }
  if (!KP.boleh && !KP.adaCatatan) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Belum punya akses</b>Minta Owner menambahkan kamu di Data Kompetitor > Akses.'; return; }
  if (!KP.data) { box.appendChild(node('p', 'team-sum', 'Memuat data kompetitor...')); if (!KP.loading) kpLoad(true); return; }
  if (KP.data.error) { const e = node('div', 'empty'); e.appendChild(node('b', '', 'Data Kompetitor belum bisa dimuat')); e.append(KP.data.error); box.appendChild(e); return; }
  const tabs = !KP.boleh ? [['claude', 'Catatan Claude']] : KP.tampilan === 'konten' ? [['konten', 'Ide konten'], ['claude', 'Catatan Claude']] : [['laporan', 'Laporan mingguan'], ['claude', 'Catatan Claude'], ['shopee', 'Isi Shopee'], ['tiktok', 'Isi TikTok'], ['otomatis', 'Otomatis']];
  if (Team.isManager) tabs.push(['akses', 'Akses']);
  if (!tabs.some(([k]) => k === KP.tab)) KP.tab = tabs[0][0];
  const seg = node('div', 'seg hj-seg');
  tabs.forEach(([k, t]) => {
    const b = node('button', k === KP.tab ? 'on' : '', t); b.type = 'button'; b.setAttribute('aria-pressed', k === KP.tab);
    b.onclick = () => { KP.tab = k; KP.edit = null; KP.tempel = null; kpRender(); };
    seg.appendChild(b);
  });
  box.appendChild(seg);
  ({ laporan: kpLaporan, konten: kpKonten, shopee: (b) => kpIsi(b, 'shopee'), tiktok: (b) => kpIsi(b, 'tiktok'), akses: kpAksesTab, otomatis: kpOtomatisTab, claude: kpClaudeTab })[KP.tab](box);
}

function kpMd(teks) {   // **tebal** sederhana, aman (tanpa innerHTML dari data)
  const p = node('span');
  String(teks).split(/(\*\*[^*]+\*\*)/).forEach((x) => p.append(/^\*\*/.test(x) ? node('b', '', x.slice(2, -2)) : x));
  return p;
}
function kpTabel(kolom, rows, isi) {
  const w = node('div', 'tbl-wrap'), t = node('table', 'tbl kp-tbl'), th = node('thead'), tr = node('tr');
  kolom.forEach((k) => tr.appendChild(node('th', '', k))); th.appendChild(tr); t.appendChild(th);
  const tb = node('tbody');
  rows.forEach((r) => { const x = node('tr'); isi(r).forEach((v) => { const td = node('td'); if (v instanceof Node) td.appendChild(v); else td.textContent = v ?? '-'; x.appendChild(td); }); tb.appendChild(x); });
  t.appendChild(tb); w.appendChild(t); return w;
}
function kpLink(url, teks) {
  if (!url) return '-';
  const a = node('a', '', teks || 'Buka'); a.href = '#';
  a.onclick = (e) => { e.preventDefault(); if (/^https:\/\/([a-z0-9-]+\.)*(shopee\.co\.id|tiktok\.com)\//i.test(url)) window.open(url, '_blank'); };
  return a;
}
function kpDaftar(box, judul, pasangan, fmt = (v) => v) {
  const d = node('div', 'kp-kartu'); d.appendChild(node('h4', '', judul));
  if (!pasangan.length || pasangan.every((x) => !x[1])) d.appendChild(node('small', 'muted', 'Belum ada data.'));
  else { const ul = node('ul', 'kp-bar'); const max = Math.max(...pasangan.map((x) => x[1]), 1);
    pasangan.forEach(([k, v]) => { const li = node('li'); li.appendChild(node('span', '', k)); const b = node('i'); b.style.width = (v / max * 100) + '%'; li.appendChild(b); li.appendChild(node('b', '', fmt(v))); ul.appendChild(li); });
    d.appendChild(ul); }
  box.appendChild(d);
}

function kpLaporan(box) {
  kpTandaiDilihat();
  const daftar = kpDaftarMinggu();
  if (!daftar.length) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Belum ada data</b>Mulai dari tab Isi Shopee dan Isi TikTok. Laporan muncul otomatis.'; return; }
  if (!daftar.includes(KP.minggu)) KP.minggu = daftar[0];
  const ini = KP.minggu, lalu = daftar[daftar.indexOf(ini) + 1] || null;
  const head = node('div', 'hj-head'), ht = node('div');
  ht.appendChild(node('h2', '', 'Laporan kompetitor mingguan'));
  ht.appendChild(node('p', 'team-sum', lalu ? `Minggu ${kpTglTeks(ini)} dibanding minggu ${kpTglTeks(lalu)}` : `Minggu ${kpTglTeks(ini)} (belum ada minggu sebelumnya untuk dibandingkan)`));
  head.appendChild(ht);
  const sel = node('select'); sel.setAttribute('aria-label', 'Pilih minggu');
  daftar.forEach((m) => sel.appendChild(new Option('Minggu ' + kpTglTeks(m), m))); sel.value = ini;
  sel.onchange = () => { KP.minggu = sel.value; kpRender(); };
  head.appendChild(sel); box.appendChild(head);

  const ins = kpInsight(ini), perub = lalu ? kpPerubahan(ini, lalu) : [], baru = kpIklanBaru(ini);
  const dup = kpTiktokMinggu(ini).filter((r) => r.duplikat).length;
  kpRingkas(box, ins, perub, baru, lalu);
  // semua angka & tabel di bawah ini disembunyikan dulu; dibuka kalau mau lihat rinciannya
  const det = node('details', 'kp-detail');
  det.appendChild(node('summary', '', 'Lihat detail lengkap (angka, tabel perubahan, sumber data)'));
  box.appendChild(det);
  box = det;
  const kpi = node('div', 'kp-kpi');
  [['Produk Shopee', ins.snap.length], ['Toko', new Set(ins.snap.map((r) => r.nama_toko)).size], ['Iklan TikTok', ins.tk.length],
    ['Harga turun', perub.filter((x) => x.jenis === 'harga turun').length], ['Produk baru', perub.filter((x) => x.jenis === 'produk baru').length], ['Iklan baru', baru.length]]
    .forEach(([k, v]) => { const d = node('div'); d.appendChild(node('small', '', k)); d.appendChild(node('b', '', String(v))); kpi.appendChild(d); });
  box.appendChild(kpi);

  box.appendChild(node('h3', 'kp-h', 'Rekomendasi mingguan'));
  const ol = node('ol', 'kp-rek'); kpRekomendasi(ins, perub, baru).forEach((x) => { const li = node('li'); li.appendChild(kpMd(x)); ol.appendChild(li); }); box.appendChild(ol);

  box.appendChild(node('h3', 'kp-h', 'Perubahan minggu ini'));
  if (!lalu) box.appendChild(node('p', 'team-sum', 'Perubahan muncul setelah data minggu depan diisi.'));
  else if (!perub.length) box.appendChild(node('p', 'team-sum', 'Tidak ada perubahan harga, produk, terjual, atau ulasan.'));
  else box.appendChild(kpTabel(['Perubahan', 'Keyword', 'Toko', 'Produk', 'Sebelum', 'Sesudah', 'Selisih', 'Link'], perub.slice(0, 60), (x) => {
    const uang = !['terjual bertambah', 'ulasan bertambah'].includes(x.jenis), f = uang ? kpRp : kpAngkaTampil;
    const sel = x.selisih == null ? '-' : (x.selisih > 0 ? '+' : '') + (uang ? kpRp(x.selisih) : kpAngkaTampil(x.selisih));
    return [node('span', 'kp-jenis ' + x.jenis.replace(/\s/g, '-'), x.jenis), x.r.keyword, x.r.nama_toko, x.r.nama_produk, x.sebelum == null ? '-' : f(x.sebelum), x.sesudah == null ? '-' : f(x.sesudah), sel, kpLink(x.r.link_produk)];
  }));

  box.appendChild(node('h3', 'kp-h', `Iklan TikTok baru (${baru.length})`));
  if (baru.length) box.appendChild(kpTabel(['Tanggal', 'Brand', 'Hook 3 detik', 'Angle', 'Format', 'Offer', 'CTA', 'Video'], baru, (r) =>
    [kpTglTeks(r.tanggal), r.brand || r.nama_toko || '-', r.hook_3_detik || KP_BELUM, r.angle || KP_BELUM, r.format || KP_BELUM, r.offer || KP_BELUM, r.cta || KP_BELUM, kpLink(r.link_video, 'Tonton')]));

  box.appendChild(node('h3', 'kp-h', 'Insight berbasis data manual'));
  const g = node('div', 'kp-grid');
  kpDaftar(g, 'Keyword: total terjual', ins.keyword.map((x) => [`${x.k} (${x.n} produk, median ${kpRp(x.harga)})`, x.terjual]), kpAngkaTampil);
  kpDaftar(g, 'Band harga: total terjual', ins.band.map((x) => [`${x.l} (${x.n} produk)`, x.terjual]), kpAngkaTampil);
  kpDaftar(g, 'Iklan vs flash sale vs organik: terjual', ins.tipe.map((x) => [`${x.t} (${x.n} produk)`, x.terjual]), kpAngkaTampil);
  kpDaftar(g, 'Tema ulasan yang sering disebut', ins.tema);
  kpDaftar(g, 'Jenis hook TikTok', ins.hook);
  kpDaftar(g, 'Peluang konten (disebut kompetitor)', ins.peluang);
  [['Angle', ins.angle], ['Format', ins.format], ['Penawaran', ins.offer], ['CTA', ins.cta], ['Brand paling sering beriklan', ins.brand]].forEach(([j, a]) => kpDaftar(g, j, a));
  box.appendChild(g);
  if (ins.snap.length) box.appendChild(node('p', 'team-sum', `${Math.round(ins.pctDiskon * 100)}% produk memasang diskon; diskon median ${ins.medDiskon == null ? '-' : Math.round(ins.medDiskon) + '%'}.`));

  box.appendChild(node('h3', 'kp-h', 'Kualitas data & keterbatasan'));
  const ul = node('ul', 'kp-cat');
  const kosong = Object.entries(ins.belum).filter(([, v]) => v).map(([k, v]) => `${k} (${v})`);
  if (kosong.length) ul.appendChild(node('li', '', `Kolom iklan TikTok yang belum diisi: ${kosong.join(', ')}.`));
  if (dup) ul.appendChild(node('li', '', `${dup} iklan TikTok tercatat dua kali (link & tanggal sama). Ditandai, tidak dihapus.`));
  ['Data diambil dari halaman pencarian Shopee & TikTok pada hari pengambilan (otomatis dengan akun riset, atau diisi admin). Angka terjual dan harga bisa berubah setelahnya.',
    'Produk/iklan yang tidak muncul di halaman pencarian tidak ikut terhitung.'].forEach((x) => ul.appendChild(node('li', '', x)));
  box.appendChild(ul);
}

/* ---------- tampilan "Ide konten" (untuk tim konten: tanpa harga & data Shopee) ---------- */
function kpKonten(box) {
  kpTandaiDilihat();
  const daftar = kpDaftarMinggu().filter((m) => kpTiktokMinggu(m).length || kpSnapshot(KP.data.shopee, m).size);
  if (!daftar.length) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Belum ada data</b>Ide konten muncul setelah admin mengisi data kompetitor minggu ini.'; return; }
  if (!daftar.includes(KP.minggu)) KP.minggu = daftar[0];
  const ini = KP.minggu;
  const head = node('div', 'hj-head'), ht = node('div');
  ht.appendChild(node('h2', '', 'Ide konten dari kompetitor'));
  ht.appendChild(node('p', 'team-sum', `Minggu ${kpTglTeks(ini)}. Contoh konten kompetitor dan hal yang sering dibahas pembeli, untuk bahan video & caption Olelaa.`));
  head.appendChild(ht);
  const sel = node('select'); sel.setAttribute('aria-label', 'Pilih minggu');
  daftar.forEach((m) => sel.appendChild(new Option('Minggu ' + kpTglTeks(m), m))); sel.value = ini;
  sel.onchange = () => { KP.minggu = sel.value; kpRender(); };
  head.appendChild(sel); box.appendChild(head);

  const ins = kpInsight(ini), baru = new Set(kpIklanBaru(ini).map((r) => r.id));
  const ide = [];
  if (ins.hook[0]?.[1] > 0) ide.push(`Hook yang paling sering dipakai kompetitor: **${ins.hook[0][0]}**. Coba juga **${ins.hook[ins.hook.length - 1][0]}** yang jarang dipakai supaya tampil beda.`);
  if (ins.tema[0]?.[1] > 0) ide.push(`Pembeli paling sering membahas **${ins.tema[0][0]}**. Tunjukkan ini di 3 detik pertama video dan di caption.`);
  const kosong = ins.peluang.filter((x) => x[1] === 0).map((x) => `**${x[0]}**`);
  if (kosong.length && (ins.snap.length || ins.tk.length)) ide.push(`Topik yang belum digarap kompetitor: ${kosong.join(', ')}.`);
  if (baru.size) ide.push(`${baru.size} iklan TikTok baru minggu ini (ditandai "baru" di tabel). Tonton dan catat apa yang bisa ditiru dengan gaya Olelaa.`);
  if (ide.length) {
    box.appendChild(node('h3', 'kp-h', 'Ide minggu ini'));
    const ol = node('ol', 'kp-rek'); ide.forEach((x) => { const li = node('li'); li.appendChild(kpMd(x)); ol.appendChild(li); }); box.appendChild(ol);
  }

  box.appendChild(node('h3', 'kp-h', `Konten & iklan TikTok kompetitor (${ins.tk.length})`));
  if (!ins.tk.length) box.appendChild(node('p', 'team-sum', 'Belum ada iklan TikTok yang dicatat minggu ini.'));
  else {
    // Kolom yang kosong semua minggu ini tidak ditampilkan supaya tabel tidak penuh "belum diisi".
    const kol = [['angle', 'Angle'], ['format', 'Format'], ['cta', 'CTA']].filter(([k]) => ins.tk.some((r) => r[k]));
    box.appendChild(kpTabel(['Brand', 'Hook 3 detik', ...kol.map((x) => x[1]), 'Video'], ins.tk, (r) => {
      const brand = r.brand || r.nama_toko || '-';
      const sel = baru.has(r.id) ? (() => { const sp = node('span'); sp.append(brand + ' '); sp.appendChild(node('small', 'muted', '(baru)')); return sp; })() : brand;
      return [sel, r.hook_3_detik || KP_BELUM, ...kol.map(([k]) => r[k]), kpLink(r.link_video, 'Tonton')];
    }));
  }

  box.appendChild(node('h3', 'kp-h', 'Pola yang sering dipakai'));
  const g = node('div', 'kp-grid');
  [['Jenis hook', ins.hook], ['Angle', ins.angle], ['Format video', ins.format], ['Ajakan (CTA)', ins.cta],
    ['Yang sering dibahas pembeli di ulasan', ins.tema], ['Topik konten (berapa kali dipakai kompetitor)', ins.peluang]]
    .filter(([, a]) => a.some((x) => x[1])).forEach(([j, a]) => kpDaftar(g, j, a));
  if (!g.children.length) g.appendChild(node('p', 'team-sum', 'Belum cukup data minggu ini.'));
  box.appendChild(g);
}

/* ---------- isi data (form + tempel dari Excel) ---------- */
function kpIsi(box, jenis) {
  const sh = jenis === 'shopee', kolom = sh ? KP_KOLOM_S : KP_KOLOM_T;
  const minggu = pjSenin(), rows = (KP.data[jenis] || []).filter((r) => kpMingguDari(r.tanggal) === minggu);
  const head = node('div', 'hj-head'), ht = node('div');
  ht.appendChild(node('h2', '', sh ? 'Isi produk Shopee kompetitor' : 'Isi iklan / konten TikTok kompetitor'));
  ht.appendChild(node('p', 'team-sum', sh ? 'Setiap Selasa: 20 produk teratas per keyword. Tandai iklan / flash sale / organik, dan tulis hal yang sering disebut di ulasan.'
    : 'Setiap Selasa: minimal 5-10 iklan/konten kompetitor yang relevan dari FYP atau TikTok Creative Center.'));
  head.appendChild(ht); box.appendChild(head);

  if (sh) {
    const prog = node('div', 'pj-tangga');
    KP_KEYWORD.forEach((k) => { const n = new Set(rows.filter((r) => r.keyword === k).map((r) => r.kunci)).size; prog.appendChild(node('span', 'pj-chip' + (n >= 20 ? ' ok' : ''), `${k}: ${n}/20`)); });
    box.appendChild(prog);
  } else box.appendChild(node('div', 'pj-tangga')).appendChild(node('span', 'pj-chip' + (rows.length >= 5 ? ' ok' : ''), `Minggu ini: ${rows.length} iklan (target 5-10)`));

  box.appendChild(kpForm(jenis));
  box.appendChild(kpTempelBox(jenis, kolom));

  box.appendChild(node('h3', 'kp-h', `Data minggu ini (${rows.length})`));
  if (!rows.length) { box.appendChild(node('p', 'team-sum', 'Belum ada.')); return; }
  const aksi = (r) => {
    const w = node('span', 'kp-aksi');
    if (kpBisaUbah(r)) { const b = node('button', 'ghost sm', 'Ubah'); b.type = 'button'; b.onclick = () => { KP.edit = { jenis, row: r }; kpRender(); kpBox().querySelector('.kp-form')?.scrollIntoView({ behavior: 'smooth' }); }; w.appendChild(b); }
    if (Team.isManager) { const b = node('button', 'ghost sm danger', 'Hapus'); b.type = 'button'; b.onclick = () => kpHapus(jenis, r); w.appendChild(b); }
    return w;
  };
  const urut = rows.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  box.appendChild(sh
    ? kpTabel(['Tanggal', 'Keyword', 'Toko', 'Produk', 'Harga', 'Diskon', 'Terjual', 'Tipe', 'Pengisi', ''], urut, (r) => [kpTglTeks(r.tanggal), r.keyword, r.nama_toko, r.nama_produk,
      kpRp(r.harga_jual), r.diskon_persen == null ? '-' : Math.round(r.diskon_persen) + '%', kpAngkaTampil(r.terjual), r.tipe_listing ? KP_TIPE[r.tipe_listing] : KP_BELUM, pjNama(r.dibuat_oleh), aksi(r)])
    : kpTabel(['Tanggal', 'Brand', 'Hook 3 detik', 'Format', 'Offer', 'Video', 'Pengisi', ''], urut, (r) => [kpTglTeks(r.tanggal), r.brand || r.nama_toko || '-', r.hook_3_detik || KP_BELUM,
      r.format || KP_BELUM, r.offer || KP_BELUM, kpLink(r.link_video, 'Tonton'), pjNama(r.dibuat_oleh), aksi(r)]));
}

const KP_FIELD = {
  tanggal: ['Tanggal', 'date'], keyword: ['Keyword'], nama_toko: ['Nama toko'], nama_produk: ['Nama produk'], harga_normal: ['Harga normal / coret', 'text', 'mis. 150000 (boleh kosong)'],
  harga_jual: ['Harga jual', 'text', 'mis. 89000'], diskon_persen: ['Diskon %', 'text', 'kosong = dihitung otomatis'], rating: ['Rating', 'text', '0-5'], jumlah_ulasan: ['Jumlah ulasan', 'text', 'mis. 320 atau 1,2RB'],
  terjual: ['Terjual', 'text', 'mis. 1200 atau 10RB+'], varian: ['Varian', 'text', 'mis. 10m'], link_produk: ['Link produk Shopee', 'url'], tipe_listing: ['Tipe listing'],
  poin_review: ['Poin ulasan', 'text', 'mis. mudah dipasang; lem kuat; tipis'], catatan: ['Catatan', 'text', 'mis. promo gratis ongkir'],
  brand: ['Brand'], link_video: ['Link video TikTok', 'url'], hook_3_detik: ['Hook 3 detik pertama', 'text', 'kalimat / adegan pembuka'], angle: ['Angle', 'text', 'mis. transformasi ruangan'],
  format: ['Format', 'text', 'mis. UGC before-after, tutorial pasang'], offer: ['Offer', 'text', 'mis. diskon 40% + gratis ongkir'], cta: ['CTA', 'text', 'mis. cek keranjang kuning']
};
function kpForm(jenis) {
  const sh = jenis === 'shopee', kolom = sh ? KP_KOLOM_S : KP_KOLOM_T;
  const edit = KP.edit?.jenis === jenis ? KP.edit.row : null;
  const ingat = (() => { try { return JSON.parse(sessionStorage.getItem('kp-ingat-' + jenis) || '{}'); } catch { return {}; } })();
  const f = node('form', 'hj-form kp-form'); f.noValidate = true;
  f.appendChild(node('b', '', edit ? 'Ubah data' : 'Tambah satu per satu'));
  const grid = node('div', 'kp-fields');
  const nilai = (k) => edit ? (edit[k] ?? '') : (['tanggal', 'keyword'].includes(k) ? (ingat[k] || (k === 'tanggal' ? pjTgl(new Date()) : '')) : '');
  kolom.forEach((k) => {
    const [label, type = 'text', ph] = KP_FIELD[k];
    const l = node('label', 'kp-f'); l.appendChild(node('span', '', label));
    let inp;
    if (k === 'tipe_listing') { inp = node('select'); inp.appendChild(new Option('(belum ditandai)', '')); Object.entries(KP_TIPE).forEach(([v, t]) => inp.appendChild(new Option(t, v))); }
    else if (k === 'keyword') { inp = node('input'); inp.setAttribute('list', 'kpKw-' + jenis); const dl = node('datalist'); dl.id = 'kpKw-' + jenis; KP_KEYWORD.forEach((x) => dl.appendChild(new Option(x))); l.appendChild(dl); }
    else { inp = node('input'); inp.type = type === 'url' ? 'text' : type; if (ph) inp.placeholder = ph; }
    inp.name = k; inp.value = nilai(k) ?? '';
    l.appendChild(inp); grid.appendChild(l);
  });
  f.appendChild(grid);
  const err = node('p', 'form-err'); err.hidden = true; f.appendChild(err);
  const bar = node('div', 'kp-aksi');
  const simpan = node('button', 'primary sm', edit ? 'Simpan perubahan' : 'Simpan & isi berikutnya'); simpan.type = 'submit'; bar.appendChild(simpan);
  if (edit) { const b = node('button', 'ghost sm', 'Batal'); b.type = 'button'; b.onclick = () => { KP.edit = null; kpRender(); }; bar.appendChild(b); }
  f.appendChild(bar);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const r = Object.fromEntries(kolom.map((k) => [k, f.elements[k].value]));
    const c = sh ? kpCekShopee(r) : kpCekTiktok(r);
    if (c.alasan.length) { err.hidden = false; err.textContent = 'Belum bisa disimpan: ' + c.alasan.join('; ') + '.'; return; }
    simpan.disabled = true;
    try {
      const tabel = sh ? 'oa_kp_shopee' : 'oa_kp_tiktok';
      const q = edit ? Team.from(tabel).update({ ...c.data, updated_at: new Date().toISOString() }).eq('id', edit.id)
        : sh ? Team.from(tabel).upsert({ ...c.data, dibuat_oleh: Team.uid }, { onConflict: 'tanggal,kunci' }) : Team.from(tabel).insert({ ...c.data, dibuat_oleh: Team.uid });
      const { error } = await q;
      if (error) throw error;
      try { sessionStorage.setItem('kp-ingat-' + jenis, JSON.stringify({ tanggal: c.data.tanggal, keyword: c.data.keyword })); } catch {}
      KP.edit = null;
      kpToast(edit ? 'Perubahan tersimpan.' : 'Tersimpan. Lanjut isi berikutnya.', true);
      await kpLoad(true);
      kpBox().querySelector('.kp-form input[name="nama_toko"], .kp-form input[name="brand"]')?.focus();
    } catch (x) { kpErr(x); simpan.disabled = false; }
  };
  return f;
}

function kpTempelBox(jenis, kolom) {
  const sh = jenis === 'shopee';
  const d = node('details', 'kp-tempel'); if (KP.tempel?.jenis === jenis) d.open = true;
  d.appendChild(node('summary', '', 'Tempel banyak baris sekaligus dari Excel'));
  d.appendChild(node('p', 'team-sum', 'Di Excel, buat kolom dengan urutan di bawah (baris pertama boleh judul kolom). Blok semua baris, Ctrl+C, lalu tempel di kotak ini. Baris yang salah tidak disimpan dan ditampilkan alasannya.'));
  const urutan = node('code', 'kp-kolom', kolom.join('  |  ')); d.appendChild(urutan);
  const salin = node('button', 'ghost sm', 'Salin judul kolom'); salin.type = 'button';
  salin.onclick = async () => { try { await navigator.clipboard.writeText(kolom.join('\t')); kpToast('Judul kolom tersalin. Tempel di baris 1 Excel.', true); } catch { kpToast('Gagal menyalin.'); } };
  const contoh = node('button', 'ghost sm', 'Salin contoh terisi'); contoh.type = 'button';
  contoh.onclick = async () => {
    const c = sh ? ['2026-11-09', 'wallpaper dinding 10 meter', 'Toko A', 'Wallpaper 3D batu', '150000', '89000', '41', '4.8', '320', '1200', '10m', 'https://shopee.co.id/produk-i.123.456', 'organik', 'mudah dipasang; lem kuat', 'promo gratis ongkir']
      : ['2026-11-09', 'Brand X', 'Toko X', 'wallpaper dinding', 'https://www.tiktok.com/@akun/video/123', 'Rumah terasa mewah tanpa renovasi', 'transformasi ruangan', 'UGC before-after', 'Diskon 40% + gratis ongkir', 'Cek keranjang kuning', 'Iklan muncul di FYP'];
    try { await navigator.clipboard.writeText(kolom.join('\t') + '\n' + c.join('\t')); kpToast('Contoh tersalin. Tempel di Excel untuk melihat bentuknya.', true); } catch { kpToast('Gagal menyalin.'); }
  };
  const bar = node('div', 'kp-aksi'); bar.append(salin, contoh); d.appendChild(bar);
  const ta = node('textarea'); ta.rows = 6; ta.placeholder = 'Tempel di sini (Ctrl+V)'; ta.value = KP.tempel?.jenis === jenis ? KP.tempel.teks : ''; d.appendChild(ta);
  const cek = node('button', 'primary sm', 'Periksa'); cek.type = 'button'; d.appendChild(cek);
  const hasil = node('div'); d.appendChild(hasil);
  const periksa = () => {
    hasil.innerHTML = '';
    const rows = kpBarisDariTeks(ta.value, kolom);
    const ok = [], salah = [];
    rows.forEach((r) => { const c = sh ? kpCekShopee(r) : kpCekTiktok(r); (c.alasan.length ? salah : ok).push({ r, c }); });
    KP.tempel = { jenis, teks: ta.value };
    if (!rows.length) { hasil.appendChild(node('p', 'form-err', 'Belum ada baris yang ditempel.')); return; }
    hasil.appendChild(node('p', 'team-sum', `${ok.length} baris benar, ${salah.length} baris perlu diperbaiki.`));
    if (salah.length) hasil.appendChild(kpTabel(['Baris', 'Alasan', sh ? 'Produk' : 'Link'], salah, ({ r, c }) => [String(r._baris), c.alasan.join('; '), sh ? r.nama_produk || '-' : r.link_video || '-']));
    if (ok.length) {
      const b = node('button', 'primary sm', `Simpan ${ok.length} baris yang benar`); b.type = 'button';
      b.onclick = async () => {
        b.disabled = true;
        try {
          let data = ok.map(({ c }) => ({ ...c.data, dibuat_oleh: Team.uid }));
          if (sh) { const m = new Map(); data.forEach((x) => m.set(x.tanggal + '|' + x.kunci, x)); data = [...m.values()]; }   // baris kembar: pakai yang terakhir
          for (let i = 0; i < data.length; i += 200) {
            const part = data.slice(i, i + 200);
            const { error } = sh ? await Team.from('oa_kp_shopee').upsert(part, { onConflict: 'tanggal,kunci' }) : await Team.from('oa_kp_tiktok').insert(part);
            if (error) throw error;
          }
          KP.tempel = salah.length ? { jenis, teks: [kolom.join('\t'), ...salah.map(({ r }) => kolom.map((k) => r[k] ?? '').join('\t'))].join('\n') } : null;
          kpToast(`${data.length} baris tersimpan.${salah.length ? ` ${salah.length} baris yang salah tetap di kotak untuk diperbaiki.` : ''}`, true);
          await kpLoad(true);
        } catch (x) { kpErr(x); b.disabled = false; }
      };
      hasil.appendChild(b);
    }
  };
  cek.onclick = periksa;
  if (KP.tempel?.jenis === jenis && KP.tempel.teks) setTimeout(periksa, 0);
  return d;
}

async function kpHapus(jenis, r) {
  if (!Team.isManager) return;
  const nama = jenis === 'shopee' ? `${r.nama_toko} – ${r.nama_produk}` : (r.brand || r.link_video);
  if (!confirm(`Hapus data ini permanen?\n${nama} (${kpTglTeks(r.tanggal)})\n\nData yang dihapus tidak bisa dikembalikan.`)) return;
  const { error } = await Team.from(jenis === 'shopee' ? 'oa_kp_shopee' : 'oa_kp_tiktok').delete().eq('id', r.id);
  if (error) return kpErr(error);
  kpToast('Data dihapus.', true); kpLoad(true);
}

/* ---------- akses (Owner/Ketua) ---------- */
function kpAksesTab(box) {
  box.appendChild(node('h2', 'kp-h', 'Siapa yang boleh mengisi & melihat Data Kompetitor'));
  box.appendChild(node('p', 'team-sum', 'Yang diberi akses bisa mengisi data, membetulkan data 7 hari terakhir, dan melihat laporan & rekomendasi. Tidak bisa menghapus data. Owner & Ketua selalu punya akses. "Kirim info terbaru": orang ini dapat pemberitahuan setiap ada data kompetitor baru. "Ide konten saja": hanya melihat contoh konten TikTok kompetitor & hal yang dibahas pembeli, tanpa harga dan tanpa form isi data.'));
  const punya = new Set((KP.data.akses || []).map((a) => a.staff_id));
  const terima = new Set((KP.data.akses || []).filter((a) => a.terima_info).map((a) => a.staff_id));
  const ul = node('ul', 'hj-list');
  [...Team.staff.values()].filter((s) => s.peran !== 'owner' && s.peran !== 'ketua').sort((a, b) => String(a.nama).localeCompare(String(b.nama))).forEach((s) => {
    const li = node('li', 'hj-item'), row = node('div', 'hj-row');
    const cb = node('input'); cb.type = 'checkbox'; cb.checked = punya.has(s.user_id); cb.id = 'kpak-' + s.user_id;
    const lb = node('label', 'hj-tx'); lb.htmlFor = cb.id; lb.appendChild(node('b', '', s.nama || 'Staff')); lb.appendChild(node('small', '', s.divisi || ''));
    cb.onchange = async () => {
      cb.disabled = true;
      const { error } = cb.checked ? await Team.from('oa_kp_akses').insert({ staff_id: s.user_id, ditambah_oleh: Team.uid })
        : await Team.from('oa_kp_akses').delete().eq('staff_id', s.user_id);
      cb.disabled = false;
      if (error) { cb.checked = !cb.checked; return kpErr(error); }
      kpToast(cb.checked ? `${s.nama} sekarang punya akses.` : `Akses ${s.nama} dicabut (data isiannya tetap ada).`, true); kpLoad(true);
    };
    const ti = node('label', 'label inline kp-terima'); const tc = node('input'); tc.type = 'checkbox'; tc.checked = terima.has(s.user_id); tc.disabled = !punya.has(s.user_id);
    ti.append(tc, 'Kirim info terbaru');
    tc.onchange = async () => {
      tc.disabled = true;
      const { error } = await Team.from('oa_kp_akses').update({ terima_info: tc.checked }).eq('staff_id', s.user_id);
      tc.disabled = false;
      if (error) { tc.checked = !tc.checked; return kpErr(error); }
      kpToast(tc.checked ? `${s.nama} akan dapat pemberitahuan info kompetitor terbaru.` : `${s.nama} tidak lagi dapat pemberitahuan.`, true); kpLoad(true);
    };
    const tl = node('label', 'label inline'); const ts = node('select'); ts.disabled = !punya.has(s.user_id);
    ts.setAttribute('aria-label', 'Tampilan untuk ' + (s.nama || 'staff'));
    ts.append(new Option('Tampilan lengkap', 'lengkap'), new Option('Ide konten saja', 'konten'));
    ts.value = (KP.data.akses || []).find((a) => a.staff_id === s.user_id)?.tampilan || 'lengkap';
    tl.appendChild(ts);
    ts.onchange = async () => {
      ts.disabled = true;
      const { error } = await Team.from('oa_kp_akses').update({ tampilan: ts.value }).eq('staff_id', s.user_id);
      ts.disabled = false;
      if (error) return kpErr(error);
      kpToast(ts.value === 'konten' ? `${s.nama} hanya melihat Ide konten (data tetap tersimpan).` : `${s.nama} melihat tampilan lengkap.`, true); kpLoad(true);
    };
    row.append(cb, lb, ti, tl); li.appendChild(row); ul.appendChild(li);
  });
  box.appendChild(ul);
}

$('#viewSeg').addEventListener('click', (e) => { if (e.target.closest('[data-v="kompetitor"]')) kpLoad(true); });
setInterval(() => { if (Team.connected && KP.boleh && document.body.dataset.view === 'kompetitor' && KP.tab === 'laporan' && !document.querySelector('#kompetitor :focus')) kpLoad(); }, 120000);
// penerima info: cek data baru setiap 10 menit walaupun tab Kompetitor tidak dibuka
setInterval(() => { if (Team.connected && (KP.terima || KP.adaCatatan || Team.isManager) && !document.querySelector('#kompetitor :focus')) kpLoad(true); }, 600000);
if (document.body.dataset.view === 'kompetitor') setTimeout(() => kpRender(), 1500);

/* ---------- Otomatis: ambil data Shopee & TikTok pakai akun riset yang sudah login di laptop ini ----------
  - Bapak/admin login SENDIRI sekali di jendela "Riset kompetitor" (tombol Login akun riset). Password tidak disimpan aplikasi.
  - Program membuka halaman pencarian satu per satu dengan jeda, maksimal sekian halaman per hari, dan berhenti
    kalau Shopee/TikTok minta login atau verifikasi (tidak diakali).
  - Jadwal berjalan di laptop ini selama Olelaa Akun terbuka. */
const KP_TT_INDUSTRI = [[21000000000, 'Home Improvement'], [18000000000, 'Household Products']];
const KP_AUTO_DEF = { ttIndustri: true, aktif: false, hari: 2, jam: '13:00', keywords: KP_KEYWORD.join('\n'), shopee: true, tiktok: true, halaman: 1, perKeyword: 20, jeda: 12, kuota: 40, namaToko: 5 };
const KPA = { jalan: false, stop: false, log: [], terakhir: null };
function kpAutoCfg() {
  try {
    const c = { ...KP_AUTO_DEF, ...JSON.parse(localStorage.getItem('kp-auto') || '{}') };
    // sekali saja: jadwal lama Senin dipindah ke Selasa (isi data kompetitor sekarang hari Selasa)
    if (!localStorage.getItem('kp-auto-selasa')) {
      localStorage.setItem('kp-auto-selasa', '1');
      if (Number(c.hari) === 1) { c.hari = 2; localStorage.setItem('kp-auto', JSON.stringify(c)); }
    }
    return c;
  } catch { return { ...KP_AUTO_DEF }; }
}
function kpAutoSimpan(c) { try { localStorage.setItem('kp-auto', JSON.stringify(c)); } catch {} }
function kpAutoInfo() { try { return JSON.parse(localStorage.getItem('kp-auto-info') || '{}'); } catch { return {}; } }
function kpAutoInfoSet(o) { try { localStorage.setItem('kp-auto-info', JSON.stringify({ ...kpAutoInfo(), ...o })); } catch {} }
function kpKuotaPakai(n) {
  const hari = pjTgl(new Date()), i = kpAutoInfo();
  const pakai = i.kuotaHari === hari ? (i.kuota || 0) : 0;
  if (n) kpAutoInfoSet({ kuotaHari: hari, kuota: pakai + n });
  return pakai + (n || 0);
}
function kpTokoCache() { try { return JSON.parse(localStorage.getItem('kp-toko') || '{}'); } catch { return {}; } }
function kpLog(teks, jenis) {
  KPA.log.unshift({ t: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }), teks, jenis });
  KPA.log = KPA.log.slice(0, 60);
  const ul = document.getElementById('kpAutoLog'); if (ul) kpLogPaint(ul);
}
function kpLogPaint(ul) {
  ul.innerHTML = '';
  if (!KPA.log.length) { ul.appendChild(node('li', 'muted', 'Belum ada catatan.')); return; }
  KPA.log.forEach((l) => ul.appendChild(node('li', l.jenis || '', `${l.t}  ${l.teks}`)));
}
const kpTidur = (detik) => new Promise((r) => { const akhir = Date.now() + detik * 1000; const cek = () => (KPA.stop || Date.now() >= akhir) ? r() : setTimeout(cek, 300); cek(); });

async function kpAutoJalan(sebab) {
  if (KPA.jalan || !Team.connected || !KP.boleh) return;
  if (!window.api?.risetCari) { kpLog('Fitur ini butuh Olelaa Akun versi terbaru.', 'form-err'); return; }
  const c = kpAutoCfg(), hari = pjTgl(new Date());
  const kws = c.keywords.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 10);
  if (!kws.length) { kpLog('Daftar keyword kosong.', 'form-err'); return; }
  KPA.jalan = true; KPA.stop = false; kpRender();
  kpLog(`Mulai (${sebab}). ${kws.length} keyword.`);
  if (!KP.data) await kpLoad(true);
  let totalS = 0, totalT = 0, berhenti = '';
  const diagIklan = { data: 0, kartu: 0, halaman: 0 };
  const sisaKuota = () => c.kuota - kpKuotaPakai(0);
  const toko = kpTokoCache();
  try {
    // ---- Shopee, tahap 1: cari semua keyword dulu (supaya kuota tidak habis untuk cek nama toko)
    const hasilKw = [];
    for (const kw of c.shopee ? kws : []) {
      if (KPA.stop) break;
      const items = [];
      for (let h = 0; h < c.halaman && items.length < c.perKeyword; h++) {
        if (sisaKuota() <= ((c.tiktok ? kws.length : 0) + (c.ttIndustri ? KP_TT_INDUSTRI.length : 0))) { berhenti = `Kuota harian ${c.kuota} halaman tercapai.`; break; }
        kpLog(`Shopee "${kw}" halaman ${h + 1}...`);
        kpKuotaPakai(1);
        const r = await window.api.risetCari({ platform: 'shopee', keyword: kw, halaman: h });
        if (!r.ok) { kpLog(r.pesan, 'form-err'); if (r.blokir) berhenti = r.pesan; break; }
        items.push(...r.items.filter((x) => !items.some((y) => y.url === x.url)));
        if (r.diag) {
          kpLog(`  terbaca ${r.items.length} produk (data ${r.diag.api}, kartu ${r.diag.kartu}); iklan terdeteksi: data ${r.diag.iklanApi ?? '-'}, kartu ${r.diag.iklanKartu ?? '-'}${r.diag.kunciIklan?.length ? ` (kolom: ${r.diag.kunciIklan.join(', ')})` : ''}.`);
          if (r.items.length < c.perKeyword) kpLog(`  Jalur: ${(r.diag.jalur || []).join(', ') || '-'}`);
          diagIklan.data += r.diag.iklanApi || 0; diagIklan.kartu += r.diag.iklanKartu || 0; diagIklan.halaman += 1;
        }
        await kpTidur(c.jeda + Math.random() * 4);
      }
      hasilKw.push([kw, items.slice(0, c.perKeyword)]);
      if (berhenti) break;
    }
    // tahap 2: nama toko dari hasil pencarian / ingatan laptop ini, sisanya dicek di halaman toko selama kuota masih ada
    const semua = hasilKw.flatMap(([, it]) => it);
    semua.forEach((x) => { if (x.toko && x.shopid) toko[x.shopid] = x.toko; else if (x.shopid && toko[x.shopid]) x.toko = toko[x.shopid]; });
    const perluCek = [...new Set(semua.filter((x) => !x.toko && x.shopid).map((x) => String(x.shopid)))];
    const batasCek = Math.min(perluCek.length, c.namaToko * Math.max(1, hasilKw.length), Math.max(0, sisaKuota() - ((c.tiktok ? kws.length : 0) + (c.ttIndustri ? KP_TT_INDUSTRI.length : 0))));
    if (perluCek.length) kpLog(`Cek nama ${batasCek} dari ${perluCek.length} toko yang belum dikenal...`);
    for (const id of perluCek.slice(0, batasCek)) {
      if (KPA.stop) break;
      kpKuotaPakai(1);
      const r = await window.api.risetCari({ platform: 'toko', shopid: id });
      if (r.ok && r.nama) toko[id] = r.nama;
      await kpTidur(Math.max(6, c.jeda / 2) + Math.random() * 3);
    }
    try { localStorage.setItem('kp-toko', JSON.stringify(toko)); } catch {}
    // tahap 3: simpan
    for (const [kw, top] of hasilKw) {
      top.forEach((x) => { if (!x.toko) x.toko = (x.shopid && toko[x.shopid]) || (x.shopid ? `Toko ${x.shopid}` : 'Toko (belum terbaca)'); });
      const rows = [];
      top.forEach((x) => {
        const ck = kpCekShopee({ tanggal: hari, keyword: kw, nama_toko: x.toko, nama_produk: x.nama, harga_normal: x.harga_normal ?? '', harga_jual: x.harga ?? '',
          rating: x.rating ?? '', jumlah_ulasan: x.ulasan ?? '', terjual: x.terjual ?? '', link_produk: x.url || '', tipe_listing: x.tipe || '' });
        if (!ck.data) return;
        const d = { ...ck.data, data_source: 'auto', dibuat_oleh: Team.uid };
        ['varian', 'poin_review', 'catatan'].forEach((k) => { if (d[k] == null) delete d[k]; });   // isian manual Olela tidak tertimpa
        if (d.tipe_listing == null) delete d.tipe_listing;
        rows.push(d);
      });
      if (rows.length) {
        const m = new Map(); rows.forEach((x) => m.set(x.kunci, x));
        const { error } = await Team.from('oa_kp_shopee').upsert([...m.values()], { onConflict: 'tanggal,kunci' });
        if (error) { kpLog('Gagal menyimpan Shopee: ' + Team.friendly(error), 'form-err'); break; }
        totalS += m.size; kpLog(`Shopee "${kw}": ${m.size} produk tersimpan.`, 'ok');
      } else kpLog(`Shopee "${kw}": tidak ada produk terbaca.`, 'form-err');
    }
    // ---- TikTok Creative Center
    if (!/verifikasi/.test(berhenti)) for (const kw of c.tiktok ? kws : []) {
      if (KPA.stop) break;
      if (sisaKuota() <= 0) { berhenti = `Kuota harian ${c.kuota} halaman tercapai.`; break; }
      kpLog(`TikTok Top Ads "${kw}"...`);
      kpKuotaPakai(1);
      const r = await window.api.risetCari({ platform: 'tiktok', keyword: kw });
      if (!r.ok) { kpLog(r.pesan, 'form-err'); await kpTidur(c.jeda); continue; }
      if (r.terbatas) kpLog('TikTok: belum login di jendela riset, hasil dibatasi (sekitar 3 iklan). Klik "Login akun riset TikTok".', 'form-err');
      const sudah = new Set((KP.data?.tiktok || []).filter((x) => x.tanggal === hari).map((x) => kpLinkVideo(x.link_video)));
      const rows = r.items.filter((x) => !sudah.has(kpLinkVideo(x.url))).map((x) => ({ tanggal: hari, brand: x.brand, keyword: kw, link_video: x.url, hook_3_detik: x.teks,
        catatan: ['Top Ads Creative Center', x.like ? `like ${x.like.toLocaleString('id-ID')}` : '', x.ctr ? `skor CTR ${x.ctr}` : '', x.durasi ? `${x.durasi} detik` : ''].filter(Boolean).join(' · ').slice(0, 300),
        data_source: 'auto', dibuat_oleh: Team.uid }));
      if (rows.length) {
        const { error } = await Team.from('oa_kp_tiktok').insert(rows);
        if (error) { kpLog('Gagal menyimpan TikTok: ' + Team.friendly(error), 'form-err'); break; }
        totalT += rows.length; kpLog(`TikTok "${kw}": ${rows.length} iklan tersimpan.`, 'ok');
      } else kpLog(`TikTok "${kw}": ${r.nol || !r.items.length ? 'tidak ada iklan Top Ads untuk keyword ini (normal untuk kategori wallpaper).' : 'tidak ada iklan baru.'}`, 'form-err');
      await kpTidur(c.jeda + Math.random() * 4);
    }
    // ---- TikTok per industri (lebih berisi untuk kategori rumah)
    if (!/verifikasi/.test(berhenti) && c.ttIndustri) for (const [id, nama] of KP_TT_INDUSTRI) {
      if (KPA.stop) break;
      if (sisaKuota() <= 0) { berhenti = `Kuota harian ${c.kuota} halaman tercapai.`; break; }
      kpLog(`TikTok Top Ads industri ${nama}...`);
      kpKuotaPakai(1);
      const r = await window.api.risetCari({ platform: 'tiktok-industri', industri: id, periode: 30 });
      if (!r.ok) { kpLog(r.pesan || 'Gagal membaca TikTok.', 'form-err'); continue; }
      if (r.terbatas) kpLog('TikTok: akun riset belum login di jendela riset, hasil dibatasi 3 iklan. Klik "Login akun riset TikTok".', 'form-err');
      const sudah = new Set((KP.data?.tiktok || []).filter((x) => x.tanggal === hari).map((x) => kpLinkVideo(x.link_video)));
      const rows = (r.items || []).filter((x) => !sudah.has(kpLinkVideo(x.url))).map((x) => ({ tanggal: hari, brand: x.brand, keyword: 'industri ' + nama, link_video: x.url, hook_3_detik: x.teks,
        catatan: ['Top Ads ' + nama, x.like ? `like ${x.like.toLocaleString('id-ID')}` : '', x.ctr ? `skor CTR ${x.ctr}` : '', x.durasi ? `${Math.round(x.durasi)} detik` : ''].filter(Boolean).join(' · ').slice(0, 300),
        data_source: 'auto', dibuat_oleh: Team.uid }));
      if (rows.length) {
        const { error } = await Team.from('oa_kp_tiktok').insert(rows);
        if (error) { kpLog('Gagal menyimpan TikTok: ' + Team.friendly(error), 'form-err'); break; }
        totalT += rows.length; kpLog(`TikTok industri ${nama}: ${rows.length} iklan tersimpan.`, 'ok');
      } else kpLog(`TikTok industri ${nama}: ${(r.items || []).length ? 'tidak ada iklan baru.' : 'kosong.'}`);
      await kpTidur(c.jeda + Math.random() * 4);
    }
  } catch (e) { kpLog('Berhenti karena error: ' + (e?.message || e), 'form-err'); }
  if (berhenti) kpLog('Dihentikan: ' + berhenti, 'form-err');
  if (KPA.stop) kpLog('Dihentikan oleh pengguna.');
  kpLog(`Selesai: ${totalS} produk Shopee, ${totalT} iklan TikTok.`, 'ok');
  kpAutoInfoSet({ terakhir: new Date().toISOString(), terakhirHari: hari, hasil: `${totalS} produk Shopee (iklan terdeteksi ${diagIklan.data + diagIklan.kartu} di ${diagIklan.halaman} halaman), ${totalT} iklan TikTok${berhenti ? ' (berhenti: ' + berhenti + ')' : ''}` });
  KPA.jalan = false;
  await kpLoad(true);
  if (berhenti && typeof Notification !== 'undefined') { try { new Notification('Olelaa Akun: ambil data kompetitor berhenti', { body: berhenti }); } catch {} }
}

function kpOtomatisTab(box) {
  const c = kpAutoCfg(), info = kpAutoInfo();
  const head = node('div', 'hj-head'), ht = node('div');
  ht.appendChild(node('h2', '', 'Ambil data kompetitor otomatis'));
  ht.appendChild(node('p', 'team-sum', 'Memakai akun riset Shopee & TikTok yang login di laptop ini. Program membuka halaman pencarian satu per satu dengan jeda, lalu menyimpan hasilnya ke Isi Shopee / Isi TikTok (tanda "auto"). Kalau Shopee/TikTok minta login atau verifikasi, program berhenti dan memberi tahu.'));
  head.appendChild(ht); box.appendChild(head);

  const langkah = node('div', 'hj-form kp-form');
  langkah.appendChild(node('b', '', '1. Login akun riset (sekali saja di laptop ini)'));
  langkah.appendChild(node('p', 'team-sum', 'Jendela "Riset kompetitor" terbuka. Login sendiri di sana dengan akun riset (bukan akun toko). Aplikasi tidak menyimpan password; yang tersimpan hanya status login di laptop ini.'));
  const lb = node('div', 'kp-aksi');
  [['shopee', 'Login akun riset Shopee'], ['tiktok', 'Login akun riset TikTok']].forEach(([p, t]) => {
    const b = node('button', 'ghost sm', t); b.type = 'button';
    b.onclick = async () => { if (!window.api?.risetCari) return kpToast('Fitur ini butuh Olelaa Akun versi terbaru.'); const r = await window.api.risetCari({ platform: 'login', untuk: p }); if (!r.ok) kpToast(r.pesan); };
    lb.appendChild(b);
  });
  langkah.appendChild(lb); box.appendChild(langkah);

  const f = node('form', 'hj-form kp-form'); f.noValidate = true;
  f.appendChild(node('b', '', '2. Pengaturan'));
  const grid = node('div', 'kp-fields');
  const fld = (label, el) => { const l = node('label', 'kp-f'); l.appendChild(node('span', '', label)); l.appendChild(el); grid.appendChild(l); return el; };
  const cek = (nama, label) => { const l = node('label', 'label inline'); const i = node('input'); i.type = 'checkbox'; i.name = nama; i.checked = !!c[nama]; l.append(i, label); grid.appendChild(l); return i; };
  cek('aktif', 'Jalankan otomatis sesuai jadwal');
  const hr = fld('Hari', node('select')); hr.name = 'hari'; ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].forEach((h, i) => hr.appendChild(new Option(h, i))); hr.value = c.hari;
  const jm = fld('Jam', node('input')); jm.type = 'time'; jm.name = 'jam'; jm.value = c.jam;
  cek('shopee', 'Ambil Shopee'); cek('tiktok', 'Ambil TikTok Top Ads (keyword)'); cek('ttIndustri', 'TikTok Top Ads industri rumah (Home Improvement & Household)');
  const num = (nama, label, min, max) => { const i = fld(label, node('input')); i.type = 'number'; i.name = nama; i.min = min; i.max = max; i.value = c[nama]; return i; };
  num('perKeyword', 'Produk per keyword', 5, 60); num('halaman', 'Halaman Shopee per keyword', 1, 3);
  num('jeda', 'Jeda antar halaman (detik)', 8, 60); num('kuota', 'Batas halaman per hari', 5, 80); num('namaToko', 'Maks. cek nama toko per keyword (sisanya diingat minggu depan)', 0, 30);
  f.appendChild(grid);
  const ta = node('textarea'); ta.name = 'keywords'; ta.rows = 5; ta.value = c.keywords;
  const lk = node('label', 'kp-f'); lk.appendChild(node('span', '', 'Keyword (satu per baris, maks. 10)')); lk.appendChild(ta); f.appendChild(lk);
  const sb = node('button', 'primary sm', 'Simpan pengaturan'); sb.type = 'submit';
  f.appendChild(sb);
  f.onsubmit = (e) => {
    e.preventDefault();
    const n = (k, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(f.elements[k].value) || KP_AUTO_DEF[k])));
    kpAutoSimpan({ aktif: f.elements.aktif.checked, hari: +f.elements.hari.value, jam: f.elements.jam.value || '13:00', shopee: f.elements.shopee.checked, tiktok: f.elements.tiktok.checked, ttIndustri: f.elements.ttIndustri.checked,
      perKeyword: n('perKeyword', 5, 60), halaman: n('halaman', 1, 3), jeda: n('jeda', 8, 60), kuota: n('kuota', 5, 80), namaToko: n('namaToko', 0, 30), keywords: ta.value.slice(0, 1000) });
    kpToast('Pengaturan tersimpan di laptop ini.', true); kpRender();
  };
  box.appendChild(f);

  const run = node('div', 'hj-form kp-form');
  run.appendChild(node('b', '', '3. Jalankan'));
  run.appendChild(node('p', 'team-sum', (c.aktif ? `Jadwal: setiap ${['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][c.hari]} jam ${c.jam} (selama Olelaa Akun terbuka di laptop ini).` : 'Jadwal belum aktif.') +
    ` Terpakai hari ini: ${kpKuotaPakai(0)}/${c.kuota} halaman.` + (info.terakhir ? ` Terakhir: ${new Date(info.terakhir).toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}, ${info.hasil}.` : '')));
  const rb = node('div', 'kp-aksi');
  const go = node('button', 'primary sm', KPA.jalan ? 'Sedang berjalan...' : 'Jalankan sekarang'); go.type = 'button'; go.disabled = KPA.jalan;
  go.onclick = () => kpAutoJalan('manual');
  const st = node('button', 'ghost sm', 'Berhenti'); st.type = 'button'; st.disabled = !KPA.jalan; st.onclick = () => { KPA.stop = true; st.disabled = true; };
  rb.append(go, st); run.appendChild(rb);
  const ul = node('ul', 'kp-log'); ul.id = 'kpAutoLog'; kpLogPaint(ul); run.appendChild(ul);
  box.appendChild(run);
}

// jadwal: dicek tiap menit; sekali per hari pada hari & jam yang dipilih
setInterval(() => {
  const c = kpAutoCfg();
  if (!c.aktif || KPA.jalan || !Team.connected || !KP.boleh) return;
  const now = new Date(), hari = pjTgl(now);
  if (now.getDay() !== +c.hari || kpAutoInfo().jadwalHari === hari) return;
  const [h, m] = String(c.jam || '13:00').split(':').map(Number);
  if (now.getHours() * 60 + now.getMinutes() < h * 60 + (m || 0)) return;
  kpAutoInfoSet({ jadwalHari: hari });
  kpAutoJalan('jadwal');
}, 60000);

/* ---------- Catatan Claude (ditulis agent Claude terjadwal lewat Gudang > Meja Claude) ---------- */
const KP_JENIS_CAT = { kompetitor: 'Analisa kompetitor', tren: 'Tren & ide konten', harian: 'Cek bisnis harian', template: 'Template balasan', lain: 'Lainnya' };
function kpIsiCatatan(teks) {
  const d = node('div', 'kp-catatan-isi');
  let ul = null;
  String(teks || '').split('\n').forEach((baris) => {
    const b = baris.trimEnd();
    if (/^\s*[-*•]\s+/.test(b)) { if (!ul) { ul = node('ul'); d.appendChild(ul); } const li = node('li'); li.appendChild(kpMd(b.replace(/^\s*[-*•]\s+/, ''))); ul.appendChild(li); return; }
    ul = null;
    if (!b.trim()) return;
    const h = /^(#{1,4})\s+(.*)$/.exec(b);
    if (h) { d.appendChild(node('h4', '', h[2].replace(/\*\*/g, ''))); return; }
    const p = node('p'); p.appendChild(kpMd(b)); d.appendChild(p);
  });
  return d;
}
function kpClaudeTab(box) {
  try { const a = (KP.catatan || [])[0]?.created_at; if (a) localStorage.setItem('kp-lihat-claude-' + Team.uid, String(a)); } catch {}
  if (typeof pwPaint === 'function') setTimeout(pwPaint, 0);
  const head = node('div', 'hj-head'), ht = node('div');
  ht.appendChild(node('h2', '', 'Catatan dari Claude'));
  ht.appendChild(node('p', 'team-sum', 'Ditulis agent Claude terjadwal: analisa kompetitor mingguan, tren & ide konten, cek bisnis harian, dan usulan template balasan. Ini saran untuk dicek, bukan perintah otomatis.'));
  head.appendChild(ht);
  const sel = node('select'); sel.setAttribute('aria-label', 'Saring jenis catatan');
  sel.appendChild(new Option('Semua jenis', ''));
  Object.entries(KP_JENIS_CAT).forEach(([k, v]) => sel.appendChild(new Option(v, k)));
  sel.value = KP.jenisCat || '';
  sel.onchange = () => { KP.jenisCat = sel.value; kpRender(); };
  head.appendChild(sel); box.appendChild(head);
  const daftar = (KP.catatan || []).filter((c) => !KP.jenisCat || c.jenis === KP.jenisCat);
  if (!daftar.length) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Belum ada catatan</b>Catatan muncul setelah agent Claude terjadwal berjalan.'; return; }
  daftar.forEach((c, i) => {
    const d = node('details', 'kp-tempel kp-catatan'); if (i === 0) d.open = true;
    const sm = node('summary');
    sm.appendChild(node('b', '', c.judul));
    sm.appendChild(node('small', 'muted', `  ${KP_JENIS_CAT[c.jenis] || c.jenis} · ${new Date(c.created_at).toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`));
    d.appendChild(sm);
    d.appendChild(kpIsiCatatan(c.isi));
    const bar = node('div', 'kp-aksi');
    const salin = node('button', 'ghost sm', 'Salin teks'); salin.type = 'button';
    salin.onclick = async () => { try { await navigator.clipboard.writeText(c.isi); kpToast('Tersalin.', true); } catch { kpToast('Gagal menyalin.'); } };
    bar.appendChild(salin);
    if (Team.isManager) {
      const h = node('button', 'ghost sm danger', 'Hapus'); h.type = 'button';
      h.onclick = async () => {
        if (!confirm(`Hapus catatan "${c.judul}"?\nCatatan yang dihapus tidak bisa dikembalikan.`)) return;
        const { error } = await Team.from('oa_agent_catatan').delete().eq('id', c.id);
        if (error) return kpErr(error);
        kpToast('Catatan dihapus.', true); kpLoad(true);
      };
      bar.appendChild(h);
    }
    d.appendChild(bar); box.appendChild(d);
  });
}
