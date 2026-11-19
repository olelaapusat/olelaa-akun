/*
  HRD: divisi staff, absensi otomatis, izin, dan nilai kinerja.
  - Absensi: kehadiran, jam kerja, telat & lembur hanya dari scan mesin fingerprint (impor flash disk). Jam aplikasi menyala tidak dipakai.
  - Staff: mengajukan izin / sakit / cuti dari jendela Mode tim.
  - Owner & Ketua: melihat kehadiran hari ini, ringkasan per divisi, kinerja per periode, dan ekspor CSV.
  Skor kinerja 0-100 = kehadiran 40 + aktivitas 30 + jobdesk tepat waktu 30.
  Bagian yang belum punya data tidak dihitung, nilai lain disesuaikan ke 100.
*/
const DIVISI = ['HRD', 'Admin', 'Gudang', 'Konten', 'CS', 'Keuangan', 'Surat jalan', 'Lainnya'];
const DIV_COLORS = {
  HRD: '#8b5cf6', Admin: '#3b82f6', Gudang: '#d97706', Konten: '#e0457b',
  CS: '#10a37f', Keuangan: '#0ea5b7', Lainnya: '#8a92a3'
};
const IZIN_LABEL = { hadir: 'Hadir', izin: 'Izin', sakit: 'Sakit', cuti: 'Cuti', libur: 'Libur' };

let hrdPeriode = '7', hrdDiv = '', hrdData = null, hrdLoading = false;

const hrdTgl = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
// semua jam absen ditampilkan dalam WIB (Asia/Jakarta), apa pun zona waktu komputernya
const hrdJam = (iso) => iso ? new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).replace(':', '.') + ' WIB' : '-';
const hrdDurasi = (a, b) => (a && b) ? Math.max(0, (new Date(b) - new Date(a)) / 3600e3) : 0;
const hrdFmtJam = (h) => h ? `${Math.floor(h)}j ${String(Math.round((h % 1) * 60)).padStart(2, '0')}m` : '-';
const hrdDivOf = (s) => s?.divisi || 'Lainnya';
// Owner tidak ikut dinilai; yang tampil di HRD hanya staff & Ketua
const hrdStaff = () => [...Team.staff.values()].filter((s) => s.peran !== 'owner');

// Absen fingerprint (dari scan mesin, bukan dari aplikasi menyala). Owner bisa mengubah angka di "Atur lembur & telat".
// - Telat: scan masuk lewat jam 08:10 = potongan Rp10.000 (sekali per hari).
// - Wajib 8 jam kerja: jam pulang wajib = scan masuk + 8 jam (masuk 09:00 -> pulang 17:00). Pulang sebelum itu = kurang jam.
// - Lembur: dihitung setelah jam pulang wajib, paling cepat jam 15:00 (masuk 07:00 + 8 jam). Rp10.000 per jam, dihitung per menit, dibulatkan ke Rp100.
// - Istirahat 1 jam (Jumat 1,5 jam untuk shalat Jumat). Kelebihan istirahat (scan istirahat -> balik istirahat lebih dari 1 jam) memotong menit lembur hari itu.
// - Kehadiran & jam kerja HANYA dari scan fingerprint, bukan dari Olelaa Akun menyala.
const LEMBUR_DEF = { mulai: '15:00', tarif: 10000, masuk: '08:10', potong: 10000, jamKerja: 8, potongKurang: 10000, istirahat: 60, istirahatJumat: 90 };
let hrdLemburSet = { ...LEMBUR_DEF };
const hrdRp = (n) => 'Rp' + Math.round(n).toLocaleString('id-ID');
// uang lembur satu hari, dibulatkan ke Rp100 terdekat; total = jumlah uang per hari (supaya cocok dengan daftar)
const hrdLemburRp = (mnt) => Math.round(mnt * hrdLemburSet.tarif / 60 / 100) * 100;
const hrdFmtMnt = (m) => { const j = Math.floor(m / 60), r = m % 60; return j && r ? `${j} jam ${r} mnt` : j ? `${j} jam` : `${r} mnt`; };
const hrdJamPada = (tgl, hhmm) => { const [h, m] = hhmm.split(':').map(Number); return new Date(`${tgl}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+07:00`); };
const hrdFp = (a) => a && a.status === 'hadir';
// jam pulang wajib = scan masuk + jam kerja (kalau scan masuk ada), paling cepat jam mulai lembur
function hrdPulangWajib(a) {
  const normal = hrdJamPada(a.tanggal, hrdLemburSet.mulai);
  if (!a.fp_masuk) return normal;
  const wajib = new Date(new Date(a.fp_masuk).getTime() + hrdLemburSet.jamKerja * 3600e3);
  return wajib > normal ? wajib : normal;
}
// jatah istirahat hari itu (menit): Jumat lebih panjang untuk shalat Jumat
function hrdJatahIstirahat(tgl) {
  const jumat = new Date(tgl + 'T12:00:00+07:00').getUTCDay() === 5;
  return Number(jumat ? (hrdLemburSet.istirahatJumat ?? LEMBUR_DEF.istirahatJumat) : (hrdLemburSet.istirahat ?? LEMBUR_DEF.istirahat));
}
// menit istirahat lebih dari jatah (0 kalau scan istirahat / balik istirahat tidak lengkap)
function hrdLebihIstirahat(a) {
  if (!hrdFp(a) || !a.fp_istirahat || !a.fp_kembali) return 0;
  const lama = Math.floor((new Date(a.fp_kembali) - new Date(a.fp_istirahat)) / 60000);
  return Math.max(0, lama - hrdJatahIstirahat(a.tanggal));
}
// menit lembur (menit penuh) dari scan pulang fingerprint, dikurangi kelebihan istirahat
function hrdLemburMntKotor(a) {
  if (!hrdFp(a) || !a.fp_pulang) return 0;
  return Math.max(0, Math.floor((new Date(a.fp_pulang) - hrdPulangWajib(a)) / 60000));
}
function hrdLemburMnt(a) {
  return Math.max(0, hrdLemburMntKotor(a) - hrdLebihIstirahat(a));
}
// menit telat dari scan masuk (0 = tepat waktu)
function hrdTelatMnt(a) {
  if (!hrdFp(a) || !a.fp_masuk) return 0;
  if (typeof absenSetengah === 'function' && absenSetengah(a)) return 0;   // setengah hari: tidak dihitung telat, tidak dipotong
  return Math.max(0, Math.floor((new Date(a.fp_masuk) - hrdJamPada(a.tanggal, hrdLemburSet.masuk)) / 60000));
}
// potongan per hari: telat (masuk lewat jam) + kerja kurang dari jam kerja wajib; setengah hari bebas keduanya
const hrdPotongTelat = (a) => (hrdTelatMnt(a) > 0 ? hrdLemburSet.potong : 0);
const hrdPotongKurang = (a) => (hrdKurangMnt(a) > 0 ? Number(hrdLemburSet.potongKurang ?? LEMBUR_DEF.potongKurang) : 0);
const hrdPotong = (a) => hrdPotongTelat(a) + hrdPotongKurang(a);
// kurang jam: scan pulang sebelum masuk + jam kerja
function hrdKurangMnt(a) {
  if (!hrdFp(a) || !a.fp_masuk || !a.fp_pulang) return 0;
  if (typeof absenSetengah === 'function' && absenSetengah(a)) return 0;   // setengah hari: tidak dihitung kurang jam
  const wajib = new Date(new Date(a.fp_masuk).getTime() + hrdLemburSet.jamKerja * 3600e3);
  return Math.max(0, Math.ceil((wajib - new Date(a.fp_pulang)) / 60000));
}

function hrdRange() {
  const end = new Date(); end.setHours(0, 0, 0, 0);
  let n = hrdPeriode === 'hari' ? 1 : Number(hrdPeriode);
  if (hrdPeriode === 'bulan') n = end.getDate();
  const start = new Date(end); start.setDate(start.getDate() - (n - 1));
  return { start, end, from: hrdTgl(start), to: hrdTgl(end), days: n };
}

async function hrdLoad() {
  const r = hrdRange();
  const [ab, ak, jd, cp, lb] = await Promise.all([
    Team.from('oa_absen').select('*').gte('tanggal', r.from).lte('tanggal', r.to).limit(5000),
    Team.from('oa_aktivitas').select('staff_id,pos,aksi,created_at').gte('created_at', r.start.toISOString()).limit(50000),
    Team.from('oa_jobdesk').select('staff_id,status,tenggat,updated_at').gte('tenggat', r.from).lte('tenggat', r.to).limit(5000),
    Team.from('oa_chat_performa').select('*').gte('tanggal', hrdTgl(new Date(Date.now() - 40 * 86400e3))).limit(5000),
    Team.from('oa_pengaturan').select('*').eq('kunci', 'lembur').maybeSingle()
  ]);
  try { const v = JSON.parse(lb?.data?.nilai || 'null'); if (v && /^\d{1,2}:\d{2}$/.test(v.mulai) && v.tarif >= 0) hrdLemburSet = { ...LEMBUR_DEF, ...v, tarif: Number(v.tarif), potong: Number(v.potong ?? LEMBUR_DEF.potong), jamKerja: Number(v.jamKerja ?? LEMBUR_DEF.jamKerja), potongKurang: Number(v.potongKurang ?? LEMBUR_DEF.potongKurang), istirahat: Number(v.istirahat ?? LEMBUR_DEF.istirahat), istirahatJumat: Number(v.istirahatJumat ?? LEMBUR_DEF.istirahatJumat) }; } catch {}
  if (ab.error) throw new Error(/oa_absen|does not exist|schema cache/i.test(ab.error.message || '')
    ? 'Tabel absensi belum ada. Jalankan ulang mode-tim.sql terbaru di Supabase.' : Team.friendly(ab.error));
  return { range: r, absen: ab.data || [], akt: ak.data || [], job: jd.error ? [] : (jd.data || []), chat: cp.error ? [] : (cp.data || []), at: Date.now() };
}

// Nilai kinerja satu staff dalam periode
function hrdKinerja(d) {
  const today = hrdTgl(new Date());
  const people = hrdStaff();
  // hari kerja = tanggal yang ada minimal satu staff hadir. Hari ini baru dihitung kalau staff itu sudah masuk.
  // hadir = ada scan masuk fingerprint (bukan dari Olelaa Akun menyala)
  const kerja = new Set(d.absen.filter((a) => a.status === 'hadir' && a.fp_masuk && a.tanggal !== today).map((a) => a.tanggal));
  const rows = people.map((s) => {
    const mine = d.absen.filter((a) => a.staff_id === s.user_id);
    const hadir = mine.filter((a) => a.status === 'hadir' && a.fp_masuk);
    const absenIzin = mine.filter((a) => ['izin', 'sakit', 'cuti', 'libur'].includes(a.status) && kerja.has(a.tanggal)).length;
    const jam = hadir.reduce((n, a) => n + hrdDurasi(a.fp_masuk, a.fp_pulang), 0);
    const lembur = mine.reduce((n, a) => n + hrdLemburMnt(a), 0);
    const akt = d.akt.filter((a) => a.staff_id === s.user_id);
    const kirim = akt.filter((a) => a.pos === 'kirim' && !/^Posting konten/.test(a.aksi || '')).length;
    const posting = akt.filter((a) => /^Posting konten/.test(a.aksi || '')).length;
    const jobs = d.job.filter((j) => j.staff_id === s.user_id && j.status !== 'batal' && j.tenggat <= today);
    const tepat = jobs.filter((j) => j.status === 'selesai' && hrdTgl(new Date(j.updated_at)) <= j.tenggat).length;
    return {
      s, hadir: hadir.length, izin: mine.filter((a) => ['izin', 'sakit', 'cuti'].includes(a.status)).length,
      wajib: Math.max(0, kerja.size - absenIzin) + (hadir.some((a) => a.tanggal === today) ? 1 : 0), jam, rataJam: hadir.length ? jam / hadir.length : 0,
      lembur, uangLembur: mine.reduce((n, a) => n + hrdLemburRp(hrdLemburMnt(a)), 0),
      telat: mine.filter((a) => hrdTelatMnt(a) > 0).length, potongan: mine.reduce((n, a) => n + hrdPotong(a), 0),
      kurang: mine.filter((a) => hrdKurangMnt(a) > 0).length,
      aksi: akt.length, kirim, posting, jobTotal: jobs.length, jobTepat: tepat, jobTelat: jobs.length - tepat
    };
  });
  const aktif = rows.map((r) => r.aksi).filter((n) => n > 0).sort((a, b) => a - b);
  const median = aktif.length ? aktif[Math.floor(aktif.length / 2)] : 0;
  rows.forEach((r) => {
    let nilai = 0, bobot = 0;
    if (r.wajib > 0) { nilai += 40 * Math.min(1, r.hadir / r.wajib); bobot += 40; }
    if (median > 0) { nilai += 30 * Math.min(1, r.aksi / median); bobot += 30; }
    if (r.jobTotal > 0) { nilai += 30 * (r.jobTepat / r.jobTotal); bobot += 30; }
    r.skor = bobot ? Math.round(nilai / bobot * 100) : null;
  });
  return rows;
}

function hrdSkorCell(skor) {
  const td = el('td', 'num');
  if (skor == null) { td.textContent = '-'; td.title = 'Belum ada data di periode ini'; return td; }
  const b = el('span', 'hrd-skor ' + (skor >= 80 ? 'baik' : skor >= 60 ? 'cukup' : 'kurang'), String(skor));
  b.title = skor >= 80 ? 'Baik' : skor >= 60 ? 'Cukup' : 'Perlu perhatian';
  td.appendChild(b);
  return td;
}

async function renderHRD(force) {
  const box = $('#hrdPanel');
  if (!box || !Team.isManager) return;
  if (!hrdData || force || Date.now() - hrdData.at > 30000) {
    if (hrdLoading) return;
    hrdLoading = true;
    if (!hrdData) box.innerHTML = '<p class="team-sum">Memuat data HRD...</p>';
    try { hrdData = await hrdLoad(); }
    catch (e) { hrdLoading = false; box.innerHTML = ''; box.appendChild(el('div', 'empty')).innerHTML = '<b>Data HRD belum bisa dimuat</b>'; box.querySelector('.empty').appendChild(document.createTextNode(e.message)); return; }
    hrdLoading = false;
  }
  hrdPaint();
}

function hrdPaint() {
  const box = $('#hrdPanel');
  const d = hrdData;
  box.innerHTML = '';
  const today = hrdTgl(new Date());
  const pass = (s) => !hrdDiv || hrdDivOf(s) === hrdDiv;
  const people = hrdStaff().sort((a, b) => hrdDivOf(a).localeCompare(hrdDivOf(b)) || a.nama.localeCompare(b.nama));

  // --- bar: periode, divisi, segarkan, ekspor ---
  const bar = el('div', 'hrd-bar');
  const per = el('div', 'seg hrd-per');
  [['hari', 'Hari ini'], ['7', '7 hari'], ['30', '30 hari'], ['bulan', 'Bulan ini']].forEach(([v, t]) => {
    const b = el('button', v === hrdPeriode ? 'on' : '', t);
    b.setAttribute('aria-pressed', v === hrdPeriode);
    b.onclick = () => { hrdPeriode = v; hrdData = null; renderHRD(true); };
    per.appendChild(b);
  });
  bar.appendChild(per);
  const sel = el('select'); sel.setAttribute('aria-label', 'Divisi');
  sel.appendChild(new Option('Semua divisi', ''));
  [...new Set([...DIVISI, ...people.map(hrdDivOf)])].forEach((x) => sel.appendChild(new Option(x, x)));
  sel.value = hrdDiv;
  sel.onchange = () => { hrdDiv = sel.value; hrdPaint(); };
  bar.appendChild(sel);
  const sp = el('span', 'hrd-gap'); bar.appendChild(sp);
  const seg = el('button', 'ghost sm', 'Segarkan'); seg.onclick = () => renderHRD(true); bar.appendChild(seg);
  const fpB = el('button', 'ghost sm', 'Impor fingerprint (flashdisk)'); fpB.title = 'Baca file absen hasil download dari mesin fingerprint'; fpB.onclick = () => fpPilihFile(); bar.appendChild(fpB); const fpC = el('button', 'ghost sm', 'Cek & edit absen'); fpC.onclick = () => fpCekEdit(); bar.appendChild(fpC);
  const csv = el('button', 'ghost sm', 'Ekspor CSV'); csv.onclick = () => hrdCSV(); bar.appendChild(csv);
  box.appendChild(bar);

  if (!people.length) {
    box.appendChild(el('div', 'empty')).innerHTML = '<b>Belum ada staff</b>Staff muncul di sini setelah login Mode tim.';
    return;
  }

  const absenHariIni = new Map(d.absen.filter((a) => a.tanggal === today).map((a) => [a.staff_id, a]));
  const kin = hrdKinerja(d);
  const kinOf = new Map(kin.map((r) => [r.s.user_id, r]));

  // --- ringkasan per divisi ---
  box.appendChild(el('h3', 'sub', 'Ringkasan divisi'));
  const cards = el('div', 'hrd-divs');
  const divs = [...new Set(people.map(hrdDivOf))].filter((x) => !hrdDiv || x === hrdDiv);
  divs.sort((a, b) => DIVISI.indexOf(a) - DIVISI.indexOf(b));
  divs.forEach((dv) => {
    const org = people.filter((s) => hrdDivOf(s) === dv);
    const hadir = org.filter((s) => absenHariIni.get(s.user_id)?.status === 'hadir').length;
    const on = org.filter((s) => Team.staffStatus(s.user_id) !== 'mati').length;
    const sk = org.map((s) => kinOf.get(s.user_id)?.skor).filter((x) => x != null);
    const c = el('div', 'hrd-div');
    c.style.setProperty('--pc', DIV_COLORS[dv] || '#8a92a3');
    c.appendChild(el('b', '', dv));
    c.appendChild(el('span', '', `${org.length} orang · ${hadir} hadir hari ini · ${on} online`));
    c.appendChild(el('span', 'hrd-div-skor', sk.length ? `Rata-rata skor ${Math.round(sk.reduce((a, b) => a + b, 0) / sk.length)}` : 'Skor belum ada'));
    c.onclick = () => { hrdDiv = hrdDiv === dv ? '' : dv; hrdPaint(); };
    cards.appendChild(c);
  });
  box.appendChild(cards);

  // --- kehadiran hari ini ---
  box.appendChild(el('h3', 'sub', 'Kehadiran hari ini'));
  const t1 = table([['Staff'], ['Divisi'], ['Status'], ['Masuk', 'num'], ['Terakhir aktif', 'num'], ['Jam kerja', 'num'], ['Catatan']]);
  people.filter(pass).forEach((s) => {
    const a = absenHariIni.get(s.user_id);
    const tr = el('tr');
    tr.appendChild(staffCell(s.user_id));
    tr.appendChild(el('td', '', hrdDivOf(s)));
    const st = a ? (a.status === 'hadir' ? (typeof absenSetengah === 'function' && absenSetengah(a) ? 'Hadir ½ hari' : 'Hadir') : IZIN_LABEL[a.status]) : 'Belum masuk';
    tr.appendChild(el('td', 'hrd-st ' + (a ? a.status : 'belum'), st));
    tr.appendChild(el('td', 'num', hrdJam(a?.masuk)));
    tr.appendChild(el('td', 'num', hrdJam(a?.pulang)));
    tr.appendChild(el('td', 'num', hrdFmtJam(hrdDurasi(a?.masuk, a?.pulang))));
    tr.appendChild(el('td', '', a?.catatan || ''));
    t1.tBodies[0].appendChild(tr);
  });
  box.appendChild(hrdWrap(t1));

  // --- kinerja ---
  const r = d.range;
  const perTeks = hrdPeriode === 'hari' ? 'hari ini' : hrdPeriode === 'bulan' ? 'bulan ini' : hrdPeriode + ' hari terakhir';
  box.appendChild(el('h3', 'sub', `Kinerja ${perTeks}`));
  const t2 = table([['Staff'], ['Divisi'], ['Hadir', 'num'], ['Izin', 'num'], ['Rata jam', 'num'], ['Telat', 'num'], ['Lembur', 'num'], ['Aksi', 'num'], ['Balasan terkirim', 'num'], ['Posting', 'num'], ['Jobdesk tepat / telat', 'num'], ['Chat toko', 'num'], ['Skor', 'num']]);
  kin.filter((x) => pass(x.s)).sort((a, b) => (b.skor ?? -1) - (a.skor ?? -1)).forEach((x) => {
    const tr = el('tr');
    tr.appendChild(staffCell(x.s.user_id));
    tr.appendChild(el('td', '', hrdDivOf(x.s)));
    tr.appendChild(el('td', 'num', x.wajib ? `${x.hadir}/${x.wajib}` : String(x.hadir)));
    tr.appendChild(el('td', 'num', String(x.izin)));
    tr.appendChild(el('td', 'num', hrdFmtJam(x.rataJam)));
    const tdT = el('td', 'num' + (x.potongan ? ' hrd-merah' : ''), x.potongan ? `${x.telat ? x.telat + 'x telat' : ''}${x.telat && x.kurang ? ', ' : ''}${x.kurang ? x.kurang + 'x kurang jam' : ''} · -${hrdRp(x.potongan)}` : '-'); if (x.kurang) tdT.title = `${x.kurang} hari pulang sebelum ${hrdLemburSet.jamKerja} jam`;
    tr.appendChild(tdT);
    tr.appendChild(el('td', 'num', x.lembur ? `${hrdFmtMnt(x.lembur)} · ${hrdRp(x.uangLembur)}` : '-'));
    tr.appendChild(el('td', 'num', String(x.aksi)));
    tr.appendChild(el('td', 'num', String(x.kirim)));
    tr.appendChild(el('td', 'num', String(x.posting)));
    tr.appendChild(el('td', 'num', x.jobTotal ? `${x.jobTepat} / ${x.jobTelat}` : '-'));
    const cr = cpStaffRata(x.s.user_id, d.chat);
    const tc = el('td', 'num'); tc.title = 'Rata-rata persentase chat dibalas di toko yang dia jaga';
    if (cr == null) tc.textContent = '-'; else tc.appendChild(el('span', 'hrd-skor ' + cpWarna(cr), `${Math.round(cr)}%`));
    tr.appendChild(tc);
    tr.appendChild(hrdSkorCell(x.skor));
    t2.tBodies[0].appendChild(tr);
  });
  box.appendChild(hrdWrap(t2));
  box.appendChild(el('p', 'hint', `Skor 0-100: kehadiran 40 (hadir dibanding hari kerja tim, izin tidak mengurangi), aktivitas 30 (dibanding nilai tengah tim), jobdesk 30 (selesai sebelum tenggat). Periode ${r.from} s/d ${r.to}.`));

  // --- lembur ---
  hrdLemburPaint(box, d, pass, perTeks);

  // --- performa chat toko ---
  cpPaint(box, d.chat);

  // --- izin ---
  const iz = d.absen.filter((a) => ['izin', 'sakit', 'cuti', 'libur'].includes(a.status) && pass(Team.staff.get(a.staff_id)))
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  box.appendChild(el('h3', 'sub', 'Izin, sakit & cuti'));
  if (!iz.length) { box.appendChild(el('p', 'team-sum', 'Tidak ada pengajuan di periode ini.')); return; }
  const t3 = table([['Tanggal'], ['Staff'], ['Jenis'], ['Keterangan']]);
  iz.forEach((a) => {
    const tr = el('tr');
    tr.appendChild(el('td', '', new Date(a.tanggal + 'T00:00').toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })));
    tr.appendChild(staffCell(a.staff_id));
    tr.appendChild(el('td', 'hrd-st ' + a.status, IZIN_LABEL[a.status]));
    tr.appendChild(el('td', '', a.catatan || ''));
    t3.tBodies[0].appendChild(tr);
  });
  box.appendChild(hrdWrap(t3));
}

function hrdLemburPaint(box, d, pass, perTeks) {
  const L = hrdLemburSet;
  const head = el('div', 'hrd-lb-head');
  head.appendChild(el('h3', 'sub', `Telat, jam kerja & lembur ${perTeks}`));
  if (Team.isOwner) { const b = el('button', 'ghost sm', 'Atur lembur & telat'); b.onclick = hrdLemburAtur; head.appendChild(b); }
  box.appendChild(head);
  box.appendChild(el('p', 'hint', `Aturan (dari scan fingerprint): masuk lewat jam ${L.masuk} = telat, dipotong ${hrdRp(L.potong)}. Wajib ${L.jamKerja} jam kerja: jam pulang = jam masuk + ${L.jamKerja} jam (masuk 07.00 pulang 15.00, masuk 09.00 pulang 17.00 tetap dipotong telat). Kerja kurang dari ${L.jamKerja} jam dipotong ${hrdRp(L.potongKurang ?? LEMBUR_DEF.potongKurang)}. Setengah hari (masuk mulai 12.00 atau pulang sebelum 13.00, kerja kurang dari ${L.jamKerja} jam) tidak dipotong. Lembur dihitung setelah jam pulang wajib (paling cepat ${L.mulai}), ${hrdRp(L.tarif)} per jam, per menit, dibulatkan ke Rp100. Istirahat ${L.istirahat ?? LEMBUR_DEF.istirahat} menit, hari Jumat ${L.istirahatJumat ?? LEMBUR_DEF.istirahatJumat} menit (shalat Jumat); kelebihan istirahat memotong lembur hari itu (mis. lembur 1 jam, istirahat lebih 30 menit = lembur 30 menit). Semua dari scan fingerprint (bukan dari aplikasi menyala); data muncul setelah impor fingerprint.`));
  const rows = d.absen.filter((a) => (hrdLemburMntKotor(a) > 0 || hrdLebihIstirahat(a) > 0 || hrdTelatMnt(a) > 0 || hrdKurangMnt(a) > 0) && pass(Team.staff.get(a.staff_id)) && Team.staff.get(a.staff_id)?.peran !== 'owner')
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || staffName(a.staff_id).localeCompare(staffName(b.staff_id)));
  if (!rows.length) { box.appendChild(el('p', 'team-sum', 'Belum ada telat atau lembur di periode ini.')); return; }
  const t = table([['Tanggal'], ['Staff'], ['Masuk', 'num'], ['Istirahat', 'num'], ['Balik istirahat', 'num'], ['Pulang', 'num'], ['Pulang wajib', 'num'], ['Telat', 'num'], ['Kurang jam', 'num'], ['Lebih istirahat', 'num'], ['Lembur', 'num'], ['Uang lembur', 'num'], ['Potongan', 'num']]);
  const per = new Map();
  rows.forEach((a) => {
    const tr = el('tr'), j = hrdLemburMnt(a), tl = hrdTelatMnt(a), kr = hrdKurangMnt(a), pot = hrdPotong(a), rp = hrdLemburRp(j);
    const tdTgl = el('td', '', new Date(a.tanggal + 'T00:00').toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }));
    if (typeof absenSetengah === 'function' && absenSetengah(a)) tdTgl.appendChild(el('span', 'tag-setengah', '½ hari'));
    tr.appendChild(tdTgl);
    tr.appendChild(staffCell(a.staff_id));
    tr.appendChild(el('td', 'num' + (tl ? ' hrd-merah' : ''), hrdJam(a.fp_masuk)));
    tr.appendChild(el('td', 'num', hrdJam(a.fp_istirahat)));
    tr.appendChild(el('td', 'num', hrdJam(a.fp_kembali)));
    tr.appendChild(el('td', 'num', hrdJam(a.fp_pulang)));
    tr.appendChild(el('td', 'num', a.fp_masuk ? hrdJam(new Date(new Date(a.fp_masuk).getTime() + L.jamKerja * 3600e3).toISOString()) : '-'));
    tr.appendChild(el('td', 'num' + (tl ? ' hrd-merah' : ''), tl ? hrdFmtMnt(tl) : '-'));
    tr.appendChild(el('td', 'num' + (kr ? ' hrd-merah' : ''), kr ? hrdFmtMnt(kr) : '-'));
    const li = hrdLebihIstirahat(a), jk = hrdLemburMntKotor(a);
    tr.appendChild(el('td', 'num' + (li ? ' hrd-merah' : ''), li ? hrdFmtMnt(li) : '-'));
    const tdJ = el('td', 'num', j ? hrdFmtMnt(j) : '-');
    if (li && jk) tdJ.title = `Lembur ${hrdFmtMnt(jk)} dipotong lebih istirahat ${hrdFmtMnt(li)}`;
    tr.appendChild(tdJ);
    tr.appendChild(el('td', 'num', j ? hrdRp(rp) : '-'));
    tr.appendChild(el('td', 'num' + (pot ? ' hrd-merah' : ''), pot ? '-' + hrdRp(pot) : '-'));
    t.tBodies[0].appendChild(tr);
    const p = per.get(a.staff_id) || { j: 0, rp: 0, tl: 0, pot: 0, kr: 0 };
    p.j += j; p.rp += rp; p.tl += tl ? 1 : 0; p.pot += pot; p.kr += kr ? 1 : 0;
    per.set(a.staff_id, p);
  });
  [...per].forEach(([uid, p]) => {
    const tr = el('tr', 'hrd-total');
    tr.appendChild(el('td', '', 'Total'));
    tr.appendChild(staffCell(uid));
    tr.appendChild(el('td', 'num', ''));
    tr.appendChild(el('td', 'num', ''));
    const tdB = el('td', 'num', `Bersih ${p.rp - p.pot < 0 ? '-' : ''}${hrdRp(Math.abs(p.rp - p.pot))}`); tdB.title = 'Uang lembur dikurangi potongan (telat + kurang jam)';
    tr.appendChild(tdB);
    tr.appendChild(el('td', 'num', p.tl ? `${p.tl}x` : '-'));
    tr.appendChild(el('td', 'num', p.kr ? `${p.kr}x` : '-'));
    tr.appendChild(el('td', 'num', ''));
    tr.appendChild(el('td', 'num', p.j ? hrdFmtMnt(p.j) : '-'));
    tr.appendChild(el('td', 'num', hrdRp(p.rp)));
    tr.appendChild(el('td', 'num', p.pot ? '-' + hrdRp(p.pot) : '-'));
    t.tBodies[0].appendChild(tr);
  });
  box.appendChild(hrdWrap(t));
}

function hrdLemburAtur() {
  let dlg = document.getElementById('dlgLembur');
  if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'dlgLembur'; dlg.className = 'fp-dlg'; document.body.appendChild(dlg); }
  const L = hrdLemburSet;
  dlg.innerHTML = '<h2>Atur lembur & telat</h2><p class="hint">Semua dihitung dari scan mesin fingerprint.</p>'
    + '<label class="inline">Telat kalau scan masuk lewat jam <input type="time" id="lbMasuk"></label>'
    + '<label class="inline">Potongan telat per hari (Rp) <input type="number" id="lbPotong" min="0" step="1000" style="width:9em"></label>'
    + '<label class="inline">Potongan kerja kurang dari jam wajib (Rp) <input type="number" id="lbPotongKurang" min="0" step="1000" style="width:9em"></label>'
    + '<label class="inline">Jam kerja wajib per hari <input type="number" id="lbJamKerja" min="1" max="16" step="0.5" style="width:6em"> jam</label>'
    + '<label class="inline">Lembur paling cepat dihitung setelah jam <input type="time" id="lbMulai"></label>'
    + '<label class="inline">Jatah istirahat <input type="number" id="lbIstirahat" min="0" max="240" step="5" style="width:6em"> menit (lebihnya memotong lembur)</label>'
    + '<label class="inline">Jatah istirahat hari Jumat <input type="number" id="lbIstirahatJumat" min="0" max="240" step="5" style="width:6em"> menit (shalat Jumat)</label>'
    + '<label class="inline">Uang lembur per 1 jam (Rp) <input type="number" id="lbTarif" min="0" step="1000" style="width:9em"></label>'
    + '<p class="form-err" id="lbErr" hidden></p><div class="row"><button class="ghost" type="button" id="lbBatal">Batal</button><button class="primary" type="button" id="lbSimpan">Simpan</button></div>';
  const q = (id) => dlg.querySelector('#' + id);
  q('lbMasuk').value = L.masuk.padStart(5, '0'); q('lbPotong').value = L.potong; q('lbPotongKurang').value = L.potongKurang ?? LEMBUR_DEF.potongKurang; q('lbJamKerja').value = L.jamKerja;
  q('lbMulai').value = L.mulai.padStart(5, '0'); q('lbTarif').value = L.tarif; q('lbIstirahat').value = L.istirahat ?? LEMBUR_DEF.istirahat; q('lbIstirahatJumat').value = L.istirahatJumat ?? LEMBUR_DEF.istirahatJumat;
  q('lbBatal').onclick = () => dlg.close();
  q('lbSimpan').onclick = async () => {
    const v = { mulai: q('lbMulai').value, tarif: Math.round(Number(q('lbTarif').value)), masuk: q('lbMasuk').value, potong: Math.round(Number(q('lbPotong').value)), potongKurang: Math.round(Number(q('lbPotongKurang').value)), jamKerja: Number(q('lbJamKerja').value), istirahat: Math.round(Number(q('lbIstirahat').value)), istirahatJumat: Math.round(Number(q('lbIstirahatJumat').value)) };
    const err = q('lbErr');
    if (![v.mulai, v.masuk].every((x) => /^\d{2}:\d{2}$/.test(x)) || !(v.tarif >= 0 && v.tarif <= 1e7) || !(v.potong >= 0 && v.potong <= 1e7) || !(v.potongKurang >= 0 && v.potongKurang <= 1e7) || !(v.jamKerja >= 1 && v.jamKerja <= 16) || !(v.istirahat >= 0 && v.istirahat <= 240) || !(v.istirahatJumat >= 0 && v.istirahatJumat <= 240)) { err.textContent = 'Isi jam dan nominal dengan benar.'; err.hidden = false; return; }
    const { error } = await Team.from('oa_pengaturan').upsert({ kunci: 'lembur', nilai: JSON.stringify(v), updated_at: new Date().toISOString() });
    if (error) { err.textContent = Team.friendly(error); err.hidden = false; return; }
    hrdLemburSet = v;
    dlg.close(); hrdPaint();
  };
  dlg.showModal();
}

function hrdWrap(t) { const w = el('div', 'tbl-wrap'); w.appendChild(t); return w; }

function hrdCSV() {
  if (!hrdData) return;
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Nama', 'Email', 'Divisi', 'Hadir', 'Hari kerja', 'Izin', 'Rata jam kerja', 'Telat (kali)', 'Potongan (telat + kurang jam)', 'Pulang kurang jam (kali)', 'Lembur (menit)', 'Uang lembur', 'Lembur dikurangi potongan', 'Aksi', 'Balasan terkirim', 'Posting', 'Jobdesk tepat', 'Jobdesk telat', 'Skor'];
  const lines = [head.map(q).join(',')];
  hrdKinerja(hrdData).filter((x) => !hrdDiv || hrdDivOf(x.s) === hrdDiv).forEach((x) => lines.push([
    x.s.nama, x.s.email, hrdDivOf(x.s), x.hadir, x.wajib, x.izin, x.rataJam.toFixed(2), x.telat, x.potongan, x.kurang, x.lembur, x.uangLembur, x.uangLembur - x.potongan, x.aksi, x.kirim, x.posting, x.jobTepat, x.jobTelat, x.skor ?? ''
  ].map(q).join(',')));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `kinerja-${hrdData.range.from}_${hrdData.range.to}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---------- Pengajuan izin (semua peran, di jendela Mode tim) ---------- */
function hrdIzinReset() {
  const t = $('#izTgl'); if (t && !t.value) t.value = hrdTgl(new Date());
  $('#timIzin').hidden = !Team.connected;
}
$('#izKirim').addEventListener('click', async () => {
  const info = $('#izInfo');
  const tanggal = $('#izTgl').value, status = $('#izJenis').value, catatan = $('#izCatatan').value.trim();
  if (!tanggal) { info.textContent = 'Pilih tanggalnya dulu.'; return; }
  if (!catatan) { info.textContent = 'Tulis keterangan singkat, misalnya alasan izin.'; return; }
  $('#izKirim').disabled = true; info.textContent = 'Mengirim...';
  try {
    const { error } = await Team.from('oa_absen').upsert({ staff_id: Team.uid, tanggal, status, catatan }, { onConflict: 'staff_id,tanggal' });
    if (error) throw new Error(/oa_absen|does not exist|schema cache/i.test(error.message || '')
      ? 'Fitur izin belum aktif. Minta Owner menjalankan ulang mode-tim.sql terbaru.' : Team.friendly(error));
    info.textContent = `${IZIN_LABEL[status]} untuk ${new Date(tanggal + 'T00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })} sudah terkirim ke HRD.`;
    $('#izCatatan').value = '';
    hrdData = null;
  } catch (e) { info.textContent = e.message; }
  finally { $('#izKirim').disabled = false; }
});
// segarkan panel HRD setiap menit selama dibuka
setInterval(() => { if (document.body.dataset.view === 'tim' && !$('#hrdPanel').hidden) renderHRD(true); }, 60000);
