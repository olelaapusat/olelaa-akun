/*
  Upload Facebook (tab di Konten).
  - Fanpage: tiap Halaman punya video & caption sendiri; sistem yang mengunggah (atau menjadwalkan) satu per satu.
  - Akun pribadi: aplikasi menyiapkan caption, folder video, dan halaman Reels; orangnya yang klik Post.
  - Daftar Fanpage & akun bertambah sendiri begitu dihubungkan / ditambahkan di aplikasi.
*/
const FB = { st: null, jalan: false, form: false, isi: { caption: {}, komentar: '', jadwal: '', pilih: null }, tahap: {} };

async function fbLoad() {
  const st = await window.api.fbStatus();
  FB.st = st.galat ? { halaman: [], batas: 30, video: {}, galat: st.galat } : st;
  if (!FB.isi.pilih) FB.isi.pilih = new Set(FB.st.halaman.map((h) => h.id));
  fbPaint();
}
function fbPesan(m, ok) { const e = $('#fbPesan'); if (!e) return; e.className = ok ? 'form-ok' : 'form-err'; e.textContent = m || ''; e.hidden = !m; if (m) e.scrollIntoView({ block: 'center' }); }
function fbLabel(teks, kolom, kecil) { const l = node('label', '', teks); if (kecil) l.append(' ', node('small', '', kecil)); l.appendChild(kolom); return l; }
function fbTombol(teks, cls, fn) { const b = node('button', cls, teks); b.type = 'button'; b.onclick = () => fn(b); return b; }

async function fbPilihVideo(kotak) {
  const r = await window.api.fbPilih(kotak); if (r.galat) return fbPesan(r.galat);
  FB.st.video = r.video; kotak.forEach((k) => delete FB.tahap[k.slice(2)]); fbPaint();
  if (kotak.length > 1 && r.dipilih && r.dipilih !== kotak.length) fbPesan(`${r.dipilih} video dipilih untuk ${kotak.length} kotak. ${r.dipilih > kotak.length ? 'Kelebihannya tidak dipakai.' : 'Sisanya dibiarkan seperti semula.'}`);
}
// Baris video + kolom caption milik satu Halaman / akun
function fbKotak(k, nama) {
  const w = node('div', 'fb-kotak'), bar = node('div', 'fb-baris'), v = FB.st.video[k];
  const pv = fbTombol(v ? 'Ganti video' : 'Pilih video', 'ghost sm', () => fbPilihVideo([k])); pv.disabled = FB.jalan; pv.setAttribute('aria-label', `${pv.textContent} untuk ${nama}`);
  bar.append(pv, node('span', 'fb-file', v || 'Belum ada video')); w.appendChild(bar);
  const t = node('textarea'); t.rows = 2; t.maxLength = 2000; t.disabled = FB.jalan; t.placeholder = 'Caption'; t.setAttribute('aria-label', 'Caption untuk ' + nama);
  t.value = FB.isi.caption[k] || ''; t.oninput = () => { FB.isi.caption[k] = t.value; }; w.appendChild(t);
  return w;
}
function fbBanyak(kotak) { const b = fbTombol('Pilih banyak video sekaligus', 'ghost sm', () => fbPilihVideo(kotak)); b.disabled = FB.jalan; b.classList.add('fb-kiri'); b.title = 'Video dibagikan urut nama file: 1 untuk kotak pertama, 2 untuk kedua, dan seterusnya'; return b; }

function fbPaint() {
  const box = $('#kFb'); if (!box) return;
  const st = FB.st, isi = FB.isi; box.innerHTML = '';
  const psn = node('p', 'form-err'); psn.id = 'fbPesan'; psn.hidden = true; psn.setAttribute('role', 'alert'); box.appendChild(psn);
  if (st.galat) fbPesan(st.galat);

  // 1. Fanpage
  box.appendChild(node('h3', 'fb-judul', `Fanpage (${st.halaman.length}): otomatis penuh`));
  if (st.halaman.length) {
    box.appendChild(node('p', 'team-sum', 'Isi video dan caption tiap Fanpage. Video tegak 9:16, 3 sampai 90 detik, format mp4.'));
    if (st.halaman.length > 1) box.appendChild(fbBanyak(st.halaman.map((h) => 'h:' + h.id)));
    st.halaman.forEach((h) => {
      const kartu = node('div', 'hj-form'), br = node('div', 'fb-baris');
      const l = node('label', 'inline'), c = node('input'); c.type = 'checkbox'; c.checked = isi.pilih.has(h.id); c.disabled = FB.jalan;
      c.onchange = () => { c.checked ? isi.pilih.add(h.id) : isi.pilih.delete(h.id); };
      l.append(c, ' ', node('b', '', h.nama)); br.appendChild(l);
      br.appendChild(node('small', '', `${h.terpakai}/${st.batas} dalam 24 jam`));
      const t = FB.tahap[h.id], s = node('span', 'fb-tahap ' + (t?.tahap || ''), t?.pesan || ''); s.dataset.id = h.id; s.setAttribute('role', 'status'); br.appendChild(s);
      if (Team.isOwner) { const x = fbTombol('Lepas', 'ghost sm', async () => {
        if (!confirm(`Lepas Halaman "${h.nama}" dari laptop ini? Halaman di Facebook tidak terhapus.`)) return;
        const r = await window.api.fbLepas(h.id); if (r.galat) return fbPesan(r.galat); isi.pilih.delete(h.id); fbLoad(); }); x.disabled = FB.jalan; x.classList.add('fb-kanan'); br.appendChild(x); }
      kartu.append(br, fbKotak('h:' + h.id, h.nama)); box.appendChild(kartu);
    });
    const daftar = node('div', 'hj-form');
    const dua = node('div', 'two');
    const kom = node('input'); kom.maxLength = 2000; kom.placeholder = 'Misal: link Shopee atau nomor WA'; kom.value = isi.komentar; kom.oninput = () => { isi.komentar = kom.value; };
    const jd = node('input'); jd.type = 'datetime-local'; jd.value = isi.jadwal;
    const aksi = fbTombol('', 'primary', () => fbMulai());
    const segar = () => { kom.disabled = FB.jalan || !!isi.jadwal; aksi.textContent = FB.jalan ? 'Sedang berjalan…' : isi.jadwal ? 'Jadwalkan ke Fanpage yang dicentang' : 'Upload sekarang ke Fanpage yang dicentang'; };
    jd.onchange = () => { isi.jadwal = jd.value; segar(); };
    dua.append(fbLabel('Komentar pertama', kom, 'opsional, hanya untuk upload sekarang'), fbLabel('Jadwal tayang', jd, 'kosong = sekarang'));
    jd.disabled = aksi.disabled = FB.jalan; segar();
    daftar.append(dua, aksi, node('p', 'team-sum', 'Jangan tutup aplikasi selama mengunggah. Yang dijadwalkan disimpan di Facebook, jadi tetap tayang walau laptop mati, tapi di Kalender posting perlu ditandai manual.'));
    box.appendChild(daftar);
  } else box.appendChild(node('p', 'team-sum', Team.isOwner ? 'Belum ada Fanpage terhubung. Klik tombol di bawah.' : 'Belum ada Fanpage terhubung di laptop ini. Minta Owner menghubungkannya.'));
  if (Team.isOwner) {
    if (FB.form) box.appendChild(fbForm());
    else { const b = fbTombol(st.halaman.length ? '+ Tambah / hubungkan ulang Fanpage' : 'Hubungkan Fanpage', st.halaman.length ? 'ghost sm' : 'primary sm', () => { FB.form = true; fbPaint(); }); b.disabled = FB.jalan; b.classList.add('fb-kiri'); box.appendChild(b); }
  }

  // 2. akun pribadi
  const pribadi = accounts.filter((a) => a.platform === 'facebook');
  box.appendChild(node('h3', 'fb-judul', `Akun Facebook di laptop ini (${pribadi.length}): setengah otomatis`));
  box.appendChild(node('p', 'team-sum', 'Isi video dan caption tiap akun, lalu klik Siapkan: caption tersalin, folder video dan halaman Reels terbuka. Seret videonya, tempel caption (Ctrl+V), lalu klik Post sendiri.'));
  if (!pribadi.length) box.appendChild(node('p', 'team-sum', 'Belum ada akun Facebook. Tambahkan lewat tombol tambah akun di Kantor, nanti muncul di sini.'));
  else {
    if (pribadi.length > 1) box.appendChild(fbBanyak(pribadi.map((a) => 'a:' + a.id)));
    pribadi.forEach((a) => { const d = node('div', 'hj-form'), br = node('div', 'fb-baris'), k = 'a:' + a.id; br.appendChild(node('b', '', a.name));
      const sb = fbTombol('Siapkan', 'primary sm', async (b) => {
        if (!(isi.caption[k] || '').trim()) return fbPesan(`Isi caption untuk ${a.name} dulu.`);
        const r = await window.api.fbSiapkan(a.id, isi.caption[k]); if (r.galat) return fbPesan(r.galat); b.textContent = 'Siap, caption tersalin'; });
      sb.classList.add('fb-kanan'); br.appendChild(sb); d.append(br, fbKotak(k, a.name)); box.appendChild(d); });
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
  const isi = FB.isi, tujuan = FB.st.halaman.filter((h) => isi.pilih.has(h.id)).map((h) => ({ id: h.id, nama: h.nama, video: FB.st.video['h:' + h.id], caption: (isi.caption['h:' + h.id] || '').trim() }));
  if (!tujuan.length) return fbPesan('Centang minimal satu Fanpage.');
  const kurang = tujuan.find((t) => !t.video || !t.caption);
  if (kurang) return fbPesan(`${kurang.video ? 'Isi caption' : 'Pilih video'} untuk ${kurang.nama} dulu, atau hapus centangnya.`);
  const jadwal = isi.jadwal ? new Date(isi.jadwal).getTime() : null;
  const dobel = new Set(tujuan.map((t) => t.video)).size < tujuan.length ? '\n\nPerhatian: ada nama video yang sama di lebih dari satu Fanpage.' : '';
  if (!confirm(`${jadwal ? 'Jadwalkan ' + new Date(jadwal).toLocaleString('id-ID') : 'Tayangkan sekarang'}?\n\n${tujuan.map((t) => `${t.nama}: ${t.video}`).join('\n')}${dobel}`)) return;
  FB.jalan = true; FB.tahap = {}; tujuan.forEach((t) => { FB.tahap[t.id] = { tahap: '', pesan: 'Menunggu giliran' }; }); fbPaint();
  const r = await window.api.fbUpload({ tujuan: tujuan.map(({ id, caption }) => ({ id, caption })), komentar: isi.komentar, jadwal });
  FB.jalan = false;
  if (r.galat) { FB.tahap = {}; await fbLoad(); fbPesan(r.galat); return; }
  const ok = r.hasil.filter((h) => h.ok);
  // yang berhasil dikosongkan, yang gagal tetap tercentang, supaya klik ulang tidak mengirim dobel ke yang sudah berhasil
  ok.forEach((h) => { isi.pilih.delete(h.id); delete isi.caption['h:' + h.id]; });
  if (ok.length) await window.api.fbKosongkan(ok.map((h) => 'h:' + h.id));
  if (!r.terjadwal) for (const h of ok) { try { await Team.sendAction({ name: h.nama, platform: 'facebook' }, 'Posting konten (otomatis)', 'kirim'); } catch {} }
  await fbLoad();
  fbPesan(ok.length === r.hasil.length ? `Selesai: ${ok.length} Halaman.` : `${ok.length} dari ${r.hasil.length} Halaman berhasil. Lihat keterangan di tiap Halaman.`, ok.length === r.hasil.length);
}
window.api.onFb((k) => {
  FB.tahap[k.id] = k;
  const s = document.querySelector(`#kFb .fb-tahap[data-id="${k.id}"]`); if (s) { s.className = 'fb-tahap ' + k.tahap; s.textContent = k.pesan; }
});
