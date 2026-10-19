/*
  Peta Jalan: ilmu - skill - komunitas - kontribusi - relasi - reputasi - akses - peluang.
  - Rencana 90 hari per orang (Owner dan setiap staff), bisa diisi dari contoh per divisi.
  - Relasi bisnis (CRM sederhana) dengan pengingat follow up. Bukan untuk pembeli marketplace.
  - Catatan mingguan (check-in) dengan tanggapan Owner/Ketua.
  - Daftar suplier (Owner, Ketua, divisi Keuangan & Admin).
  Tidak ada hapus: yang tidak dipakai dinonaktifkan.
*/
const PJ = { uid: undefined, tab: 'rencana', data: null, loading: false, at: 0, siapa: null, edit: null, rel: null, sup: null, open: new Set(),
  relLihat: 'saya', relStatus: 'aktif', relCari: '', minggu: null };
const PJ_KAT = { desainer: 'Desainer / arsitek', kontraktor: 'Kontraktor / aplikator', purchasing: 'Purchasing (hotel, kantor, sekolah)', developer: 'Developer perumahan',
  suplier: 'Suplier / pabrik', konsultan: 'Konsultan (pajak, hukum)', mentor: 'Calon mentor', komunitas: 'Komunitas', lainnya: 'Lainnya' };
const PJ_STATUS = { baru: 'Baru', dihubungi: 'Sudah dihubungi', bertemu: 'Sudah bertemu', penawaran: 'Penawaran dikirim', deal: 'Deal', tidak_lanjut: 'Tidak lanjut' };
const PJ_SUP = { utama: 'Utama', cadangan: 'Cadangan', calon: 'Calon' };
const pjTgl = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const pjSenin = (d = new Date()) => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return pjTgl(x); };
const pjTambahHari = (tgl, n) => { const x = new Date(tgl + 'T00:00'); x.setDate(x.getDate() + n); return pjTgl(x); };
const pjTanggal = (tgl) => tgl ? new Date(tgl + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : '-';
const pjBisaSuplier = () => Team.isManager || /^(keuangan|admin)$/i.test(Team.profile?.divisi || '');
const pjBox = () => $('#petajalan');
const pjNama = (uid) => Team.staff.get(uid)?.nama || 'Staff';
const pjKunciContoh = (s) => (s?.peran === 'owner' ? 'Owner' : PJ_CONTOH[s?.divisi] ? s.divisi : 'Lainnya');
// jenis rencana per orang: dipilih Owner/Ketua di Rekap tim (tersimpan di komputer ini), awalnya ditebak dari peran/nama/divisi
function pjJenisOf(s) {
  try { const v = localStorage.getItem('pj-jenis-' + s.user_id); if (v && PJ_CONTOH[v]) return v; } catch {}
  if (s.peran === 'owner') return 'Owner operasional';
  const n = String(s.nama || '').toLowerCase();
  if (/\bcici\b/.test(n)) return 'Admin utama & broadcast';
  if (/arsyil|arsil/.test(n)) return 'Admin kedua';
  if (/dillah|dilla\b/.test(n) || s.divisi === 'Konten') return 'Konten kreator';
  return pjKunciContoh(s);
}
function pjJenisSet(uid, v) { try { localStorage.setItem('pj-jenis-' + uid, v); } catch {} }
function pjJenisSelect(s, onChange) {
  const sel = node('select', 'pj-jenis'); sel.setAttribute('aria-label', 'Jenis rencana ' + s.nama);
  PJ_JENIS.forEach((k) => sel.appendChild(new Option(k, k)));
  sel.value = pjJenisOf(s);
  sel.onchange = () => { pjJenisSet(s.user_id, sel.value); if (onChange) onChange(sel.value); };
  return sel;
}

async function pjLoad(force) {
  if (!Team.connected) { PJ.data = null; pjRender(); return; }
  if (PJ.loading || (!force && PJ.data && Date.now() - PJ.at < 20000)) { pjRender(); return; }
  PJ.loading = true;
  try {
    const dari = pjTambahHari(pjSenin(), -7 * 12);
    const [tg, rl, mg, sp] = await Promise.all([
      Team.from('oa_pj_tugas').select('*').limit(5000),
      Team.from('oa_pj_relasi').select('*').limit(5000),
      Team.from('oa_pj_mingguan').select('*').gte('minggu', dari).limit(5000),
      pjBisaSuplier() ? Team.from('oa_pj_suplier').select('*').limit(2000) : Promise.resolve({ data: [] })
    ]);
    const err = tg.error || rl.error || mg.error;
    if (err) throw new Error(/oa_pj_|does not exist|schema cache/i.test(err.message || '')
      ? 'Tabel Peta Jalan belum ada. Owner perlu menjalankan ulang mode-tim.sql terbaru (versi 12) di Supabase.' : Team.friendly(err));
    PJ.data = { tugas: tg.data || [], relasi: rl.data || [], mingguan: mg.data || [], suplier: sp.error ? [] : (sp.data || []), error: null };
  } catch (e) { PJ.data = { error: e.message }; }
  PJ.loading = false; PJ.at = Date.now();
  pjRender();
  if (typeof pwPaint === 'function') pwPaint();
}

function pjToast(m, ok) {
  const box = pjBox(); let t = box.querySelector('.pj-toast');
  if (!t) { t = node('p', 'pj-toast'); t.setAttribute('role', 'status'); box.prepend(t); }
  t.className = 'pj-toast ' + (ok ? 'ok' : 'form-err'); t.textContent = m;
  clearTimeout(pjToast.t); pjToast.t = setTimeout(() => t.remove(), 4000);
}
const pjErr = (e) => pjToast(/hanya|tidak bisa|harus/i.test(e?.message || '') ? e.message : Team.friendly(e));

/* ---------- Perhitungan yang dipakai badge, peringatan, rekap ---------- */
function pjTugasOf(uid) { return (PJ.data?.tugas || []).filter((t) => t.staff_id === uid && t.aktif); }
function pjMasalahSaya() {
  const out = [];
  if (!PJ.data || PJ.data.error || !Team.connected) return out;
  const today = pjTgl(new Date()), now = new Date();
  pjTugasOf(Team.uid).filter((t) => !t.selesai && t.target && t.target <= today).forEach((t) =>
    out.push({ id: 'pj:' + t.id + ':' + (t.target < today ? 'telat' : 'hari'), lvl: t.target < today ? 'telat' : 'sekarang', jenis: 'Peta jalan', judul: t.judul,
      ket: t.target < today ? `Target ${pjTanggal(t.target)} sudah lewat. Kerjakan atau minta Ketua mengatur ulang targetnya.` : 'Target hari ini.', tab: 'rencana' }));
  PJ.data.relasi.filter((r) => r.staff_id === Team.uid && r.aktif && r.follow_up && r.follow_up <= today && !['deal', 'tidak_lanjut'].includes(r.status)).forEach((r) =>
    out.push({ id: 'rel:' + r.id + ':' + r.follow_up, lvl: r.follow_up < today ? 'telat' : 'sekarang', jenis: 'Follow up', judul: `${r.nama}${r.perusahaan ? ' (' + r.perusahaan + ')' : ''}`,
      ket: r.follow_up < today ? `Jadwal follow up ${pjTanggal(r.follow_up)} sudah lewat.` : 'Jadwal follow up hari ini.', tab: 'relasi' }));
  const hari = now.getDay();   // 6 = Sabtu, 0 = Minggu
  const sudah = PJ.data.mingguan.some((m) => m.staff_id === Team.uid && m.minggu === pjSenin());
  if (!sudah && ((hari === 6 && now.getHours() >= 12) || hari === 0)) {
    out.push({ id: 'pjm:' + pjSenin(), lvl: hari === 0 ? 'telat' : 'sekarang', jenis: 'Catatan mingguan', judul: 'Isi catatan minggu ini', ket: 'Tulis angka, kontak baru, yang dipelajari, yang macet, dan rencana minggu depan.', tab: 'mingguan' });
  }
  return out;
}
function pjBadge() {
  const b = $('#pjBadge'); if (!b) return;
  const n = pjMasalahSaya().length;
  b.hidden = !n; b.textContent = n;
}

/* ---------- Tampilan ---------- */
function pjRender() {
  const box = pjBox(); if (!box) return;
  pjBadge();
  if (document.body.dataset.view !== 'petajalan') return;
  const keep = box.querySelector('.pj-toast');
  box.innerHTML = '';
  if (keep) box.appendChild(keep);
  if (!Team.connected) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Hubungkan Mode tim dulu</b>Peta Jalan dibagikan lewat Supabase. Klik tombol "Tim" di atas lalu login.'; return; }
  if (!PJ.data) { box.appendChild(node('p', 'team-sum', 'Memuat peta jalan...')); return; }
  if (PJ.data.error) { const e = node('div', 'empty'); e.appendChild(node('b', '', 'Peta Jalan belum bisa dimuat')); e.append(PJ.data.error); box.appendChild(e); return; }
  const tabs = [['rencana', 'Rencana 90 hari'], ['relasi', 'Relasi'], ['mingguan', 'Catatan mingguan']];
  if (pjBisaSuplier()) tabs.push(['suplier', 'Suplier']);
  if (Team.isManager) tabs.push(['tim', 'Rekap tim']);
  if (!tabs.some(([k]) => k === PJ.tab)) PJ.tab = 'rencana';
  const seg = node('div', 'seg hj-seg');
  tabs.forEach(([k, t]) => {
    const b = node('button', k === PJ.tab ? 'on' : '', t); b.type = 'button'; b.setAttribute('aria-pressed', k === PJ.tab);
    b.onclick = () => { PJ.tab = k; PJ.edit = PJ.rel = PJ.sup = null; pjRender(); };
    seg.appendChild(b);
  });
  box.appendChild(seg);
  ({ rencana: pjRencana, relasi: pjRelasi, mingguan: pjMingguan, suplier: pjSuplier, tim: pjTim })[PJ.tab](box);
}

/* ---------- Rencana 90 hari ---------- */
function pjRencana(box) {
  if (!PJ.siapa || !Team.staff.has(PJ.siapa) || (!Team.isManager && PJ.siapa !== Team.uid)) PJ.siapa = Team.uid;
  const orang = Team.staff.get(PJ.siapa) || Team.profile, saya = PJ.siapa === Team.uid;
  const list = pjTugasOf(PJ.siapa);
  const done = list.filter((t) => t.selesai).length, today = pjTgl(new Date());

  const head = node('div', 'hj-head');
  const ht = node('div');
  if (Team.isManager) {
    const lab = node('label', 'inline pj-siapa'); lab.append('Rencana milik ');
    const sel = node('select');
    [...Team.staff.values()].sort((a, b) => (a.user_id === Team.uid ? -1 : b.user_id === Team.uid ? 1 : a.nama.localeCompare(b.nama))).forEach((s) => {
      const n = pjTugasOf(s.user_id);
      sel.appendChild(new Option(`${s.user_id === Team.uid ? 'Saya' : s.nama} · ${s.peran === 'owner' ? 'Owner' : s.divisi || 'Lainnya'}${n.length ? ` (${n.filter((t) => t.selesai).length}/${n.length})` : ''}`, s.user_id));
    });
    sel.value = PJ.siapa;
    sel.onchange = () => { PJ.siapa = sel.value; PJ.edit = null; pjRender(); };
    lab.appendChild(sel); ht.appendChild(lab);
  } else ht.appendChild(node('h2', '', 'Rencana 90 hari kamu'));
  const mulai = list.length ? list.map((t) => t.created_at).sort()[0] : null;
  const hariKe = mulai ? Math.floor((new Date() - new Date(mulai)) / 86400e3) + 1 : 0;
  ht.appendChild(node('p', 'team-sum', list.length ? `${orang.peran === 'owner' ? 'Owner' : 'Divisi ' + (orang.divisi || 'Lainnya')} · hari ke-${hariKe} dari 90` : 'Belum ada rencana.'));
  head.appendChild(ht);
  const prog = node('div', 'hj-prog');
  prog.appendChild(node('b', '', list.length ? `${done} / ${list.length} selesai` : '-'));
  prog.appendChild(hjBar(list.length ? done / list.length * 100 : 0, done === list.length && list.length ? 'full' : ''));
  head.appendChild(prog);
  box.appendChild(head);

  if (list.length) {
    const chips = node('div', 'pj-tangga');
    Object.entries(PJ_TANGGA).forEach(([k, lab]) => {
      const n = list.filter((t) => t.tangga === k); if (!n.length) return;
      const c = node('span', 'pj-chip' + (n.every((t) => t.selesai) ? ' ok' : ''), `${lab} ${n.filter((t) => t.selesai).length}/${n.length}`);
      chips.appendChild(c);
    });
    box.appendChild(chips);
  }

  const bisaTulis = saya || Team.isManager;
  const bar = node('div', 'hj-sopbar');
  bar.appendChild(node('p', 'team-sum', saya ? 'Centang setelah selesai dan tulis hasilnya. Rencana dari Owner/Ketua tidak bisa diubah isinya, hanya dicentang.' : `Rencana ${orang.nama}. Dia bisa mencentang dan menulis hasil.`));
  if (bisaTulis) {
    const isi = node('button', 'ghost sm', 'Isi rencana: ' + pjJenisOf(orang)); isi.type = 'button';
    if (Team.isManager) bar.appendChild(pjJenisSelect(orang, (v) => { isi.textContent = 'Isi rencana: ' + v; }));
    isi.onclick = () => pjIsiContoh(orang, pjJenisOf(orang), isi);
    bar.appendChild(isi);
    const baru = node('button', 'primary sm', '+ Rencana baru'); baru.type = 'button';
    baru.onclick = () => { PJ.edit = {}; pjRender(); };
    bar.appendChild(baru);
  }
  box.appendChild(bar);
  if (PJ.edit && !PJ.edit.id) box.appendChild(pjForm(PJ.edit, orang));

  if (!list.length && !PJ.edit) {
    box.appendChild(node('div', 'empty')).innerHTML = `<b>Belum ada rencana 90 hari</b>Klik "Isi contoh rencana" untuk memakai rencana yang sudah detail (target tanggal otomatis 30, 60, 90 hari dari hari ini), lalu sesuaikan.`;
  }
  [1, 2, 3].forEach((f) => {
    const isi = list.filter((t) => t.fase === f).sort((a, b) => a.urutan - b.urutan || (a.target || '').localeCompare(b.target || '') || a.judul.localeCompare(b.judul));
    if (!isi.length) return;
    box.appendChild(node('h3', 'sub', `${PJ_FASE[f]} (${isi.filter((t) => t.selesai).length}/${isi.length})`));
    const ul = node('ul', 'hj-list');
    isi.forEach((t) => ul.appendChild(PJ.edit?.id === t.id ? pjForm(t, orang) : pjKartu(t, today)));
    box.appendChild(ul);
  });
  const non = (PJ.data.tugas || []).filter((t) => t.staff_id === PJ.siapa && !t.aktif);
  if (non.length && bisaTulis) {
    const det = node('details', 'hj-non'); det.appendChild(node('summary', '', `${non.length} rencana nonaktif`));
    const u2 = node('ul', 'hj-list'); non.forEach((t) => u2.appendChild(pjKartu(t, today))); det.appendChild(u2); box.appendChild(det);
  }
}

function pjBolehUbah(t) { return Team.isManager || t.dibuat_oleh === Team.uid; }

function pjKartu(t, today) {
  const li = node('li', 'hj-item' + (t.selesai ? ' ok' : '') + (t.aktif ? '' : ' off'));
  const row = node('div', 'hj-row');
  const milik = t.staff_id === Team.uid || Team.isManager;
  if (t.aktif) {
    const cb = node('input'); cb.type = 'checkbox'; cb.checked = t.selesai; cb.disabled = !milik; cb.setAttribute('aria-label', 'Selesai: ' + t.judul);
    cb.onchange = () => pjSimpanTugas({ id: t.id, selesai: cb.checked }, null, () => { cb.checked = !cb.checked; });
    row.appendChild(cb);
  }
  const tx = node('div', 'hj-tx');
  const t1 = node('div', 'hj-t1');
  t1.appendChild(node('span', 'pj-tag t-' + t.tangga, PJ_TANGGA[t.tangga] || t.tangga));
  t1.appendChild(node('b', '', t.judul));
  tx.appendChild(t1);
  const info = [];
  if (t.selesai) info.push('Selesai ' + new Date(t.selesai_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }));
  else if (t.target) info.push((t.target < today ? 'Lewat target ' : t.target === today ? 'Target hari ini ' : 'Target ') + pjTanggal(t.target));
  if (t.dibuat_oleh && t.dibuat_oleh !== t.staff_id) info.push('dari ' + pjNama(t.dibuat_oleh));
  const sm = node('small', !t.selesai && t.target && t.target < today ? 'pj-telat' : '', info.join(' · '));
  tx.appendChild(sm);
  row.appendChild(tx);
  const steps = (t.langkah || '').split('\n').map((x) => x.trim()).filter(Boolean);
  if (steps.length) {
    const bt = node('button', 'ghost sm', PJ.open.has(t.id) ? 'Tutup langkah' : `Cara mengerjakan (${steps.length})`); bt.type = 'button';
    bt.onclick = () => { PJ.open.has(t.id) ? PJ.open.delete(t.id) : PJ.open.add(t.id); pjRender(); };
    row.appendChild(bt);
  }
  if (pjBolehUbah(t)) {
    if (t.aktif) { const ub = node('button', 'ghost sm', 'Ubah'); ub.type = 'button'; ub.onclick = () => { PJ.edit = t; pjRender(); }; row.appendChild(ub); }
    const nb = node('button', 'ghost sm', t.aktif ? 'Nonaktifkan' : 'Aktifkan lagi'); nb.type = 'button';
    nb.onclick = () => pjSimpanTugas({ id: t.id, aktif: !t.aktif }, nb);
    row.appendChild(nb);
  }
  li.appendChild(row);
  if (steps.length && PJ.open.has(t.id)) { const ol = node('ol', 'hj-steps'); steps.forEach((x) => ol.appendChild(node('li', '', x))); li.appendChild(ol); }
  if (t.aktif && milik) {
    const h = node('input', 'hj-cat'); h.placeholder = 'Hasil / bukti / kendala (opsional)'; h.maxLength = 400; h.value = t.hasil || '';
    h.onchange = () => pjSimpanTugas({ id: t.id, hasil: h.value.trim() || null });
    li.appendChild(h);
  } else if (t.hasil) li.appendChild(node('p', 'pj-hasil', 'Hasil: ' + t.hasil));
  return li;
}

function pjForm(t, orang) {
  const f = node('form', 'hj-form'); f.noValidate = true;
  f.innerHTML = `
    <label>Judul<input name="judul" maxlength="200" placeholder="Contoh: Kirim sampel ke 10 desainer"></label>
    <div class="two">
      <label>Fase<select name="fase">${Object.entries(PJ_FASE).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
      <label>Anak tangga<select name="tangga">${Object.entries(PJ_TANGGA).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
    </div>
    <label>Target selesai <small>opsional</small><input name="target" type="date"></label>
    <label>Cara mengerjakan <small>satu langkah per baris</small><textarea name="langkah" rows="5" maxlength="1500"></textarea></label>
    <p class="form-err" hidden></p>
    <div class="k-acts"><button type="submit" class="primary">Simpan</button><button type="button" class="ghost" data-batal>Batal</button></div>`;
  f.judul.value = t.judul || ''; f.fase.value = String(t.fase || 1); f.tangga.value = t.tangga || 'ilmu';
  f.target.value = t.target || ''; f.langkah.value = t.langkah || '';
  f.querySelector('[data-batal]').onclick = () => { PJ.edit = null; pjRender(); };
  f.onsubmit = (e) => {
    e.preventDefault();
    const err = f.querySelector('.form-err'), judul = f.judul.value.trim();
    if (!judul) { err.textContent = 'Judul wajib diisi.'; err.hidden = false; return; }
    const row = { judul, fase: Number(f.fase.value), tangga: f.tangga.value, target: f.target.value || null, langkah: f.langkah.value.trim() || null };
    if (t.id) row.id = t.id; else row.staff_id = orang.user_id;
    pjSimpanTugas(row, f.querySelector('[type=submit]'), null, () => { PJ.edit = null; });
  };
  return f;
}

async function pjSimpanTugas(row, btn, gagal, sukses) {
  if (btn) btn.disabled = true;
  const q = row.id ? Team.from('oa_pj_tugas').update(row).eq('id', row.id) : Team.from('oa_pj_tugas').insert(row);
  const { error } = await q;
  if (btn) btn.disabled = false;
  if (error) { if (gagal) gagal(); pjErr(error); return; }
  if (sukses) sukses();
  pjLoad(true);
}

async function pjIsiContoh(orang, kunci, btn) {
  const ada = new Set(pjTugasOf(orang.user_id).map((t) => t.judul.trim().toLowerCase()));
  const baru = (PJ_CONTOH[kunci] || []).filter((c) => !ada.has(c.j.toLowerCase()));
  if (!baru.length) { pjToast('Semua contoh rencana sudah ada.', true); return; }
  if (!confirm(`Tambahkan ${baru.length} rencana contoh untuk ${orang.user_id === Team.uid ? 'kamu' : orang.nama}? Target tanggal otomatis 30, 60, dan 90 hari dari hari ini.`)) return;
  const today = pjTgl(new Date());
  const rows = baru.map((c, i) => ({ staff_id: orang.user_id, fase: c.f, tangga: c.t, judul: c.j, langkah: c.l, target: pjTambahHari(today, c.f * 30 - 1), urutan: i }));
  btn.disabled = true;
  const { error } = await Team.from('oa_pj_tugas').insert(rows);
  btn.disabled = false;
  if (error) { pjErr(error); return; }
  pjToast(`${rows.length} rencana ditambahkan.`, true);
  pjLoad(true);
}

/* ---------- Relasi ---------- */
function pjRelasi(box) {
  const today = pjTgl(new Date());
  let list = PJ.data.relasi.filter((r) => (PJ.relLihat === 'semua' && Team.isManager) || r.staff_id === Team.uid);
  const aktif = list.filter((r) => r.aktif);
  const jatuh = aktif.filter((r) => r.follow_up && r.follow_up <= today && !['deal', 'tidak_lanjut'].includes(r.status));
  box.appendChild(node('p', 'hint', 'Catat relasi bisnis: desainer, kontraktor, purchasing, developer, suplier, konsultan, calon mentor. Pembeli marketplace tidak dicatat di sini; mereka tetap dilayani lewat chat toko resmi.'));
  const sum = node('div', 'pj-sum');
  Object.entries(PJ_STATUS).forEach(([k, v]) => { const n = aktif.filter((r) => r.status === k).length; sum.appendChild(node('span', 'pj-chip' + (k === 'deal' && n ? ' ok' : ''), `${v} ${n}`)); });
  box.appendChild(sum);

  const bar = node('div', 'hj-sopbar');
  if (Team.isManager) {
    const s = node('select'); s.appendChild(new Option('Relasi saya', 'saya')); s.appendChild(new Option('Semua relasi tim', 'semua'));
    s.value = PJ.relLihat; s.onchange = () => { PJ.relLihat = s.value; pjRender(); }; bar.appendChild(s);
  }
  const st = node('select');
  [['aktif', 'Semua aktif'], ['follow', `Perlu follow up (${jatuh.length})`], ...Object.entries(PJ_STATUS), ['nonaktif', 'Nonaktif']].forEach(([k, v]) => st.appendChild(new Option(v, k)));
  st.value = PJ.relStatus; st.onchange = () => { PJ.relStatus = st.value; pjRender(); }; bar.appendChild(st);
  const cari = node('input'); cari.type = 'search'; cari.placeholder = 'Cari nama / perusahaan / kota'; cari.value = PJ.relCari;
  cari.oninput = () => { PJ.relCari = cari.value; clearTimeout(pjRelasi.t); pjRelasi.t = setTimeout(() => { pjRender(); const c = pjBox().querySelector('input[type=search]'); if (c) { c.focus(); c.setSelectionRange(c.value.length, c.value.length); } }, 250); };
  bar.appendChild(cari);
  const sp = node('span'); sp.style.flex = '1'; bar.appendChild(sp);
  const baru = node('button', 'primary sm', '+ Relasi baru'); baru.type = 'button'; baru.onclick = () => { PJ.rel = {}; pjRender(); };
  bar.appendChild(baru);
  box.appendChild(bar);
  if (PJ.rel) box.appendChild(pjRelForm(PJ.rel));

  if (PJ.relStatus === 'nonaktif') list = list.filter((r) => !r.aktif);
  else {
    list = aktif;
    if (PJ.relStatus === 'follow') list = jatuh;
    else if (PJ.relStatus !== 'aktif') list = list.filter((r) => r.status === PJ.relStatus);
  }
  const q = PJ.relCari.trim().toLowerCase();
  if (q) list = list.filter((r) => [r.nama, r.perusahaan, r.kota, r.catatan].some((x) => (x || '').toLowerCase().includes(q)));
  list.sort((a, b) => (a.follow_up || '9999').localeCompare(b.follow_up || '9999') || a.nama.localeCompare(b.nama));
  if (!list.length) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Belum ada relasi di daftar ini</b>Target: 5 kontak baru per minggu. Klik "+ Relasi baru".'; return; }
  const heads = [['Nama'], ['Kategori'], ['Status'], ['Follow up'], ['Terakhir kontak'], ['Catatan']];
  if (PJ.relLihat === 'semua') heads.push(['Dicatat oleh']);
  heads.push(['']);
  const t = table(heads);
  list.forEach((r) => {
    const tr = node('tr');
    const td = node('td'); td.appendChild(node('b', '', r.nama)); td.appendChild(node('small', '', [r.perusahaan, r.kota, r.telepon].filter(Boolean).join(' · '))); tr.appendChild(td);
    tr.appendChild(node('td', '', PJ_KAT[r.kategori] || r.kategori));
    tr.appendChild(node('td', '', PJ_STATUS[r.status] || r.status));
    const lewat = r.follow_up && r.follow_up <= today && !['deal', 'tidak_lanjut'].includes(r.status);
    tr.appendChild(node('td', lewat ? 'pj-telat' : '', r.follow_up ? (r.follow_up < today ? 'Lewat ' : r.follow_up === today ? 'Hari ini ' : '') + pjTanggal(r.follow_up) : '-'));
    tr.appendChild(node('td', '', pjTanggal(r.terakhir)));
    tr.appendChild(node('td', 'hj-sisa', r.catatan || ''));
    if (PJ.relLihat === 'semua') tr.appendChild(node('td', '', pjNama(r.staff_id)));
    const ac = node('td', 'pj-acts');
    if (r.aktif) {
      const k = node('button', 'ghost sm', 'Sudah dihubungi'); k.type = 'button'; k.title = 'Catat kontak hari ini dan jadwalkan follow up 14 hari lagi';
      k.onclick = () => pjSimpanRelasi({ id: r.id, terakhir: today, follow_up: pjTambahHari(today, 14), status: r.status === 'baru' ? 'dihubungi' : r.status }, k);
      ac.appendChild(k);
      const u = node('button', 'ghost sm', 'Ubah'); u.type = 'button'; u.onclick = () => { PJ.rel = r; pjRender(); }; ac.appendChild(u);
    }
    const n = node('button', 'ghost sm', r.aktif ? 'Nonaktifkan' : 'Aktifkan'); n.type = 'button';
    n.onclick = () => pjSimpanRelasi({ id: r.id, aktif: !r.aktif }, n); ac.appendChild(n);
    tr.appendChild(ac);
    t.tBodies[0].appendChild(tr);
  });
  const w = node('div', 'tbl-wrap'); w.appendChild(t); box.appendChild(w);
}

function pjRelForm(r) {
  const f = node('form', 'hj-form'); f.noValidate = true;
  f.innerHTML = `
    <div class="two"><label>Nama<input name="nama" maxlength="80"></label><label>Perusahaan / studio<input name="perusahaan" maxlength="100"></label></div>
    <div class="two"><label>Kategori<select name="kategori">${Object.entries(PJ_KAT).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
      <label>Status<select name="status">${Object.entries(PJ_STATUS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label></div>
    <div class="two"><label>Telepon kantor / WA bisnis<input name="telepon" maxlength="30"></label><label>Kota<input name="kota" maxlength="60"></label></div>
    <div class="two"><label>Kenal dari<input name="sumber" maxlength="100" placeholder="Contoh: acara HIPMI, Instagram"></label>
      <label>Terakhir kontak<input name="terakhir" type="date"></label></div>
    <label>Jadwal follow up<input name="follow_up" type="date"></label>
    <label>Catatan <small>apa yang dibicarakan, kebutuhannya</small><textarea name="catatan" rows="3" maxlength="1000"></textarea></label>
    <p class="form-err" hidden></p>
    <div class="k-acts"><button type="submit" class="primary">Simpan</button><button type="button" class="ghost" data-batal>Batal</button></div>`;
  ['nama', 'perusahaan', 'telepon', 'kota', 'sumber', 'terakhir', 'follow_up', 'catatan'].forEach((k) => (f[k].value = r[k] || ''));
  f.kategori.value = r.kategori || 'desainer'; f.status.value = r.status || 'baru';
  if (!r.id) f.follow_up.value = pjTambahHari(pjTgl(new Date()), 3);
  f.querySelector('[data-batal]').onclick = () => { PJ.rel = null; pjRender(); };
  f.onsubmit = (e) => {
    e.preventDefault();
    const err = f.querySelector('.form-err');
    if (!f.nama.value.trim()) { err.textContent = 'Nama wajib diisi.'; err.hidden = false; return; }
    const row = { kategori: f.kategori.value, status: f.status.value };
    ['nama', 'perusahaan', 'telepon', 'kota', 'sumber', 'terakhir', 'follow_up', 'catatan'].forEach((k) => (row[k] = f[k].value.trim() || null));
    if (r.id) row.id = r.id;
    pjSimpanRelasi(row, f.querySelector('[type=submit]'), () => { PJ.rel = null; });
  };
  return f;
}

async function pjSimpanRelasi(row, btn, sukses) {
  if (btn) btn.disabled = true;
  const body = { ...row, updated_at: new Date().toISOString() };
  const { error } = row.id ? await Team.from('oa_pj_relasi').update(body).eq('id', row.id) : await Team.from('oa_pj_relasi').insert({ ...body, staff_id: Team.uid });
  if (btn) btn.disabled = false;
  if (error) { pjErr(error); return; }
  if (sukses) sukses();
  pjLoad(true);
}

/* ---------- Catatan mingguan ---------- */
const PJ_TANYA = [
  ['angka', 'Angka minggu ini', 'Omzet, pesanan, tugas selesai, atau angka kerja yang kamu pegang'],
  ['kontak', 'Kontak baru & hasilnya', 'Siapa yang kamu hubungi atau temui, apa hasilnya'],
  ['belajar', 'Yang aku pelajari', '1-3 hal baru, dari mana belajarnya'],
  ['macet', 'Yang macet', 'Kendala yang butuh bantuan'],
  ['rencana', 'Rencana minggu depan', '3 hal paling penting']
];
function pjMingguan(box) {
  const ini = pjSenin();
  if (!PJ.minggu) PJ.minggu = ini;
  const milik = PJ.data.mingguan.find((m) => m.staff_id === Team.uid && m.minggu === ini);
  box.appendChild(node('h3', 'sub', `Catatan minggu ini (mulai ${pjTanggal(ini)})`));
  box.appendChild(node('p', 'hint', 'Isi setiap Sabtu. Owner/Ketua akan membaca dan memberi tanggapan.'));
  const f = node('form', 'hj-form'); f.noValidate = true;
  f.innerHTML = PJ_TANYA.map(([k, l, p]) => `<label>${esc(l)}<textarea name="${k}" rows="2" maxlength="${k === 'belajar' ? 1000 : 600}" placeholder="${esc(p)}"></textarea></label>`).join('') +
    '<div class="k-acts"><button type="submit" class="primary">Simpan catatan</button></div>';
  PJ_TANYA.forEach(([k]) => (f[k].value = milik?.[k] || ''));
  f.onsubmit = async (e) => {
    e.preventDefault();
    const row = { staff_id: Team.uid, minggu: ini, updated_at: new Date().toISOString() };
    PJ_TANYA.forEach(([k]) => (row[k] = f[k].value.trim() || null));
    if (!PJ_TANYA.some(([k]) => row[k])) { pjToast('Isi minimal satu bagian.'); return; }
    const b = f.querySelector('[type=submit]'); b.disabled = true;
    const { error } = milik ? await Team.from('oa_pj_mingguan').update(row).eq('id', milik.id) : await Team.from('oa_pj_mingguan').insert(row);
    b.disabled = false;
    if (error) { pjErr(error); return; }
    pjToast('Catatan minggu ini tersimpan.', true);
    pjLoad(true);
  };
  box.appendChild(f);
  if (milik?.tanggapan) box.appendChild(node('p', 'pj-tanggapan', `Tanggapan ${pjNama(milik.tanggapan_oleh)}: ${milik.tanggapan}`));

  const lalu = PJ.data.mingguan.filter((m) => m.staff_id === Team.uid && m.minggu < ini).sort((a, b) => b.minggu.localeCompare(a.minggu));
  if (lalu.length) {
    const det = node('details', 'hj-non'); det.appendChild(node('summary', '', `Catatan minggu-minggu sebelumnya (${lalu.length})`));
    lalu.forEach((m) => det.appendChild(pjKartuMinggu(m, false)));
    box.appendChild(det);
  }

  if (Team.isManager) {
    const nav = node('div', 'hj-sopbar');
    const prev = node('button', 'ghost sm', '‹'); prev.type = 'button'; prev.setAttribute('aria-label', 'Minggu sebelumnya');
    prev.onclick = () => { PJ.minggu = pjTambahHari(PJ.minggu, -7); pjRender(); };
    const next = node('button', 'ghost sm', '›'); next.type = 'button'; next.setAttribute('aria-label', 'Minggu berikutnya'); next.disabled = PJ.minggu >= ini;
    next.onclick = () => { PJ.minggu = pjTambahHari(PJ.minggu, 7); pjRender(); };
    nav.appendChild(node('h3', 'sub', `Catatan tim minggu ${pjTanggal(PJ.minggu)}`)); nav.appendChild(prev); nav.appendChild(next);
    box.appendChild(nav);
    const orang = [...Team.staff.values()].filter((s) => s.user_id !== Team.uid).sort((a, b) => a.nama.localeCompare(b.nama));
    const belum = [];
    orang.forEach((s) => {
      const m = PJ.data.mingguan.find((x) => x.staff_id === s.user_id && x.minggu === PJ.minggu);
      if (m) box.appendChild(pjKartuMinggu(m, true)); else belum.push(s.nama);
    });
    if (belum.length) box.appendChild(node('p', 'pj-telat', 'Belum mengisi: ' + belum.join(', ')));
  }
}

function pjKartuMinggu(m, tanggapi) {
  const c = node('div', 'pj-minggu');
  c.appendChild(node('b', '', `${pjNama(m.staff_id)} · minggu ${pjTanggal(m.minggu)}`));
  const dl = node('dl');
  PJ_TANYA.forEach(([k, l]) => { if (!m[k]) return; dl.appendChild(node('dt', '', l)); dl.appendChild(node('dd', '', m[k])); });
  c.appendChild(dl);
  if (tanggapi) {
    const f = node('form', 'pj-tanggap');
    const i = node('input'); i.maxLength = 600; i.placeholder = 'Tulis tanggapan / arahan'; i.value = m.tanggapan || ''; i.setAttribute('aria-label', 'Tanggapan untuk ' + pjNama(m.staff_id));
    const b = node('button', 'primary sm', 'Simpan tanggapan'); b.type = 'submit';
    f.appendChild(i); f.appendChild(b);
    f.onsubmit = async (e) => {
      e.preventDefault(); b.disabled = true;
      const { error } = await Team.from('oa_pj_mingguan').update({ tanggapan: i.value.trim() || null }).eq('id', m.id);
      b.disabled = false;
      if (error) { pjErr(error); return; }
      pjToast('Tanggapan tersimpan.', true); pjLoad(true);
    };
    c.appendChild(f);
  } else if (m.tanggapan) c.appendChild(node('p', 'pj-tanggapan', `Tanggapan ${pjNama(m.tanggapan_oleh)}: ${m.tanggapan}`));
  return c;
}

/* ---------- Suplier ---------- */
function pjSuplier(box) {
  const all = PJ.data.suplier, aktif = all.filter((s) => s.aktif);
  box.appendChild(node('p', 'hint', 'Hanya terlihat oleh Owner, Ketua, dan staff divisi Keuangan & Admin. Target: setiap produk utama punya minimal 2 suplier.'));
  const bar = node('div', 'hj-sopbar');
  bar.appendChild(node('p', 'team-sum', `${aktif.filter((s) => s.peran === 'utama').length} utama · ${aktif.filter((s) => s.peran === 'cadangan').length} cadangan · ${aktif.filter((s) => s.peran === 'calon').length} calon`));
  const baru = node('button', 'primary sm', '+ Suplier baru'); baru.type = 'button'; baru.onclick = () => { PJ.sup = {}; pjRender(); };
  bar.appendChild(baru); box.appendChild(bar);
  if (PJ.sup) box.appendChild(pjSupForm(PJ.sup));
  if (!aktif.length) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Belum ada suplier</b>Mulai dari suplier wallpaper dan panel yang paling sering dipakai.'; }
  else {
    const t = table([['Suplier'], ['Produk'], ['Harga terakhir'], ['Termin'], ['Peran'], ['Nilai', 'num'], ['Catatan'], ['']]);
    aktif.sort((a, b) => ['utama', 'cadangan', 'calon'].indexOf(a.peran) - ['utama', 'cadangan', 'calon'].indexOf(b.peran) || a.nama.localeCompare(b.nama)).forEach((s) => {
      const tr = node('tr');
      const td = node('td'); td.appendChild(node('b', '', s.nama)); td.appendChild(node('small', '', [s.kota, s.kontak].filter(Boolean).join(' · '))); tr.appendChild(td);
      tr.appendChild(node('td', 'hj-sisa', s.produk || '-'));
      tr.appendChild(node('td', 'hj-sisa', s.harga || '-'));
      tr.appendChild(node('td', '', s.termin || '-'));
      tr.appendChild(node('td', '', PJ_SUP[s.peran] || s.peran));
      tr.appendChild(node('td', 'num', s.nilai ? s.nilai + '/5' : '-'));
      tr.appendChild(node('td', 'hj-sisa', s.catatan || ''));
      const ac = node('td', 'pj-acts');
      const u = node('button', 'ghost sm', 'Ubah'); u.type = 'button'; u.onclick = () => { PJ.sup = s; pjRender(); }; ac.appendChild(u);
      const n = node('button', 'ghost sm', 'Nonaktifkan'); n.type = 'button'; n.onclick = () => pjSimpanSup({ id: s.id, aktif: false }, n); ac.appendChild(n);
      tr.appendChild(ac);
      t.tBodies[0].appendChild(tr);
    });
    const w = node('div', 'tbl-wrap'); w.appendChild(t); box.appendChild(w);
  }
  const non = all.filter((s) => !s.aktif);
  if (non.length) {
    const det = node('details', 'hj-non'); det.appendChild(node('summary', '', `${non.length} suplier nonaktif`));
    non.forEach((s) => { const p = node('p', 'team-sum', s.nama + ' '); const b = node('button', 'ghost sm', 'Aktifkan lagi'); b.type = 'button'; b.onclick = () => pjSimpanSup({ id: s.id, aktif: true }, b); p.appendChild(b); det.appendChild(p); });
    box.appendChild(det);
  }
}

function pjSupForm(s) {
  const f = node('form', 'hj-form'); f.noValidate = true;
  f.innerHTML = `
    <div class="two"><label>Nama suplier<input name="nama" maxlength="100"></label><label>Produk<input name="produk" maxlength="200" placeholder="Contoh: wallpaper 10m, list foam"></label></div>
    <div class="two"><label>Harga terakhir<input name="harga" maxlength="300" placeholder="Contoh: Rp 38.000/roll (Okt 2026)"></label><label>Termin bayar<input name="termin" maxlength="80" placeholder="Contoh: tempo 30 hari"></label></div>
    <div class="two"><label>Kontak<input name="kontak" maxlength="120"></label><label>Kota<input name="kota" maxlength="60"></label></div>
    <div class="two"><label>Peran<select name="peran">${Object.entries(PJ_SUP).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <label>Nilai (1-5)<select name="nilai"><option value="">-</option>${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${n}</option>`).join('')}</select></label></div>
    <label>Catatan <small>kualitas, ketepatan waktu, minimum order</small><textarea name="catatan" rows="2" maxlength="600"></textarea></label>
    <p class="form-err" hidden></p>
    <div class="k-acts"><button type="submit" class="primary">Simpan</button><button type="button" class="ghost" data-batal>Batal</button></div>`;
  ['nama', 'produk', 'harga', 'termin', 'kontak', 'kota', 'catatan'].forEach((k) => (f[k].value = s[k] || ''));
  f.peran.value = s.peran || 'utama'; f.nilai.value = s.nilai ? String(s.nilai) : '';
  f.querySelector('[data-batal]').onclick = () => { PJ.sup = null; pjRender(); };
  f.onsubmit = (e) => {
    e.preventDefault();
    const err = f.querySelector('.form-err');
    if (!f.nama.value.trim()) { err.textContent = 'Nama suplier wajib diisi.'; err.hidden = false; return; }
    const row = { peran: f.peran.value, nilai: f.nilai.value ? Number(f.nilai.value) : null };
    ['nama', 'produk', 'harga', 'termin', 'kontak', 'kota', 'catatan'].forEach((k) => (row[k] = f[k].value.trim() || null));
    if (s.id) row.id = s.id;
    pjSimpanSup(row, f.querySelector('[type=submit]'), () => { PJ.sup = null; });
  };
  return f;
}

async function pjSimpanSup(row, btn, sukses) {
  if (btn) btn.disabled = true;
  const body = { ...row, updated_at: new Date().toISOString() };
  const { error } = row.id ? await Team.from('oa_pj_suplier').update(body).eq('id', row.id) : await Team.from('oa_pj_suplier').insert(body);
  if (btn) btn.disabled = false;
  if (error) { pjErr(error); return; }
  if (sukses) sukses();
  pjLoad(true);
}

/* Isi rencana contoh untuk banyak orang sekaligus (sesuai divisi masing-masing) */
async function pjIsiSemua(orang, btn) {
  const today = pjTgl(new Date());
  // rencana yang judulnya sudah dimiliki orang itu tidak digandakan
  const rows = orang.flatMap((s) => {
    const ada = new Set(pjTugasOf(s.user_id).map((t) => t.judul.trim().toLowerCase()));
    const mulai = pjTugasOf(s.user_id).length;
    return (PJ_CONTOH[pjJenisOf(s)] || []).filter((c) => !ada.has(c.j.toLowerCase()))
      .map((c, i) => ({ staff_id: s.user_id, fase: c.f, tangga: c.t, judul: c.j, langkah: c.l, target: pjTambahHari(today, c.f * 30 - 1), urutan: mulai + i }));
  });
  if (!rows.length) {
    const h = typeof hjBeriPeran === 'function' ? await hjBeriPeran(orang) : { n: 0 };
    pjToast(h.error ? 'Tugas harian gagal: ' + h.error : h.n ? `Rencana 90 hari sudah lengkap. ${h.n} tugas harian diberikan.` : 'Semua orang sudah punya rencana dan tugas harian sesuai jenisnya.', !h.error);
    return;
  }
  const rinci = orang.map((s) => `${s.nama}: ${pjJenisOf(s)} (${rows.filter((r) => r.staff_id === s.user_id).length} rencana baru)`).join('\n');
  if (!confirm(`Berikan rencana 90 hari sesuai jenis masing-masing?\n\n${rinci}\n\nSekalian tugas harian (checklist jam per hari) sesuai jenis yang sama.\nTarget otomatis 30/60/90 hari dari hari ini. Rencana yang sudah ada tidak diubah.`)) return;
  btn.disabled = true;
  const { error } = await Team.from('oa_pj_tugas').insert(rows);
  if (error) { btn.disabled = false; pjErr(error); return; }
  // sekalian tugas harian sesuai jenis yang sama
  const h = typeof hjBeriPeran === 'function' ? await hjBeriPeran(orang) : { n: 0 };
  btn.disabled = false;
  pjToast(`${rows.length} rencana 90 hari` + (h.n ? ` dan ${h.n} tugas harian` : '') + ` diberikan ke ${orang.length} orang.` + (h.error ? ' Tugas harian gagal: ' + h.error : ''), !h.error);
  pjLoad(true);
}

/* ---------- Rekap tim (Owner & Ketua) ---------- */
function pjTim(box) {
  const today = pjTgl(new Date()), ini = pjSenin();
  const semua = [...Team.staff.values()];
  const bar = node('div', 'hj-sopbar');
  bar.appendChild(node('p', 'team-sum', 'Kemajuan rencana 90 hari, relasi, dan catatan mingguan setiap orang. Pilih jenis rencana tiap orang di kolom "Jenis rencana", lalu klik Berikan. Klik nama untuk membuka rencananya.'));
  if (semua.length) {
    const b = node('button', 'primary sm', 'Berikan rencana 90 hari + tugas harian sesuai jenis ke semua'); b.type = 'button';
    b.onclick = () => pjIsiSemua(semua, b);
    bar.appendChild(b);
  }
  box.appendChild(bar);
  const t = table([['Nama'], ['Divisi'], ['Jenis rencana'], ['Rencana', 'num'], ['Lewat target', 'num'], ['Relasi aktif', 'num'], ['Deal', 'num'], ['Follow up terlambat', 'num'], ['Catatan minggu ini']]);
  [...Team.staff.values()].sort((a, b) => (a.peran === 'owner' ? -1 : b.peran === 'owner' ? 1 : a.nama.localeCompare(b.nama))).forEach((s) => {
    const tg = pjTugasOf(s.user_id), d = tg.filter((x) => x.selesai).length;
    const rel = PJ.data.relasi.filter((r) => r.staff_id === s.user_id && r.aktif);
    const tr = node('tr');
    const td = node('td'); const b = node('button', 'linkbtn', s.nama); b.type = 'button';
    b.onclick = () => { PJ.tab = 'rencana'; PJ.siapa = s.user_id; pjRender(); }; td.appendChild(b); tr.appendChild(td);
    tr.appendChild(node('td', '', s.peran === 'owner' ? 'Owner' : s.divisi || 'Lainnya'));
    const tj = node('td'); tj.appendChild(pjJenisSelect(s)); tr.appendChild(tj);
    const tp = node('td', 'num hj-cell-prog'); tp.appendChild(node('span', '', tg.length ? `${d}/${tg.length}` : 'Belum ada'));
    if (tg.length) tp.appendChild(hjBar(d / tg.length * 100, d === tg.length ? 'full' : '')); tr.appendChild(tp);
    const lewat = tg.filter((x) => !x.selesai && x.target && x.target < today).length;
    tr.appendChild(node('td', 'num' + (lewat ? ' pj-telat' : ''), String(lewat)));
    tr.appendChild(node('td', 'num', String(rel.length)));
    tr.appendChild(node('td', 'num', String(rel.filter((r) => r.status === 'deal').length)));
    const fu = rel.filter((r) => r.follow_up && r.follow_up < today && !['deal', 'tidak_lanjut'].includes(r.status)).length;
    tr.appendChild(node('td', 'num' + (fu ? ' pj-telat' : ''), String(fu)));
    const m = PJ.data.mingguan.find((x) => x.staff_id === s.user_id && x.minggu === ini);
    tr.appendChild(node('td', m ? '' : 'gap', m ? (m.tanggapan ? 'Sudah, sudah ditanggapi' : 'Sudah, belum ditanggapi') : 'Belum'));
    t.tBodies[0].appendChild(tr);
  });
  const w = node('div', 'tbl-wrap'); w.appendChild(t); box.appendChild(w);
}

// ganti orang login: data Peta Jalan orang sebelumnya dibuang
function pjGantiOrang() {
  const uid = Team.connected ? Team.uid : null;
  if (PJ.uid === uid) return;
  Object.assign(PJ, { uid, data: null, siapa: null, tab: 'rencana', edit: null, rel: null, sup: null, relLihat: 'saya', minggu: null });
  if (uid) pjLoad(true); else pjRender();
}

/* muat saat tab dibuka, dan segarkan tiap menit selama tab terbuka */
$('#viewSeg').addEventListener('click', (e) => { if (e.target.closest('[data-v="petajalan"]')) pjLoad(true); });
setInterval(() => { if (Team.connected && document.body.dataset.view === 'petajalan' && !PJ.edit && !PJ.rel && !PJ.sup && PJ.tab !== 'mingguan' && !document.querySelector('#petajalan :focus')) pjLoad(); }, 60000);
setTimeout(() => { if (Team.connected) pjLoad(true); }, 7000);
if (document.body.dataset.view === 'petajalan') setTimeout(() => pjLoad(true), 1500);
