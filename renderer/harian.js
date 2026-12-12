/*
  Tugas harian (SOP) per divisi + target & bonus.
  - Semua staff: checklist hari ini, langkah "cara mengerjakan", catatan, dan progres target bulan ini.
  - Owner & Ketua: rekap tim, mengatur SOP per divisi (bisa isi contoh), tidak ada hapus (hanya nonaktif).
  - Owner saja: target & bonus. Bonus penuh kalau pencapaian 100%, setengah kalau 80-99%.
*/
const HJ = { tab: 'saya', data: null, loading: false, div: null, edit: null, openSteps: new Set(), at: 0 };
const HJ_HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
// Staf yang memakai login ini (mis. Diyan lewat akun Arsyil): tugasnya tetap terpisah, dipilih lewat "Petugas".
function hjPetugasList() {
  if (!Team.profile) return [];
  const ikut = new Map((HJ.ikut || []).map((s) => [s.user_id, s]));
  [...(Team.staff?.values() || [])].forEach((s) => { if (s.pakai_akun === Team.uid && s.user_id !== Team.uid) ikut.set(s.user_id, s); });
  return [Team.profile, ...ikut.values()];
}
function HJ_PETUGAS() {
  const list = hjPetugasList();
  let id = null; try { id = localStorage.getItem('hj-petugas'); } catch { /* */ }
  return list.some((s) => s.user_id === id) ? id : Team.uid;
}
const hjPetugasProfil = () => hjPetugasList().find((s) => s.user_id === HJ_PETUGAS()) || Team.profile;
const hjTgl = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const hjHariKe = (tgl) => new Date(tgl + 'T00:00').getDay() || 7;
const hjRp = (n) => 'Rp ' + Math.round(n || 0).toLocaleString('id-ID');
const hjDiv = (s) => s?.divisi || 'Lainnya';
const hjHariTeks = (h) => { const a = [...h].sort((x, y) => x - y).join(); return a === '1,2,3,4,5,6' ? 'Senin - Sabtu' : a === '1,2,3,4,5,6,7' ? 'Setiap hari' : h.length === 1 ? ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'][h[0] - 1] : [...h].sort((x, y) => x - y).map((x) => HJ_HARI[x - 1]).join(', '); };
const hjBox = () => $('#harian');

/* Tugas yang dikerjakan di aplikasi lain dapat tombol langsung ke halamannya (Gudang/Keuangan masuk otomatis).
   Urutan penting: yang pertama cocok yang dipakai. */
const HJ_WEB = [
  { cocok: /lapor konten|lapor video|views-nya naik/i, label: 'Buka Laporan konten', lokal: 'lapor' },
  { cocok: /ajukan belanja|usulan belanja/i, label: 'Buka Saran Belanja Stok', app: 'gudang', jalur: '/belanja' },
  { cocok: /notifikasi harga/i, label: 'Buka notifikasi harga', app: 'keuangan', jalur: '/notifikasi' },
  { cocok: /iklan|roas/i, label: 'Buka Biaya Iklan', app: 'kendali', jalur: '/kendali/biaya-iklan' },
  { cocok: /penghasilan|income|dana masuk/i, label: 'Import penghasilan', app: 'kendali', jalur: '/kendali/penghasilan' },
  { cocok: /harga minimal|cek harga|anti minus/i, label: 'Buka Laba setelah iklan', app: 'kendali', jalur: '/kendali' },
  { cocok: /yang minus|laba setelah iklan/i, label: 'Buka Laba setelah iklan', app: 'kendali', jalur: '/kendali' },
  { cocok: /evaluasi lini|pangkas|stok mati|restock/i, label: 'Buka Evaluasi Lini', app: 'kendali', jalur: '/kendali/lini' },
  { cocok: /data trust|data bisa dipercaya/i, label: 'Buka Data Trust', app: 'kendali', jalur: '/data-trust' },
  { cocok: /okr|prioritas minggu|growth/i, label: 'Buka Growth & Execution', app: 'kendali', jalur: '/growth' },
  { cocok: /dasbor ceo|keputusan/i, label: 'Buka Dasbor CEO', app: 'kendali', jalur: '/ceo' },
  { cocok: /pengeluaran|kas harian/i, label: 'Catat biaya', app: 'keuangan', jalur: '/keuangan/biaya' },
  { cocok: /laporan harian keuangan|cocokkan laporan/i, label: 'Buka Laporan Harian', app: 'keuangan', jalur: '/keuangan/harian' },
  { cocok: /omzet & laba|keuangan mingguan/i, label: 'Buka Laporan Bulanan', app: 'keuangan', jalur: '/keuangan/bulanan' },
  { cocok: /barang operasional|solasi|plastik packing/i, label: 'Buka Barang Operasional', app: 'gudang', jalur: '/operasional' },
  { cocok: /panduan konten/i, label: 'Buka panduan konten', lokal: 'panduan' },
  { cocok: /surat jalan|invoice|b2b/i, label: 'Buka Dokumen Penjualan', lokal: 'dokumen' },
  { cocok: /utang|piutang|cicilan/i, label: 'Buka Utang Piutang', app: 'keuangan', jalur: '/keuangan/utang-piutang' },
  { cocok: /scan retur|scan barang retur/i, label: 'Scan retur', app: 'gudang', jalur: '/pesanan/scan?mode=retur' },
  { cocok: /refund pembeli|cek retur/i, label: 'Buka Pesanan Retur', app: 'keuangan', jalur: '/keuangan/retur-gudang' },
  { cocok: /proses retur/i, label: 'Buka Pesanan Retur', app: 'keuangan', jalur: '/keuangan/retur-gudang' },
  { cocok: /\bhpp\b/i, label: 'Buka Produk & HPP', app: 'keuangan', jalur: '/keuangan/produk' },
  { cocok: /data kompetitor/i, label: 'Buka Data Kompetitor', lokal: 'kompetitor' },
  { cocok: /absen fingerprint|impor absen/i, label: 'Impor absen', lokal: 'absen' },
  { cocok: /paket sudah keluar/i, label: 'Lihat Pesanan Keluar', app: 'gudang', jalur: '/pesanan' },
  { cocok: /kode batch/i, label: 'Isi kode batch', app: 'gudang', jalur: '/pesanan/batch' },
  { cocok: /retur/i, label: 'Scan retur', app: 'gudang', jalur: '/pesanan/scan?mode=retur' },
  { cocok: /packing|ambil & periksa|serahkan paket|kurir/i, label: 'Scan pesanan', app: 'gudang', jalur: '/pesanan/scan' },
  { cocok: /proses pesanan|cek pesanan|pesanan baru/i, label: 'Import pesanan ke Gudang', app: 'gudang', jalur: '/pesanan/import' },
  { cocok: /barang datang|stok masuk/i, label: 'Scan stok masuk', app: 'gudang', jalur: '/scan' },
  { cocok: /stok tipis|barang keluar|stock opname|stok opname|cek stok/i, label: 'Lihat stok motif', app: 'gudang', jalur: '/motif' }
];
function hjBolehWeb(w) {
  return w.lokal === 'kompetitor' ? (typeof KP === 'object' && KP.boleh) : w.lokal === 'absen' ? Team.canAbsen
    : w.lokal === 'dokumen' ? Team.canDokumen
    : w.lokal === 'panduan' ? Team.connected
    : w.lokal === 'lapor' ? Team.connected
    : w.app === 'kendali' ? (Team.isOwner || window.olelaaWebOwner === true)
    : w.app === 'gudang' ? Team.canGudang : Team.canKeuangan;
}
function hjTombolWeb(s) {
  // tugas yang halamannya tidak boleh dibuka orang ini dilewati (mis. Pusat Kendali khusus Owner)
  const w = HJ_WEB.find((x) => x.cocok.test(s.judul || '') && hjBolehWeb(x));
  if (!w || typeof masukOtomatis !== 'function') return null;
  const b = node('button', 'primary sm', w.label); b.type = 'button';
  if (w.lokal === 'absen') {
    const box = node('span', 'hj-btns');
    b.onclick = () => fpPilihFile();
    const c = node('button', 'ghost sm', 'Cek & edit absen'); c.type = 'button';
    c.onclick = () => fpCekEdit();
    box.append(b, c);
    return box;
  }
  b.title = w.lokal ? 'Buka langsung dari sini' : `Buka halaman ini di ${w.app === 'gudang' ? 'aplikasi Gudang' : w.app === 'kendali' ? 'Pusat Kendali' : 'aplikasi Keuangan'}`;
  b.onclick = async () => {
    if (w.lokal === 'absen') return fpPilihFile();
    if (w.lokal === 'kompetitor') { KP.tab = /tiktok/i.test(s.judul) ? 'tiktok' : 'shopee'; applyView('kompetitor'); return kpLoad(true); }
    if (w.lokal === 'dokumen') return $('#btnDokumen').click();
    if (w.lokal === 'lapor') { applyView('konten'); $('#kSeg button[data-k="lapor"]')?.click(); return; }
    if (w.lokal === 'panduan') {
      // buka Konten > Naskah, langsung di naskah [PANDUAN]
      applyView('konten');
      $('#kSeg button[data-k="naskah"]')?.click();
      await kontenLoad();
      const p = kState.naskah.find((n) => /^\[PANDUAN\]/i.test(n.judul));
      if (p) { kState.nId = p.id; $('#nFilter').value = ''; $('#nCari').value = ''; paintNaskahTab(); }
      return;
    }
    // jendela Gudang/Keuangan sudah terbuka: langsung pindah halaman, tanpa muat ulang & login ulang
    try { if (await window.api.pindahWeb?.(w.app, w.jalur)) return; } catch {}
    b.disabled = true;
    try {
      let asal = WEB_ASAL;
      try { const u = await webUrl(w.app === 'kendali' ? 'gudang' : w.app); if (u && !/lovable/i.test(u)) asal = new URL(u).origin; } catch {}
      await window.api.openWeb(w.app, await masukOtomatis(asal + w.jalur), true);
    } finally { b.disabled = false; }
  };
  return b;
}

function hjSopFor(staff, hariKe, all = HJ.data.sop) {
  return all.filter((s) => s.aktif && (s.staff_id ? s.staff_id === staff.user_id : s.divisi === hjDiv(staff)) && (s.hari || []).includes(hariKe))
    .sort((a, b) => (a.jam || '99').localeCompare(b.jam || '99') || a.urutan - b.urutan || a.judul.localeCompare(b.judul));
}

async function hjLoad(force) {
  if (!Team.connected) { HJ.data = null; hjRender(); return; }
  if (HJ.loading || (!force && HJ.data && Date.now() - HJ.at < 20000)) { hjRender(); return; }
  HJ.loading = true;
  const now = new Date(), awal = new Date(now.getFullYear(), now.getMonth(), 1);
  try {
    const [sop, cek, tg, ab, ak, ik] = await Promise.all([
      Team.from('oa_sop').select('*').limit(2000),
      Team.from('oa_sop_cek').select('*').gte('tanggal', hjTgl(awal)).limit(20000),
      Team.from('oa_target').select('*'),
      Team.from('oa_absen').select('staff_id,tanggal,status,fp_masuk').gte('tanggal', hjTgl(awal)).limit(5000),
      Team.from('oa_aktivitas').select('staff_id,aksi,created_at').eq('pos', 'kirim').gte('created_at', awal.toISOString()).limit(50000),
      Team.from('oa_staff').select('*').eq('pakai_akun', Team.uid)
    ]);
    HJ.ikut = ik.error ? [] : (ik.data || []).filter((x) => x.user_id !== Team.uid);
    const err = sop.error || cek.error;
    if (err) throw new Error(/oa_sop|does not exist|schema cache/i.test(err.message || '')
      ? 'Tabel tugas harian belum ada. Owner perlu menjalankan ulang mode-tim.sql terbaru di Supabase.' : Team.friendly(err));
    HJ.data = { sop: sop.data || [], cek: cek.data || [], target: tg.error ? [] : (tg.data || []), absen: ab.error ? [] : (ab.data || []),
      akt: ak.error ? [] : (ak.data || []), awal, error: null };
  } catch (e) {
    HJ.data = { error: e.message };
  }
  HJ.loading = false; HJ.at = Date.now();
  hjRender();
  if (typeof etLoad === 'function') etLoad(force);
}

/* ---------- Hitung target bulan ini ---------- */
function hjHitung(staff) {
  const d = HJ.data, t = d.target.find((x) => x.staff_id === staff.user_id);
  const today = hjTgl(new Date());
  const abs = d.absen.filter((a) => a.staff_id === staff.user_id);
  const libur = new Set(abs.filter((a) => a.status !== 'hadir').map((a) => a.tanggal));
  // hadir hanya dari scan fingerprint; hari setelah impor fingerprint terakhir belum dinilai
  const hadirSet = new Set(abs.filter((a) => a.status === 'hadir' && a.fp_masuk).map((a) => a.tanggal));
  const batasFp = d.absen.reduce((m, a) => (a.fp_masuk && a.tanggal > m ? a.tanggal : m), '');
  // hari kerja: Senin-Sabtu sejak awal bulan, dikurangi izin/sakit/cuti; hari ini dihitung kalau sudah masuk
  const hari = [];
  for (const x = new Date(d.awal); hjTgl(x) <= today; x.setDate(x.getDate() + 1)) {
    const tg = hjTgl(x), k = x.getDay() || 7;
    if (k === 7 || libur.has(tg)) continue;
    if (!batasFp || tg > batasFp) continue;
    hari.push(tg);
  }
  const hadir = hari.filter((x) => hadirSet.has(x)).length;
  const akt = d.akt.filter((a) => a.staff_id === staff.user_id);
  const posting = akt.filter((a) => /^Posting konten/.test(a.aksi || '')).length, balas = akt.length - posting;
  // tugas harian dihitung pada hari dia masuk, dan hanya SOP yang sudah dibuat pada hari itu
  let wajib = 0, beres = 0;
  hari.filter((tg) => hadirSet.has(tg)).forEach((tg) => {
    const list = hjSopFor(staff, hjHariKe(tg)).filter((s) => !s.created_at || hjTgl(new Date(s.created_at)) <= tg);
    const ids = new Set(list.map((s) => s.id));
    wajib += list.length;
    beres += d.cek.filter((c) => c.staff_id === staff.user_id && c.selesai && c.tanggal === tg && ids.has(c.sop_id)).length;
  });
  const minggu = Math.max(1, (new Date() - d.awal) / (7 * 86400e3));
  const nilai = {
    hadir: hari.length ? hadir / hari.length * 100 : null,
    balas: hadir ? balas / hadir : 0,
    posting: posting / minggu,
    cek: wajib ? Math.min(100, beres / wajib * 100) : null
  };
  const ukur = [];
  if (t) {
    if (t.hadir_persen > 0 && nilai.hadir != null) ukur.push({ k: 'hadir', label: 'Kehadiran', nilai: nilai.hadir, target: t.hadir_persen, fmt: (v) => Math.round(v) + '%' });
    if (t.cek_persen > 0 && nilai.cek != null) ukur.push({ k: 'cek', label: 'Tugas harian dicentang', nilai: nilai.cek, target: t.cek_persen, fmt: (v) => Math.round(v) + '%' });
    if (t.balas_hari > 0) ukur.push({ k: 'balas', label: 'Balasan per hari', nilai: nilai.balas, target: t.balas_hari, fmt: (v) => (Math.round(v * 10) / 10).toLocaleString('id-ID') });
    if (t.posting_minggu > 0) ukur.push({ k: 'posting', label: 'Posting per minggu', nilai: nilai.posting, target: t.posting_minggu, fmt: (v) => (Math.round(v * 10) / 10).toLocaleString('id-ID') });
  }
  ukur.forEach((u) => (u.rasio = Math.min(1, u.nilai / u.target)));
  const capai = ukur.length ? ukur.reduce((n, u) => n + u.rasio, 0) / ukur.length * 100 : null;
  const bonus = !t || capai == null ? 0 : capai >= 100 ? t.bonus : capai >= 80 ? t.bonus / 2 : 0;
  return { t, ukur, capai, bonus, hariKerja: hari.length, hadir, balas, posting, wajib, beres };
}

/* ---------- Tampilan ---------- */
function hjRender() {
  const box = hjBox(); if (!box) return;
  hjBadge();
  if (document.body.dataset.view !== 'harian') return;
  box.innerHTML = '';
  if (!Team.connected) {
    box.appendChild(node('div', 'empty')).innerHTML = '<b>Hubungkan Mode tim dulu</b>Tugas harian dibagikan lewat Supabase. Klik tombol "Tim" di atas lalu login.';
    return;
  }
  if (!HJ.data) { box.appendChild(node('p', 'team-sum', 'Memuat tugas harian...')); return; }
  if (HJ.data.error) { const e = node('div', 'empty'); e.appendChild(node('b', '', 'Tugas harian belum bisa dimuat')); e.append(HJ.data.error); box.appendChild(e); return; }
  const tabs = [['saya', 'Tugas saya'], ['nilai', 'Tabel nilai']];
  if (Team.isManager) tabs.push(['rekap', 'Rekap tim'], ['sop', 'Atur SOP divisi'], ['etalase', 'Tugas etalase']);
  if (Team.isOwner) tabs.push(['target', 'Target & bonus']);
  if (!tabs.some(([k]) => k === HJ.tab)) HJ.tab = 'saya';
  if (tabs.length > 1) {
    const seg = node('div', 'seg hj-seg');
    tabs.forEach(([k, t]) => {
      const b = node('button', k === HJ.tab ? 'on' : '', t); b.type = 'button';
      b.setAttribute('aria-pressed', k === HJ.tab);
      b.onclick = () => { HJ.tab = k; hjRender(); };
      seg.appendChild(b);
    });
    box.appendChild(seg);
  }
  ({ saya: hjSaya, nilai: nlTab, rekap: hjRekap, sop: hjSop, target: hjTarget, etalase: etTabKelola })[HJ.tab](box);
}

function hjBadge() {
  const b = $('#hBadge'); if (!b) return;
  if (!Team.connected || !HJ.data || HJ.data.error || !Team.profile) { b.hidden = true; return; }
  const today = hjTgl(new Date());
  let n = 0;
  hjPetugasList().forEach((p) => {
    const done = new Set(HJ.data.cek.filter((c) => c.staff_id === p.user_id && c.tanggal === today && c.selesai).map((c) => c.sop_id));
    n += hjSopFor(p, hjHariKe(today)).filter((s) => !done.has(s.id)).length;
  });
  b.hidden = !n; b.textContent = n;
}

function hjBar(pct, cls) {
  const w = node('div', 'hj-bar ' + (cls || ''));
  const f = node('i'); f.style.width = Math.max(0, Math.min(100, pct || 0)) + '%';
  w.appendChild(f);
  return w;
}

// --- Tugas saya ---
function hjSaya(box) {
  const me = hjPetugasProfil(), uid = me.user_id, today = hjTgl(new Date());
  const list = hjSopFor(me, hjHariKe(today));
  const cekOf = new Map(HJ.data.cek.filter((c) => c.staff_id === uid && c.tanggal === today).map((c) => [c.sop_id, c]));
  const petugas = hjPetugasList();
  if (petugas.length > 1) {
    const seg = node('div', 'seg hj-petugas'); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', 'Petugas');
    seg.appendChild(node('span', 'hj-petugas-l', 'Petugas:'));
    petugas.forEach((p) => {
      const b = node('button', p.user_id === uid ? 'on' : '', p.nama); b.type = 'button';
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', p.user_id === uid);
      b.onclick = () => { try { localStorage.setItem('hj-petugas', p.user_id); } catch { /* */ } hjRender(); };
      seg.appendChild(b);
    });
    box.appendChild(seg);
  }
  const done = list.filter((s) => cekOf.get(s.id)?.selesai).length;

  const head = node('div', 'hj-head');
  const ht = node('div');
  ht.appendChild(node('h2', '', uid === Team.uid ? 'Tugas harian kamu' : `Tugas harian ${me.nama}`));
  ht.appendChild(node('p', 'team-sum', `${new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })} · Divisi ${hjDiv(me)}`));
  head.appendChild(ht);
  const prog = node('div', 'hj-prog');
  prog.appendChild(node('b', '', list.length ? `${done} / ${list.length} selesai` : '-'));
  prog.appendChild(hjBar(list.length ? done / list.length * 100 : 0, done === list.length && list.length ? 'full' : ''));
  head.appendChild(prog);
  box.appendChild(head);
  hjTargetTim(box);

  if (!list.length) {
    const e = node('div', 'empty');
    e.appendChild(node('b', '', `Belum ada tugas harian untuk divisi ${hjDiv(me)} hari ini`));
    e.append(Team.isManager ? 'Buka "Atur SOP divisi" untuk menulis atau mengisi contoh tugas.' : 'Minta Owner/Ketua mengisi SOP divisimu.');
    box.appendChild(e);
  } else {
    if (done === list.length) box.appendChild(node('p', 'hj-selamat', 'Semua tugas hari ini sudah selesai. Terima kasih!'));
    const ul = node('ul', 'hj-list');
    list.forEach((s) => {
      const c = cekOf.get(s.id), ok = !!c?.selesai;
      const li = node('li', 'hj-item' + (ok ? ' ok' : ''));
      const row = node('div', 'hj-row');
      const cb = node('input'); cb.type = 'checkbox'; cb.checked = ok; cb.setAttribute('aria-label', 'Selesai: ' + s.judul);
      cb.onchange = () => hjCentang(s, cb.checked, c?.catatan || null, cb);
      row.appendChild(cb);
      const tx = node('div', 'hj-tx');
      const t1 = node('div', 'hj-t1');
      if (s.jam) t1.appendChild(node('span', 'hj-jam', s.jam));
      t1.appendChild(node('b', '', s.judul));
      tx.appendChild(t1);
      if (ok) tx.appendChild(node('small', '', 'Selesai ' + new Date(c.selesai_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })));
      row.appendChild(tx);
      const steps = (s.langkah || '').split('\n').map((x) => x.trim()).filter(Boolean);
      if (steps.length) {
        const bt = node('button', 'ghost sm', HJ.openSteps.has(s.id) ? 'Tutup langkah' : `Cara mengerjakan (${steps.length})`); bt.type = 'button';
        bt.onclick = () => { HJ.openSteps.has(s.id) ? HJ.openSteps.delete(s.id) : HJ.openSteps.add(s.id); hjRender(); };
        row.appendChild(bt);
      }
      const wb = hjTombolWeb(s); if (wb) row.appendChild(wb);
      const nb = nlTombol(s); if (nb) row.appendChild(nb);
      const pb = typeof pgTombol === 'function' ? pgTombol(s) : null; if (pb) row.appendChild(pb);
      li.appendChild(row);
      if (steps.length && HJ.openSteps.has(s.id)) {
        const ol = node('ol', 'hj-steps');
        steps.forEach((x) => ol.appendChild(node('li', '', x)));
        li.appendChild(ol);
      }
      nlEditorUntuk(li, s, c);
      if (typeof pgPanel === 'function') pgPanel(li, s);
      const cat = node('input', 'hj-cat'); cat.placeholder = 'Catatan / kendala (opsional)'; cat.maxLength = 300; cat.value = c?.catatan || '';
      cat.onchange = () => hjCentang(s, ok, cat.value.trim() || null, null);
      li.appendChild(cat);
      ul.appendChild(li);
    });
    box.appendChild(ul);
  }
  if (typeof etPanelPetugas === 'function') etPanelPetugas(box, uid);
  if (uid === Team.uid) hjTargetSaya(box, me);
}

/* Tugas "Lapor konten / video" hanya bisa dicentang kalau hari ini sudah ada laporannya di Konten > Laporan konten,
   atau kalau ditulis alasannya di kolom catatan (mis. "tidak ada video yang naik hari ini"). */
const HJ_WAJIB_LAPOR = /lapor konten|lapor video|views-nya naik/i;
async function hjCekLapor(s, uid, catatan) {
  if (!HJ_WAJIB_LAPOR.test(s.judul || '') || (catatan && catatan.trim().length >= 5)) return true;
  const { count, error } = await Team.from('oa_lapor_konten').select('id', { count: 'exact', head: true })
    .eq('staff_id', uid).eq('tanggal', hjTgl(new Date()));
  if (error) return true; // jangan menghalangi kalau cek gagal
  return (count || 0) > 0;
}

async function hjCentang(s, selesai, catatan, cb) {
  const uid = HJ_PETUGAS();
  if (selesai && !(await hjCekLapor(s, uid, catatan))) {
    if (cb) cb.checked = false;
    hjToast('Belum ada laporan hari ini. Klik "Buka Laporan konten" lalu tempel link videonya dulu. Kalau memang tidak ada, tulis alasannya di kolom catatan tugas ini, baru centang.');
    return;
  }
  const row = { sop_id: s.id, staff_id: uid, tanggal: hjTgl(new Date()), selesai, catatan };
  const { data, error } = await Team.from('oa_sop_cek').upsert(row, { onConflict: 'sop_id,staff_id,tanggal' }).select().single();
  if (error) { if (cb) cb.checked = !selesai; hjToast(/hari ini/.test(error.message || '') ? 'Centang tugas hanya untuk hari ini.' : Team.friendly(error)); return; }
  const list = HJ.data.cek, i = list.findIndex((c) => c.sop_id === s.id && c.staff_id === uid && c.tanggal === row.tanggal);
  const baru = data || { ...row, selesai_at: new Date().toISOString() };
  if (i >= 0) list[i] = { ...list[i], ...baru }; else list.push(baru);
  hjRender();
}

function hjToast(m) {
  const box = hjBox(); let t = box.querySelector('.hj-toast');
  if (!t) { t = node('p', 'form-err hj-toast'); t.setAttribute('role', 'alert'); box.prepend(t); }
  t.textContent = m;
}

/* Target laba tim bulan ini (dari Keuangan > Bonus Target) + nilai jobdesk & bonus diri sendiri.
   Staf hanya melihat PERSEN target, bukan angka rupiah laba. */
const HJ_TIM = { data: undefined, at: 0, muat: false };
async function hjMuatTim() {
  if (HJ_TIM.muat || Date.now() - HJ_TIM.at < 60000) return;
  HJ_TIM.muat = true;
  try {
    const { data, error } = await Team.rpc('progres_saya');
    HJ_TIM.data = error ? null : data;
  } catch { HJ_TIM.data = null; }
  HJ_TIM.at = Date.now(); HJ_TIM.muat = false;
  if (document.body.dataset.view === 'harian') hjRender();
}
function hjTargetTim(box) {
  hjMuatTim();
  const d = HJ_TIM.data;
  if (!d || (!d.target_ada && !d.wajib)) return;
  const card = node('div', 'hj-tim');
  const sisa = Math.max(0, (d.hari_bulan || 0) - (d.hari_ke || 0) + 1);
  if (d.target_ada) {
    const p = Number(d.persen_target) || 0;
    const r1 = node('div', 'hj-tim-row');
    r1.appendChild(node('b', '', p >= 100 ? '🎉 Target tim bulan ini TERCAPAI' : `🎯 Target tim bulan ini: ${p.toLocaleString('id-ID')}%`));
    r1.appendChild(node('span', 'team-sum', p >= 100 ? 'Bonus dasar aman. Lebihnya jadi bonus tambahan.' : `${sisa} hari lagi`));
    card.appendChild(r1);
    card.appendChild(hjBar(p, p >= 100 ? 'full' : p >= 70 ? '' : p >= 40 ? 'mid' : 'low'));
  }
  const nilai = d.nilai_diatur != null ? Number(d.nilai_diatur) : d.wajib ? Math.round(d.selesai / d.wajib * 100) : null;
  const r2 = node('div', 'hj-tim-row');
  r2.appendChild(node('span', '', nilai == null ? 'Nilai jobdesk bulan ini: belum ada tugas' : `Nilai jobdesk kamu bulan ini: ${nilai}%` + (d.nilai_diatur == null ? ` (${d.selesai}/${d.wajib} tugas)` : ' (diatur Owner)')));
  if (d.ikut_bonus && d.target_ada) {
    r2.appendChild(node('span', 'team-sum', `Bonus kamu kalau tercapai: ${hjRp(d.bonus_dasar)}` + (Number(d.persen_kelebihan) > 0 ? ' + bagian bonus tambahan (makin tinggi nilai jobdesk, makin besar)' : '')));
  }
  card.appendChild(r2);
  box.appendChild(card);
}

function hjTargetSaya(box, me) {
  box.appendChild(node('h3', 'sub', `Target bulan ${new Date().toLocaleDateString('id-ID', { month: 'long' })}`));
  const h = hjHitung(me);
  if (!h.t || !h.ukur.length) {
    box.appendChild(node('p', 'team-sum', Team.isOwner ? 'Atur target staff di tab "Target & bonus".' : 'Target kamu belum diatur Owner.'));
    return;
  }
  const g = node('div', 'hj-target');
  h.ukur.forEach((u) => {
    const r = node('div', 'hj-ukur');
    const top = node('div', 'hj-ukur-h');
    top.appendChild(node('span', '', u.label));
    top.appendChild(node('b', '', `${u.fmt(u.nilai)} / ${u.fmt(u.target)}`));
    r.appendChild(top);
    r.appendChild(hjBar(u.rasio * 100, u.rasio >= 1 ? 'full' : u.rasio >= 0.8 ? 'mid' : 'low'));
    g.appendChild(r);
  });
  box.appendChild(g);
  const sum = node('div', 'hj-bonus');
  sum.appendChild(node('span', '', `Pencapaian ${Math.round(h.capai)}%`));
  if (h.t.bonus > 0) sum.appendChild(node('b', '', `Perkiraan bonus: ${hjRp(h.bonus)} dari ${hjRp(h.t.bonus)}`));
  box.appendChild(sum);
  if (h.t.catatan) box.appendChild(node('p', 'team-sum', 'Catatan Owner: ' + h.t.catatan));
  box.appendChild(node('p', 'hint', 'Bonus penuh kalau pencapaian 100%, setengah kalau 80-99%. Angka di atas masih berjalan sampai akhir bulan. Hari kerja dihitung Senin - Sabtu, izin/sakit/cuti tidak mengurangi nilai.'));
}

// --- Rekap tim ---
function hjRekap(box) {
  const today = hjTgl(new Date());
  const people = [...Team.staff.values()].filter((s) => s.peran !== 'owner').sort((a, b) => hjDiv(a).localeCompare(hjDiv(b)) || a.nama.localeCompare(b.nama));
  box.appendChild(node('p', 'team-sum', `Hari ini, ${new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })}. Data dicentang langsung oleh staff.`));
  if ([...Team.staff.values()].some((s) => !HJ.data.sop.some((x) => x.aktif && (x.staff_id ? x.staff_id === s.user_id : x.divisi === hjDiv(s))))) {
    const b = node('button', 'primary sm', 'Berikan tugas harian sesuai jenis ke semua'); b.type = 'button';
    b.onclick = () => hjBeriPeranSemua(b);
    box.appendChild(b);
    const err = node('p', 'form-err'); err.id = 'hjErr'; err.hidden = true; err.setAttribute('role', 'alert'); box.appendChild(err);
  }
  if (!people.length) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Belum ada staff</b>'; return; }
  const t = table([['Staff'], ['Divisi'], ['Hari ini'], ['Bulan ini', 'num'], ['Belum dikerjakan'], ['Catatan staff']]);
  people.forEach((s) => {
    const list = hjSopFor(s, hjHariKe(today));
    const cek = HJ.data.cek.filter((c) => c.staff_id === s.user_id && c.tanggal === today);
    const done = new Set(cek.filter((c) => c.selesai).map((c) => c.sop_id));
    const h = hjHitung(s);
    const tr = node('tr');
    tr.appendChild(staffCell(s.user_id));
    tr.appendChild(node('td', '', hjDiv(s)));
    const td = node('td', 'hj-cell-prog');
    const n = list.filter((x) => done.has(x.id)).length;
    td.appendChild(node('span', '', list.length ? `${n}/${list.length}` : '-'));
    if (list.length) td.appendChild(hjBar(n / list.length * 100, n === list.length ? 'full' : ''));
    tr.appendChild(td);
    tr.appendChild(node('td', 'num', h.wajib ? Math.round(h.beres / h.wajib * 100) + '%' : '-'));
    const sisa = list.filter((x) => !done.has(x.id)).map((x) => x.judul);
    const ts = node('td', 'hj-sisa', sisa.length ? sisa.join(' · ') : (list.length ? 'Semua selesai' : ''));
    tr.appendChild(ts);
    tr.appendChild(node('td', 'hj-sisa', cek.filter((c) => c.catatan).map((c) => `${HJ.data.sop.find((x) => x.id === c.sop_id)?.judul || ''}: ${c.catatan}`).join(' · ')));
    t.tBodies[0].appendChild(tr);
  });
  const w = node('div', 'tbl-wrap'); w.appendChild(t); box.appendChild(w);
}

// --- Atur SOP ---
function hjSop(box) {
  const divs = [...new Set([...DIVISI, ...[...Team.staff.values()].map(hjDiv), ...HJ.data.sop.map((s) => s.divisi)])];
  if (!HJ.div || !divs.includes(HJ.div)) HJ.div = hjDiv(Team.profile) === 'Lainnya' ? divs[0] : hjDiv(Team.profile);
  const chips = node('div', 'chips hj-divs');
  divs.forEach((d) => {
    const n = HJ.data.sop.filter((s) => s.divisi === d && s.aktif).length;
    const b = node('button', d === HJ.div ? 'on' : '', `${d}${n ? ' · ' + n : ''}`); b.type = 'button';
    b.onclick = () => { HJ.div = d; HJ.edit = null; hjRender(); };
    chips.appendChild(b);
  });
  box.appendChild(chips);

  const sops = HJ.data.sop.filter((s) => s.divisi === HJ.div);
  const aktif = sops.filter((s) => s.aktif).sort((a, b) => (a.jam || '99').localeCompare(b.jam || '99') || a.urutan - b.urutan);
  const orang = [...Team.staff.values()].filter((s) => hjDiv(s) === HJ.div && s.peran !== 'owner');

  const bar = node('div', 'hj-sopbar');
  bar.appendChild(node('p', 'team-sum', `${aktif.length} tugas aktif · ${orang.length ? orang.map((s) => s.nama).join(', ') : 'belum ada staff di divisi ini'}`));
  if (SOP_CONTOH[HJ.div]) {
    const isi = node('button', 'ghost sm', `Isi contoh SOP ${HJ.div}`); isi.type = 'button';
    isi.onclick = () => hjIsiContoh(HJ.div, isi);
    bar.appendChild(isi);
  }
  const baru = node('button', 'primary sm', '+ Tugas baru'); baru.type = 'button';
  baru.onclick = () => { HJ.edit = {}; hjRender(); };
  bar.appendChild(baru);
  const semua = node('button', 'primary sm', 'Berikan tugas harian sesuai jenis ke semua'); semua.type = 'button';
  semua.onclick = () => hjBeriPeranSemua(semua);
  bar.appendChild(semua);
  box.appendChild(bar);
  if (Team.isOwner && typeof pwSetKunci === 'function') {
    const kl = node('label', 'check hj-kunci');
    const kc = node('input'); kc.type = 'checkbox'; kc.checked = PW.kunciAktif !== false;
    kl.append(kc, ' Kunci aplikasi staff kalau tugas harian, jobdesk, atau posting terlambat (tidak bisa klik apa-apa sampai dikerjakan)');
    kc.onchange = async () => { kc.disabled = true; const e = await pwSetKunci(kc.checked); kc.disabled = false; if (e) { kc.checked = !kc.checked; hjToast(e); } };
    box.appendChild(kl);
  }
  const err = node('p', 'form-err'); err.id = 'hjErr'; err.hidden = true; err.setAttribute('role', 'alert'); box.appendChild(err);

  if (HJ.edit && !HJ.edit.id) box.appendChild(hjForm(HJ.edit));
  if (!aktif.length && !HJ.edit) {
    box.appendChild(node('div', 'empty')).innerHTML = `<b>Belum ada SOP untuk ${esc(HJ.div)}</b>${SOP_CONTOH[HJ.div] ? 'Klik "Isi contoh SOP" untuk memakai contoh yang sudah detail, lalu ubah sesuai kebiasaan kantor.' : 'Klik "+ Tugas baru" untuk menulis tugas pertama.'}`;
  }
  const ul = node('ul', 'hj-list');
  aktif.forEach((s) => ul.appendChild(HJ.edit?.id === s.id ? hjForm(s) : hjSopCard(s)));
  box.appendChild(ul);
  const non = sops.filter((s) => !s.aktif);
  if (non.length) {
    const det = node('details', 'hj-non');
    det.appendChild(node('summary', '', `${non.length} tugas nonaktif`));
    const u2 = node('ul', 'hj-list');
    non.forEach((s) => u2.appendChild(hjSopCard(s)));
    det.appendChild(u2);
    box.appendChild(det);
  }
}

function hjSopCard(s) {
  const li = node('li', 'hj-item hj-sop' + (s.aktif ? '' : ' off'));
  const row = node('div', 'hj-row');
  const tx = node('div', 'hj-tx');
  const t1 = node('div', 'hj-t1');
  if (s.jam) t1.appendChild(node('span', 'hj-jam', s.jam));
  t1.appendChild(node('b', '', s.judul));
  tx.appendChild(t1);
  const steps = (s.langkah || '').split('\n').filter((x) => x.trim());
  tx.appendChild(node('small', '', `${hjHariTeks(s.hari || [])} · ${s.staff_id ? 'khusus ' + (Team.staff.get(s.staff_id)?.nama || 'staff') : 'semua di divisi'} · ${steps.length} langkah`));
  row.appendChild(tx);
  if (s.aktif) {
    const ub = node('button', 'ghost sm', 'Ubah'); ub.type = 'button'; ub.onclick = () => { HJ.edit = s; hjRender(); };
    row.appendChild(ub);
  }
  const nb = node('button', 'ghost sm', s.aktif ? 'Nonaktifkan' : 'Aktifkan lagi'); nb.type = 'button';
  nb.onclick = () => hjSimpanSop({ id: s.id, aktif: !s.aktif }, nb);
  row.appendChild(nb);
  li.appendChild(row);
  if (steps.length) {
    const ol = node('ol', 'hj-steps');
    steps.forEach((x) => ol.appendChild(node('li', '', x.trim())));
    li.appendChild(ol);
  }
  return li;
}

function hjForm(s) {
  const f = node('form', 'hj-form');
  f.noValidate = true;
  f.innerHTML = `
    <div class="two">
      <label>Judul tugas<input name="judul" maxlength="120" placeholder="Contoh: Packing pesanan"></label>
      <label>Jam <small>opsional</small><input name="jam" maxlength="20" placeholder="08.00 atau 08.00-10.00"></label>
    </div>
    <div class="hj-hari" role="group" aria-label="Hari">${HJ_HARI.map((h, i) => `<label class="inline"><input type="checkbox" name="hari" value="${i + 1}"> ${h}</label>`).join('')}</div>
    <div class="two">
      <label>Untuk<select name="untuk"></select></label>
      <label>Urutan <small>kalau jamnya sama</small><input name="urutan" type="number" min="0" max="999"></label>
    </div>
    <label>Langkah-langkah <small>satu langkah per baris, tulis sejelas mungkin</small><textarea name="langkah" rows="7" maxlength="4000"></textarea></label>
    <div class="k-acts"><button type="submit" class="primary">Simpan tugas</button><button type="button" class="ghost" data-batal>Batal</button></div>`;
  f.judul.value = s.judul || ''; f.jam.value = s.jam || ''; f.urutan.value = s.urutan || 0; f.langkah.value = s.langkah || '';
  const hari = s.hari || SOP_KERJA;
  f.querySelectorAll('[name=hari]').forEach((c) => (c.checked = hari.includes(Number(c.value))));
  f.untuk.appendChild(new Option(`Semua staff divisi ${HJ.div}`, ''));
  [...Team.staff.values()].filter((x) => x.peran !== 'owner').sort((a, b) => a.nama.localeCompare(b.nama))
    .forEach((x) => f.untuk.appendChild(new Option(`Khusus ${x.nama} (${hjDiv(x)})`, x.user_id)));
  f.untuk.value = s.staff_id || '';
  f.querySelector('[data-batal]').onclick = () => { HJ.edit = null; hjRender(); };
  f.onsubmit = (e) => {
    e.preventDefault();
    const h = [...f.querySelectorAll('[name=hari]:checked')].map((c) => Number(c.value));
    const row = { divisi: HJ.div, judul: f.judul.value.trim(), jam: f.jam.value.trim() || null, hari: h, staff_id: f.untuk.value || null,
      urutan: Math.max(0, Math.min(999, Number(f.urutan.value) || 0)), langkah: f.langkah.value.split('\n').map((x) => x.trim()).filter(Boolean).join('\n') || null };
    if (row.judul.length < 2) return hjErr('Judul tugas minimal 2 huruf.');
    if (!h.length) return hjErr('Pilih minimal satu hari.');
    if (s.id) row.id = s.id;
    hjSimpanSop(row, f.querySelector('[type=submit]'));
  };
  return f;
}
function hjErr(m) { const e = $('#hjErr'); if (e) { e.textContent = m || ''; e.hidden = !m; } }

async function hjSimpanSop(row, btn) {
  hjErr('');
  if (btn) btn.disabled = true;
  try {
    const { id, ...isi } = row;
    isi.updated_at = new Date().toISOString();
    const q = id ? Team.from('oa_sop').update(isi).eq('id', id) : Team.from('oa_sop').insert({ ...isi, dibuat_oleh: Team.uid });
    const { data, error } = await q.select();
    if (error) throw new Error(Team.friendly(error));
    [].concat(data || []).forEach((r) => { const i = HJ.data.sop.findIndex((x) => x.id === r.id); if (i >= 0) HJ.data.sop[i] = r; else HJ.data.sop.push(r); });
    HJ.edit = null;
    hjRender();
  } catch (e) { hjErr(e.message); if (btn) btn.disabled = false; }
}

async function hjIsiContoh(div, btn) {
  const ada = new Set(HJ.data.sop.filter((s) => s.divisi === div).map((s) => s.judul.toLowerCase()));
  const rows = SOP_CONTOH[div].filter((c) => !ada.has(c.judul.toLowerCase())).map((c, i) => ({
    divisi: div, judul: c.judul, jam: c.jam || null, hari: c.hari || SOP_KERJA, langkah: c.langkah.join('\n'), urutan: i, dibuat_oleh: Team.uid
  }));
  if (!rows.length) { hjErr(`Semua contoh SOP ${div} sudah ada.`); return; }
  btn.disabled = true;
  const { data, error } = await Team.from('oa_sop').insert(rows).select();
  btn.disabled = false;
  if (error) { hjErr(Team.friendly(error)); return; }
  HJ.data.sop.push(...[].concat(data || []));
  hjRender();
}

// Tugas harian per peran (jenis yang sama dengan rencana 90 hari), khusus untuk orangnya. Tidak menggandakan judul yang sudah ada.
async function hjBeriPeran(orang) {
  const jenisOf = (s) => (typeof pjJenisOf === 'function' ? pjJenisOf(s) : (s.peran === 'owner' ? 'Owner operasional' : hjDiv(s)));
  const ids = orang.map((s) => s.user_id);
  const { data: ada, error: e1 } = await Team.from('oa_sop').select('staff_id,judul').in('staff_id', ids).limit(5000);
  if (e1) return { error: Team.friendly(e1) };
  const rows = orang.flatMap((s) => {
    const sudah = new Set((ada || []).filter((x) => x.staff_id === s.user_id).map((x) => x.judul.toLowerCase()));
    return (SOP_PERAN[jenisOf(s)] || []).filter((c) => !sudah.has(c.judul.toLowerCase())).map((c, i) => ({
      divisi: s.peran === 'owner' ? 'Owner' : hjDiv(s), staff_id: s.user_id, judul: c.judul, jam: c.jam || null,
      hari: c.hari || SOP_KERJA, langkah: c.langkah.join('\n'), urutan: i, dibuat_oleh: Team.uid
    }));
  });
  if (!rows.length) return { n: 0 };
  const { error } = await Team.from('oa_sop').insert(rows);
  if (error) return { error: Team.friendly(error) };
  if (typeof hjLoad === 'function') hjLoad(true);
  return { n: rows.length };
}
async function hjBeriPeranSemua(btn) {
  const orang = [...Team.staff.values()];
  const jenisOf = (s) => (typeof pjJenisOf === 'function' ? pjJenisOf(s) : hjDiv(s));
  if (!confirm(`Berikan tugas harian sesuai jenis masing-masing?\n\n${orang.map((s) => `${s.nama}: ${jenisOf(s)}`).join('\n')}\n\nJenis bisa diganti di Peta Jalan > Rekap tim. Tugas yang sudah ada tidak digandakan.`)) return;
  btn.disabled = true;
  const r = await hjBeriPeran(orang);
  btn.disabled = false;
  if (r.error) { hjErr(r.error); return; }
  hjToast(r.n ? `${r.n} tugas harian diberikan.` : 'Semua orang sudah punya tugas harian sesuai jenisnya.');
}

// --- Target & bonus (Owner) ---
function hjTarget(box) {
  const people = [...Team.staff.values()].filter((s) => s.peran !== 'owner').sort((a, b) => hjDiv(a).localeCompare(hjDiv(b)) || a.nama.localeCompare(b.nama));
  box.appendChild(node('p', 'team-sum', 'Isi angka 0 kalau target itu tidak dipakai untuk staff tersebut. Bonus penuh kalau pencapaian 100%, setengah kalau 80-99%, di bawah 80% belum dapat. Hanya Owner yang bisa melihat dan mengubah halaman ini; staff hanya melihat target dan bonusnya sendiri.'));
  const err = node('p', 'form-err'); err.id = 'hjErr'; err.hidden = true; box.appendChild(err);
  if (!people.length) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Belum ada staff</b>'; return; }
  const t = table([['Staff'], ['Divisi'], ['Hadir %', 'num'], ['Tugas harian %', 'num'], ['Balas /hari', 'num'], ['Posting /minggu', 'num'], ['Bonus penuh (Rp)', 'num'], ['Pencapaian', 'num'], ['Perkiraan bonus', 'num'], ['']]);
  let total = 0;
  people.forEach((s) => {
    const h = hjHitung(s), tg = h.t || { hadir_persen: 95, cek_persen: 90, balas_hari: 0, posting_minggu: 0, bonus: 0 };
    total += h.bonus;
    const tr = node('tr');
    tr.appendChild(staffCell(s.user_id));
    tr.appendChild(node('td', '', hjDiv(s)));
    const inp = {};
    [['hadir_persen', 100], ['cek_persen', 100], ['balas_hari', 100000], ['posting_minggu', 1000], ['bonus', 1000000000]].forEach(([k, max]) => {
      const td = node('td', 'num');
      const i = node('input', k === 'bonus' ? 'hj-num rp' : 'hj-num'); i.type = 'number'; i.min = 0; i.max = max; i.step = k === 'bonus' ? 50000 : 1; i.value = tg[k] ?? 0;
      i.setAttribute('aria-label', k + ' ' + s.nama);
      inp[k] = i; td.appendChild(i); tr.appendChild(td);
    });
    tr.appendChild(node('td', 'num', h.capai == null ? '-' : Math.round(h.capai) + '%'));
    tr.appendChild(node('td', 'num', h.t ? hjRp(h.bonus) : '-'));
    const td = node('td');
    const b = node('button', 'ghost sm', 'Simpan'); b.type = 'button';
    b.onclick = async () => {
      hjErr('');
      const row = { staff_id: s.user_id, updated_at: new Date().toISOString() };
      for (const [k, i] of Object.entries(inp)) {
        const v = Math.round(Number(i.value) || 0);
        if (v < 0 || v > Number(i.max)) return hjErr(`Angka untuk ${s.nama} di luar batas.`);
        row[k] = v;
      }
      b.disabled = true;
      const { data, error } = await Team.from('oa_target').upsert(row, { onConflict: 'staff_id' }).select().single();
      b.disabled = false;
      if (error) return hjErr(Team.friendly(error));
      const list = HJ.data.target, j = list.findIndex((x) => x.staff_id === s.user_id);
      const r = data || row;
      if (j >= 0) list[j] = { ...list[j], ...r }; else list.push(r);
      hjRender();
    };
    td.appendChild(b); tr.appendChild(td);
    t.tBodies[0].appendChild(tr);
  });
  const w = node('div', 'tbl-wrap'); w.appendChild(t); box.appendChild(w);
  const sum = node('div', 'hj-bonus');
  sum.appendChild(node('span', '', `Bulan ${new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}`));
  sum.appendChild(node('b', '', `Total perkiraan bonus: ${hjRp(total)}`));
  box.appendChild(sum);
  const csv = node('button', 'ghost sm', 'Ekspor CSV'); csv.type = 'button'; csv.onclick = () => hjCSV(people);
  box.appendChild(csv);
}

function hjCSV(people) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [['Nama', 'Divisi', 'Hari kerja', 'Hadir', 'Tugas harian selesai', 'Tugas harian wajib', 'Balasan', 'Posting', 'Pencapaian %', 'Bonus penuh', 'Perkiraan bonus'].map(q).join(',')];
  people.forEach((s) => { const h = hjHitung(s); lines.push([s.nama, hjDiv(s), h.hariKerja, h.hadir, h.beres, h.wajib, h.balas, h.posting, h.capai == null ? '' : Math.round(h.capai), h.t?.bonus || 0, Math.round(h.bonus)].map(q).join(',')); });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' }));
  a.download = `target-bonus-${hjTgl(new Date()).slice(0, 7)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---------- Pemicu ---------- */
$('#viewSeg').addEventListener('click', (e) => { if (e.target.closest('button')?.dataset.v === 'harian') hjLoad(true); });
setInterval(() => {
  if (!Team.connected) { if (HJ.data) { HJ.data = null; hjBadge(); } return; }
  const lihat = document.body.dataset.view === 'harian';
  // hemat kuota data: saat dilihat muat ulang tiap 2 menit, kalau tidak dilihat tiap 10 menit (untuk lencana)
  if (!HJ.data || Date.now() - HJ.at > (lihat ? 120000 : 600000)) {
    // jangan ganggu yang sedang mengetik di form/catatan
    if (lihat && hjBox().contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    hjLoad(true);
  }
}, 60000);
setTimeout(() => { if (Team.connected) hjLoad(true); }, 4000);
