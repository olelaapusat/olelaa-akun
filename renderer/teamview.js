/*
  Tampilan Tim (Owner & Ketua) + dialog Mode tim (semua peran).
  Staff dibagi per ruangan sesuai posisi (Owner dan setiap divisi), plus ruangan "Semua".
*/
const PER_FLOOR = 10;
let floor = 0;
const floorNews = new Set();   // lantai yang punya aksi baru sejak terakhir dilihat

/* ---------- Tombol & dialog Mode tim ---------- */
const dlgTim = $('#dlgTim');
const formTim = $('#formTim');
const timErr = (m) => { $('#timErr').textContent = m || ''; $('#timErr').hidden = !m; };
const peranLabel = () => (Team.isOwner ? 'Owner' : Team.isKetua ? 'Ketua' : 'Staff');

function paintTimButton() {
  const on = Team.connected;
  $('#timDot').classList.toggle('on', on);
  $('#timLabel').textContent = on ? `Tim: ${Team.profile.nama}${Team.isManager ? ` (${peranLabel()})` : ''}` : 'Mode tim';
  $('#viewTim').hidden = true;   // Tim sekarang ada di dalam Kantor
  if (!Team.isManager && document.body.dataset.view === 'tim') applyView('kantor');
  paintKantorSeg();
  $('#btnDokumen').hidden = !Team.canDokumen;
  // divisi "Surat jalan" (bukan Owner/Ketua): tampilan cuma tombol surat jalan & invoice.
  // Laptop baru (belum login, belum ada akun): cuma layar masuk, tanpa menu lain.
  const dokSaja = Team.connected && !Team.isManager && Team.profile?.divisi === 'Surat jalan';
  const belumMasuk = !Team.connected && !Team.needsProfile && (typeof accounts === 'undefined' || accounts.length === 0);
  try { localStorage.setItem('oa-layar-ringkas', dokSaja || belumMasuk ? '1' : '0'); } catch {}
  document.body.classList.toggle('mode-dok', dokSaja || belumMasuk);
  $('#dokSaja').hidden = !(dokSaja || belumMasuk);
  $('#dokSaja').dataset.mode = dokSaja ? 'dok' : 'masuk';
  if (dokSaja) {
    $('#dokSajaJudul').textContent = `Halo, ${Team.profile.nama || ''}`;
    $('#dokSajaBuka').textContent = 'Buka Surat jalan & invoice';
    $('#dokSajaBuka').hidden = !Team.canDokumen;
    $('#dokSajaKet').textContent = Team.canDokumen
      ? 'Akun ini khusus untuk membuat dan mencetak surat jalan, invoice, dan penawaran harga.'
      : 'Akses surat jalan belum dinyalakan. Minta Owner menyalakannya di data staff kamu.';
  } else if (belumMasuk) {
    $('#dokSajaJudul').textContent = 'Masuk ke Olelaa Akun';
    $('#dokSajaBuka').textContent = 'Masuk';
    $('#dokSajaBuka').hidden = false;
    $('#dokSajaKet').textContent = 'Pakai email dan kata sandi yang diberikan Owner. Menu yang muncul setelah masuk sesuai tugasmu.';
  }
  $('#btnKeu').hidden = !(Team.connected && Team.canKeuangan);
  $('#btnGudang').hidden = !(Team.connected && Team.canGudang);
  // Marketing: izin modul dari Master Data web (Owner/Admin selalu boleh)
  $('#btnMarketing').hidden = true;
  if (Team.connected && Team.uid) {
    if (Team.isManager) $('#btnMarketing').hidden = false;
    else Team.rpc('has_module', { _user_id: Team.uid, _module: 'marketing' })
      .then(({ data }) => { $('#btnMarketing').hidden = !(data === true && Team.connected); }).catch(() => {});
  }
  // Pusat Kendali: hanya akun Owner di aplikasi web (Olela Pusat & Syahril)
  $('#btnKendali').hidden = true;
  window.olelaaWebOwner = false;
  if (Team.connected && Team.uid) {
    if (Team.isOwner) { $('#btnKendali').hidden = false; window.olelaaWebOwner = true; }
    else Team.rpc('is_owner', { _user_id: Team.uid })
      .then(({ data }) => { window.olelaaWebOwner = data === true; $('#btnKendali').hidden = !(data === true && Team.connected); }).catch(() => {});
  }
  if (typeof window.pjGantiOrang === 'function') window.pjGantiOrang();
}

$('#dokSajaBuka').onclick = () => ($('#dokSaja').dataset.mode === 'dok' ? $('#btnDokumen').click() : $('#btnTim').click());
// buka langsung dalam tampilan ringkas kalau terakhir kali begitu (tidak sempat terlihat menu penuh)
try { if (localStorage.getItem('oa-layar-ringkas') === '1') document.body.classList.add('mode-dok'); } catch {}

/* ---------- Kantor: Akun saya / Tim / Tugas dalam satu tempat ---------- */
let kantorSub = (() => { try { return localStorage.getItem('kantor-isi') || ''; } catch { return ''; } })();
function paintKantorSeg() {
  const v = document.body.dataset.view;
  $('#kantorSwitch').hidden = !(Team.isManager && (v === 'kantor' || v === 'tim'));
  const t = $('#team').dataset.t;
  const cur = v === 'kantor' ? 'saya' : (t === 'tugas' || t === 'hrd' ? t : 'tim');
  document.querySelectorAll('#kantorSeg button').forEach((b) => { b.classList.toggle('on', b.dataset.ks === cur); b.setAttribute('aria-pressed', b.dataset.ks === cur); });
  if (cur !== 'saya') $('#kantorSeg [data-ks="tim"]').classList.remove('news');
  if (typeof paintBisnis === 'function') paintBisnis();
  if (typeof paintAlur === 'function') paintAlur();
  if (typeof paintToko === 'function') paintToko();
}
function goKantor(sub) {
  kantorSub = sub;
  try { localStorage.setItem('kantor-isi', sub); localStorage.setItem('tampilan', sub === 'saya' ? 'kantor' : 'tim'); } catch {}
  if (sub === 'saya' || !Team.isManager) { applyView('kantor'); return; }
  applyView('tim');
  floorNews.delete(floor);
  $(`#teamSeg [data-t="${sub === 'tugas' || sub === 'hrd' ? sub : 'kantor'}"]`).click();
  paintKantorSeg();
}
$('#kantorSeg').addEventListener('click', (e) => { const s = e.target.closest('button')?.dataset.ks; if (s) goKantor(s); });
// klik "Kantor" di atas: kembali ke isi kantor terakhir yang dipilih (Akun saya / Tim / Tugas)
$('#viewSeg').addEventListener('click', (e) => {
  if (e.target.closest('button')?.dataset.v === 'kantor' && Team.isManager && ['tim', 'tugas', 'hrd'].includes(kantorSub)) goKantor(kantorSub);
});

function paintTimDialog() {
  timErr('');
  const step = Team.connected ? 'info' : Team.needsProfile ? 'profil' : 'login';
  $('#timLogin').hidden = step !== 'login';
  $('#timProfil').hidden = step !== 'profil';
  $('#timInfo').hidden = step !== 'info';
  $('#timKeluar').hidden = step === 'login';
  $('#timOk').hidden = step === 'info';
  $('#timOk').textContent = step === 'profil' ? 'Simpan profil' : 'Hubungkan';
  if (step === 'login') {
    // database Olelaa (Gudang/Keuangan/Mode tim) sudah terisi, staff cukup email + kata sandi.
    // Kunci publishable memang publik (sama dengan yang dipakai web Gudang); keamanan dijaga RLS.
    formTim.url.value = Team.cfg?.url || 'https://fbgvrlvrbquhydqtwguz.supabase.co';
    formTim.key.value = Team.cfg?.key || 'sb_publishable_x56znQshwbVHtpEq_Snh-A_ABIN6mYJ';
  }
  if (step === 'profil') {
    $('#selTim').innerHTML = Object.entries(platforms).map(([k, p]) => `<option value="${k}">${esc(p.name)}</option>`).join('');
  }
  if (step === 'info') {
    const p = Team.profile;
    $('#timNama').textContent = p.nama;
    $('#timRole').textContent = ` · ${peranLabel()} · Divisi ${p.divisi || 'Lainnya'} · ${Team.email}`;
    hrdIzinReset();
    $('#timHpRow').hidden = !Team.isOwner;
    $('#timPindahRow').hidden = !Team.isOwner;
    $('#timAbsenRow').hidden = !(Team.canAbsen && !Team.isManager);
    $('#timDesc').textContent = Team.isManager
      ? `Terhubung sebagai ${peranLabel()}. Buka tampilan "Tim" untuk melihat semua staff per lantai dan membagi tugas balas komentar.`
      : 'Terhubung. Status akun dan aksi di aplikasi ini (Suka, Komen, Kirim, dll.) otomatis tampil di kantor Owner. Isi chat dan komentar tidak pernah dikirim.';
  }
}

$('#btnTim').onclick = () => { paintTimDialog(); dlgTim.showModal(); };
$('#timTutup').onclick = () => dlgTim.close();
$('#timAbsen').onclick = () => { dlgTim.close(); fpPilihFile(); };
$('#timAbsenCek').onclick = () => { dlgTim.close(); fpCekEdit(); };
// kode koneksi untuk halaman Pantau Tim di HP (alamat Supabase + kunci anon publik; kata sandi tidak ikut)
$('#timKodeHp').onclick = async () => {
  const c = Team.cfg; if (!c?.url || !c?.key) return timErr('Koneksi belum tersimpan.');
  const kode = 'OAT1:' + btoa(unescape(encodeURIComponent(JSON.stringify({ url: c.url, key: c.key }))));
  try { await navigator.clipboard.writeText(kode); $('#timKodeHp').textContent = 'Tersalin. Kirim ke WhatsApp-mu sendiri'; setTimeout(() => { $('#timKodeHp').textContent = 'Salin kode Pantau Tim (HP)'; }, 4000); }
  catch { timErr('Gagal menyalin. Coba lagi.'); }
};
$('#timKeluar').onclick = async () => {
  if (!confirm('Keluar dari Mode tim? Aktivitas aplikasi ini berhenti dikirim ke kantor Owner.')) return;
  await Team.logout();
  teamLog.length = 0;
  feed.querySelectorAll('li[data-team]').forEach((li) => li.remove());   // aksi tim tidak tertinggal untuk login berikutnya
  paintTimDialog();
};
formTim.addEventListener('submit', async (e) => {
  e.preventDefault();
  timErr('');
  const btn = $('#timOk');
  btn.disabled = true;
  const old = btn.textContent;
  btn.textContent = 'Menghubungkan…';
  try {
    if (Team.needsProfile) {
      if (!formTim.nama.value.trim()) throw new Error('Nama wajib diisi.');
      await Team.register({ nama: formTim.nama.value, tim: formTim.tim.value });
    } else {
      if (!formTim.email.value.trim() || !formTim.password.value) throw new Error('Email dan kata sandi wajib diisi.');
      await Team.login({ url: formTim.url.value, key: formTim.key.value, email: formTim.email.value, password: formTim.password.value });
      formTim.password.value = '';
    }
    if (Team.connected) {
      const errs = await Team.syncAll(accounts, (id) => st(id).status);
      if (errs.length) timErr('Sebagian akun belum terkirim: ' + errs.join(' '));
    }
    paintTimDialog();
  } catch (err) {
    timErr(err.message && !/^[A-Z_]+$/.test(err.message) ? err.message : Team.friendly(err));
  } finally {
    btn.disabled = false;
    btn.textContent = old;
  }
});

/* ---------- Tampilan Tim (Owner) ---------- */
function teamList() {
  return [...Team.staff.values()]
    .filter((s) => filter === 'semua' || s.tim === filter)
    .sort((a, b) => (a.tim === b.tim ? a.nama.localeCompare(b.nama) : a.tim.localeCompare(b.tim)));
}
// Ruangan per posisi: "Semua", lalu satu ruangan untuk Owner dan setiap divisi yang ada orangnya
const ruangOf = (s) => (s.peran === 'owner' ? 'Owner' : s.divisi || 'Lainnya');
function teamRooms() {
  const list = teamList();
  const urut = ['Owner', ...DIVISI];
  const keys = [...new Set(list.map(ruangOf))].sort((a, b) => (urut.indexOf(a) + 1 || 99) - (urut.indexOf(b) + 1 || 99) || a.localeCompare(b));
  return [{ key: 'semua', label: 'Semua ruangan', people: list }, ...keys.map((k) => ({ key: k, label: k === 'Owner' ? 'Ruang Owner' : 'Ruang ' + k, people: list.filter((s) => ruangOf(s) === k) }))];
}
const floorOf = (uid) => { const r = teamRooms(); const i = r.findIndex((x, n) => n > 0 && x.people.some((s) => s.user_id === uid)); return floor === 0 ? 0 : i; };

function renderTeam() {
  if (!Team.isManager) return;
  const rooms = teamRooms();
  if (floor >= rooms.length) floor = 0;
  const here = rooms[floor].people;

  // tab ruangan
  $('#floors').innerHTML = '';
  rooms.forEach((r, f) => {
    if (f > 0 && rooms.length === 2) return;   // hanya satu posisi: cukup "Semua ruangan"
    const online = r.people.filter((s) => Team.staffStatus(s.user_id) !== 'mati').length;
    const b = document.createElement('button');
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', f === floor);
    b.className = f === floor ? 'on' : '';
    b.innerHTML = `${esc(r.label)} <small>${online}/${r.people.length} online</small>${floorNews.has(f) && f !== floor ? '<i class="news" aria-label="ada aksi baru"></i>' : ''}`;
    b.onclick = () => { floor = f; floorNews.delete(f); renderTeam(); };
    $('#floors').appendChild(b);
  });

  const all = paintTeamSum();

  const emptyHTML = all.length
    ? '<div class="empty"><b>Tidak ada staff di saringan ini</b>Pilih "Semua platform" di atas.</div>'
    : '<div class="empty"><b>Belum ada staff yang terhubung</b>Minta staff membuka Olelaa Akun, klik "Mode tim", lalu login dengan email Supabase masing-masing.</div>';
  const people = here.map((s) => ({ id: s.user_id, name: s.nama, platform: s.divisi || 'Lainnya', karakter: s.karakter || null }));
  TeamOffice.mount($('#teamOffice'), people, {
    colors: { ...COLORS, ...DIV_COLORS }, statusOf: (id) => Team.staffStatus(id), onClick: openStaff, emptyHTML, all: people,
    spread: true, desk: (id) => Team.accountsOf(id).slice().sort((x, y) => String(x.platform).localeCompare(String(y.platform)) || String(x.akun_nama).localeCompare(String(y.akun_nama))),
    countOf: (id) => Team.accountsOf(id).reduce((n, r) => n + Team.kirimOf(id, r.akun_nama, r.platform), 0),
    onLayout: () => {}
  });
}

function onRemote(ev) {
  if (ev.type === 'reset') {
    renderTeam();
    ev.recent.forEach((r) => pushTeamFeed(r, false));
    paintDuty(); paintTugasIfOpen();
    return;
  }
  if (ev.type === 'konten') { if (typeof kontenRemote === 'function') kontenRemote(); return; }
  if (ev.type === 'link') { if (typeof lsLoad === 'function' && typeof kState === 'object' && kState.tab === 'link' && !LS.ubah) lsLoad(true); return; }
  if (ev.type === 'lapor') { if (typeof lkLoad === 'function' && typeof kState === 'object' && kState.tab === 'lapor') lkLoad(true); return; }
  if (ev.type === 'segar') {
    // hasil ambil ulang berkala: perbarui status tiap staff tanpa menggambar ulang kantor
    if (ev.staffChanged) renderTeam();
    else {
      Team.staff.forEach((s) => { if (TeamOffice.has(s.user_id)) TeamOffice.setStatus(s.user_id, Team.staffStatus(s.user_id)); });
      paintTeamSum();
    }
    paintTugasIfOpen();
    if (stfOpen) paintStaff();
    return;
  }
  if (ev.type === 'tugas') { paintDuty(); paintTugasIfOpen(); if (stfOpen) paintStaff(); return; }
  if (ev.type === 'bank') return;   // menu template membaca bank terbaru saat dibuka
  if (ev.type === 'staff') { renderTeam(); paintTugasIfOpen(); if (stfOpen) paintStaff(); return; }
  if (ev.type === 'status') {
    if (TeamOffice.has(ev.staffId)) TeamOffice.setStatus(ev.staffId, Team.staffStatus(ev.staffId));
    else renderTeam();
    paintSummaryOnly();
    if (stfOpen === ev.staffId) paintStaff();
    return;
  }
  if (ev.type === 'aksi') {
    const r = ev.row;
    pushTeamFeed(r, true);
    if (document.body.dataset.view !== 'tim') $('#kantorSeg [data-ks="tim"]').classList.add('news');
    // kirim dari akun platform = unggah/posting (layar upload); kirim dari Dokumen Penjualan = cetak (printer)
    const stTim = r.akun_nama === 'Gudang' ? 'gudang' : r.akun_nama === 'Keuangan' ? 'ketik'
      : r.pos === 'kirim' && r.akun_nama !== 'Dokumen Penjualan' ? 'upload' : r.pos;
    if (TeamOffice.has(r.staff_id)) TeamOffice.pulse(r.staff_id, { label: `${r.akun_nama}: ${r.aksi}`, kind: 'ok', st: stTim });
    else {
      const f = floorOf(r.staff_id);
      if (f >= 0 && f !== floor) { floorNews.add(f); paintFloorTabs(); }
    }
    if (stfOpen === r.staff_id) paintStaff();
    if (r.pos === 'kirim') paintTugasIfOpen();
  }
}
function paintTugasIfOpen() { if (document.body.dataset.view === 'tim' && tugasTab === 'tugas') renderTugas(); }
// ringkasan nyata (dipakai juga saat ambil ulang berkala, tanpa menggambar ulang kantor)
function paintTeamSum() {
  const all = [...Team.staff.values()];
  const onlineAll = all.filter((s) => Team.staffStatus(s.user_id) !== 'mati').length;
  const aktifAkun = all.reduce((n, s) => n + Team.accountsOf(s.user_id).filter((r) => r.status === 'aktif' || r.status === 'memuat').length, 0);
  $('#ksOnline').textContent = all.length ? `${onlineAll}/${all.length} online` : '';
  $('#teamSum').textContent = all.length
    ? `${onlineAll} dari ${all.length} staff online · ${aktifAkun} akun sedang dibuka · klik staff untuk detail`
    : '';
  return all;
}
function paintSummaryOnly() { if (document.body.dataset.view === 'tim') renderTeam(); }
function paintFloorTabs() { if (document.body.dataset.view === 'tim') renderTeam(); }

// staff dianggap keluar kantor kalau aplikasinya tidak memberi kabar 3 menit
setInterval(() => {
  if (!Team.isManager) return;
  Team.staff.forEach((s) => { if (TeamOffice.has(s.user_id)) TeamOffice.setStatus(s.user_id, Team.staffStatus(s.user_id)); });
}, 30000);

const teamLog = [];   // aksi tim yang diterima sejak aplikasi dibuka (terbaru di depan)
function pushTeamFeed(r, live) {
  teamLog.unshift(r);
  if (teamLog.length > 500) teamLog.length = 500;
  const s = Team.staff.get(r.staff_id);
  const li = document.createElement('li');
  li.tabIndex = 0;
  li.dataset.team = '1';
  li.innerHTML = `<i class="dot aktif"></i><div><b></b><span></span><time>${clock(r.created_at)}</time></div>`;
  li.querySelector('b').textContent = `${s?.nama || 'Staff'} · ${r.akun_nama}`;
  li.querySelector('span').textContent = r.aksi;
  li.onclick = () => openStaff(r.staff_id);
  li.onkeydown = (e) => { if (e.key === 'Enter') openStaff(r.staff_id); };
  feed.prepend(li);
  if (!live) li.style.animation = 'none';
  while (feed.children.length > 120) feed.lastChild.remove();
}

/* ---------- Detail staff ---------- */
const dlgStaff = $('#dlgStaff');
let stfOpen = null;
async function openStaff(uid) {
  stfOpen = uid;
  paintStaff();
  dlgStaff.showModal();
}
function paintStaff() {
  const s = Team.staff.get(stfOpen); if (!s) return;
  const status = Team.staffStatus(stfOpen);
  $('#stfNama').textContent = s.nama;
  const pill = $('#stfStatus');
  pill.className = 'pill ' + status;
  pill.innerHTML = `<i></i><em>${status === 'mati' ? 'Offline' : status === 'jeda' ? 'Online, belum buka akun' : STATUS_LABEL[status]}</em>`;
  const balas = Team.accountsOf(stfOpen).reduce((n, r) => n + Team.kirimOf(stfOpen, r.akun_nama, r.platform), 0);
  $('#stfInfo').textContent = `Divisi ${s.divisi || 'Lainnya'} · ${s.email || ''} · terakhir aktif ${new Date(s.last_seen).toLocaleString('id-ID')}`;
  $('#stfHariIni').textContent = `Hari ini: ${Team.postOf(stfOpen)} konten diposting · ${balas} balasan terkirim`;
  // Peran: hanya Owner yang bisa mengubah peran orang lain (termasuk mengangkat Owner kedua). Peran sendiri tidak bisa diubah.
  const canSet = Team.isOwner && s.user_id !== Team.uid;
  $('#stfPeranRow').hidden = !canSet;
  if (canSet) $('#stfPeran').value = s.peran;
  $('#stfAksesRow').hidden = !canSet;
  $('#stfDivRow').hidden = !Team.isOwner;
  if (Team.isOwner) {
    const sel = $('#stfDivisi');
    sel.innerHTML = '';
    [...new Set([...DIVISI, s.divisi || 'Lainnya'])].forEach((d) => sel.appendChild(new Option(d, d)));
    sel.value = s.divisi || 'Lainnya';
  }
  $('#stfKarRow').hidden = !(Team.isOwner || s.user_id === Team.uid);
  $('#stfKarakter').value = s.karakter || '';
  $('#stfFpRow').hidden = !Team.isOwner;
  $('#stfFp').value = s.id_fingerprint || '';
  $('#stfAkses').checked = !!s.akses_dokumen;
  $('#stfGudRow').hidden = !canSet; $('#stfKeuRow').hidden = !canSet; $('#stfAbsenRow').hidden = !canSet;
  $('#stfAbsen').checked = !!s.akses_absen;
  $('#stfPinjamRow').hidden = !canSet;
  if (canSet) { $('#stfPinjam').checked = false; Team.from('oa_pengaturan').select('nilai').eq('kunci', 'pj:' + s.user_id).maybeSingle().then(({ data }) => { if (stfOpen === s.user_id) $('#stfPinjam').checked = data?.nilai === '1'; }); }
  $('#stfGudang').checked = s.akses_gudang !== false;
  $('#stfKeuangan').checked = !!s.akses_keuangan || /^keuangan$/i.test(s.divisi || '');
  $('#stfKeuangan').disabled = /^keuangan$/i.test(s.divisi || '');
  $('#stfKeuangan').title = $('#stfKeuangan').disabled ? 'Divisi Keuangan selalu boleh membuka Keuangan' : '';
  stfErr('');
  const tg = [...Team.tugas.values()].filter((t) => t.staff_id === stfOpen);
  const now = slotNow();
  $('#stfTugas').innerHTML = tg.length ? '' : '<li class="none">Belum ada tugas balas komentar.</li>';
  tg.forEach((t) => {
    const li = document.createElement('li');
    li.innerHTML = '<b></b><small></small>';
    li.querySelector('b').textContent = `${t.akun_nama} · ${t.konten || 'Semua konten'}`;
    li.querySelector('small').textContent = `${platName(t.platform)} · ${SHIFT_LABEL[t.shift]} · ${hariText(t.hari)}${covers(t, now) ? ' · sedang jaga' : ''}`;
    $('#stfTugas').appendChild(li);
  });
  const accs = Team.accountsOf(stfOpen);
  $('#stfAkun').innerHTML = accs.length ? '' : '<li class="none">Belum ada akun yang terdaftar dari aplikasinya.</li>';
  accs.forEach((r) => {
    const li = document.createElement('li');
    li.innerHTML = '<span class="pill"><i></i><em></em></span><b></b><small></small>';
    li.querySelector('.pill').classList.add(r.status);
    li.querySelector('em').textContent = STATUS_LABEL[r.status] || r.status;
    li.querySelector('b').textContent = r.akun_nama;
    li.querySelector('small').textContent = `${platforms[r.platform]?.name || r.platform} · ${r.jenis === 'pribadi' ? 'Pribadi' : 'Brand'}`;
    $('#stfAkun').appendChild(li);
  });
  const items = teamLog.filter((r) => r.staff_id === stfOpen).slice(0, 15);
  $('#stfLog').innerHTML = items.length ? '' : '<li>Belum ada aksi sejak aplikasi ini dibuka.</li>';
  items.forEach((r) => {
    const x = document.createElement('li');
    x.innerHTML = '<time></time>';
    x.querySelector('time').textContent = clock(r.created_at);
    x.append(`${r.akun_nama}: ${r.aksi}`);
    $('#stfLog').appendChild(x);
  });
}
const stfErr = (m) => { $('#stfErr').textContent = m || ''; $('#stfErr').hidden = !m; };
$('#stfPeran').addEventListener('change', async (e) => {
  const s = Team.staff.get(stfOpen); if (!s) return;
  const to = e.target.value;
  const ok = confirm(to === 'owner'
    ? `Jadikan ${s.nama} Owner? Owner punya SEMUA akses seperti Anda: mengubah peran, divisi, akses surat jalan, naskah, target & bonus semua staff, dan pengaturan. Di Surat jalan & invoice dia juga otomatis berperan Owner.`
    : to === 'ketua'
    ? `Jadikan ${s.nama} Ketua? Ketua bisa melihat semua staff, membagi tugas balas komentar, dan mengatur template tim.`
    : `Kembalikan ${s.nama} jadi Staff biasa?`);
  if (!ok) { e.target.value = s.peran; return; }
  e.target.disabled = true;
  try { await Team.setPeran(s.user_id, to); paintStaff(); }
  catch (err) { e.target.value = s.peran; stfErr(err.message); }
  finally { e.target.disabled = false; }
});
$('#stfFp').addEventListener('change', async (e) => {
  const s = Team.staff.get(stfOpen); if (!s) return;
  e.target.disabled = true;
  try { await Team.setIdFingerprint(s.user_id, e.target.value); stfErr(''); }
  catch (err) { e.target.value = s.id_fingerprint || ''; stfErr(err.message); }
  finally { e.target.disabled = false; }
});
$('#stfDivisi').addEventListener('change', async (e) => {
  const s = Team.staff.get(stfOpen); if (!s) return;
  e.target.disabled = true;
  try { await Team.setDivisi(s.user_id, e.target.value); paintStaff(); renderTeam(); }
  catch (err) { e.target.value = s.divisi || 'Lainnya'; stfErr(err.message); }
  finally { e.target.disabled = false; }
});
$('#stfKarakter').addEventListener('change', async (e) => {
  const s = Team.staff.get(stfOpen); if (!s) return;
  e.target.disabled = true;
  try { await Team.setKarakter(s.user_id, e.target.value); paintStaff(); renderTeam(); }
  catch (err) { e.target.value = s.karakter || ''; stfErr(err.message); }
  finally { e.target.disabled = false; }
});
$('#stfAkses').addEventListener('change', async (e) => {
  const s = Team.staff.get(stfOpen); if (!s) return;
  e.target.disabled = true;
  try { await Team.setAksesDokumen(s.user_id, e.target.checked); paintStaff(); }
  catch (err) { e.target.checked = !!s.akses_dokumen; stfErr(err.message); }
  finally { e.target.disabled = false; }
});
$('#stfPinjam').addEventListener('change', async (e) => {
  const s = Team.staff.get(stfOpen); if (!s) return;
  e.target.disabled = true;
  const { error } = await Team.from('oa_pengaturan').upsert({ kunci: 'pj:' + s.user_id, nilai: e.target.checked ? '1' : '0', updated_at: new Date().toISOString() });
  e.target.disabled = false;
  if (error) { e.target.checked = !e.target.checked; stfErr(Team.friendly(error)); }
});
[['#stfGudang', 'akses_gudang'], ['#stfKeuangan', 'akses_keuangan'], ['#stfAbsen', 'akses_absen']].forEach(([sel, kolom]) => $(sel).addEventListener('change', async (e) => {
  const s = Team.staff.get(stfOpen); if (!s) return;
  e.target.disabled = true;
  try { await Team.setAksesWeb(s.user_id, kolom, e.target.checked); paintStaff(); }
  catch (err) { paintStaff(); stfErr(err.message); }
  finally { if (kolom !== 'akses_keuangan') e.target.disabled = false; }
}));
$('#stfTutup').onclick = () => dlgStaff.close();
dlgStaff.addEventListener('close', () => { if (!dlgStaff.open) stfOpen = null; });

/* ---------- Sambungan ke tampilan & filter ---------- */
$('#viewSeg').addEventListener('click', (e) => { if (e.target.dataset.v === 'tim') { floorNews.delete(floor); renderTeam(); paintTugasIfOpen(); } });
$('#filters').addEventListener('click', (e) => { if (e.target.dataset.f && document.body.dataset.view === 'tim') { floor = 0; renderTeam(); } });

// Tunggu semua skrip termuat (termasuk tugas.js) dan akun lokal siap, baru sambung ke Supabase.
let lastKar = null;
window.addEventListener('DOMContentLoaded', () => appReady.then(() => Team.init({
  onChange: async () => {
    // Ganti akun (logout / login orang lain di laptop yang sama): muat ulang tampilan supaya
    // jobdesk, tabel nilai, tugas, progres, dan pengingat tidak membawa data akun sebelumnya.
    const uidKini = Team.uid || '';
    let uidLalu = null;
    try { uidLalu = sessionStorage.getItem('oa-uid-tampil'); sessionStorage.setItem('oa-uid-tampil', uidKini); } catch {}
    if (uidLalu && uidLalu !== uidKini) { location.reload(); return; }
    await akunUntukPengguna();
    paintTimButton();
    if (typeof kpAkses === 'function') kpAkses();
    if (typeof stAkses === 'function') stAkses();
    if (typeof rpAkses === 'function') rpAkses();
    if (typeof rpTugasLoad === 'function') rpTugasLoad();
    if (typeof ulAkses === 'function') ulAkses();
    const kar = Team.connected ? Team.profile?.karakter || null : null;
    if (kar !== lastKar) { lastKar = kar; if (typeof render === 'function') render(); }
    paintDuty();
    if (typeof paintAlur === 'function') paintAlur();
    if (Team.connected) await Team.syncAll(accounts, (id) => st(id).status);
    if (Team.connected && typeof DOK_ACC === 'object') Team.sendStatus(DOK_ACC, dokOpen ? 'aktif' : 'mati', true);
    if (Team.connected && typeof WEB_ACC === 'object') Object.entries(WEB_ACC).forEach(([j, acc]) => { if (webOpen[j]) Team.sendStatus(acc, 'aktif', true); });
    if (Team.isManager && !kantorSub && document.body.dataset.view === 'kantor') goKantor('tim');   // pertama kali: langsung tampilkan tim
    if (Team.isManager) paintTeamSum();
    if (Team.isManager && document.body.dataset.view === 'tim') { renderTeam(); paintTugasIfOpen(); }
  },
  onRemote
})));
