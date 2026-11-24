/*
  Peringatan pekerjaan yang belum selesai, untuk setiap staff (dan Owner/Ketua untuk dirinya sendiri).
  Mengumpulkan: Tugas harian yang lewat jamnya, Jobdesk lewat tenggat / tenggat hari ini / belum dimulai,
  dan jadwal posting yang menjadi tanggung jawabnya. Tampil sebagai bar merah/kuning di atas,
  jendela daftar saat aplikasi dibuka, dan notifikasi Windows setiap jam kalau ada yang terlambat.
*/
const PW = { items: [], seenTelat: new Set(), lastNotif: 0, popupDay: '' };
const PW_LVL = { telat: 'Terlambat, kerjakan sekarang', sekarang: 'Waktunya sekarang', hariini: 'Jangan lupa' };
const pwMenit = (jam) => { const m = /(\d{1,2})[.:](\d{2})/.exec(jam || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; };
const pwNotifOn = () => { try { return localStorage.getItem('pw-notif') !== '0'; } catch { return true; } };

function pwBuka(view, sub) {
  if (typeof applyView === 'function') applyView(view);
  try { localStorage.setItem('tampilan', view); } catch {}
  if (view === 'harian') hjLoad(true);
  if (view === 'konten' && sub) { const b = document.querySelector(`#kSeg [data-k="${sub}"]`); if (b) b.click(); kontenLoad(); }
  if (view === 'petajalan') { if (sub) PJ.tab = sub; pjLoad(true); }
  if (view === 'kompetitor') { if (sub) KP.tab = sub; kpLoad(true); }
}

/* "Kerjakan" pada tugas harian: langsung membuka tempat kerjanya (Gudang, Keuangan, HRD, Surat jalan, Peta Jalan, dll.)
   dan menampilkan panel langkah di pojok kanan bawah, lengkap dengan tombol "Tandai selesai". */
const PW_TUJUAN = [
  [/data kompetitor/i, 'Data Kompetitor', (s) => pwBuka('kompetitor', /tiktok/i.test(s?.judul || '') ? 'tiktok' : 'shopee')],
  [/kehadiran|izin|sakit|cuti|\bHRD\b/i, 'HRD', () => goKantor('hrd')],
  [/tugas balas komentar|balas komentar/i, 'Tugas balas komentar', () => goKantor('tugas')],
  [/dokumen penjualan|penawaran|invoice|surat jalan|piutang/i, 'Surat jalan & invoice', () => $('#btnDokumen').click()],
  [/\bgudang\b|stok tipis|pesanan keluar|kode batch/i, 'Gudang', () => bukaWebTombol('gudang')],
  [/keuangan|laporan harian|transaksi dari gudang|\bomzet\b|\bHPP\b/i, 'Keuangan', () => bukaWebTombol('keuangan')],
  [/jadwal posting|posting slot|posting sesuai/i, 'Jadwal posting', () => pwBuka('konten', 'posting')],
  [/jobdesk/i, 'Jobdesk', () => pwBuka('konten', 'jobdesk')],
  [/\bsuplier\b|draf PO|\bPO\b/i, 'Peta Jalan > Suplier', () => pwBuka('petajalan', 'suplier')],
  [/relasi|follow up/i, 'Peta Jalan > Relasi', () => pwBuka('petajalan', 'relasi')],
  [/catatan mingguan/i, 'Peta Jalan > Catatan mingguan', () => pwBuka('petajalan', 'mingguan')],
  [/rekap tim|rapat/i, 'Peta Jalan > Rekap tim', () => pwBuka('petajalan', 'tim')],
  [/template balasan/i, 'Template balasan', () => $('#btnTemplate').click()],
  [/broadcast|grup reseller|grup afiliasi/i, 'WhatsApp Web', () => { const a = accounts.find((x) => x.platform === 'whatsapp'); if (a) openAcc(a); goKantor('saya'); }],
  [/chat|listing|pesanan|toko|iklan|komentar/i, 'Akun toko di Kantor', () => goKantor('saya')],
  [/analitik|performa|angka konten/i, 'Analitik', () => { applyView('analitik'); try { localStorage.setItem('tampilan', 'analitik'); } catch {} }]
];
// judul yang tujuannya tidak bisa ditebak dari kata-katanya
const PW_JUDUL = {
  'Briefing Senin pagi (15 menit)': 'Peta Jalan > Rekap tim',
  'Tangani retur, komplain & ulasan': 'Akun toko di Kantor',
  'Ambil & periksa barang sesuai pesanan': 'Gudang', 'Packing pesanan': 'Gudang', 'Serahkan paket ke kurir': 'Gudang',
  'Stock opname mingguan': 'Gudang', 'Rekap kas harian': 'Keuangan', 'Laporan harian ke Owner': 'Akun toko di Kantor',
  'Catat pertanyaan yang sering muncul': 'Template balasan', 'Cek performa video kemarin': 'Analitik', 'Baca angka konten minggu ini': 'Analitik', 'Rekam video': 'Jobdesk'
};
function pwTujuanSop(s) {
  const judul = s.judul || '', isi = judul + '\n' + (s.langkah || '');
  if (typeof pgOrangDari === 'function' && pgOrangDari(s)) return [null, 'Progres ' + pgOrangDari(s).nama, () => { PG.buka.add(s.id); HJ.tab = 'saya'; pwBuka('harian'); }];
  if (PW_JUDUL[judul]) return PW_TUJUAN.find((t) => t[1] === PW_JUDUL[judul]);
  return PW_TUJUAN.find(([re]) => re.test(judul)) || PW_TUJUAN.find(([re]) => re.test(isi)) || null;
}
function pwKerjakanSop(s) {
  const t = pwTujuanSop(s);
  try { if (t) t[2](s); else pwBuka('harian'); } catch { pwBuka('harian'); }
  let p = document.getElementById('pwPanel');
  if (!p) { p = node('aside', 'pw-panel'); p.id = 'pwPanel'; p.setAttribute('aria-label', 'Langkah tugas'); document.body.appendChild(p); }
  p.innerHTML = '';
  const head = node('div', 'pw-panel-h');
  head.appendChild(node('b', '', s.judul));
  const x = node('button', 'ghost sm', 'Tutup'); x.type = 'button'; x.onclick = () => p.remove();
  head.appendChild(x);
  p.appendChild(head);
  p.appendChild(node('small', '', (s.jam ? `Jadwal ${s.jam}` : 'Tugas hari ini') + (t ? ` · dibuka: ${t[1]}` : '')));
  const ol = node('ol', 'pw-steps');
  (s.langkah || '').split('\n').map((l) => l.trim()).filter(Boolean).forEach((l) => ol.appendChild(node('li', '', l)));
  p.appendChild(ol);
  const catat = node('input'); catat.placeholder = 'Catatan hasil (opsional)'; catat.maxLength = 300;
  p.appendChild(catat);
  const row = node('div', 'pw-panel-a');
  const ok = node('button', 'primary sm', 'Tandai selesai'); ok.type = 'button';
  ok.onclick = async () => { ok.disabled = true; await hjCentang(s, true, catat.value.trim() || null); p.remove(); pwPaint(); };
  const lihat = node('button', 'ghost sm', 'Lihat semua tugas'); lihat.type = 'button'; lihat.onclick = () => { p.remove(); pwBuka('harian'); };
  row.append(lihat, ok);
  if (typeof nlJenisOf === 'function' && nlJenisOf(s.judul)) {
    const tb = node('button', 'primary sm', 'Isi tabel nilai'); tb.type = 'button';
    tb.onclick = () => { p.remove(); NL.buka.add(s.id); HJ.tab = 'saya'; pwBuka('harian'); };
    row.prepend(tb);
    ok.className = 'ghost sm'; ok.textContent = 'Tandai selesai tanpa tabel';
  }
  p.appendChild(row);
  ok.focus();
}

function pwKumpul() {
  const items = [];
  if (!Team.connected || !Team.profile) return items;
  const now = new Date(), mnt = now.getHours() * 60 + now.getMinutes(), today = hjTgl(now);

  // 1. Tugas harian
  if (HJ.data && !HJ.data.error) {
    const done = new Set(HJ.data.cek.filter((c) => c.staff_id === Team.uid && c.tanggal === today && c.selesai).map((c) => c.sop_id));
    hjSopFor(Team.profile, hjHariKe(today)).filter((s) => !done.has(s.id)).forEach((s) => {
      const m = pwMenit(s.jam);
      let lvl = 'hariini';
      if (m != null) { if (mnt >= m + 30) lvl = 'telat'; else if (mnt >= m - 15) lvl = 'sekarang'; else return; }
      else if (mnt >= 15 * 60) lvl = 'sekarang';
      items.push({ id: 'sop:' + s.id + ':' + today, lvl, jenis: 'Tugas harian', judul: s.judul,
        ket: s.jam ? `Jadwal jam ${s.jam}${lvl === 'telat' ? ', sudah lewat' : ''}. Centang setelah selesai.` : 'Centang setelah selesai.',
        go: () => pwKerjakanSop(s), sop: s });
    });
  }

  // 2. Jobdesk
  (kState.jobs || []).filter((j) => j.staff_id === Team.uid && ['baru', 'dikerjakan'].includes(j.status)).forEach((j) => {
    let lvl = null, ket = '';
    if (j.tenggat && j.tenggat < today) {
      const hari = Math.round((new Date(today + 'T00:00') - new Date(j.tenggat + 'T00:00')) / 86400e3);
      lvl = 'telat'; ket = `Lewat tenggat ${hari} hari.`;
    } else if (j.tenggat === today) { lvl = 'sekarang'; ket = 'Tenggat hari ini.'; }
    else if (j.status === 'baru') { lvl = 'hariini'; ket = j.tenggat ? `Belum dimulai. Tenggat ${new Date(j.tenggat + 'T00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short' })}.` : 'Belum dimulai.'; }
    if (!lvl) return;
    if (bkTikTok(j.platform)) ket += ' Lampirkan screenshot setelah video tayang.';
    items.push({ id: 'job:' + j.id + ':' + lvl, lvl, jenis: 'Jobdesk', judul: j.judul, ket: `${ket}${j.akun_nama ? ' Akun: ' + j.akun_nama + '.' : ''}`, go: () => pwBuka('konten', 'jobdesk'), job: j });
  });

  // 3. Jadwal posting yang saya pegang
  if (PS.data && !PS.data.error) {
    PS.data.jadwal.filter((j) => j.staff_id === Team.uid && psTerjadwal(j, today)).forEach((j) => {
      const n = psJumlah(j, today); if (n >= j.jumlah) return;
      const m = pwMenit(j.jam);
      const lvl = m != null ? (mnt >= m + 60 ? 'telat' : mnt >= m - 30 ? 'sekarang' : 'hariini') : (mnt >= 17 * 60 ? 'telat' : mnt >= 12 * 60 ? 'sekarang' : 'hariini');
      items.push({ id: 'post:' + j.id + ':' + today + ':' + lvl, lvl, jenis: 'Posting', judul: `Posting ${j.akun_nama} (${psPlat(j.platform)})`,
        ket: `Baru ${n} dari ${j.jumlah} video hari ini${j.jam ? `, jadwal jam ${j.jam}` : ''}.${bkTikTok(j.platform) ? ' Tandai dengan screenshot.' : ''}`,
        go: () => pwBuka('konten', 'posting') });
    });
  }
  // 4. Peta Jalan: rencana lewat target, follow up relasi, catatan mingguan
  if (typeof pjMasalahSaya === 'function') pjMasalahSaya().forEach((i) => items.push({ ...i, go: () => pwBuka('petajalan', i.tab) }));
  // 5. Info kompetitor terbaru (untuk penerima yang dipilih Owner)
  if (typeof kpInfoSaya === 'function') kpInfoSaya().forEach((i) => items.push({ ...i, go: () => pwBuka('kompetitor', i.claude ? 'claude' : 'laporan') }));
  // 6. Masalah data Gudang/Keuangan (retur tanpa batch, kekurangan stok, dll.) untuk yang memegang modulnya
  if (typeof mdMasalahSaya === 'function') mdMasalahSaya().forEach((i) => items.push(i));
  // 7. Tugas dari rapat Rabu / Dasbor CEO yang tenggatnya dekat atau lewat
  if (typeof rpTugasSaya === 'function') rpTugasSaya().forEach((i) => items.push(i));
  const urut = { telat: 0, sekarang: 1, hariini: 2 };
  return items.sort((a, b) => urut[a.lvl] - urut[b.lvl]);
}

function pwPaint() {
  PW.items = pwKumpul();
  const bar = $('#warnBar');
  const telat = PW.items.filter((i) => i.lvl === 'telat');
  const mendesak = PW.items.filter((i) => i.lvl !== 'hariini');
  bar.hidden = !mendesak.length;
  if (mendesak.length) {
    bar.classList.toggle('merah', telat.length > 0);
    $('#warnTitle').textContent = telat.length
      ? `${telat.length} pekerjaan kamu TERLAMBAT${PW.items.length > telat.length ? `, ${PW.items.length - telat.length} lainnya menunggu` : ''}`
      : `${mendesak.length} pekerjaan harus dikerjakan sekarang`;
    $('#warnDesc').textContent = mendesak.slice(0, 3).map((i) => `${i.jenis}: ${i.judul}`).join('  ·  ') + (mendesak.length > 3 ? `  ·  +${mendesak.length - 3} lagi` : '');
  }
  if ($('#dlgWarn').open) pwDaftar();
  if (pwKunciCek()) return;

  // jendela daftar: sekali sehari saat ada pekerjaan, dan setiap ada yang baru terlambat
  const today = hjTgl(new Date());
  const baruTelat = telat.filter((i) => !PW.seenTelat.has(i.id));
  telat.forEach((i) => PW.seenTelat.add(i.id));
  if (!$('#dlgWarn').open && !document.querySelector('dialog[open]')) {
    let shown = ''; try { shown = localStorage.getItem('pw-popup') || ''; } catch {}
    if ((PW.items.length && shown !== today) || baruTelat.length) {
      try { localStorage.setItem('pw-popup', today); } catch {}
      pwDaftar(); $('#dlgWarn').showModal();
    }
  }
  // notifikasi Windows
  if (telat.length && pwNotifOn() && typeof Notification !== 'undefined' && (baruTelat.length || Date.now() - PW.lastNotif > 3600e3)) {
    PW.lastNotif = Date.now();
    try {
      const n = new Notification(`Olelaa Akun: ${telat.length} pekerjaan terlambat`, { body: telat.slice(0, 3).map((i) => `${i.jenis}: ${i.judul}`).join('\n'), silent: false });
      n.onclick = () => { window.api.fokus(); pwDaftar(); if (!$('#dlgWarn').open) $('#dlgWarn').showModal(); };
    } catch {}
  }
}

function pwDaftar() {
  const box = $('#pwList'); box.innerHTML = '';
  const telat = PW.items.filter((i) => i.lvl === 'telat').length;
  $('#pwJudul').textContent = PW.items.length ? `${Team.profile?.nama || 'Kamu'}, ada ${PW.items.length} pekerjaan yang belum selesai` : 'Semua pekerjaan beres';
  $('#pwSub').textContent = PW.items.length
    ? (telat ? `${telat} sudah terlambat. Kerjakan dari yang paling atas, lalu tandai selesai supaya hilang dari daftar ini.` : 'Kerjakan dari yang paling atas, lalu tandai selesai supaya hilang dari daftar ini.')
    : 'Tidak ada tugas harian, jobdesk, posting, peta jalan, atau masalah data yang tertunda. Terima kasih!';
  $('#pwNotif').checked = pwNotifOn();
  ['telat', 'sekarang', 'hariini'].forEach((lvl) => {
    const list = PW.items.filter((i) => i.lvl === lvl); if (!list.length) return;
    box.appendChild(node('h3', 'pw-h ' + lvl, `${PW_LVL[lvl]} (${list.length})`));
    const ul = node('ul', 'pw-ul');
    list.forEach((i) => {
      const li = node('li', 'pw-item ' + lvl);
      const tx = node('div', 'pw-tx');
      const t1 = node('div', 'pw-t1'); t1.appendChild(node('span', 'pw-jenis', i.jenis)); t1.appendChild(node('b', '', i.judul));
      tx.appendChild(t1); tx.appendChild(node('small', '', i.ket));
      li.appendChild(tx);
      const b = node('button', lvl === 'telat' ? 'primary sm' : 'ghost sm', 'Kerjakan'); b.type = 'button';
      b.onclick = () => { $('#dlgWarn').close(); i.go(); };
      li.appendChild(b);
      ul.appendChild(li);
    });
    box.appendChild(ul);
  });
}

/* ---------- Kunci aplikasi saat tugas terlambat ----------
   Untuk staff (bukan Owner): kalau ada Tugas harian / Jobdesk / Posting yang TERLAMBAT, layar Olelaa Akun dikunci
   (tidak bisa klik apa-apa, jendela tetap di depan). Pilihannya hanya:
   - Kerjakan: kunci terbuka 15 menit untuk mengerjakan; kalau belum ditandai selesai, terkunci lagi.
   - Ada kendala: tulis alasannya (tercatat untuk Owner), kunci untuk tugas itu ditunda 60 menit, sekali per tugas per hari.
   Owner bisa mematikan kunci di Tugas harian > Atur SOP divisi. */
const PW_FOKUS_MNT = 15, PW_TUNDA_MNT = 60;
PW.kunciAktif = true; PW.kunciCekAt = 0; PW.terkunci = false; PW.pinjamBoleh = false;
const PW_PINJAM_MNT = 30;
const pwLs = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
async function pwMuatSetelanKunci() {
  if (Date.now() - PW.kunciCekAt < 5 * 60e3) return;
  PW.kunciCekAt = Date.now();
  try { const { data } = await Team.from('oa_pengaturan').select('kunci,nilai').in('kunci', ['kunci_tugas', 'pj:' + Team.uid]);
    const v = (k) => (data || []).find((x) => x.kunci === k)?.nilai;
    PW.kunciAktif = v('kunci_tugas') !== '0'; PW.pinjamBoleh = v('pj:' + Team.uid) === '1'; } catch {}
}
function pwItemKunci() {
  const now = Date.now();
  return PW.items.filter((i) => i.lvl === 'telat' && ['Tugas harian', 'Jobdesk', 'Posting'].includes(i.jenis) && !(Number(pwLs('pw-tunda:' + i.id)) > now));
}
// true kalau layar sedang dikunci
function pwKunciCek() {
  pwMuatSetelanKunci();
  const boleh = Team.connected && Team.profile && Team.profile.peran !== 'owner' && PW.kunciAktif;
  const pinjam = pwPinjamAktif();
  pwPinjamBar(pinjam);
  const fokus = Number(pwLs('pw-fokus')) > Date.now() || !!pinjam;
  const list = boleh && !fokus ? pwItemKunci() : [];
  if (!list.length) { if (PW.terkunci) pwBukaKunci(); return false; }
  pwKunci(list);
  return true;
}
function pwBukaKunci() {
  PW.terkunci = false; PW.kunciIds = '';
  const d = document.getElementById('dlgKunci'); if (d?.open) d.close();
  try { window.api.kunci(false); } catch {}
}
function pwKunci(list) {
  let d = document.getElementById('dlgKunci');
  if (!d) {
    d = document.createElement('dialog'); d.id = 'dlgKunci'; d.className = 'wide pw-kunci';
    d.addEventListener('cancel', (e) => e.preventDefault());   // Esc tidak menutup
    document.body.appendChild(d);
  }
  if (!PW.terkunci) {
    document.querySelectorAll('dialog[open]').forEach((x) => { if (x !== d) x.close(); });
    document.getElementById('pwPanel')?.remove();
  }
  PW.terkunci = true;
  try { window.api.kunci(true); } catch {}
  // jaga: jendela lain (mis. dari tombol pintas) tidak boleh muncul di atas layar kunci
  if (!PW.jaga) PW.jaga = setInterval(() => {
    const k = document.getElementById('dlgKunci');
    if (!PW.terkunci) { clearInterval(PW.jaga); PW.jaga = null; return; }
    document.querySelectorAll('dialog[open]').forEach((x) => { if (x !== k) x.close(); });
    if (k && !k.open) k.showModal();
  }, 800);
  const ids = list.map((i) => i.id).join('|');
  if (d.open && PW.kunciIds === ids) return;   // jangan hapus isian kendala yang sedang diketik
  PW.kunciIds = ids;
  d.innerHTML = '';
  d.appendChild(node('div', 'pw-kunci-ikon', '🔒'));
  d.appendChild(node('h2', '', `${Team.profile?.nama || 'Kamu'}, aplikasi dikunci`));
  d.appendChild(node('p', 'team-sum', `Ada ${list.length} pekerjaan yang sudah lewat jamnya. Aplikasi baru bisa dipakai lagi setelah kamu mengerjakannya. Klik "Kerjakan" untuk membuka kunci ${PW_FOKUS_MNT} menit, lalu tandai selesai supaya tidak terkunci lagi.`));
  const ul = node('ul', 'pw-ul');
  const today = hjTgl(new Date());
  list.forEach((i) => {
    const li = node('li', 'pw-item telat');
    const tx = node('div', 'pw-tx');
    const t1 = node('div', 'pw-t1'); t1.appendChild(node('span', 'pw-jenis', i.jenis)); t1.appendChild(node('b', '', i.judul));
    tx.appendChild(t1); tx.appendChild(node('small', '', i.ket));
    li.appendChild(tx);
    const aksi = node('div', 'pw-kunci-a');
    const go = node('button', 'primary sm', 'Kerjakan'); go.type = 'button';
    go.onclick = () => { pwLs('pw-fokus', String(Date.now() + PW_FOKUS_MNT * 60e3)); pwBukaKunci(); i.go(); };
    aksi.appendChild(go);
    const sudah = pwLs('pw-kendala:' + i.id + ':' + today);
    if ((i.sop || i.job) && !sudah) {
      const k = node('button', 'ghost sm', 'Ada kendala'); k.type = 'button';
      k.onclick = () => {
        if (li.querySelector('.pw-kendala')) return;
        const f = node('div', 'pw-kendala');
        const ta = node('textarea'); ta.rows = 2; ta.maxLength = 250; ta.placeholder = 'Tulis kendalanya, mis. barang belum datang, akun tidak bisa dibuka'; ta.setAttribute('aria-label', 'Kendala ' + i.judul);
        const kirim = node('button', 'primary sm', `Kirim & tunda ${PW_TUNDA_MNT} menit`); kirim.type = 'button';
        const er = node('small', 'form-err'); er.hidden = true;
        kirim.onclick = async () => {
          const t = ta.value.trim();
          if (t.length < 10) { er.textContent = 'Tulis kendalanya minimal 10 huruf supaya Owner paham.'; er.hidden = false; return; }
          kirim.disabled = true;
          try {
            if (i.sop) await hjCentang(i.sop, false, ('Kendala: ' + t).slice(0, 300), null);
            else { const { error } = await Team.from('oa_jobdesk').update({ catatan: ('Kendala: ' + t).slice(0, 500) }).eq('id', i.job.id); if (error) throw error; }
          } catch (e) { kirim.disabled = false; er.textContent = 'Gagal mengirim. Cek internet lalu coba lagi.'; er.hidden = false; return; }
          pwLs('pw-kendala:' + i.id + ':' + today, '1');
          pwLs('pw-tunda:' + i.id, String(Date.now() + PW_TUNDA_MNT * 60e3));
          pwPaint();
        };
        f.append(ta, er, kirim);
        li.appendChild(f); ta.focus();
      };
      aksi.appendChild(k);
    }
    li.appendChild(aksi);
    ul.appendChild(li);
  });
  d.appendChild(ul);
  if (PW.pinjamBoleh) d.appendChild(pwPinjamForm());
  d.appendChild(node('p', 'hint', `"Ada kendala" hanya bisa dipakai sekali per tugas per hari, dan alasannya terlihat oleh Owner. Kalau aplikasi ditutup, jam pulang kamu ikut tercatat di HRD.`));
  if (!d.open) d.showModal();
}

/* Laptop dipakai bersama (mis. laptop Arsyil juga dipakai Diyan untuk cetak resi).
   Kalau Owner mengizinkan di detail staff, layar kunci punya "Pinjam laptop": nama peminjam wajib diisi,
   kunci terbuka 30 menit, tugas pemilik laptop tetap tercatat terlambat, dan setiap pinjam tercatat di aktivitas Owner. */
function pwPinjamAktif() {
  try { const p = JSON.parse(pwLs('pw-pinjam') || 'null'); return p && p.sampai > Date.now() && p.uid === Team.uid ? p : null; } catch { return null; }
}
function pwPinjamForm() {
  const box = node('div', 'pw-pinjam');
  const b = node('button', 'ghost', 'Laptop ini dipakai orang lain (mis. cetak resi)'); b.type = 'button';
  box.appendChild(b);
  b.onclick = () => {
    box.innerHTML = '';
    box.appendChild(node('b', '', `Pinjam laptop ${Team.profile?.nama || ''} selama ${PW_PINJAM_MNT} menit`));
    const nama = node('input'); nama.placeholder = 'Nama yang meminjam, mis. Diyan'; nama.maxLength = 30; nama.setAttribute('aria-label', 'Nama peminjam');
    const perlu = node('select'); perlu.setAttribute('aria-label', 'Keperluan');
    ['Cetak resi', 'Cek pesanan', 'Lainnya'].forEach((x) => perlu.appendChild(new Option(x, x)));
    const er = node('small', 'form-err'); er.hidden = true;
    const ok = node('button', 'primary sm', 'Mulai pinjam'); ok.type = 'button';
    ok.onclick = async () => {
      const n = nama.value.trim();
      if (n.length < 2) { er.textContent = 'Isi nama yang meminjam.'; er.hidden = false; return; }
      if (n.toLowerCase() === String(Team.profile?.nama || '').toLowerCase()) { er.textContent = 'Pinjam laptop hanya untuk orang lain. Tugasmu sendiri tetap harus dikerjakan.'; er.hidden = false; return; }
      ok.disabled = true;
      const p = { uid: Team.uid, nama: n, perlu: perlu.value, mulai: Date.now(), sampai: Date.now() + PW_PINJAM_MNT * 60e3 };
      pwLs('pw-pinjam', JSON.stringify(p));
      try { await Team.sendAction({ name: 'Laptop dipinjam', platform: 'lainnya' }, `Dipinjam ${n} (${p.perlu}) ${PW_PINJAM_MNT} menit`); } catch {}
      pwPaint();
    };
    box.append(nama, perlu, ok, er);
    nama.focus();
  };
  return box;
}
function pwPinjamBar(p) {
  let bar = document.getElementById('pwPinjamBar');
  if (!p) { bar?.remove(); return; }
  if (!bar) { bar = node('div', 'pw-pinjam-bar'); bar.id = 'pwPinjamBar'; bar.setAttribute('role', 'status'); document.body.appendChild(bar); }
  bar.innerHTML = '';
  const sisa = Math.max(1, Math.ceil((p.sampai - Date.now()) / 60e3));
  bar.appendChild(node('span', '', `Laptop ${Team.profile?.nama || ''} sedang dipinjam ${p.nama} (${p.perlu}) · sisa ${sisa} menit`));
  const sel = node('button', 'ghost sm', 'Selesai pinjam'); sel.type = 'button';
  sel.onclick = async () => { pwLs('pw-pinjam', ''); try { await Team.sendAction({ name: 'Laptop dipinjam', platform: 'lainnya' }, `Selesai dipinjam ${p.nama}`); } catch {} pwPaint(); };
  bar.appendChild(sel);
}
setInterval(() => { const p = pwPinjamAktif(); if (p) pwPinjamBar(p); else if (document.getElementById('pwPinjamBar')) pwPaint(); }, 60000);

// setelan Owner (di Atur SOP divisi)
async function pwSetKunci(on) {
  const { error } = await Team.from('oa_pengaturan').upsert({ kunci: 'kunci_tugas', nilai: on ? '1' : '0', updated_at: new Date().toISOString() });
  if (!error) { PW.kunciAktif = on; PW.kunciCekAt = Date.now(); }
  return error ? Team.friendly(error) : null;
}

$('#warnLihat').onclick = () => { pwDaftar(); $('#dlgWarn').showModal(); };
$('#pwTutup').onclick = () => $('#dlgWarn').close();
$('#pwNotif').onchange = (e) => {
  try { localStorage.setItem('pw-notif', e.target.checked ? '1' : '0'); } catch {}
  if (e.target.checked && typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
};

// pastikan datanya ada (tugas harian, jobdesk, posting), lalu periksa setiap 30 detik
setInterval(() => {
  if (!Team.connected) { $('#warnBar').hidden = true; return; }
  if (!kState.at && !kState.loading) kontenLoad();
  if (!HJ.data && !HJ.loading) hjLoad(true);
  if (!PS.data && !PS.loading) psLoad(true);
  if (!PJ.data && !PJ.loading) pjLoad(true);
  pwPaint();
}, 30000);
// pertama kali: tunggu semua data termuat dulu supaya daftar langsung lengkap
setTimeout(async () => {
  if (!Team.connected) return;
  try { await Promise.all([kState.at ? null : kontenLoad(), HJ.data ? null : hjLoad(true), PS.data ? null : psLoad(true), PJ.data ? null : pjLoad(true)]); } catch {}
  pwPaint();
}, 6000);
