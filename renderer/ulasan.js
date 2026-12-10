/* ---------- Balas ulasan Shopee & TikTok ----------
   Semua staf: tempel ulasan pembeli → kategori dikenali dari kata & bintang → 3 pilihan balasan siap salin.
   Template di tabel oa_balasan_template; Owner/Ketua bisa menambah, mengubah, menonaktifkan.
   Balasan TIDAK dikirim otomatis: staf menyalin ke Shopee/TikTok sendiri. Keluhan selalu diarahkan ke chat
   toko / pengembalian di aplikasi (tidak pernah ke WA atau rekening pribadi). */
const UL = { tab: 'buat', data: null, loading: false, hasil: null, edit: null };

const UL_KATEGORI = [
  ['puas', 'Puas (umum)', 'pos'], ['hasil_bagus', 'Hasil pasang bagus', 'pos'], ['mudah_pasang', 'Mudah dipasang', 'pos'],
  ['kirim_cepat', 'Pengiriman cepat', 'pos'], ['kurang_rekat', 'Kurang rekat / lepas', 'neg'], ['rusak', 'Barang rusak', 'neg'],
  ['salah_kirim', 'Salah motif / kurang', 'neg'], ['telat', 'Pengiriman lama', 'neg'], ['warna_beda', 'Warna beda dari foto', 'neg'],
  ['panjang_kurang', 'Panjang tidak sesuai', 'neg'], ['tipis', 'Bahan tipis', 'neg'],
  ['kecewa_umum', 'Kecewa (umum)', 'neg']
];
const UL_NAMA = Object.fromEntries(UL_KATEGORI.map(([k, t]) => [k, t]));
// urutan penting: keluhan dicek lebih dulu
const UL_POLA = [
  ['panjang_kurang', /\b(\d+([.,]\d+)?)\s*(m|mtr|meter)\b.*(cuma|cuman|hanya|ternyata|yg datang|yang datang)|(cuma|cuman|hanya|ternyata)\s*\d+([.,]\d+)?\s*(m|mtr|meter)\b|(tidak|tdk|gak|ga|nggak|gk) (sampai|sampe|nyampe|nyampek) \d*\s*10|kurang dari 10|bukan 10|pendek|10\s*(m|mtr|meter)\b.{0,25}\b[1-9]([.,]\d+)?\s*(m|mtr|meter)\b/i],
  ['tipis', /tipis|kertas kado|tisu|rapuh/i],
  ['rusak', /rusak|sobek|robek|penyok|lecek|patah|cacat|bolong|basah|kusut|hancur/i],
  ['salah_kirim', /salah (kirim|motif|warna|barang)|tidak sesuai pesanan|(ga|gak|nggak|tidak) sesuai|beda motif|kurang (1|satu|jumlah|roll|lengkap)|tidak lengkap|cuma (dapat|dikirim)|(minta|pesan|order|pesen)\w*\b.{0,40}\b(di ?kirim|datang|dateng|dtg|dtang)\b/i],
  ['kurang_rekat', /(tidak|tdk|gak|ga|nggak|kurang) (nempel|lengket|rekat|merekat)|lepas|ngelupas|mengelupas|copot|lemnya/i],
  ['warna_beda', /warna(nya)? (beda|tidak sama|ga sama|gak sama|pudar|kusam)|beda (dengan|sama|dari|dg) (foto|gambar)|tidak sama (dengan|kaya|kayak) (foto|gambar)|pudar/i],
  ['telat', /lama( banget| sekali)?( sampai| sampainya| datang| dikirim)?|lambat|telat|lelet|belum sampai|ga sampai|gak sampai/i],
  ['hasil_bagus', /hasil|kamar(nya)? jadi|ruangan(nya)? jadi|cantik|estetik|aesthetic|(?<!packing |packingnya |paking )rapi|keren|mewah/i],
  ['mudah_pasang', /mudah|gampang|praktis|tanpa tukang|pasang sendiri|tinggal tempel|anti ribet|ga ribet|gak ribet/i],
  ['kirim_cepat', /cepat|kilat|cepet|sehari sampai|packing (rapi|aman)|aman sampai|mendarat/i]
];
const UL_NEG = new Set(UL_KATEGORI.filter((k) => k[2] === 'neg').map((k) => k[0]));

const ulBox = () => $('#ulasan');
function ulToast(m, ok) {
  const box = ulBox(); if (!box) return;
  let t = box.querySelector('.pj-toast');
  if (!t) { t = node('p', 'pj-toast'); t.setAttribute('role', 'status'); box.prepend(t); }
  t.className = 'pj-toast ' + (ok ? 'ok' : 'form-err'); t.textContent = m;
  clearTimeout(ulToast.t); ulToast.t = setTimeout(() => t.remove(), 4000);
}

function ulAkses() {
  const btn = $('#viewUlasan');
  if (btn) btn.hidden = !Team.connected;
  if (!Team.connected && document.body.dataset.view === 'ulasan') applyView('harian');
  if (Team.connected && document.body.dataset.view === 'ulasan') ulLoad(true);
}

async function ulLoad(force) {
  if (!Team.connected) { ulRender(); return; }
  if (UL.loading || (!force && UL.data)) { ulRender(); return; }
  UL.loading = true;
  const { data, error } = await Team.from('oa_balasan_template').select('*').order('kategori').order('created_at');
  UL.loading = false;
  UL.data = error ? { error: /oa_balasan|does not exist|schema cache/i.test(error.message || '') ? 'Tabel template balasan belum ada di Supabase (strategi-ulasan.sql).' : Team.friendly(error) } : { rows: data || [] };
  ulRender();
}

/** Kenali kategori dari isi ulasan + bintang. */
function ulKategori(teks, bintang) {
  const t = String(teks || '');
  const ketemu = UL_POLA.find(([, p]) => p.test(t))?.[0] || null;
  if (bintang && bintang <= 3) return ketemu && UL_NEG.has(ketemu) ? ketemu : 'kecewa_umum';
  if (ketemu) return ketemu;
  return 'puas';
}

function ulIsi(teks, nama, motif) {
  const n = (nama || '').trim(), m = (motif || '').trim();
  const sapa = n ? (/^(kak|ka|mba|mbak|mas|bu|pak|bapak|ibu)\b/i.test(n) ? n : `kak ${n}`) : 'kak';
  const barang = m ? `wallpaper motif ${m}` : 'wallpaper';
  return teks.replace(/\{nama\}/g, sapa).replace(/\{motif\}nya/g, m ? `${barang}-nya` : 'wallpapernya').replace(/\{motif\}/g, barang);
}

function ulPilih(kategori, platform, jumlah = 3) {
  const semua = (UL.data?.rows || []).filter((r) => r.aktif && r.kategori === kategori && (r.platform === 'semua' || r.platform === platform));
  let terakhir = []; try { terakhir = JSON.parse(localStorage.getItem('ul-terakhir') || '[]'); } catch {}
  // yang baru dipakai ditaruh paling belakang supaya balasan tidak kembar terus
  const acak = semua.map((r) => [r, Math.random() + (terakhir.includes(r.id) ? 1 : 0)]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  return acak.slice(0, jumlah);
}

function ulRender() {
  const box = ulBox(); if (!box) return;
  if (document.body.dataset.view !== 'ulasan') return;
  const keep = box.querySelector('.pj-toast');
  box.innerHTML = '';
  if (keep) box.appendChild(keep);
  if (!Team.connected) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Hubungkan Mode tim dulu</b>Template balasan disimpan lewat Supabase. Klik "Tim" di atas lalu login.'; return; }
  if (!UL.data) { box.appendChild(node('p', 'team-sum', 'Memuat template...')); if (!UL.loading) ulLoad(true); return; }
  if (UL.data.error) { const e = node('div', 'empty'); e.appendChild(node('b', '', 'Template belum bisa dimuat')); e.append(UL.data.error); box.appendChild(e); return; }
  box.appendChild(node('h2', '', 'Balas ulasan Shopee & TikTok'));
  box.appendChild(node('p', 'team-sum', 'Balasan tidak terkirim otomatis: salin lalu tempel di kolom balasan ulasan Shopee/TikTok. Keluhan selalu diarahkan ke chat toko atau pengembalian di aplikasi, jangan ke WA pribadi.'));
  const seg = node('div', 'seg hj-seg');
  [['buat', 'Buat balasan'], ['template', 'Template']].forEach(([k, t]) => {
    const b = node('button', k === UL.tab ? 'on' : '', t); b.type = 'button'; b.setAttribute('aria-pressed', k === UL.tab);
    b.onclick = () => { UL.tab = k; UL.edit = null; ulRender(); };
    seg.appendChild(b);
  });
  box.appendChild(seg);
  (UL.tab === 'buat' ? ulBuat : ulTemplate)(box);
}

function ulField(label, el) { const l = node('label', 'st-sel'); l.appendChild(node('span', '', label)); l.appendChild(el); return l; }
function ulSalin(teks, id) {
  navigator.clipboard?.writeText(teks).then(() => ulToast('Disalin. Tempel di kolom balasan ulasan.', true)).catch(() => ulToast('Gagal menyalin, blok teksnya lalu Ctrl+C.'));
  if (id) { try { const t = JSON.parse(localStorage.getItem('ul-terakhir') || '[]').filter((x) => x !== id); t.unshift(id); localStorage.setItem('ul-terakhir', JSON.stringify(t.slice(0, 20))); } catch {} }
}

function ulBuat(box) {
  const f = UL.form ||= { platform: 'shopee', bintang: '', nama: '', motif: '', teks: '' };
  const form = node('form', 'ul-form');
  const plat = node('select'); [['shopee', 'Shopee'], ['tiktok', 'TikTok']].forEach(([v, t]) => { const o = node('option', '', t); o.value = v; o.selected = f.platform === v; plat.appendChild(o); });
  const bin = node('select'); [['', 'Tidak tahu'], ['5', '★★★★★ 5'], ['4', '★★★★ 4'], ['3', '★★★ 3'], ['2', '★★ 2'], ['1', '★ 1']].forEach(([v, t]) => { const o = node('option', '', t); o.value = v; o.selected = f.bintang === v; bin.appendChild(o); });
  const nama = node('input'); nama.maxLength = 40; nama.placeholder = 'boleh kosong'; nama.value = f.nama;
  const motif = node('input'); motif.maxLength = 30; motif.placeholder = 'mis. 1013, boleh kosong'; motif.value = f.motif;
  const teks = node('textarea'); teks.rows = 4; teks.maxLength = 2000; teks.placeholder = 'Tempel isi ulasan pembeli di sini'; teks.value = f.teks;
  const baris = node('div', 'ul-baris');
  baris.append(ulField('Platform', plat), ulField('Bintang', bin), ulField('Nama pembeli', nama), ulField('Motif', motif));
  form.append(baris, ulField('Isi ulasan', teks));
  const b = node('button', 'primary sm', 'Buat balasan'); b.type = 'submit'; form.appendChild(b);
  form.onsubmit = (e) => {
    e.preventDefault();
    Object.assign(f, { platform: plat.value, bintang: bin.value, nama: nama.value, motif: motif.value, teks: teks.value });
    if (!f.teks.trim() && !f.bintang) return ulToast('Tempel isi ulasan atau pilih bintangnya dulu.');
    UL.hasil = { kategori: ulKategori(f.teks, Number(f.bintang) || 0) };
    ulRender();
  };
  box.appendChild(form);
  if (UL.hasil) ulHasil(box, f);
}

function ulHasil(box, f) {
  const wrap = node('div', 'ul-hasil');
  const k = UL.hasil.kategori;
  const info = node('p', 'team-sum'); info.append('Dikenali sebagai: '); info.appendChild(node('b', '', UL_NAMA[k])); info.append('. Salah? pilih kategori lain:');
  wrap.appendChild(info);
  const chips = node('div', 'chips');
  UL_KATEGORI.forEach(([kk, t]) => {
    const c = node('button', 'ul-chip' + (kk === k ? ' on' : ''), t); c.type = 'button';
    c.onclick = () => { UL.hasil.kategori = kk; ulRender(); };
    chips.appendChild(c);
  });
  wrap.appendChild(chips);
  const pilih = ulPilih(k, f.platform);
  if (!pilih.length) wrap.appendChild(node('p', 'muted', 'Belum ada template aktif untuk kategori ini. Owner bisa menambah di tab Template.'));
  pilih.forEach((r, i) => {
    const kartu = node('div', 'ul-kartu');
    const isi = ulIsi(r.teks, f.nama, f.motif);
    kartu.appendChild(node('b', '', `Pilihan ${i + 1}`));
    kartu.appendChild(node('p', '', isi));
    const s = node('button', 'ghost sm', 'Salin'); s.type = 'button'; s.onclick = () => ulSalin(isi, r.id);
    kartu.appendChild(s);
    wrap.appendChild(kartu);
  });
  const lagi = node('button', 'ghost sm', 'Acak pilihan lain'); lagi.type = 'button'; lagi.onclick = () => ulRender();
  wrap.appendChild(lagi);
  box.appendChild(wrap);
}

function ulTemplate(box) {
  const rows = UL.data.rows;
  box.appendChild(node('p', 'muted', 'Tanda {nama} diganti nama pembeli (atau "kak"), {motif} diganti nama motif (atau "wallpaper"). ' + (Team.isManager ? 'Kamu bisa mengubah, menambah, atau menonaktifkan template.' : 'Hanya Owner/Ketua yang bisa mengubah template.')));
  if (Team.isManager) {
    const t = node('button', 'ghost sm', '+ Tambah template'); t.type = 'button';
    t.onclick = () => { UL.edit = { baru: true, kategori: 'puas', platform: 'semua', teks: '', aktif: true }; ulRender(); };
    box.appendChild(t);
    if (UL.edit?.baru) box.appendChild(ulFormTemplate(UL.edit));
  }
  UL_KATEGORI.forEach(([k, t]) => {
    const isi = rows.filter((r) => r.kategori === k);
    const g = node('div', 'ul-grup'); g.appendChild(node('h3', '', `${t} (${isi.filter((r) => r.aktif).length})`));
    isi.forEach((r) => {
      if (UL.edit?.id === r.id) { g.appendChild(ulFormTemplate(UL.edit)); return; }
      const kartu = node('div', 'ul-kartu' + (r.aktif ? '' : ' mati'));
      if (r.platform !== 'semua') kartu.appendChild(node('small', 'muted', r.platform === 'shopee' ? 'Khusus Shopee' : 'Khusus TikTok'));
      if (!r.aktif) kartu.appendChild(node('small', 'muted', 'Nonaktif'));
      kartu.appendChild(node('p', '', r.teks));
      const aksi = node('div', 'st-aksi');
      const s = node('button', 'ghost sm', 'Salin'); s.type = 'button'; s.onclick = () => ulSalin(ulIsi(r.teks, '', ''), r.id); aksi.appendChild(s);
      if (Team.isManager) {
        const u = node('button', 'ghost sm', 'Ubah'); u.type = 'button'; u.onclick = () => { UL.edit = { ...r }; ulRender(); }; aksi.appendChild(u);
        const a = node('button', 'ghost sm', r.aktif ? 'Nonaktifkan' : 'Aktifkan'); a.type = 'button';
        a.onclick = async () => { const { error } = await Team.from('oa_balasan_template').update({ aktif: !r.aktif, updated_at: new Date().toISOString() }).eq('id', r.id); if (error) return ulToast(Team.friendly(error)); ulLoad(true); };
        aksi.appendChild(a);
      }
      kartu.appendChild(aksi); g.appendChild(kartu);
    });
    if (!isi.length) g.appendChild(node('p', 'muted', 'Belum ada template.'));
    box.appendChild(g);
  });
}

function ulFormTemplate(r) {
  const form = node('form', 'ul-kartu ul-form');
  const kat = node('select'); UL_KATEGORI.forEach(([k, t]) => { const o = node('option', '', t); o.value = k; o.selected = r.kategori === k; kat.appendChild(o); });
  const plat = node('select'); [['semua', 'Shopee & TikTok'], ['shopee', 'Khusus Shopee'], ['tiktok', 'Khusus TikTok']].forEach(([v, t]) => { const o = node('option', '', t); o.value = v; o.selected = r.platform === v; plat.appendChild(o); });
  const teks = node('textarea'); teks.rows = 3; teks.maxLength = 1000; teks.value = r.teks || ''; teks.placeholder = 'Contoh: Terima kasih {nama} sudah belanja...';
  const baris = node('div', 'ul-baris'); baris.append(ulField('Kategori', kat), ulField('Platform', plat));
  form.append(baris, ulField('Teks balasan', teks));
  if (UL_NEG.has(r.kategori)) form.appendChild(node('small', 'muted', 'Untuk keluhan: arahkan ke chat toko / pengembalian di aplikasi, jangan cantumkan WA atau rekening.'));
  const aksi = node('div', 'st-aksi');
  const simpan = node('button', 'primary sm', 'Simpan'); simpan.type = 'submit';
  const batal = node('button', 'ghost sm', 'Batal'); batal.type = 'button'; batal.onclick = () => { UL.edit = null; ulRender(); };
  aksi.append(simpan, batal); form.appendChild(aksi);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const v = teks.value.trim();
    if (v.length < 10) return ulToast('Teks balasan minimal 10 huruf.');
    if (/wa\.me|whatsapp|\b08\d{7,}|\+62\d{7,}|rekening|transfer ke/i.test(v)) return ulToast('Jangan cantumkan WA, nomor HP, atau rekening di balasan ulasan marketplace.');
    const isi = { kategori: kat.value, platform: plat.value, teks: v, updated_at: new Date().toISOString() };
    simpan.disabled = true;
    const { error } = r.baru ? await Team.from('oa_balasan_template').insert(isi) : await Team.from('oa_balasan_template').update(isi).eq('id', r.id);
    simpan.disabled = false;
    if (error) return ulToast(Team.friendly(error));
    UL.edit = null; ulToast('Template tersimpan.', true); ulLoad(true);
  };
  return form;
}

$('#viewSeg').addEventListener('click', (e) => { if (e.target.closest('[data-v="ulasan"]')) ulLoad(true); });
