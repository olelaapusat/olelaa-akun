/*
  Performa chat toko (angka resmi Shopee / TikTok Shop).
  - Saat staff membuka halaman Kesehatan Toko di jendela akun, angka "chat dibalas" dan waktu respons
    terbaca otomatis lalu disimpan ke oa_chat_performa (satu baris per toko per hari).
  - Sekali sehari aplikasi membuka halaman itu di latar (tanpa jendela) untuk membaca ulang.
  - Owner & Ketua melihatnya di Kantor > HRD, dikaitkan ke staff yang jaga tokonya (Tugas balas komentar).
*/
const CP_PLAT = ['shopee', 'tiktokshop'];
const cpTgl = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const cpWarna = (v) => (v == null ? '' : v >= 90 ? 'baik' : v >= 70 ? 'cukup' : 'kurang');
const cpWaktu = (m) => (m == null ? '-' : m < 1 ? '< 1 menit' : m < 60 ? `${Math.round(m)} menit` : `${(Math.round(m / 6) / 10).toLocaleString('id-ID')} jam`);

async function cpSimpan(acc, respons, waktu, sumber = 'otomatis', tanggal) {
  const row = { akun_nama: acc.name, platform: acc.platform, tanggal: tanggal || cpTgl(), respons_persen: respons, waktu_menit: waktu ?? null, sumber, dicatat_oleh: Team.uid, updated_at: new Date().toISOString() };
  const { error } = await Team.from('oa_chat_performa').upsert(row, { onConflict: 'akun_key,platform,tanggal' });
  if (error) throw new Error(/oa_chat_performa|does not exist|schema cache/i.test(error.message || '')
    ? 'Fitur performa chat belum aktif. Owner perlu menjalankan ulang mode-tim.sql terbaru.' : Team.friendly(error));
  return row;
}

// angka terbaca dari jendela akun (atau baca latar)
window.api.onChat(async (d) => {
  const acc = accounts.find((a) => a.id === d.id);
  if (!acc) return;
  try { localStorage.setItem('chat-baca-' + acc.id, cpTgl()); } catch {}
  if (!Team.connected) return;
  try {
    await cpSimpan(acc, d.respons, d.waktu);
    if (typeof hrdData !== 'undefined') hrdData = null;
  } catch { /* dicoba lagi saat halaman dibuka berikutnya */ }
});

// Baca latar sekali sehari (mulai jam 09.00) untuk akun Shopee / TikTok Shop di komputer ini
let cpJalan = false;
async function cpLatar() {
  if (cpJalan || !Team.connected || new Date().getHours() < 9) return;
  cpJalan = true;
  try {
    for (const acc of accounts.filter((a) => CP_PLAT.includes(a.platform) && a.jenis !== 'pribadi')) {
      let sudah = '', coba = 0;
      try { sudah = localStorage.getItem('chat-baca-' + acc.id) || ''; coba = Number(localStorage.getItem('chat-coba-' + acc.id + '-' + cpTgl()) || 0); } catch {}
      if (sudah === cpTgl() || coba >= 2) continue;
      try { localStorage.setItem('chat-coba-' + acc.id + '-' + cpTgl(), String(coba + 1)); } catch {}
      await window.api.chatLatar(acc);
    }
  } finally { cpJalan = false; }
}
setTimeout(cpLatar, 20000);
setInterval(cpLatar, 30 * 60000);

/* ---------- Bagian HRD: Performa chat toko ---------- */
function cpPaint(box, rows) {
  box.appendChild(el('h3', 'sub', 'Performa chat toko (angka resmi Shopee / TikTok Shop)'));
  // baris terbaru per toko + nilai 7 hari sebelumnya
  const per = new Map();
  rows.forEach((r) => { const k = `${r.akun_key || r.akun_nama.trim().toLowerCase()}|${r.platform}`; (per.get(k) || per.set(k, []).get(k)).push(r); });
  const list = [...per.values()].map((rs) => {
    rs.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
    const now = rs[0];
    const tgl7 = new Date(now.tanggal + 'T00:00'); tgl7.setDate(tgl7.getDate() - 7);
    const lama = rs.find((r) => r.tanggal <= cpTglOf(tgl7));
    return { now, lama };
  }).sort((a, b) => (a.now.respons_persen ?? 999) - (b.now.respons_persen ?? 999));
  const bar = el('div', 'hrd-bar');
  bar.appendChild(el('p', 'team-sum', list.length
    ? 'Persentase chat dibalas dalam 12 jam: hijau 90% ke atas (disarankan Shopee), kuning 70-89%, merah di bawah 70%. Terbaca otomatis saat halaman Kesehatan Toko dibuka di Olelaa Akun.'
    : 'Belum ada angka. Buka akun Shopee Seller / TikTok Shop di Olelaa Akun, masuk menu Data > Kesehatan Toko sekali. Angkanya terbaca otomatis dan besok dibaca ulang sendiri.'));
  const sp = el('span', 'hrd-gap'); bar.appendChild(sp);
  const isi = el('button', 'ghost sm', 'Isi manual'); isi.type = 'button';
  isi.onclick = () => { const f = box.querySelector('.cp-form'); if (f) f.hidden = !f.hidden; };
  bar.appendChild(isi);
  box.appendChild(bar);
  box.appendChild(cpForm());
  if (!list.length) return;
  const t = table([['Toko'], ['Chat dibalas', 'num'], ['vs 7 hari lalu', 'num'], ['Waktu respons', 'num'], ['Terakhir dibaca'], ['Staff jaga']]);
  list.forEach(({ now, lama }) => {
    const tr = el('tr');
    const td = el('td'); td.appendChild(document.createTextNode(now.akun_nama)); td.appendChild(el('small', '', platforms?.[now.platform]?.name || now.platform)); tr.appendChild(td);
    const v = now.respons_persen == null ? null : Number(now.respons_persen);
    const tv = el('td', 'num'); tv.appendChild(el('span', 'hrd-skor ' + cpWarna(v), v == null ? '-' : `${v.toLocaleString('id-ID')}%`)); tr.appendChild(tv);
    const d = lama && v != null && lama.respons_persen != null ? v - Number(lama.respons_persen) : null;
    tr.appendChild(el('td', 'num ' + (d == null ? '' : d < 0 ? 'cp-turun' : d > 0 ? 'cp-naik' : ''), d == null ? '-' : `${d > 0 ? '+' : ''}${(Math.round(d * 10) / 10).toLocaleString('id-ID')}`));
    tr.appendChild(el('td', 'num', cpWaktu(now.waktu_menit == null ? null : Number(now.waktu_menit))));
    const umur = Math.round((new Date(cpTgl() + 'T00:00') - new Date(now.tanggal + 'T00:00')) / 86400e3);
    tr.appendChild(el('td', umur > 2 ? 'gap' : '', `${umur === 0 ? 'Hari ini' : umur === 1 ? 'Kemarin' : umur + ' hari lalu'}${now.sumber === 'manual' ? ' (manual)' : ''}`));
    const jaga = [...new Set([...Team.tugas.values()].filter((g) => g.akun_nama.trim().toLowerCase() === now.akun_nama.trim().toLowerCase()).map((g) => staffName(g.staff_id)))];
    tr.appendChild(el('td', jaga.length ? '' : 'gap', jaga.length ? jaga.join(', ') : 'Belum ada yang jaga'));
    t.tBodies[0].appendChild(tr);
  });
  box.appendChild(hrdWrap(t));
}
const cpTglOf = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function cpForm() {
  const f = el('form', 'cp-form hj-form'); f.hidden = true; f.noValidate = true;
  f.innerHTML = `
    <p class="hint">Cadangan kalau angka tidak terbaca otomatis: salin dari Seller Centre (Data > Kesehatan Toko).</p>
    <div class="two">
      <label>Toko<select name="toko"></select></label>
      <label>Tanggal<input name="tgl" type="date"></label>
    </div>
    <div class="two">
      <label>Chat dibalas (%)<input name="persen" type="number" min="0" max="100" step="0.1"></label>
      <label>Waktu respons (menit) <small>opsional</small><input name="menit" type="number" min="0" step="1"></label>
    </div>
    <p class="form-err" hidden></p>
    <div class="k-acts"><button type="submit" class="primary">Simpan</button></div>`;
  const toko = (typeof brandAccounts === 'function' ? brandAccounts() : []).filter((b) => CP_PLAT.includes(b.platform));
  toko.forEach((b) => f.toko.appendChild(new Option(`${b.nama} (${platforms?.[b.platform]?.name || b.platform})`, `${b.platform}|${b.nama}`)));
  if (!toko.length) f.toko.appendChild(new Option('Belum ada akun Shopee / TikTok Shop', ''));
  f.tgl.value = cpTgl();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const err = f.querySelector('.form-err');
    const [platform, name] = (f.toko.value || '|').split('|');
    const p = Number(f.persen.value), m = f.menit.value === '' ? null : Number(f.menit.value);
    const msg = !name ? 'Pilih tokonya.' : !(f.persen.value !== '' && p >= 0 && p <= 100) ? 'Persentase harus 0 sampai 100.' : m != null && !(m >= 0) ? 'Waktu respons tidak valid.' : '';
    if (msg) { err.textContent = msg; err.hidden = false; return; }
    try { await cpSimpan({ name, platform }, p, m, 'manual', f.tgl.value || cpTgl()); renderHRD(true); }
    catch (x) { err.textContent = x.message; err.hidden = false; }
  };
  return f;
}

// rata-rata persentase chat toko-toko yang dijaga staff (angka terbaru per toko)
function cpStaffRata(uid, rows) {
  const akun = new Set([...Team.tugas.values()].filter((g) => g.staff_id === uid).map((g) => g.akun_nama.trim().toLowerCase()));
  if (!akun.size) return null;
  const terbaru = new Map();
  rows.forEach((r) => { const k = r.akun_nama.trim().toLowerCase(); if (akun.has(k) && r.respons_persen != null && (!terbaru.has(k) || terbaru.get(k).tanggal < r.tanggal)) terbaru.set(k, r); });
  if (!terbaru.size) return null;
  return [...terbaru.values()].reduce((n, r) => n + Number(r.respons_persen), 0) / terbaru.size;
}
