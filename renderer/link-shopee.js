/*
  Link Shopee (tab di Konten): tempel link produk Shopee yang panjang, langsung jadi link pendek
  https://shopee.co.id/product/<id toko>/<id produk>, bisa disalin dan disimpan untuk tim.
  Link pendek dari aplikasi (id.shp.ee / s.shopee.co.id) disimpan apa adanya.
*/
const LS = { data: null, loading: false, at: 0, cari: '', hasil: null, ubah: null };
const LS_MAKS_TEKS = 20;

/** Teks siap tempel: {link} diganti link-nya; kalau tidak ada {link}, link ditaruh di baris paling bawah. */
function lsGabung(teks, link) {
  const t = String(teks || '').trim();
  return /\{link\}/i.test(t) ? t.replace(/\{link\}/gi, link) : (t ? t + '\n' + link : link);
}

/** 4 teks komentar ajakan klik link, disusun dari nama produk (hanya fakta yang ada di nama). */
function lsTeksOtomatis(nama) {
  const n = String(nama || '').replace(/\s+/g, ' ').trim();
  const k = n.toLowerCase();
  const ukuran = (n.match(/\d+(?:[.,]\d+)?\s*c?m\s*[xX×]\s*\d+(?:[.,]\d+)?\s*c?m/) || [])[0]?.replace(/\s+/g, '').replace(/[xX×]/, ' x ') || '';
  const motif = /kayu/.test(k) ? 'motif kayu' : /marmer|marble/.test(k) ? 'motif marmer' : /3d|timbul/.test(k) ? 'motif 3D timbul'
    : /bata/.test(k) ? 'motif bata' : /bunga|floral/.test(k) ? 'motif bunga' : /polos/.test(k) ? 'polos' : '';
  const jenis = /foam/.test(k) ? 'wallfoam' : /panel/.test(k) ? 'wall panel' : /linen/.test(k) ? 'linen' : /list|moulding/.test(k) ? 'list dinding'
    : /stiker|sticker/.test(k) && !/wallpaper/.test(k) ? 'stiker dinding' : 'wallpaper';
  const produk = [jenis, motif].filter(Boolean).join(' ');
  const tempel = /adhesive|kupas|stiker|sticker|perekat|lem/.test(k) ? 'tinggal kupas tempel' : 'gampang dipasang';
  const promo = (n.match(/beli\s*\d+\s*gratis\s*[a-z]+/i) || [])[0] || '';
  const satuan = /foam|panel/.test(k) ? 'lembar' : 'roll';
  const tempat = /lemari|meja/.test(k) ? 'dinding, meja, atau lemari' : /kamar/.test(k) ? 'dinding kamar' : 'dinding rumah';
  return [
    `Yang nanya link ${produk}-nya, ini kak 👇${ukuran ? ' Ukuran ' + ukuran + ',' : ''} ${tempel}. Cek di sini:`,
    promo ? `Pilihan lengkapnya di sini ya kak 👇 Lagi ada promo ${promo.toLowerCase()}:` : `Pilihan lengkapnya bisa dilihat di sini ya kak 👇`,
    `Mau ${tempat} langsung kelihatan beda tanpa repot? Klik link ini, ${tempel}: {link}`,
    `Link checkout-nya di sini kak, langsung dari toko kami di Shopee 👉 {link}\nBingung butuh berapa ${satuan}? Tulis lebar & tinggi dindingnya di komentar, kami bantu hitung 😊`,
  ].map((t) => t.replace(/\s+([,.:])/g, '$1').replace(/ {2,}/g, ' ').trim());
}

/** Kotak isian beberapa teks (caption) untuk satu link. */
function lsTeksEditor(awal, ambilNama) {
  const wrap = node('div', 'ls-teks-edit');
  wrap.appendChild(node('small', 'muted', 'Teks siap salin (boleh lebih dari satu). Link otomatis ditaruh di baris paling bawah, atau tulis {link} di tempat yang kamu mau.'));
  const daftar = node('div', 'ls-teks-daftar');
  wrap.appendChild(daftar);
  const tambahKotak = (isi) => {
    if (daftar.children.length >= LS_MAKS_TEKS) return;
    const baris = node('div', 'ls-teks-baris');
    const ta = node('textarea'); ta.rows = 3; ta.maxLength = 2000; ta.value = isi || '';
    ta.placeholder = `Teks ${daftar.children.length + 1}, mis. "Wallpaper motif kayu, anti air, 10 meter. Cek di sini 👇"`;
    ta.setAttribute('aria-label', `Teks ${daftar.children.length + 1}`);
    const x = node('button', 'ghost sm', 'Hapus'); x.type = 'button'; x.onclick = () => baris.remove();
    baris.append(ta, x); daftar.appendChild(baris);
    return ta;
  };
  (awal && awal.length ? awal : ['']).forEach((t) => tambahKotak(t));
  const plus = node('button', 'ghost sm', '+ Tambah teks'); plus.type = 'button';
  plus.onclick = () => tambahKotak('')?.focus();
  const oto = node('button', 'ghost sm', 'Buat teks komentar otomatis'); oto.type = 'button';
  oto.title = 'Isi 4 teks ajakan klik link dari nama produk. Boleh diedit sebelum disimpan.';
  oto.onclick = () => {
    const nm = ambilNama ? ambilNama() : '';
    if (!nm) { oto.textContent = 'Isi nama produk dulu'; setTimeout(() => { oto.textContent = 'Buat teks komentar otomatis'; }, 2500); return; }
    [...daftar.querySelectorAll('.ls-teks-baris')].forEach((b) => { if (!b.querySelector('textarea').value.trim()) b.remove(); });
    lsTeksOtomatis(nm).forEach((t) => tambahKotak(t));
  };
  const tbl = node('div', 'ls-teks-tombol'); tbl.append(plus, oto);
  wrap.appendChild(tbl);
  return { el: wrap, ambil: () => [...daftar.querySelectorAll('textarea')].map((t) => t.value.trim()).filter(Boolean), kosongkan: () => { daftar.replaceChildren(); tambahKotak(''); } };
}

/** Ubah link Shopee panjang jadi pendek. null = bukan link produk Shopee yang dikenali. */
function lsPendekkan(teks) {
  const s = String(teks || '').trim().match(/https?:\/\/\S+/)?.[0] || '';
  let u; try { u = new URL(s); } catch { return null; }
  const host = u.hostname.toLowerCase();
  if (/(^|\.)shp\.ee$|^s\.shopee\.co\.id$/.test(host)) return { pendek: s, nama: '' };
  if (!/(^|\.)shopee\.co\.id$/.test(host)) return null;
  const jalur = decodeURIComponent(u.pathname);
  let m = jalur.match(/-i\.(\d+)\.(\d+)\/?$/);
  let nama = '';
  if (m) nama = jalur.slice(1, m.index).replace(/-+/g, ' ').trim();
  else m = jalur.match(/\/product\/(\d+)\/(\d+)/) || jalur.match(/^\/[^/]+\/(\d+)\/(\d+)\/?$/);
  if (!m) return null;
  return { pendek: `https://shopee.co.id/product/${m[1]}/${m[2]}`, nama: nama.slice(0, 120) };
}

async function lsLoad(force) {
  if (!Team.connected) { LS.data = { error: 'Hubungkan Mode tim dulu untuk menyimpan link.' }; paintLinkShopee(); return; }
  if (LS.loading || (!force && LS.data && Date.now() - LS.at < 30000)) { paintLinkShopee(); return; }
  LS.loading = true;
  try {
    const { data, error } = await Team.from('oa_link_toko').select('*').order('created_at', { ascending: false }).limit(1000);
    LS.data = error ? { error: Team.friendly(error) } : { rows: data || [] };
    LS.at = Date.now();
  } finally { LS.loading = false; }
  paintLinkShopee();
}

function lsToast(m, ok) {
  const box = $('#kLink'); if (!box) return;
  let t = box.querySelector('.pj-toast');
  if (!t) { t = node('p', 'pj-toast'); t.setAttribute('role', 'status'); box.prepend(t); }
  t.className = 'pj-toast ' + (ok ? 'ok' : 'form-err'); t.textContent = m;
  clearTimeout(lsToast.t); lsToast.t = setTimeout(() => t.remove(), 4000);
}
async function lsSalin(teks) {
  try { await navigator.clipboard.writeText(teks); lsToast('Link tersalin.', true); } catch { lsToast('Gagal menyalin. Coba lagi.'); }
}

function paintLinkShopee() {
  const box = $('#kLink'); if (!box || box.hidden) return;
  // form dibuat sekali saja supaya isian tidak hilang saat daftar diperbarui
  if (!box.querySelector('.ls-form')) { box.replaceChildren(lsForm(), node('div', 'lk-ref ls-daftar')); }
  lsDaftar(box.querySelector('.ls-daftar'));
}

function lsForm() {
  const card = node('div', 'hj-form ps-form ls-form');
  card.appendChild(node('b', '', 'Pendekkan link Shopee'));
  card.appendChild(node('small', 'muted', 'Tempel link produk Shopee yang panjang (dari browser atau aplikasi). Link pendeknya langsung muncul, tinggal salin atau simpan.'));
  const grid = node('div', 'lk-grid');
  const field = (label, el) => { const l = node('label'); l.append(label); l.appendChild(el); grid.appendChild(l); return el; };
  const asli = field('Link panjang', node('input')); asli.id = 'lsAsli'; asli.type = 'url'; asli.placeholder = 'https://shopee.co.id/Wallpaper-...-i.123.456?...';
  const nama = field('Nama produk (untuk dicari lagi)', node('input')); nama.id = 'lsNama'; nama.maxLength = 120; nama.placeholder = 'terisi otomatis, boleh diubah';
  const toko = field('Toko (opsional)', node('input')); toko.id = 'lsToko'; toko.maxLength = 80; toko.placeholder = 'mis. Olela Interior';
  card.appendChild(grid);
  const editor = lsTeksEditor([], () => nama.value.trim());
  card.appendChild(editor.el);
  const hasil = node('div', 'ls-hasil'); hasil.hidden = true;
  const teksHasil = node('code', 'ls-link');
  const salin = node('button', 'primary sm', 'Salin link'); salin.type = 'button';
  const simpan = node('button', 'ghost sm', 'Simpan'); simpan.type = 'button';
  hasil.append(teksHasil, salin, simpan);
  card.appendChild(hasil);
  const err = node('p', 'form-err'); err.hidden = true; err.setAttribute('role', 'alert'); card.appendChild(err);

  const olah = () => {
    err.hidden = true;
    const v = asli.value.trim();
    if (!v) { hasil.hidden = true; LS.hasil = null; return; }
    const r = lsPendekkan(v);
    if (!r) { hasil.hidden = true; LS.hasil = null; err.textContent = 'Ini bukan link produk Shopee. Salin link dari halaman produknya.'; err.hidden = false; return; }
    LS.hasil = { ...r, asli: v };
    teksHasil.textContent = r.pendek;
    if (r.nama && !nama.dataset.diubah) nama.value = r.nama;
    hasil.hidden = false;
  };
  asli.addEventListener('input', olah);
  nama.addEventListener('input', () => { nama.dataset.diubah = '1'; });
  salin.onclick = () => LS.hasil && lsSalin(LS.hasil.pendek);
  simpan.onclick = async () => {
    if (!LS.hasil) return;
    if (!Team.connected) { lsToast('Hubungkan Mode tim dulu untuk menyimpan.'); return; }
    simpan.disabled = true;
    const { error } = await Team.from('oa_link_toko').insert({
      link_pendek: LS.hasil.pendek, link_asli: LS.hasil.asli.slice(0, 2000),
      nama: nama.value.trim() || null, toko: toko.value.trim() || null, teks: editor.ambil(),
    });
    simpan.disabled = false;
    if (error) {
      if (/duplicate|unique/i.test(error.message || '')) { lsToast('Link ini sudah tersimpan sebelumnya.'); LS.cari = LS.hasil.pendek; lsLoad(true); return; }
      lsToast(Team.friendly(error)); return;
    }
    LS.hasil = null; asli.value = ''; nama.value = ''; delete nama.dataset.diubah; hasil.hidden = true; editor.kosongkan();
    lsToast('Link tersimpan.', true); lsLoad(true);
  };
  return card;
}

function lsDaftar(daftar) {
  const fokus = document.activeElement?.id;
  daftar.replaceChildren();
  const bar = node('div', 'ps-bar');
  bar.appendChild(node('b', '', 'Link tersimpan'));
  const cari = node('input'); cari.id = 'lsCari'; cari.type = 'search'; cari.placeholder = 'Cari nama, toko, atau link'; cari.setAttribute('aria-label', 'Cari link tersimpan');
  cari.value = LS.cari;
  cari.addEventListener('input', () => { LS.cari = cari.value; paintLinkShopee(); });
  bar.appendChild(cari);
  daftar.appendChild(bar);
  if (!LS.data) daftar.appendChild(node('p', 'muted', 'Memuat…'));
  else if (LS.data.error) daftar.appendChild(node('p', 'muted', LS.data.error));
  else {
    const k = LS.cari.trim().toLowerCase();
    const rows = LS.data.rows.filter((r) => !k || [r.nama, r.toko, r.link_pendek, ...(r.teks || [])].join(' ').toLowerCase().includes(k));
    if (!rows.length) daftar.appendChild(node('p', 'muted', LS.data.rows.length ? 'Tidak ada yang cocok.' : 'Belum ada link tersimpan.'));
    rows.slice(0, 200).forEach((r) => {
      const row = node('div', 'lk-ref-baris');
      const kiri = node('div', 'lk-ref-isi');
      kiri.appendChild(node('b', '', r.nama || '(tanpa nama)'));
      const a = node('a', '', r.link_pendek); a.href = r.link_pendek; a.target = '_blank'; a.rel = 'noopener';
      kiri.appendChild(a);
      kiri.appendChild(node('small', 'muted', [r.toko, namaOrang(r.staff_id), new Date(r.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })].filter(Boolean).join(' · ')));
      row.appendChild(kiri);
      const s = node('button', 'primary sm', 'Salin link'); s.type = 'button'; s.onclick = () => lsSalin(r.link_pendek);
      row.appendChild(s);
      const boleh = r.staff_id === Team.uid || Team.isManager;
      if (boleh) {
        const u = node('button', 'ghost sm', LS.ubah === r.id ? 'Tutup' : (r.teks?.length ? 'Ubah teks' : '+ Teks')); u.type = 'button';
        u.onclick = () => { LS.ubah = LS.ubah === r.id ? null : r.id; paintLinkShopee(); };
        row.appendChild(u);
      }
      if (boleh) {
        const h = node('button', 'ghost sm', 'Hapus'); h.type = 'button';
        h.onclick = async () => {
          if (!confirm(`Hapus link "${r.nama || r.link_pendek}"?`)) return;
          const { error } = await Team.from('oa_link_toko').delete().eq('id', r.id);
          if (error) return lsToast(Team.friendly(error));
          lsLoad(true);
        };
        row.appendChild(h);
      }
      daftar.appendChild(row);
      if (LS.ubah === r.id) {
        const ed = lsTeksEditor(r.teks || [], () => r.nama || '');
        const kotak = node('div', 'ls-teks-kotak'); kotak.appendChild(ed.el);
        const sv = node('button', 'primary sm', 'Simpan teks'); sv.type = 'button';
        sv.onclick = async () => {
          sv.disabled = true;
          const { error } = await Team.from('oa_link_toko').update({ teks: ed.ambil() }).eq('id', r.id);
          sv.disabled = false;
          if (error) return lsToast(Team.friendly(error));
          LS.ubah = null; lsToast('Teks tersimpan.', true); lsLoad(true);
        };
        kotak.appendChild(sv);
        daftar.appendChild(kotak);
      } else if (r.teks?.length) {
        const kotak = node('div', 'ls-teks-kotak');
        r.teks.forEach((t, i) => {
          const b = node('div', 'ls-teks-item');
          const isi = node('p', 'ls-teks-isi', t);
          const c = node('button', 'primary sm', r.teks.length > 1 ? `Salin teks ${i + 1}` : 'Salin teks + link'); c.type = 'button';
          c.title = 'Menyalin teks ini beserta link-nya';
          c.onclick = () => lsSalin(lsGabung(t, r.link_pendek));
          b.append(isi, c); kotak.appendChild(b);
        });
        daftar.appendChild(kotak);
      }
    });
  }
  if (fokus === 'lsCari') { const c = $('#lsCari'); c.focus(); c.setSelectionRange(c.value.length, c.value.length); }
}
