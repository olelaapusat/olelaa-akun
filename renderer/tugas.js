/*
  Tugas balas komentar pembeli.
  - Owner & Ketua: menentukan staff mana memegang komentar di akun brand / konten mana, per shift dan hari.
  - Staff: melihat pengingat "Giliran kamu sekarang" dan tombol langsung ke komen masuk akun brand itu.
  Balasan selalu dikirim dari akun brand itu sendiri, bukan dari akun pribadi.
*/
const HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const HARI_PANJANG = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const SHIFT = ['pagi', 'siang', 'malam'];
const SHIFT_LABEL = { pagi: 'Pagi 06-12', siang: 'Siang 12-18', malam: 'Malam 18-06', semua: 'Sepanjang hari' };

// Shift malam 00.00-06.00 dihitung sebagai malam hari sebelumnya.
function slotNow(d = new Date()) {
  const h = d.getHours();
  const shift = h >= 6 && h < 12 ? 'pagi' : h >= 12 && h < 18 ? 'siang' : 'malam';
  const base = new Date(d);
  if (h < 6) base.setDate(base.getDate() - 1);
  return { day: base.getDay() || 7, shift, realDay: d.getDay() || 7 };
}
function covers(t, slot) {
  if (t.shift === 'semua') return t.hari.includes(slot.realDay ?? slot.day);
  return t.shift === slot.shift && t.hari.includes(slot.day);
}
function hariText(arr) {
  const h = [...arr].sort((a, b) => a - b);
  if (h.length === 7) return 'Setiap hari';
  if (h.join() === '1,2,3,4,5') return 'Sen - Jum';
  if (h.join() === '6,7') return 'Sab - Min';
  return h.map((x) => HARI[x - 1]).join(', ');
}
const akunKey = (nama, platform) => `${platform}|${nama.toLowerCase()}`;
const platName = (p) => platforms[p]?.name || p;

// Slot berikutnya (hari + shift) yang dicakup tugas, untuk pesan "giliran berikutnya"
function nextSlot(list) {
  const now = slotNow();
  let day = now.day, si = SHIFT.indexOf(now.shift);
  for (let k = 1; k <= 21; k++) {
    si++;
    if (si === SHIFT.length) { si = 0; day = day === 7 ? 1 : day + 1; }
    const slot = { day, shift: SHIFT[si], realDay: day };
    const t = list.find((x) => covers(x, slot));
    if (t) return { t, slot };
  }
  return null;
}

/* ---------- Pengingat giliran (semua peran yang punya tugas) ---------- */
function paintDuty() {
  const box = $('#duty');
  const mine = Team.connected ? Team.myTugas : [];
  if (!mine.length) { box.hidden = true; return; }
  const now = slotNow();
  const on = mine.filter((t) => covers(t, now));
  box.hidden = false;
  box.classList.toggle('later', !on.length);
  const acts = $('#dutyActs');
  acts.innerHTML = '';
  if (on.length) {
    $('#dutyTitle').textContent = 'Giliran kamu sekarang: balas komentar pembeli';
    $('#dutyDesc').textContent = on.map((t) => `${t.akun_nama} (${platName(t.platform)}) · ${t.konten || 'Semua konten'}`).join('  |  ')
      + '. Balas dari akun brand itu, pakai Template supaya kalimatnya bervariasi.';
    on.forEach((t) => {
      const b = document.createElement('button');
      b.className = 'primary sm';
      b.textContent = on.length > 1 ? `Buka komen ${t.akun_nama}` : 'Buka komen masuk';
      b.onclick = () => openKomen(t);
      acts.appendChild(b);
    });
  } else {
    const n = nextSlot(mine);
    $('#dutyTitle').textContent = 'Belum giliran kamu';
    $('#dutyDesc').textContent = n
      ? `Giliran berikutnya: ${n.t.akun_nama} (${platName(n.t.platform)}), ${HARI_PANJANG[n.slot.day - 1]} ${n.t.shift === 'semua' ? '' : SHIFT_LABEL[n.slot.shift].toLowerCase()}`.trim()
      : 'Tugasmu belum punya jadwal minggu ini.';
  }
}

function openKomen(t) {
  const acc = accounts.find((a) => a.platform === t.platform && a.name.trim().toLowerCase() === t.akun_nama.trim().toLowerCase());
  if (!acc) {
    $('#dutyDesc').textContent = `Akun "${t.akun_nama}" (${platName(t.platform)}) belum ada di aplikasi ini. Tambahkan dulu sebagai akun Brand dengan nama yang sama, lalu login.`;
    const acts = $('#dutyActs');
    acts.innerHTML = '';
    const b = document.createElement('button');
    b.className = 'primary sm';
    b.textContent = 'Tambah akun ini';
    b.onclick = () => openForm(null, { name: t.akun_nama, platform: t.platform, jenis: 'brand' });
    acts.appendChild(b);
    return;
  }
  const sc = acc.shortcuts || [];
  const pick = sc.find((x) => /komen/i.test(x.label)) || sc.find((x) => /notif/i.test(x.label)) || sc.find((x) => /^(chat|pesan|dm)$/i.test(x.label.trim()));
  if (pick) window.api.goto(acc, pick.label, pick.url);
  else openAcc(acc);
}
setInterval(() => { paintDuty(); if (tugasTab === 'tugas' && document.body.dataset.view === 'tim') renderTugas(); }, 60000);

/* ---------- Panel Owner & Ketua ---------- */
let tugasTab = 'kantor';
$('#teamSeg').addEventListener('click', (e) => {
  const t = e.target.dataset.t; if (!t) return;
  tugasTab = t;
  $('#team').dataset.t = t;
  $('#tugasPanel').hidden = t !== 'tugas';
  $('#hrdPanel').hidden = t !== 'hrd';
  document.querySelectorAll('#teamSeg button').forEach((b) => { b.classList.toggle('on', b.dataset.t === t); b.setAttribute('aria-pressed', b.dataset.t === t); });
  if (t === 'tugas') renderTugas(); else if (t === 'hrd') renderHRD(); else renderTeam();
});

// Akun brand yang dikenal: dari status semua staff + akun brand di aplikasi ini + yang sudah punya tugas
function brandAccounts() {
  const m = new Map();
  const add = (nama, platform) => { if (nama && platform && !m.has(akunKey(nama, platform))) m.set(akunKey(nama, platform), { nama, platform }); };
  Team.statuses.forEach((r) => { if (r.jenis === 'brand') add(r.akun_nama, r.platform); });
  accounts.forEach((a) => { if (a.jenis !== 'pribadi') add(a.name, a.platform); });
  Team.tugas.forEach((t) => add(t.akun_nama, t.platform));
  return [...m.values()].sort((a, b) => a.platform === b.platform ? a.nama.localeCompare(b.nama) : platName(a.platform).localeCompare(platName(b.platform)));
}
const staffSorted = () => [...Team.staff.values()].sort((a, b) => a.nama.localeCompare(b.nama));
const staffName = (uid) => Team.staff.get(uid)?.nama || 'Staff tidak dikenal';
const online = (uid) => Team.staffStatus(uid) !== 'mati';

function el(tag, cls, text) { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; }
function table(heads) {
  const t = el('table', 'tbl');
  const tr = el('tr');
  heads.forEach(([h, c]) => tr.appendChild(el('th', c || '', h)));
  t.appendChild(el('thead')).appendChild(tr);
  t.appendChild(el('tbody'));
  return t;
}
function staffCell(uid) {
  const td = el('td');
  td.appendChild(document.createTextNode(staffName(uid)));
  td.appendChild(el('small', '', online(uid) ? 'Online' : 'Offline'));
  return td;
}
function akunCell(t) {
  const td = el('td');
  td.appendChild(document.createTextNode(t.akun_nama || t.nama));
  td.appendChild(el('small', '', platName(t.platform)));
  return td;
}

function renderTugas() {
  if (!Team.isManager) return;
  const now = slotNow();
  const all = [...Team.tugas.values()];
  const brands = brandAccounts();
  $('#tugasSum').textContent = `${all.length} tugas aktif untuk ${new Set(all.map((t) => akunKey(t.akun_nama, t.platform))).size} akun brand · sekarang ${HARI_PANJANG[now.day - 1]}, shift ${now.shift}`;

  // Sedang jaga sekarang, termasuk akun brand yang belum ada penjaganya
  const jaga = $('#jagaNow');
  jaga.innerHTML = '';
  if (!brands.length) {
    jaga.appendChild(el('div', 'empty')).innerHTML = '<b>Belum ada akun brand</b>Akun brand muncul di sini setelah staff menambahkannya di aplikasi dan terhubung Mode tim.';
  } else {
    const tb = table([['Akun brand'], ['Konten'], ['Staff yang jaga'], ['Terkirim hari ini', 'num']]);
    brands.forEach((b) => {
      const on = all.filter((t) => akunKey(t.akun_nama, t.platform) === akunKey(b.nama, b.platform) && covers(t, now));
      if (!on.length) {
        const tr = el('tr');
        tr.appendChild(akunCell(b));
        tr.appendChild(el('td', '', '-'));
        tr.appendChild(el('td', 'gap', 'Belum ada yang jaga'));
        tr.appendChild(el('td', 'num', '-'));
        tb.tBodies[0].appendChild(tr);
        return;
      }
      on.forEach((t) => {
        const tr = el('tr');
        tr.appendChild(akunCell(t));
        tr.appendChild(el('td', '', t.konten || 'Semua konten'));
        tr.appendChild(staffCell(t.staff_id));
        tr.appendChild(el('td', 'num', String(Team.kirimOf(t.staff_id, t.akun_nama, t.platform))));
        tb.tBodies[0].appendChild(tr);
      });
    });
    jaga.appendChild(tb);
  }

  // Semua tugas aktif
  const box = $('#tugasList');
  box.innerHTML = '';
  if (!all.length) {
    box.appendChild(el('div', 'empty')).innerHTML = '<b>Belum ada tugas</b>Klik "+ Tambah tugas" untuk satu tugas, atau "Bagi bergilir" untuk membagi rata ke beberapa staff per shift.';
    return;
  }
  const order = { pagi: 0, siang: 1, malam: 2, semua: 3 };
  all.sort((a, b) => akunKey(a.akun_nama, a.platform).localeCompare(akunKey(b.akun_nama, b.platform)) || order[a.shift] - order[b.shift] || Math.min(...a.hari) - Math.min(...b.hari));
  const tb = table([['Akun brand'], ['Konten'], ['Staff'], ['Shift'], ['Hari'], ['Status'], ['Terkirim hari ini', 'num'], ['']]);
  all.forEach((t) => {
    const tr = el('tr');
    tr.appendChild(akunCell(t));
    tr.appendChild(el('td', '', t.konten || 'Semua konten'));
    tr.appendChild(staffCell(t.staff_id));
    tr.appendChild(el('td', '', SHIFT_LABEL[t.shift]));
    tr.appendChild(el('td', '', hariText(t.hari)));
    const s = el('td');
    s.appendChild(covers(t, now) ? el('span', 'on-duty', 'Sedang jaga') : el('span', 'off-duty', 'Di luar jadwal'));
    tr.appendChild(s);
    tr.appendChild(el('td', 'num', String(Team.kirimOf(t.staff_id, t.akun_nama, t.platform))));
    const act = el('td');
    const b = el('button', 'ghost sm', 'Nonaktifkan');
    b.onclick = async () => {
      if (!confirm(`Nonaktifkan tugas ${staffName(t.staff_id)} di ${t.akun_nama}? Riwayatnya tetap tersimpan.`)) return;
      b.disabled = true;
      try { await Team.deactivateTugas([t.id]); renderTugas(); }
      catch (err) { b.disabled = false; alertBox(err.message); }
    };
    act.appendChild(b);
    tr.appendChild(act);
    tb.tBodies[0].appendChild(tr);
  });
  box.appendChild(tb);
}
function alertBox(msg) { $('#tugasSum').textContent = msg; }

/* ---------- Tambah satu tugas ---------- */
const dlgTugas = $('#dlgTugas');
const formTugas = $('#formTugas');
const tgErr = (m) => { $('#tgErr').textContent = m || ''; $('#tgErr').hidden = !m; };
$('#tgHari').innerHTML = HARI.map((h, i) => `<label><input type="checkbox" name="hari" value="${i + 1}" checked> ${h}</label>`).join('');
$('#btnTugasBaru').onclick = () => {
  tgErr('');
  const brands = brandAccounts();
  formTugas.akun.innerHTML = brands.length
    ? brands.map((b) => `<option value="${esc(akunKey(b.nama, b.platform))}">${esc(b.nama)} (${esc(platName(b.platform))})</option>`).join('')
    : '<option value="">Belum ada akun brand</option>';
  formTugas.staff.innerHTML = staffSorted().map((s) => `<option value="${s.user_id}">${esc(s.nama)}</option>`).join('');
  formTugas.konten.value = '';
  formTugas.shift.value = 'semua';
  formTugas.querySelectorAll('[name=hari]').forEach((c) => { c.checked = true; });
  dlgTugas.showModal();
};
$('#tgBatal').onclick = () => dlgTugas.close();
formTugas.addEventListener('input', () => tgErr(''));
formTugas.addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = brandAccounts().find((x) => akunKey(x.nama, x.platform) === formTugas.akun.value);
  const hari = [...formTugas.querySelectorAll('[name=hari]:checked')].map((c) => Number(c.value));
  if (!b) { tgErr('Pilih akun brand dulu.'); return; }
  if (!formTugas.staff.value) { tgErr('Pilih staff yang memegang.'); return; }
  if (!hari.length) { tgErr('Pilih minimal satu hari.'); return; }
  $('#tgOk').disabled = true;
  try {
    await Team.addTugas([{ akun_nama: b.nama, platform: b.platform, konten: formTugas.konten.value, staff_id: formTugas.staff.value, shift: formTugas.shift.value, hari }]);
    dlgTugas.close();
    renderTugas();
  } catch (err) { tgErr(err.message); }
  finally { $('#tgOk').disabled = false; }
});

/* ---------- Bagi bergilir ---------- */
const dlgGilir = $('#dlgGilir');
const formGilir = $('#formGilir');
const glErr = (m) => { $('#glErr').textContent = m || ''; $('#glErr').hidden = !m; };
const checked = (box) => [...$(box).querySelectorAll('input:checked')].map((c) => c.value);

// Rumus giliran: staff ke-(akun + hari + shift) mod jumlah staff. Tiap hari bergeser satu,
// jadi staff yang sama tidak terus-terusan memegang shift yang sama.
function buildPlan() {
  const brands = brandAccounts().filter((b) => checked('#glAkun').includes(akunKey(b.nama, b.platform)));
  const staffIds = checked('#glStaff');
  const shifts = SHIFT.filter((s) => checked('#glShift').includes(s));
  const grid = [];   // per akun: { b, cells[shift][day] = staff_id }
  const rows = new Map();
  brands.forEach((b, ai) => {
    const cells = {};
    shifts.forEach((s, si) => {
      cells[s] = [];
      for (let d = 1; d <= 7; d++) {
        const uid = staffIds[(ai + (d - 1) + si) % staffIds.length];
        cells[s].push(uid);
        const k = `${akunKey(b.nama, b.platform)}|${s}|${uid}`;
        if (!rows.has(k)) rows.set(k, { akun_nama: b.nama, platform: b.platform, konten: null, staff_id: uid, shift: s, hari: [] });
        rows.get(k).hari.push(d);
      }
    });
    grid.push({ b, cells });
  });
  return { brands, staffIds, shifts, grid, rows: [...rows.values()] };
}
function paintPlan() {
  glErr('');
  const prev = $('#glPrev');
  prev.innerHTML = '';
  const p = buildPlan();
  if (!p.brands.length || !p.staffIds.length || !p.shifts.length) {
    prev.appendChild(el('p', 'hint', 'Pilih minimal satu akun, satu staff, dan satu shift untuk melihat jadwal.'));
    $('#glOk').disabled = true;
    return;
  }
  $('#glOk').disabled = false;
  const tb = table([['Akun'], ['Shift'], ...HARI.map((h) => [h])]);
  p.grid.forEach(({ b, cells }) => {
    p.shifts.forEach((s, i) => {
      const tr = el('tr');
      tr.appendChild(el('td', '', i === 0 ? `${b.nama} (${platName(b.platform)})` : ''));
      tr.appendChild(el('td', '', SHIFT_LABEL[s]));
      cells[s].forEach((uid) => tr.appendChild(el('td', '', staffName(uid))));
      tb.tBodies[0].appendChild(tr);
    });
  });
  prev.appendChild(tb);
}
$('#btnGilir').onclick = () => {
  glErr('');
  const brands = brandAccounts();
  const used = new Set([...Team.tugas.values()].map((t) => akunKey(t.akun_nama, t.platform)));
  $('#glAkun').innerHTML = brands.length
    ? brands.map((b) => `<label><input type="checkbox" value="${esc(akunKey(b.nama, b.platform))}" ${used.has(akunKey(b.nama, b.platform)) ? '' : 'checked'}> ${esc(b.nama)} <small>${esc(platName(b.platform))}${used.has(akunKey(b.nama, b.platform)) ? ', sudah ada tugas' : ''}</small></label>`).join('')
    : '<p class="hint">Belum ada akun brand.</p>';
  $('#glStaff').innerHTML = staffSorted().map((s) => `<label><input type="checkbox" value="${s.user_id}" ${s.peran === 'owner' ? '' : 'checked'}> ${esc(s.nama)} <small>${s.peran === 'owner' ? 'Owner' : s.peran === 'ketua' ? 'Ketua' : ''}</small></label>`).join('');
  $('#glShift').innerHTML = SHIFT.map((s) => `<label><input type="checkbox" value="${s}" checked> ${SHIFT_LABEL[s]}</label>`).join('');
  paintPlan();
  dlgGilir.showModal();
};
formGilir.addEventListener('change', paintPlan);
$('#glBatal').onclick = () => dlgGilir.close();
formGilir.addEventListener('submit', async (e) => {
  e.preventDefault();
  const p = buildPlan();
  if (!p.rows.length) { glErr('Belum ada jadwal untuk diterapkan.'); return; }
  const keys = new Set(p.brands.map((b) => akunKey(b.nama, b.platform)));
  const old = [...Team.tugas.values()].filter((t) => keys.has(akunKey(t.akun_nama, t.platform))).map((t) => t.id);
  if (old.length && !confirm(`${old.length} tugas aktif lama di akun yang dipilih akan dinonaktifkan dan diganti jadwal baru. Lanjut?`)) return;
  $('#glOk').disabled = true;
  try {
    await Team.addTugas(p.rows);           // buat yang baru dulu, baru matikan yang lama
    await Team.deactivateTugas(old);
    dlgGilir.close();
    renderTugas();
  } catch (err) { glErr(err.message); }
  finally { $('#glOk').disabled = false; }
});
