/*
  HRD: divisi staff, absensi otomatis, izin, dan nilai kinerja.
  - Absensi: jam masuk & pulang dicatat server (oa_absen_hadir) selama Olelaa Akun menyala.
  - Staff: mengajukan izin / sakit / cuti dari jendela Mode tim.
  - Owner & Ketua: melihat kehadiran hari ini, ringkasan per divisi, kinerja per periode, dan ekspor CSV.
  Skor kinerja 0-100 = kehadiran 40 + aktivitas 30 + jobdesk tepat waktu 30.
  Bagian yang belum punya data tidak dihitung, nilai lain disesuaikan ke 100.
*/
const DIVISI = ['HRD', 'Admin', 'Gudang', 'Konten', 'CS', 'Keuangan', 'Lainnya'];
const DIV_COLORS = {
  HRD: '#8b5cf6', Admin: '#3b82f6', Gudang: '#d97706', Konten: '#e0457b',
  CS: '#10a37f', Keuangan: '#0ea5b7', Lainnya: '#8a92a3'
};
const IZIN_LABEL = { hadir: 'Hadir', izin: 'Izin', sakit: 'Sakit', cuti: 'Cuti', libur: 'Libur' };

let hrdPeriode = '7', hrdDiv = '', hrdData = null, hrdLoading = false;

const hrdTgl = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const hrdJam = (iso) => iso ? new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-';
const hrdDurasi = (a, b) => (a && b) ? Math.max(0, (new Date(b) - new Date(a)) / 3600e3) : 0;
const hrdFmtJam = (h) => h ? `${Math.floor(h)}j ${String(Math.round((h % 1) * 60)).padStart(2, '0')}m` : '-';
const hrdDivOf = (s) => s?.divisi || 'Lainnya';
// Owner tidak ikut dinilai; yang tampil di HRD hanya staff & Ketua
const hrdStaff = () => [...Team.staff.values()].filter((s) => s.peran !== 'owner');

function hrdRange() {
  const end = new Date(); end.setHours(0, 0, 0, 0);
  const n = hrdPeriode === 'hari' ? 1 : Number(hrdPeriode);
  const start = new Date(end); start.setDate(start.getDate() - (n - 1));
  return { start, end, from: hrdTgl(start), to: hrdTgl(end), days: n };
}

async function hrdLoad() {
  const r = hrdRange();
  const [ab, ak, jd, cp] = await Promise.all([
    Team.from('oa_absen').select('*').gte('tanggal', r.from).lte('tanggal', r.to).limit(5000),
    Team.from('oa_aktivitas').select('staff_id,pos,aksi,created_at').gte('created_at', r.start.toISOString()).limit(50000),
    Team.from('oa_jobdesk').select('staff_id,status,tenggat,updated_at').gte('tenggat', r.from).lte('tenggat', r.to).limit(5000),
    Team.from('oa_chat_performa').select('*').gte('tanggal', hrdTgl(new Date(Date.now() - 40 * 86400e3))).limit(5000)
  ]);
  if (ab.error) throw new Error(/oa_absen|does not exist|schema cache/i.test(ab.error.message || '')
    ? 'Tabel absensi belum ada. Jalankan ulang mode-tim.sql terbaru di Supabase.' : Team.friendly(ab.error));
  return { range: r, absen: ab.data || [], akt: ak.data || [], job: jd.error ? [] : (jd.data || []), chat: cp.error ? [] : (cp.data || []), at: Date.now() };
}

// Nilai kinerja satu staff dalam periode
function hrdKinerja(d) {
  const today = hrdTgl(new Date());
  const people = hrdStaff();
  // hari kerja = tanggal yang ada minimal satu staff hadir. Hari ini baru dihitung kalau staff itu sudah masuk.
  const kerja = new Set(d.absen.filter((a) => a.status === 'hadir' && a.masuk && a.tanggal !== today).map((a) => a.tanggal));
  const rows = people.map((s) => {
    const mine = d.absen.filter((a) => a.staff_id === s.user_id);
    const hadir = mine.filter((a) => a.status === 'hadir' && a.masuk);
    const absenIzin = mine.filter((a) => ['izin', 'sakit', 'cuti', 'libur'].includes(a.status) && kerja.has(a.tanggal)).length;
    const jam = hadir.reduce((n, a) => n + hrdDurasi(a.masuk, a.pulang), 0);
    const akt = d.akt.filter((a) => a.staff_id === s.user_id);
    const kirim = akt.filter((a) => a.pos === 'kirim' && !/^Posting konten/.test(a.aksi || '')).length;
    const posting = akt.filter((a) => /^Posting konten/.test(a.aksi || '')).length;
    const jobs = d.job.filter((j) => j.staff_id === s.user_id && j.status !== 'batal' && j.tenggat <= today);
    const tepat = jobs.filter((j) => j.status === 'selesai' && hrdTgl(new Date(j.updated_at)) <= j.tenggat).length;
    return {
      s, hadir: hadir.length, izin: mine.filter((a) => ['izin', 'sakit', 'cuti'].includes(a.status)).length,
      wajib: Math.max(0, kerja.size - absenIzin) + (hadir.some((a) => a.tanggal === today) ? 1 : 0), jam, rataJam: hadir.length ? jam / hadir.length : 0,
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
  [['hari', 'Hari ini'], ['7', '7 hari'], ['30', '30 hari']].forEach(([v, t]) => {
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
  const fpB = el('button', 'ghost sm', 'Impor fingerprint (flashdisk)'); fpB.title = 'Baca file absen hasil download dari mesin fingerprint'; fpB.onclick = () => fpPilihFile(); bar.appendChild(fpB);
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
    const st = a ? (a.status === 'hadir' ? (a.masuk ? 'Hadir' : 'Hadir') : IZIN_LABEL[a.status]) : 'Belum masuk';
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
  box.appendChild(el('h3', 'sub', `Kinerja ${hrdPeriode === 'hari' ? 'hari ini' : hrdPeriode + ' hari terakhir'}`));
  const t2 = table([['Staff'], ['Divisi'], ['Hadir', 'num'], ['Izin', 'num'], ['Rata jam', 'num'], ['Aksi', 'num'], ['Balasan terkirim', 'num'], ['Posting', 'num'], ['Jobdesk tepat / telat', 'num'], ['Chat toko', 'num'], ['Skor', 'num']]);
  kin.filter((x) => pass(x.s)).sort((a, b) => (b.skor ?? -1) - (a.skor ?? -1)).forEach((x) => {
    const tr = el('tr');
    tr.appendChild(staffCell(x.s.user_id));
    tr.appendChild(el('td', '', hrdDivOf(x.s)));
    tr.appendChild(el('td', 'num', x.wajib ? `${x.hadir}/${x.wajib}` : String(x.hadir)));
    tr.appendChild(el('td', 'num', String(x.izin)));
    tr.appendChild(el('td', 'num', hrdFmtJam(x.rataJam)));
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

function hrdWrap(t) { const w = el('div', 'tbl-wrap'); w.appendChild(t); return w; }

function hrdCSV() {
  if (!hrdData) return;
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Nama', 'Email', 'Divisi', 'Hadir', 'Hari kerja', 'Izin', 'Rata jam kerja', 'Aksi', 'Balasan terkirim', 'Posting', 'Jobdesk tepat', 'Jobdesk telat', 'Skor'];
  const lines = [head.map(q).join(',')];
  hrdKinerja(hrdData).filter((x) => !hrdDiv || hrdDivOf(x.s) === hrdDiv).forEach((x) => lines.push([
    x.s.nama, x.s.email, hrdDivOf(x.s), x.hadir, x.wajib, x.izin, x.rataJam.toFixed(2), x.aksi, x.kirim, x.posting, x.jobTepat, x.jobTelat, x.skor ?? ''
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
