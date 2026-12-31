/*
  Broadcast (tab di Konten): satu isi untuk banyak tujuan, dikerjakan berurutan.
  Aplikasi menyiapkan (buka halaman, salin teks, tunjukkan file); orangnya yang menempel dan klik Post.
  Beberapa versi teks & file dibagikan bergiliran supaya isinya tidak sama persis.
*/
const BC_PLAT = {
  facebook: { nama: 'Facebook', batas: 5000, cara: 'Tempel teks (Ctrl+V), seret file dari folder yang terbuka, lalu klik Post.' },
  threads: { nama: 'Threads', batas: 500, cara: 'Teks sudah terisi. Seret file kalau ada, lalu klik Post.' },
  tiktok: { nama: 'TikTok', batas: 2200, media: true, cara: 'Seret file ke halaman upload, tempel teks (Ctrl+V), lalu klik Post. Kalau butuh keranjang kuning, upload dari HP.' },
  instagram: { nama: 'Instagram', batas: 2200, media: true, cara: 'Klik Buat (tanda +), seret file, tempel teks (Ctrl+V), lalu klik Bagikan.' }
};
const BC_GRUP_PER_AKUN = 5;   // saran, bukan aturan Facebook
const BCS = { st: null, teks: [''], pilih: new Set(), antre: null, ke: 0, buka: false };

const bcHariIni = (k) => { const t = BCS.st.riwayat[k]; return !!t && new Date(t).toDateString() === new Date().toDateString(); };
const bcLalu = (k) => { const t = BCS.st.riwayat[k]; return !t ? 'belum pernah' : bcHariIni(k) ? 'sudah hari ini' : 'terakhir ' + new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }); };
const bcAkun = () => accounts.filter((a) => BC_PLAT[a.platform]);
function bcTujuan() {
  const akun = bcAkun();
  return [...BCS.st.grup.filter((g) => akun.some((a) => a.id === g.akun)).map((g) => ({ k: 'g:' + g.id, jenis: 'grup', id: g.id, nama: g.nama, acc: akun.find((a) => a.id === g.akun) })),
    ...akun.map((a) => ({ k: 'a:' + a.id, jenis: 'akun', id: a.id, nama: a.name, acc: a }))];
}
async function bcLoad() {
  const r = await window.api.bcStatus();
  BCS.st = r.galat ? { grup: [], riwayat: {}, media: [] } : r; bcPaint(); if (r.galat) bcPesan(r.galat);
}
function bcPesan(m, ok) { const e = $('#bcPesan'); if (!e) return; e.className = ok ? 'form-ok' : 'form-err'; e.textContent = m || ''; e.hidden = !m; if (m) e.scrollIntoView({ block: 'center' }); }

function bcPaint() {
  const box = $('#kBc'); if (!box) return; box.innerHTML = '';
  const psn = node('p', 'form-err'); psn.id = 'bcPesan'; psn.hidden = true; psn.setAttribute('role', 'alert'); box.appendChild(psn);
  if (BCS.antre) return bcAntre(box);

  // 1. isi
  box.appendChild(node('h3', 'fb-judul', '1. Isi postingan'));
  const f = node('div', 'hj-form');
  BCS.teks.forEach((t, i) => { const a = node('textarea'); a.rows = 3; a.maxLength = 5000; a.value = t; a.oninput = () => { BCS.teks[i] = a.value; }; f.appendChild(fbLabel('Teks versi ' + (i + 1), a)); });
  const b1 = node('div', 'fb-baris');
  if (BCS.teks.length < 10) b1.appendChild(fbTombol('+ Versi teks', 'ghost sm', () => { BCS.teks.push(''); bcPaint(); }));
  if (BCS.teks.length > 1) b1.appendChild(fbTombol('Hapus versi terakhir', 'ghost sm', () => { BCS.teks.pop(); bcPaint(); }));
  b1.appendChild(fbTombol(BCS.st.media.length ? 'Ganti foto / video' : 'Pilih foto / video', 'ghost sm', async () => { const r = await window.api.bcMedia(); if (r.galat) return bcPesan(r.galat); BCS.st = r; bcPaint(); }));
  if (BCS.st.media.length) b1.appendChild(fbTombol('Tanpa file', 'ghost sm', async () => { BCS.st = await window.api.bcMedia(true); bcPaint(); }));
  f.append(b1, node('p', 'team-sum fb-file', BCS.st.media.length ? BCS.st.media.join(', ') : 'Belum ada file. TikTok dan Instagram wajib pakai file.'),
    node('p', 'team-sum', 'Versi teks dan file dibagikan bergiliran ke tiap tujuan, supaya isinya tidak sama persis.'));
  box.appendChild(f);

  // 2. tujuan
  const semua = bcTujuan();
  box.appendChild(node('h3', 'fb-judul', '2. Tujuan'));
  const daftar = (judul, isi, kosong) => {
    const d = node('div', 'hj-form'), h = node('div', 'fb-baris'); h.appendChild(node('b', '', `${judul} (${isi.length})`));
    if (isi.length) { const s = fbTombol('Centang yang belum hari ini', 'ghost sm', () => { isi.forEach((t) => bcHariIni(t.k) ? BCS.pilih.delete(t.k) : BCS.pilih.add(t.k)); bcPaint(); }); s.classList.add('fb-kanan'); h.appendChild(s); }
    d.appendChild(h); if (!isi.length) d.appendChild(node('p', 'team-sum', kosong));
    isi.forEach((t) => { const br = node('div', 'fb-baris'), l = node('label', 'inline'), c = node('input'); c.type = 'checkbox'; c.checked = BCS.pilih.has(t.k);
      c.onchange = () => { c.checked ? BCS.pilih.add(t.k) : BCS.pilih.delete(t.k); };
      l.append(c, ' ', node('b', '', t.nama)); br.append(l, node('small', '', `${t.jenis === 'grup' ? 'lewat ' + t.acc.name : BC_PLAT[t.acc.platform].nama}, ${bcLalu(t.k)}`));
      if (t.jenis === 'grup') { const x = fbTombol('Hapus', 'ghost sm', async () => { if (!confirm(`Hapus "${t.nama}" dari daftar? Grup di Facebook tidak berubah.`)) return; const r = await window.api.bcHapusGrup(t.id); if (r.galat) return bcPesan(r.galat); BCS.pilih.delete(t.k); BCS.st = r; bcPaint(); }); x.classList.add('fb-kanan'); br.appendChild(x); }
      d.appendChild(br); });
    box.appendChild(d); return d;
  };
  bcFormGrup(daftar('Grup Facebook', semua.filter((t) => t.jenis === 'grup'), 'Belum ada grup. Tambahkan link grupnya di bawah.'));
  daftar('Akun', semua.filter((t) => t.jenis === 'akun'), 'Belum ada akun Facebook, Threads, TikTok, atau Instagram di laptop ini. Klik + Tambah akun di atas.');
  const m = fbTombol('Mulai broadcast', 'primary', bcMulai); m.classList.add('fb-kiri'); box.appendChild(m);
}

function bcFormGrup(d) {
  const fbAkun = accounts.filter((a) => a.platform === 'facebook');
  if (!fbAkun.length) { d.appendChild(node('p', 'team-sum', 'Tambahkan dulu akun Facebook di laptop ini lewat + Tambah akun.')); return; }
  const det = node('details'); det.open = BCS.buka || !BCS.st.grup.length; det.ontoggle = () => { BCS.buka = det.open; }; det.appendChild(node('summary', '', '+ Tambah grup'));
  const isi = node('div', 'fb-kotak'), t = node('textarea'); t.rows = 3; t.placeholder = 'Jual Beli Pasuruan | https://www.facebook.com/groups/...';
  const s = node('select'); fbAkun.forEach((a) => s.appendChild(new Option(a.name, a.id)));
  const b = fbTombol('Simpan grup', 'primary sm', async () => {
    const r = await window.api.bcGrup(t.value, s.value); if (r.galat) return bcPesan(r.galat);
    BCS.st = r; bcPaint();
    const p = [`${r.baru} grup ditambahkan.`]; if (r.dobel) p.push(`${r.dobel} dilewati karena sudah ada.`); if (r.salah.length) p.push('Bukan link grup: ' + r.salah.slice(0, 3).join('; '));
    bcPesan(p.join(' '), !r.salah.length && r.baru > 0);
  });
  b.classList.add('fb-kiri');
  isi.append(fbLabel('Satu baris satu grup: nama | link', t), fbLabel('Dipegang akun', s, 'satu grup cukup satu akun'), b); det.appendChild(isi); d.appendChild(det);
}

function bcMulai() {
  const teks = BCS.teks.map((t) => t.trim()).filter(Boolean), n = BCS.st.media.length;
  const tuju = bcTujuan().filter((t) => BCS.pilih.has(t.k));
  if (!teks.length) return bcPesan('Isi teksnya dulu.');
  if (!tuju.length) return bcPesan('Centang minimal satu tujuan.');
  const tanpa = tuju.find((t) => t.jenis === 'akun' && BC_PLAT[t.acc.platform].media && !n);
  if (tanpa) return bcPesan(`${BC_PLAT[tanpa.acc.platform].nama} (${tanpa.nama}) wajib pakai foto atau video. Pilih filenya dulu.`);
  const antre = tuju.map((t, i) => ({ ...t, teks: teks[i % teks.length], media: n ? i % n : null, st: '' }));
  const panjang = antre.find((t) => [...t.teks].length > BC_PLAT[t.acc.platform].batas);
  if (panjang) return bcPesan(`Teks untuk ${panjang.nama} terlalu panjang. Batas ${BC_PLAT[panjang.acc.platform].nama} ${BC_PLAT[panjang.acc.platform].batas} huruf, teks ini ${[...panjang.teks].length}.`);
  const per = {}; antre.filter((t) => t.jenis === 'grup').forEach((t) => { per[t.acc.name] = (per[t.acc.name] || 0) + 1; });
  const ingat = Object.entries(per).filter(([, j]) => j > BC_GRUP_PER_AKUN).map(([a, j]) => `${a} akan posting ke ${j} grup. Lebih aman maksimal ${BC_GRUP_PER_AKUN} per hari dan diberi jeda.`);
  const lagi = antre.filter((t) => bcHariIni(t.k)); if (lagi.length) ingat.push('Sudah diposting hari ini: ' + lagi.map((t) => t.nama).join(', ') + '.');
  if (ingat.length && !confirm(ingat.join('\n\n') + '\n\nTetap lanjut?')) return;
  BCS.antre = antre; BCS.ke = 0; bcPaint();
}

function bcAntre(box) {
  const a = BCS.antre, t = a[BCS.ke], ok = a.filter((x) => x.st === 'ok').length;
  if (!t) {
    const lewat = a.filter((x) => x.st !== 'ok');
    box.appendChild(node('h3', 'fb-judul', `Selesai: ${ok} dari ${a.length} tujuan sudah diposting`));
    if (lewat.length) box.appendChild(node('p', 'team-sum', 'Dilewati: ' + lewat.map((x) => x.nama).join(', ') + '. Ini tetap tercentang, jadi bisa diulang.'));
    const k = fbTombol('Kembali ke Broadcast', 'primary', () => { BCS.antre = null; bcPaint(); }); k.classList.add('fb-kiri'); box.appendChild(k); return;
  }
  const p = BC_PLAT[t.acc.platform], d = node('div', 'hj-form');
  box.appendChild(node('h3', 'fb-judul', `Tujuan ${BCS.ke + 1} dari ${a.length}: ${t.nama}`));
  d.append(node('p', 'team-sum', t.jenis === 'grup' ? `Grup Facebook, lewat akun ${t.acc.name}` : `${p.nama}, akun ${t.acc.name}`), node('p', 'bc-teks', t.teks));
  if (t.media !== null) d.appendChild(node('p', 'team-sum fb-file', 'File: ' + BCS.st.media[t.media]));
  const acts = node('div', 'k-acts'), maju = () => { BCS.ke++; bcPaint(); };
  const beres = fbTombol('Sudah posting, lanjut', t.st ? 'primary' : 'ghost', async (b) => {
    b.disabled = true; const r = await window.api.bcSelesai(t.k); if (r.galat) { b.disabled = false; return bcPesan(r.galat); }
    BCS.st = r; t.st = 'ok'; BCS.pilih.delete(t.k);
    try { await Team.sendAction(t.acc, t.jenis === 'grup' ? 'Posting grup: ' + t.nama : 'Posting konten (broadcast)', 'kirim'); } catch {}
    maju();
  });
  beres.disabled = !t.st;
  acts.append(fbTombol(t.st ? 'Buka lagi' : 'Siapkan', t.st ? 'ghost' : 'primary', async () => {
    const r = await window.api.bcSiapkan({ jenis: t.jenis, id: t.id, teks: t.teks, media: t.media }); if (r.galat) return bcPesan(r.galat); t.st = 'siap'; bcPaint(); }),
  beres, fbTombol('Lewati', 'ghost', () => { t.st = 'lewat'; maju(); }), fbTombol('Hentikan', 'ghost', () => { BCS.antre = null; bcPaint(); }));
  d.append(acts, node('p', 'team-sum', t.st ? p.cara : 'Klik Siapkan: halaman terbuka dan teks tersalin.')); box.appendChild(d);
}
