/*
  Upload Facebook (tab di Konten).
  - Fanpage: pilih video sekali, centang Halaman, sistem yang mengunggah (atau menjadwalkan) satu per satu.
  - Akun pribadi: aplikasi menyiapkan caption, folder video, dan halaman Reels; orangnya yang klik Post.
  - Daftar Fanpage & akun bertambah sendiri begitu dihubungkan / ditambahkan di aplikasi.
*/
const FB = { st: null, jalan: false, form: false, isi: { caption: '', komentar: '', jadwal: '', beda: {}, pilih: null }, tahap: {} };

async function fbLoad() {
  const st = await window.api.fbStatus();
  FB.st = st.galat ? { halaman: [], batas: 30, video: null, galat: st.galat } : st;
  if (!FB.isi.pilih) FB.isi.pilih = new Set(FB.st.halaman.map((h) => h.id));
  fbPaint();
}
function fbPesan(m, ok) { const e = $('#fbPesan'); if (!e) return; e.className = ok ? 'form-ok' : 'form-err'; e.textContent = m || ''; e.hidden = !m; if (m) e.scrollIntoView({ block: 'center' }); }
function fbLabel(teks, kolom, kecil) { const l = node('label', '', teks); if (kecil) l.append(' ', node('small', '', kecil)); l.appendChild(kolom); return l; }
function fbTombol(teks, cls, fn) { const b = node('button', cls, teks); b.type = 'button'; b.onclick = () => fn(b); return b; }

function fbPaint() {
  const box = $('#kFb'); if (!box) return;
  const st = FB.st, isi = FB.isi; box.innerHTML = '';
  const psn = node('p', 'form-err'); psn.id = 'fbPesan'; psn.hidden = true; psn.setAttribute('role', 'alert'); box.appendChild(psn);
  if (st.galat) fbPesan(st.galat);

  // 1. video & caption
  const f = node('div', 'hj-form');
  const bar = node('div', 'ps-bar');
  const pv = fbTombol(st.video ? 'Ganti video' : 'Pilih video', st.video ? 'ghost sm' : 'primary sm', async () => {
    const r = await window.api.fbPilih(); if (r.galat) return fbPesan(r.galat); FB.st.video = r.video; FB.tahap = {}; fbPaint();
  });
  pv.disabled = FB.jalan;
  bar.append(pv, node('b', 'fb-file', st.video || 'Belum ada video')); f.appendChild(bar);
  f.appendChild(node('p', 'team-sum', 'Video tegak 9:16, durasi 3 sampai 90 detik, format mp4.'));
  const cap = node('textarea'); cap.rows = 4; cap.maxLength = 2000; cap.value = isi.caption; cap.oninput = () => { isi.caption = cap.value; };
  f.appendChild(fbLabel('Caption', cap));
  box.appendChild(f);

  // 2. Fanpage
  box.appendChild(node('h3', 'fb-judul', `Fanpage (${st.halaman.length}): otomatis penuh`));
  if (st.halaman.length) {
    const daftar = node('div', 'hj-form fb-daftar');
    st.halaman.forEach((h) => {
      const br = node('div', 'fb-baris');
      const l = node('label', 'inline'), c = node('input'); c.type = 'checkbox'; c.checked = isi.pilih.has(h.id); c.disabled = FB.jalan;
      c.onchange = () => { c.checked ? isi.pilih.add(h.id) : isi.pilih.delete(h.id); };
      l.append(c, ' ', node('b', '', h.nama)); br.appendChild(l);
      br.appendChild(node('small', '', `${h.terpakai}/${st.batas} dalam 24 jam`));
      const t = FB.tahap[h.id], s = node('span', 'fb-tahap ' + (t?.tahap || ''), t?.pesan || ''); s.dataset.id = h.id; s.setAttribute('role', 'status'); br.appendChild(s);
      if (Team.isOwner) { const x = fbTombol('Lepas', 'ghost sm', async () => {
        if (!confirm(`Lepas Halaman "${h.nama}" dari laptop ini? Halaman di Facebook tidak terhapus.`)) return;
        const r = await window.api.fbLepas(h.id); if (r.galat) return fbPesan(r.galat); isi.pilih.delete(h.id); fbLoad(); }); x.disabled = FB.jalan; br.appendChild(x); }
      daftar.appendChild(br);
    });
    const det = node('details'); det.open = Object.values(isi.beda).some(Boolean);
    det.appendChild(node('summary', '', 'Caption beda per Halaman (opsional, kosong = pakai caption di atas)'));
    st.halaman.forEach((h) => { const t = node('textarea'); t.rows = 2; t.maxLength = 2000; t.value = isi.beda[h.id] || ''; t.oninput = () => { isi.beda[h.id] = t.value; }; det.appendChild(fbLabel(h.nama, t)); });
    daftar.appendChild(det);
    const dua = node('div', 'two');
    const kom = node('input'); kom.maxLength = 2000; kom.placeholder = 'Misal: link Shopee atau nomor WA'; kom.value = isi.komentar; kom.oninput = () => { isi.komentar = kom.value; };
    const jd = node('input'); jd.type = 'datetime-local'; jd.value = isi.jadwal;
    const aksi = fbTombol('', 'primary', () => fbMulai());
    const segar = () => { kom.disabled = !!isi.jadwal; aksi.textContent = FB.jalan ? 'Sedang berjalan…' : isi.jadwal ? 'Jadwalkan ke Halaman yang dicentang' : 'Upload sekarang ke Halaman yang dicentang'; };
    jd.onchange = () => { isi.jadwal = jd.value; segar(); };
    dua.append(fbLabel('Komentar pertama', kom, 'opsional, hanya untuk upload sekarang'), fbLabel('Jadwal tayang', jd, 'kosong = sekarang'));
    aksi.disabled = FB.jalan; segar();
    daftar.append(dua, aksi, node('p', 'team-sum', 'Jangan tutup aplikasi selama mengunggah. Yang dijadwalkan disimpan di Facebook, jadi tetap tayang walau laptop mati, tapi di Kalender posting perlu ditandai manual.'));
    box.appendChild(daftar);
  } else box.appendChild(node('p', 'team-sum', Team.isOwner ? 'Belum ada Fanpage terhubung. Klik tombol di bawah.' : 'Belum ada Fanpage terhubung di laptop ini. Minta Owner menghubungkannya.'));
  if (Team.isOwner) {
    if (FB.form) box.appendChild(fbForm());
    else { const b = fbTombol(st.halaman.length ? '+ Tambah / hubungkan ulang Fanpage' : 'Hubungkan Fanpage', st.halaman.length ? 'ghost sm' : 'primary sm', () => { FB.form = true; fbPaint(); }); b.disabled = FB.jalan; b.classList.add('fb-kiri'); box.appendChild(b); }
  }

  // 3. akun pribadi
  const pribadi = accounts.filter((a) => a.platform === 'facebook');
  box.appendChild(node('h3', 'fb-judul', `Akun Facebook di laptop ini (${pribadi.length}): setengah otomatis`));
  box.appendChild(node('p', 'team-sum', 'Klik Siapkan: caption tersalin, folder video dan halaman Reels terbuka. Seret videonya, tempel caption (Ctrl+V), lalu klik Post sendiri.'));
  if (!pribadi.length) box.appendChild(node('p', 'team-sum', 'Belum ada akun Facebook. Tambahkan lewat tombol tambah akun di Kantor, nanti muncul di sini.'));
  else {
    const d = node('div', 'hj-form fb-daftar');
    pribadi.forEach((a) => { const br = node('div', 'fb-baris'); br.appendChild(node('b', '', a.name));
      br.appendChild(fbTombol('Siapkan', 'ghost sm', async (b) => { const r = await window.api.fbSiapkan(a.id, isi.caption); if (r.galat) return fbPesan(r.galat); b.textContent = 'Siap, caption tersalin'; })); d.appendChild(br); });
    box.appendChild(d);
  }
}

function fbForm() {
  const f = node('form', 'hj-form'); f.autocomplete = 'off';
  f.appendChild(node('b', '', 'Hubungkan Fanpage'));
  const ol = node('ol', 'fb-langkah');
  ['Buka developers.facebook.com, buat aplikasi untuk mengelola Halaman (use case "Manage everything on your Page").',
    'Ubah aplikasinya ke mode Live. Kalau masih Development, video hanya terlihat oleh kamu sendiri.',
    'Buka Graph API Explorer, pilih aplikasi itu, tambahkan izin: pages_show_list, pages_read_engagement, pages_manage_posts, pages_manage_engagement.',
    'Klik Generate Access Token, centang semua Fanpage, lalu salin tokennya ke sini.'].forEach((t) => ol.appendChild(node('li', '', t)));
  f.appendChild(ol);
  const kol = (n, tipe) => { const i = node('input'); i.name = n; i.type = tipe; i.autocomplete = 'off'; i.required = true; return i; };
  const id = kol('appId', 'text'), rahasia = kol('appSecret', 'password'), token = kol('token', 'password');
  f.append(fbLabel('App ID', id), fbLabel('App Secret', rahasia, 'dipakai sekali, tidak disimpan'), fbLabel('Token dari Graph API Explorer', token));
  const acts = node('div', 'k-acts'), ok = node('button', 'primary', 'Hubungkan'); ok.type = 'submit';
  acts.append(ok, fbTombol('Batal', 'ghost', () => { FB.form = false; fbPaint(); })); f.appendChild(acts);
  f.onsubmit = async (e) => {
    e.preventDefault(); ok.disabled = true; ok.textContent = 'Memeriksa…'; fbPesan('');
    const lama = new Set(FB.st.halaman.map((h) => h.id));
    const r = await window.api.fbHubungkan({ appId: id.value, appSecret: rahasia.value, token: token.value });
    if (r.galat) { ok.disabled = false; ok.textContent = 'Hubungkan'; fbPesan(r.galat); return; }
    r.halaman.forEach((h) => { if (!lama.has(h.id)) FB.isi.pilih.add(h.id); });
    FB.form = false; await fbLoad(); fbPesan(`${r.halaman.length} Fanpage terhubung di laptop ini.`, true);
  };
  return f;
}

async function fbMulai() {
  const isi = FB.isi, tujuan = FB.st.halaman.filter((h) => isi.pilih.has(h.id)).map((h) => ({ id: h.id, nama: h.nama, caption: (isi.beda[h.id] || '').trim() || isi.caption.trim() }));
  if (!FB.st.video) return fbPesan('Pilih videonya dulu.');
  if (!tujuan.length) return fbPesan('Centang minimal satu Halaman.');
  if (tujuan.some((t) => !t.caption)) return fbPesan('Isi captionnya dulu.');
  const jadwal = isi.jadwal ? new Date(isi.jadwal).getTime() : null;
  if (!confirm(`${jadwal ? 'Jadwalkan ' + new Date(jadwal).toLocaleString('id-ID') : 'Tayangkan sekarang'} "${FB.st.video}" di: ${tujuan.map((t) => t.nama).join(', ')}?`)) return;
  FB.jalan = true; FB.tahap = {}; tujuan.forEach((t) => { FB.tahap[t.id] = { tahap: '', pesan: 'Menunggu giliran' }; }); fbPaint();
  const r = await window.api.fbUpload({ tujuan: tujuan.map(({ id, caption }) => ({ id, caption })), komentar: isi.komentar, jadwal });
  FB.jalan = false;
  if (r.galat) { FB.tahap = {}; await fbLoad(); fbPesan(r.galat); return; }
  const ok = r.hasil.filter((h) => h.ok);
  // yang gagal tetap tercentang, supaya klik ulang tidak mengirim dobel ke yang sudah berhasil
  ok.forEach((h) => isi.pilih.delete(h.id));
  if (!r.terjadwal) for (const h of ok) { try { await Team.sendAction({ name: h.nama, platform: 'facebook' }, 'Posting konten (otomatis)', 'kirim'); } catch {} }
  await fbLoad();
  fbPesan(ok.length === r.hasil.length ? `Selesai: ${ok.length} Halaman.` : `${ok.length} dari ${r.hasil.length} Halaman berhasil. Lihat keterangan di tiap Halaman.`, ok.length === r.hasil.length);
}
window.api.onFb((k) => {
  FB.tahap[k.id] = k;
  const s = document.querySelector(`#kFb .fb-tahap[data-id="${k.id}"]`); if (s) { s.className = 'fb-tahap ' + k.tahap; s.textContent = k.pesan; }
});
