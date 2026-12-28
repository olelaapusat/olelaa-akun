/* Alur tugas di Kantor (semua orang yang login Mode tim): tugas harian Owner & semua staf untuk hari yang dipilih,
   per orang atau urut jam, dengan status centang dari Tugas harian. Hanya melihat; mencentang tetap di tab
   "Tugas harian" supaya aturannya (mis. wajib lapor link konten) tetap berlaku. Data: rpc alur_tugas_hari. */
const AL = {
  data: null, tgl: null, muat: false, at: 0, buka: new Set(),
  mode: (() => { try { return localStorage.getItem('alur-mode') || 'orang'; } catch { return 'orang'; } })(),
  tutup: (() => { try { return localStorage.getItem('alur-tutup') === '1'; } catch { return false; } })(),
};
const AL_HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const alTglLokal = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
function alMinggu() {
  const t = new Date(); t.setHours(12, 0, 0, 0);
  const dow = t.getDay();
  const sen = new Date(t); sen.setDate(t.getDate() + (dow === 0 ? 1 : 1 - dow));
  return AL_HARI.map((_, i) => { const x = new Date(sen); x.setDate(sen.getDate() + i); return alTglLokal(x); });
}
const alMenit = (jam) => { const m = String(jam || '').match(/(\d{1,2})[.:](\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
const alNama = (b) => (b.peran === 'owner' ? 'Owner' : b.nama.charAt(0).toUpperCase() + b.nama.slice(1));
const alEl = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };

async function alMuat(paksa) {
  if (AL.muat || typeof Team !== 'object' || !Team.connected) return;
  const hariIni = alTglLokal(new Date());
  if (!AL.tgl) { const m = alMinggu(); AL.tgl = m.includes(hariIni) ? hariIni : m[0]; }
  if (!paksa && AL.data && AL.data.tgl === AL.tgl && Date.now() - AL.at < 60000) return;
  AL.muat = true; alGambar();
  try {
    const { data, error } = await Team.rpc('alur_tugas_hari', { _tanggal: AL.tgl });
    AL.data = error ? { tgl: AL.tgl, error: Team.friendly ? Team.friendly(error) : 'Belum bisa dimuat.' } : { tgl: AL.tgl, rows: data || [] };
  } catch { AL.data = { tgl: AL.tgl, error: 'Belum bisa dimuat. Cek internet.' }; }
  AL.muat = false; AL.at = Date.now();
  alGambar();
}

function paintAlur() {
  const v = document.body.dataset.view;
  const boleh = typeof Team === 'object' && Team.connected && (v === 'kantor' || v === 'tim');
  $('#alurPanel').hidden = !boleh;
  if (boleh) { alGambar(); alMuat(false); }
}

function alStatus(b, hariIni) {
  if (b.selesai) return ['ok', '✓', 'Selesai'];
  const m = alMenit(b.jam), now = new Date();
  if (AL.tgl === hariIni && m != null && m + 60 < now.getHours() * 60 + now.getMinutes()) return ['lewat', '!', 'Lewat jam, belum selesai'];
  return ['belum', '', 'Belum'];
}

function alItem(b, hariIni, denganNama) {
  const li = alEl('li', 'al-item');
  const [cls, ikon, label] = alStatus(b, hariIni);
  const row = alEl('button', 'al-row'); row.type = 'button';
  const kunci = b.sop_id + b.staff_id, terbuka = AL.buka.has(kunci);
  row.setAttribute('aria-expanded', String(terbuka));
  const st = alEl('span', 'al-st al-' + cls, ikon); st.title = label; st.setAttribute('aria-label', label);
  row.appendChild(st);
  row.appendChild(alEl('span', 'al-jam', String(b.jam || '').slice(0, 5)));
  const teks = alEl('span', 'al-teks');
  teks.appendChild(alEl('span', 'al-judul' + (b.selesai ? ' al-done' : ''), b.judul));
  const ket = [];
  if (denganNama) ket.push(alNama(b));
  if (b.divisi) ket.push(b.divisi);
  if (b.selesai && b.selesai_at) ket.push('selesai ' + new Date(b.selesai_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
  if (ket.length) teks.appendChild(alEl('span', 'al-ket', ket.join(' · ')));
  row.appendChild(teks);
  row.onclick = () => { terbuka ? AL.buka.delete(kunci) : AL.buka.add(kunci); alGambar(); };
  li.appendChild(row);
  if (terbuka) {
    const det = alEl('div', 'al-langkah');
    det.appendChild(alEl('p', '', b.langkah || 'Belum ada langkah tertulis untuk tugas ini.'));
    if (b.catatan) det.appendChild(alEl('p', 'al-catatan', 'Catatan: ' + b.catatan));
    if (b.punya_saya && AL.tgl === hariIni && !b.selesai) {
      const k = alEl('button', 'primary sm', 'Kerjakan di Tugas harian'); k.type = 'button';
      k.onclick = () => $('#viewHarian')?.click();
      det.appendChild(k);
    }
    li.appendChild(det);
  }
  return li;
}

function alGambar() {
  const panel = $('#alurPanel'); if (!panel || panel.hidden) return;
  const hariIni = alTglLokal(new Date()), minggu = alMinggu();
  const rows = AL.data && !AL.data.error && AL.data.tgl === AL.tgl ? AL.data.rows : null;
  const selesai = rows ? rows.filter((r) => r.selesai).length : 0;
  const idx = minggu.indexOf(AL.tgl);
  $('#alurJudul').textContent = 'Alur tugas ' + (AL.tgl === hariIni ? 'hari ini' : (['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][idx] || ''));
  $('#alurInfo').textContent = AL.muat && !rows ? 'Memuat tugas semua orang…' : rows ? `${selesai} dari ${rows.length} tugas selesai · klik tugas untuk lihat langkahnya` : '';
  const hari = $('#alurHari'); hari.innerHTML = '';
  minggu.forEach((t, i) => {
    const b = alEl('button', t === AL.tgl ? 'on' : '', AL_HARI[i] + (t === hariIni ? ' •' : '')); b.type = 'button';
    b.setAttribute('aria-pressed', String(t === AL.tgl));
    b.onclick = () => { AL.tgl = t; alMuat(true); };
    hari.appendChild(b);
  });
  document.querySelectorAll('#alurMode button').forEach((b) => { b.classList.toggle('on', b.dataset.m === AL.mode); b.setAttribute('aria-pressed', String(b.dataset.m === AL.mode)); });
  $('#alurTutup').textContent = AL.tutup ? 'Tampilkan' : 'Sembunyikan';
  $('#alurTutup').setAttribute('aria-expanded', String(!AL.tutup));
  $('#alurHari').hidden = $('#alurMode').hidden = AL.tutup;

  const isi = $('#alurIsi'); isi.innerHTML = ''; isi.hidden = AL.tutup;
  if (AL.tutup) return;
  if (!rows) {
    isi.appendChild(alEl('p', 'al-kosong', AL.data?.error && AL.data.tgl === AL.tgl ? AL.data.error : 'Memuat tugas… Halaman tidak error, data sedang diambil.'));
    return;
  }
  if (!rows.length) { isi.appendChild(alEl('p', 'al-kosong', 'Tidak ada tugas terjadwal di hari ini.')); return; }

  if (AL.mode === 'jam') {
    const ul = alEl('ul', 'al-list al-gabung');
    rows.forEach((b) => ul.appendChild(alItem(b, hariIni, true)));
    isi.appendChild(ul);
    return;
  }
  const peta = new Map();
  rows.forEach((r) => { if (!peta.has(r.staff_id)) peta.set(r.staff_id, []); peta.get(r.staff_id).push(r); });
  const orang = [...peta.values()].sort((a, b) => {
    const s = (x) => (x[0].peran === 'owner' ? 0 : x[0].punya_saya ? 1 : 2);
    return s(a) - s(b) || a[0].nama.localeCompare(b[0].nama);
  });
  const grid = alEl('div', 'al-grid');
  orang.forEach((list) => {
    const p = list[0], beres = list.filter((x) => x.selesai).length;
    const card = alEl('div', 'al-card' + (p.punya_saya ? ' al-saya' : ''));
    const head = alEl('div', 'al-head');
    const nm = alEl('b', '', alNama(p));
    if (p.punya_saya && p.peran !== 'owner') nm.appendChild(alEl('small', 'al-tag', 'tugasmu'));
    head.appendChild(nm);
    head.appendChild(alEl('span', 'al-jumlah', `${beres}/${list.length} selesai`));
    card.appendChild(head);
    const bar = alEl('div', 'hj-bar'); const f = alEl('i'); f.style.width = Math.round((beres / list.length) * 100) + '%'; bar.appendChild(f);
    bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', 'Progres ' + alNama(p));
    bar.setAttribute('aria-valuenow', String(Math.round((beres / list.length) * 100))); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100');
    card.appendChild(bar);
    const ul = alEl('ul', 'al-list');
    list.forEach((b) => ul.appendChild(alItem(b, hariIni, false)));
    card.appendChild(ul);
    grid.appendChild(card);
  });
  isi.appendChild(grid);
}

$('#alurMode').addEventListener('click', (e) => {
  const m = e.target.closest('button')?.dataset.m; if (!m) return;
  AL.mode = m; try { localStorage.setItem('alur-mode', m); } catch {}
  alGambar();
});
$('#alurTutup').onclick = () => {
  AL.tutup = !AL.tutup; try { localStorage.setItem('alur-tutup', AL.tutup ? '1' : '0'); } catch {}
  alGambar();
};
// segarkan tiap menit (centang dari tab Tugas harian ikut terlihat) & cek koneksi tim yang baru tersambung
setInterval(() => { const pn = $('#alurPanel'); if (pn && !pn.hidden) alMuat(true); else paintAlur(); }, 60000);
setTimeout(paintAlur, 1500);
