/*
  Kalender posting (tab di Konten).
  - Owner & Ketua: jadwal akun mana posting hari apa, berapa kali, siapa penanggung jawabnya.
  - Semua: lihat minggu ini per akun. Hijau = sudah, kuning = hari ini belum, merah = terlewat.
  - Posting dari aplikasi tercatat otomatis (tombol Post di halaman upload).
    Yang diunggah dari HP ditandai manual lewat tombol "Sudah posting".
*/
const PS = { data: null, loading: false, at: 0, week: 0, edit: null, yakin: null };
const PS_HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const psTgl = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const psKey = (nama, plat) => `${String(nama).trim().toLowerCase()}|${plat}`;
const psPlat = (p) => platforms?.[p]?.name || p;

function psSenin(offset) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() || 7) - 1) + offset * 7);
  return d;
}

async function psLoad(force) {
  if (!Team.connected) { PS.data = null; paintPosting(); return; }
  if (PS.loading || (!force && PS.data && Date.now() - PS.at < 20000)) { paintPosting(); return; }
  PS.loading = true;
  const dari = new Date(); dari.setHours(0, 0, 0, 0); dari.setDate(dari.getDate() - 35);
  const awal = psSenin(Math.min(0, PS.week));
  const from = psTgl(awal < dari ? awal : dari);
  try {
    const [jd, rk] = await Promise.all([
      Team.from('oa_jadwal_posting').select('*').limit(1000),
      Team.rpc('oa_posting_ringkas', { dari: from }),
      bkLoad(true)
    ]);
    const err = jd.error || rk.error;
    if (err) throw new Error(/oa_jadwal_posting|oa_posting_ringkas|does not exist|schema cache|function/i.test(err.message || '')
      ? 'Kalender posting belum aktif. Owner perlu menjalankan ulang mode-tim.sql terbaru di Supabase.' : Team.friendly(err));
    const n = new Map();
    (rk.data || []).forEach((r) => { const k = psKey(r.akun_nama, r.platform) + '|' + r.tanggal; n.set(k, (n.get(k) || 0) + r.jumlah); });
    PS.data = { jadwal: jd.data || [], n, error: null };
  } catch (e) { PS.data = { error: e.message }; }
  PS.loading = false; PS.at = Date.now();
  paintPosting();
  if (typeof paintBadge === 'function') paintBadge();
}

const psJumlah = (j, tgl) => PS.data.n.get(psKey(j.akun_nama, j.platform) + '|' + tgl) || 0;
const psTerjadwal = (j, tgl) => j.aktif && (j.hari || []).includes(new Date(tgl + 'T00:00').getDay() || 7) && tgl >= psTgl(new Date(j.created_at || 0));

// Jumlah akun yang jadi tanggung jawab saya dan hari ini belum terpenuhi (untuk lencana merah)
function postBadge() {
  if (!Team.connected || !PS.data || PS.data.error) return 0;
  const t = psTgl(new Date());
  return PS.data.jadwal.filter((j) => j.staff_id === Team.uid && psTerjadwal(j, t) && psJumlah(j, t) < j.jumlah).length;
}

function paintPosting() {
  const box = $('#kPost'); if (!box || kState.tab !== 'posting') return;
  box.innerHTML = '';
  if (!Team.connected) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Hubungkan Mode tim dulu</b>Kalender posting dibagikan lewat Supabase.'; return; }
  if (!PS.data) { box.appendChild(node('p', 'team-sum', 'Memuat kalender posting...')); return; }
  if (PS.data.error) { const e = node('div', 'empty'); e.appendChild(node('b', '', 'Kalender posting belum bisa dimuat')); e.append(PS.data.error); box.appendChild(e); return; }
  const mgr = Team.isManager, today = psTgl(new Date());
  const aktif = PS.data.jadwal.filter((j) => j.aktif)
    .sort((a, b) => psPlat(a.platform).localeCompare(psPlat(b.platform)) || a.akun_nama.localeCompare(b.akun_nama));

  // ringkasan hari ini
  const hariIni = aktif.filter((j) => psTerjadwal(j, today));
  const belum = hariIni.filter((j) => psJumlah(j, today) < j.jumlah);
  const sum = node('div', 'ps-sum' + (belum.length ? ' ada' : hariIni.length ? ' beres' : ''));
  if (!hariIni.length) sum.appendChild(node('b', '', 'Hari ini tidak ada jadwal posting.'));
  else if (!belum.length) sum.appendChild(node('b', '', `Semua ${hariIni.length} akun sudah posting hari ini.`));
  else {
    sum.appendChild(node('b', '', `${belum.length} dari ${hariIni.length} akun belum posting hari ini`));
    sum.appendChild(node('span', '', belum.map((j) => `${j.akun_nama} (${psPlat(j.platform)})${j.staff_id ? ' · ' + (Team.staff.get(j.staff_id)?.nama || (j.staff_id === Team.uid ? 'kamu' : 'staff')) : ''}`).join('  ·  ')));
  }
  box.appendChild(sum);
  if (typeof PAKET_TEMA !== 'undefined') box.appendChild(psTema(mgr));

  // bar: minggu & tombol
  const bar = node('div', 'ps-bar');
  const prev = node('button', 'ghost sm', '‹'); prev.type = 'button'; prev.setAttribute('aria-label', 'Minggu sebelumnya');
  prev.onclick = () => { PS.week = Math.max(-4, PS.week - 1); psLoad(true); };
  const next = node('button', 'ghost sm', '›'); next.type = 'button'; next.setAttribute('aria-label', 'Minggu berikutnya');
  next.disabled = PS.week >= 0; next.onclick = () => { PS.week = Math.min(0, PS.week + 1); paintPosting(); };
  const sen = psSenin(PS.week), min = new Date(sen); min.setDate(min.getDate() + 6);
  const fmt = (d) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  bar.appendChild(prev);
  bar.appendChild(node('b', 'ps-minggu', PS.week === 0 ? `Minggu ini, ${fmt(sen)} - ${fmt(min)}` : `${fmt(sen)} - ${fmt(min)}`));
  bar.appendChild(next);
  bar.appendChild(node('span', 'grow'));
  if (mgr) {
    const add = node('button', 'primary sm', '+ Jadwal akun'); add.type = 'button';
    add.onclick = () => { PS.edit = {}; paintPosting(); };
    bar.appendChild(add);
  }
  box.appendChild(bar);
  const err = node('p', 'form-err'); err.id = 'psErr'; err.hidden = true; err.setAttribute('role', 'alert'); box.appendChild(err);
  if (mgr && PS.edit) box.appendChild(psForm(PS.edit));

  if (!aktif.length) {
    box.appendChild(node('div', 'empty')).innerHTML = mgr
      ? '<b>Belum ada jadwal posting</b>Klik "+ Jadwal akun" untuk menentukan akun mana posting hari apa dan siapa yang pegang.'
      : '<b>Belum ada jadwal posting</b>Owner atau Ketua belum membuat jadwal.';
    return;
  }

  // tabel minggu
  const days = [...Array(7)].map((_, i) => { const d = new Date(sen); d.setDate(d.getDate() + i); return psTgl(d); });
  const t = node('table', 'tbl ps-tbl');
  const hr = node('tr');
  hr.appendChild(node('th', '', 'Akun'));
  days.forEach((d, i) => { const th = node('th', 'ps-d' + (d === today ? ' now' : ''), `${PS_HARI[i]} ${Number(d.slice(8))}`); hr.appendChild(th); });
  hr.appendChild(node('th', 'num', 'Konsisten 30 hari'));
  if (mgr) hr.appendChild(node('th', '', ''));
  t.appendChild(node('thead')).appendChild(hr);
  const tb = t.appendChild(node('tbody'));
  aktif.forEach((j) => {
    const tr = node('tr');
    const td0 = node('td', 'ps-akun');
    td0.appendChild(node('b', '', j.akun_nama));
    td0.appendChild(node('small', '', [psPlat(j.platform), `${j.jumlah}x/hari`, j.jam, j.staff_id ? (j.staff_id === Team.uid ? 'kamu' : Team.staff.get(j.staff_id)?.nama || 'staff') : 'semua'].filter(Boolean).join(' · ')));
    tr.appendChild(td0);
    days.forEach((d) => {
      const td = node('td', 'ps-cell');
      const n = psJumlah(j, d), wajib = psTerjadwal(j, d);
      let st = 'kosong';
      if (wajib) st = n >= j.jumlah ? 'ok' : d < today ? 'lewat' : d === today ? 'belum' : 'nanti';
      else if (n) st = 'ekstra';
      td.classList.add(st);
      if (d === today) td.classList.add('now');
      td.appendChild(node('span', 'ps-n', wajib ? `${n}/${j.jumlah}` : n ? String(n) : '·'));
      const ss = bkForPost(j.akun_nama, j.platform, d);
      if (ss.length) { const sb = node('button', 'bk-chip', `SS ${ss.length}`); sb.type = 'button'; sb.title = 'Lihat screenshot bukti'; sb.onclick = () => bkView(ss, 0); td.appendChild(sb); }
      td.title = { ok: 'Sudah posting', lewat: 'Terlewat', belum: 'Hari ini belum posting', nanti: 'Terjadwal', ekstra: 'Posting di luar jadwal', kosong: 'Tidak terjadwal' }[st];
      if (d === today && (st === 'belum' || st === 'ok' || st === 'ekstra' || wajib) && (!j.staff_id || j.staff_id === Team.uid || mgr)) {
        const k = j.id;
        const tt = bkTikTok(j.platform);
        const b = node('button', 'ps-mark' + (PS.yakin === k ? ' yakin' : ''), tt ? '+ Sudah posting (SS)' : PS.yakin === k ? 'Yakin? Ya' : '+ Sudah posting');
        b.type = 'button';
        b.title = tt ? 'Video TikTok dari HP: pilih screenshot video yang sudah tayang sebagai bukti.' : 'Tandai kalau video diunggah dari HP. Posting dari aplikasi ini tercatat otomatis.';
        b.onclick = () => { if (tt) { psTandaiSS(j, b); return; } if (PS.yakin !== k) { PS.yakin = k; paintPosting(); setTimeout(() => { if (PS.yakin === k) { PS.yakin = null; paintPosting(); } }, 5000); return; } psTandai(j, b); };
        td.appendChild(b);
      }
      tr.appendChild(td);
    });
    tr.appendChild(node('td', 'num', psKonsisten(j)));
    if (mgr) {
      const td = node('td', 'ps-acts');
      const ub = node('button', 'ghost sm', 'Ubah'); ub.type = 'button'; ub.onclick = () => { PS.edit = j; paintPosting(); };
      const nb = node('button', 'ghost sm', 'Nonaktifkan'); nb.type = 'button'; nb.onclick = () => psSimpan({ id: j.id, aktif: false }, nb);
      td.append(ub, nb);
      tr.appendChild(td);
    }
    tb.appendChild(tr);
  });
  const w = node('div', 'tbl-wrap'); w.appendChild(t); box.appendChild(w);
  box.appendChild(node('p', 'hint', 'Posting lewat tombol Post di aplikasi ini tercatat otomatis. Video yang diunggah dari HP (supaya keranjang kuning muncul): klik "+ Sudah posting" di kolom hari ini setelah videonya tayang. Untuk TikTok wajib memilih screenshot video yang sudah tayang. Hijau = sudah, kuning = hari ini belum, merah = terlewat.'));

  const non = PS.data.jadwal.filter((j) => !j.aktif);
  if (mgr && non.length) {
    const det = node('details', 'hj-non');
    det.appendChild(node('summary', '', `${non.length} jadwal nonaktif`));
    const ul = node('ul', 'ps-non');
    non.forEach((j) => {
      const li = node('li', '', `${j.akun_nama} (${psPlat(j.platform)}) `);
      const b = node('button', 'ghost sm', 'Aktifkan lagi'); b.type = 'button'; b.onclick = () => psSimpan({ id: j.id, aktif: true }, b);
      li.appendChild(b); ul.appendChild(li);
    });
    det.appendChild(ul); box.appendChild(det);
  }
}

// % hari terjadwal (30 hari terakhir sampai kemarin, sejak jadwal dibuat) yang terpenuhi
function psKonsisten(j) {
  let wajib = 0, ok = 0;
  for (let i = 1; i <= 30; i++) {
    const d = new Date(); d.setDate(d.getDate() - i); const t = psTgl(d);
    if (!psTerjadwal(j, t)) continue;
    wajib++; if (psJumlah(j, t) >= j.jumlah) ok++;
  }
  return wajib ? `${Math.round(ok / wajib * 100)}% (${ok}/${wajib})` : 'baru';
}

async function psTandai(j, btn) {
  PS.yakin = null;
  btn.disabled = true;
  const { error } = await Team.from('oa_aktivitas').insert({ staff_id: Team.uid, akun_nama: j.akun_nama, platform: j.platform, aksi: 'Posting konten (dari HP)', pos: 'kirim' });
  if (error) { btn.disabled = false; psErr(Team.friendly(error)); return; }
  const k = psKey(j.akun_nama, j.platform) + '|' + psTgl(new Date());
  PS.data.n.set(k, (PS.data.n.get(k) || 0) + 1);
  paintPosting(); paintBadge();
}
// TikTok dari HP: wajib screenshot. Screenshot dulu, baru posting dicatat.
async function psTandaiSS(j, btn) {
  psErr('');
  const f = await bkPick(); if (!f) return;
  btn.disabled = true; btn.textContent = 'Mengunggah…';
  try {
    await bkUpload(f, { akun_nama: j.akun_nama, platform: j.platform });
    await psTandai(j, btn);
  } catch (e) { psErr(e.message); btn.disabled = false; btn.textContent = '+ Sudah posting (SS)'; }
}
function psErr(m) { const e = $('#psErr'); if (e) { e.textContent = m || ''; e.hidden = !m; } }

function psForm(j) {
  const f = node('form', 'hj-form ps-form'); f.noValidate = true;
  f.innerHTML = `
    <div class="two">
      <label>Nama akun <small>sama persis dengan di aplikasi</small><input name="akun" maxlength="80" list="psAkunList" placeholder="Olelaa Wallsticker"></label>
      <label>Platform<select name="platform"></select></label>
    </div>
    <datalist id="psAkunList"></datalist>
    <div class="hj-hari" role="group" aria-label="Hari">${PS_HARI.map((h, i) => `<label class="inline"><input type="checkbox" name="hari" value="${i + 1}"> ${h}</label>`).join('')}</div>
    <div class="two">
      <label>Berapa kali per hari<input name="jumlah" type="number" min="1" max="20"></label>
      <label>Jam posting <small>opsional</small><input name="jam" maxlength="20" placeholder="19.00"></label>
    </div>
    <div class="two">
      <label>Penanggung jawab<select name="staff"></select></label>
      <label>Catatan <small>opsional</small><input name="catatan" maxlength="300" placeholder="Misal: konten edukasi pasang"></label>
    </div>
    <div class="k-acts"><button type="submit" class="primary">Simpan jadwal</button><button type="button" class="ghost" data-batal>Batal</button></div>`;
  Object.entries(platforms || {}).forEach(([k, p]) => f.platform.appendChild(new Option(p.name, k)));
  const dl = f.querySelector('#psAkunList');
  (typeof brandAccounts === 'function' ? brandAccounts() : []).forEach((b) => dl.appendChild(new Option(`${b.nama}`, b.nama)));
  f.staff.appendChild(new Option('Semua staff (siapa saja boleh menandai)', ''));
  [...Team.staff.values()].sort((a, b) => a.nama.localeCompare(b.nama)).forEach((s) => f.staff.appendChild(new Option(s.nama, s.user_id)));
  f.akun.value = j.akun_nama || ''; f.platform.value = j.platform || 'tiktok'; f.jumlah.value = j.jumlah || 1;
  f.jam.value = j.jam || ''; f.staff.value = j.staff_id || ''; f.catatan.value = j.catatan || '';
  const hari = j.hari || [1, 2, 3, 4, 5, 6, 7];
  f.querySelectorAll('[name=hari]').forEach((c) => (c.checked = hari.includes(Number(c.value))));
  f.akun.addEventListener('change', () => { const b = (typeof brandAccounts === 'function' ? brandAccounts() : []).find((x) => x.nama === f.akun.value); if (b) f.platform.value = b.platform; });
  f.querySelector('[data-batal]').onclick = () => { PS.edit = null; paintPosting(); };
  f.onsubmit = (e) => {
    e.preventDefault();
    const h = [...f.querySelectorAll('[name=hari]:checked')].map((c) => Number(c.value));
    const row = { akun_nama: f.akun.value.trim(), platform: f.platform.value, hari: h, jumlah: Math.max(1, Math.min(20, Number(f.jumlah.value) || 1)),
      jam: f.jam.value.trim() || null, staff_id: f.staff.value || null, catatan: f.catatan.value.trim() || null };
    if (!row.akun_nama) return psErr('Isi nama akun.');
    if (!h.length) return psErr('Pilih minimal satu hari.');
    if (!j.id && PS.data.jadwal.some((x) => x.aktif && psKey(x.akun_nama, x.platform) === psKey(row.akun_nama, row.platform))) return psErr('Akun ini sudah punya jadwal. Klik Ubah di barisnya.');
    if (j.id) row.id = j.id;
    psSimpan(row, f.querySelector('[type=submit]'));
  };
  return f;
}

// Tema konten hari ini (dari paket konten wallpaper) + jadwal standar untuk semua akun
function psTema(mgr) {
  const hariKe = new Date().getDay() || 7, t = PAKET_TEMA.find((x) => x.hari === hariKe);
  const w = node('div', 'ps-tema');
  const h = node('div', 'ps-tema-h');
  h.appendChild(node('b', '', `Tema hari ini (${t.kode}): ${t.tema}`));
  h.appendChild(node('span', '', t.isi));
  const naskah = (kState.naskah || []).filter((n) => n.judul.startsWith(`[${t.kode}]`));
  if (naskah.length) h.appendChild(node('span', '', 'Naskah siap pakai: ' + naskah.map((n) => `${n.judul.replace(/^\[\w+\]\s*/, '')} (${n.platform})`).join(' · ')));
  w.appendChild(h);
  const det = node('details', 'ps-tema-d');
  det.appendChild(node('summary', '', 'Lihat jadwal tema seminggu & aturan per platform'));
  const t1 = node('table', 'tbl');
  t1.appendChild(node('thead')).innerHTML = '<tr><th>Hari</th><th>Tema</th><th>Isi konten</th></tr>';
  const b1 = t1.appendChild(node('tbody'));
  PAKET_TEMA.forEach((x) => { const tr = node('tr', x.hari === hariKe ? 'ps-tema-now' : ''); tr.appendChild(node('td', '', x.kode)); tr.appendChild(node('td', '', x.tema)); tr.appendChild(node('td', 'hj-sisa', x.isi)); b1.appendChild(tr); });
  det.appendChild(t1);
  const t2 = node('table', 'tbl');
  t2.appendChild(node('thead')).innerHTML = '<tr><th>Platform</th><th class="num">Per hari</th><th>Jam awal</th><th>Format</th></tr>';
  const b2 = t2.appendChild(node('tbody'));
  PAKET_PLATFORM.forEach((x) => { const tr = node('tr'); tr.appendChild(node('td', '', x.nama)); tr.appendChild(node('td', 'num', x.jumlah + 'x')); tr.appendChild(node('td', '', x.jam)); tr.appendChild(node('td', 'hj-sisa', x.format)); b2.appendChild(tr); });
  det.appendChild(t2);
  det.appendChild(node('p', 'hint', 'Jam di atas titik awal. Setelah 2-4 minggu, geser ke jam yang paling banyak ditonton menurut analitik masing-masing akun.'));
  w.appendChild(det);
  if (mgr) {
    const sudah = new Set(PS.data.jadwal.filter((j) => j.aktif).map((j) => psKey(j.akun_nama, j.platform)));
    const belum = (typeof brandAccounts === 'function' ? brandAccounts() : []).filter((a) => PAKET_PLATFORM.some((p) => p.key === a.platform) && !sudah.has(psKey(a.nama, a.platform)));
    if (belum.length) {
      const b = node('button', 'primary sm', `Terapkan jadwal standar ke ${belum.length} akun yang belum punya jadwal`); b.type = 'button';
      b.onclick = () => psJadwalStandar(belum, b);
      w.appendChild(b);
    }
  }
  return w;
}

async function psJadwalStandar(akun, btn) {
  if (!confirm(`Buat jadwal posting setiap hari untuk ${akun.map((a) => a.nama + ' (' + psPlat(a.platform) + ')').join(', ')}? Penanggung jawab bisa diatur sesudahnya lewat tombol Ubah.`)) return;
  const now = new Date().toISOString();
  const rows = akun.map((a) => { const p = PAKET_PLATFORM.find((x) => x.key === a.platform);
    return { akun_nama: a.nama, platform: a.platform, hari: [1, 2, 3, 4, 5, 6, 7], jumlah: p.jumlah, jam: p.jam, catatan: p.format.slice(0, 300), staff_id: null, dibuat_oleh: Team.uid, updated_at: now }; });
  btn.disabled = true;
  const { data, error } = await Team.from('oa_jadwal_posting').insert(rows).select();
  btn.disabled = false;
  if (error) { psErr(Team.friendly(error)); return; }
  [].concat(data || []).forEach((r) => PS.data.jadwal.push(r));
  paintPosting(); paintBadge();
}

async function psSimpan(row, btn) {
  psErr('');
  if (btn) btn.disabled = true;
  const { id, ...isi } = row;
  isi.updated_at = new Date().toISOString();
  const q = id ? Team.from('oa_jadwal_posting').update(isi).eq('id', id) : Team.from('oa_jadwal_posting').insert({ ...isi, dibuat_oleh: Team.uid });
  const { data, error } = await q.select();
  if (error) { if (btn) btn.disabled = false; psErr(Team.friendly(error)); return; }
  [].concat(data || []).forEach((r) => { const i = PS.data.jadwal.findIndex((x) => x.id === r.id); if (i >= 0) PS.data.jadwal[i] = r; else PS.data.jadwal.push(r); });
  PS.edit = null;
  paintPosting(); paintBadge();
}

setInterval(() => {
  if (!Team.connected) { if (PS.data) { PS.data = null; paintBadge(); } return; }
  const lihat = document.body.dataset.view === 'konten' && kState.tab === 'posting';
  if (lihat && $('#kPost').contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (!PS.data || Date.now() - PS.at > (lihat ? 120000 : 600000)) psLoad(true);
}, 60000);
setTimeout(() => { if (Team.connected) psLoad(true); }, 5000);
