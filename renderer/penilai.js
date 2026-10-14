/*
  Tim penilai naskah: lima "orang" yang membaca naskah dari sudut pandang berbeda.
  Semua pemeriksaan pakai aturan sederhana di aplikasi ini sendiri (tanpa AI berbayar, tanpa internet).
  Hasilnya saran, bukan larangan: Owner tetap yang memutuskan.
*/
const PN_KATA = (t) => (t.toLowerCase().match(/[a-z0-9À-ɏ]+/g) || []);
const PN_ADA = (t, list) => list.some((k) => (k instanceof RegExp ? k.test(t) : t.includes(k)));
const PN_PEMICU = ['?', 'jangan', 'stop', 'rahasia', 'ternyata', 'sebelum', 'sesudah', 'cuma', 'hanya', 'gampang', 'mudah', 'murah', 'hemat',
  'kamu', 'kalian', 'siapa', 'kenapa', 'gimana', 'bagaimana', 'coba', 'lihat', 'nyesel', 'wajib', 'salah', 'trik', 'tips', /\d/];
const PN_SALAM = /^(halo|hai|hallo|hi|assalamu|selamat (pagi|siang|sore|malam)|guys|hey|permisi)\b/i;

function pnCek(d, semua) {
  const hook = d.hook || '', isi = d.isi || '', cta = d.cta || '', cap = d.caption || '';
  const low = `${d.judul} ${hook} ${isi} ${cta} ${cap}`.toLowerCase();
  const hookKata = PN_KATA(hook).length, isiKata = PN_KATA(isi).length;
  const baris = isi.split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const kalimat = isi.split(/[.!?\n]+/).map((x) => PN_KATA(x).length).filter(Boolean);
  const rataKalimat = kalimat.length ? kalimat.reduce((a, b) => a + b, 0) / kalimat.length : 0;
  const tags = (cap.match(/#[\p{L}\p{N}_]+/gu) || []).length;
  const plat = d.platform;
  const res = [];

  // 1. Penonton sekilas: berhenti scroll atau tidak dalam 3 detik
  res.push({ nama: 'Penonton sekilas', peran: 'Lagi scroll cepat, cuma kasih 3 detik', cek: [
    hook ? (hookKata <= 14 ? [true, `Hook pendek (${hookKata} kata), cepat ditangkap.`] : [false, `Hook ${hookKata} kata. Potong jadi maksimal 12-14 kata supaya terbaca dalam 3 detik.`]) : [false, 'Hook masih kosong. Tanpa hook, penonton langsung lewat.'],
    hook && PN_SALAM.test(hook.trim()) ? [false, 'Hook dibuka dengan salam. Langsung ke masalah atau hasil, salamnya taruh setelahnya atau buang.'] : [true, 'Tidak dibuka dengan salam basa-basi.'],
    hook && PN_ADA(hook.toLowerCase(), PN_PEMICU) ? [true, 'Hook punya pemancing (pertanyaan, angka, atau kata seperti "ternyata", "jangan").'] : [false, 'Hook kurang memancing. Coba pakai pertanyaan, angka, atau sebelum-sesudah.'],
    /(^|\n)\s*0\s*[-–]\s*\d+\s*(detik|dtk|s)\b/i.test(isi) || /sebelum|before/i.test(isi.slice(0, 200)) ? [true, 'Adegan pembuka sudah ditulis jelas.'] : [false, 'Tulis adegan 0-3 detik pertama (apa yang terlihat di layar) supaya editor tahu visual pembukanya.']
  ] });

  // 2. Pembeli awam: paham atau bingung
  res.push({ nama: 'Pembeli awam', peran: 'Belum pernah pakai produknya', cek: [
    isiKata >= 30 ? [true, `Isi cukup lengkap (${isiKata} kata).`] : [false, `Isi baru ${isiKata} kata. Jelaskan apa produknya, cara pakai, dan hasilnya.`],
    baris.length >= 3 ? [true, `Isi dibagi ${baris.length} bagian/adegan, mudah diikuti.`] : [false, 'Bagi isi jadi beberapa baris adegan (misalnya per detik) supaya mudah diikuti.'],
    !kalimat.length || rataKalimat <= 18 ? [true, 'Kalimat pendek-pendek, enak didengar.'] : [false, `Rata-rata kalimat ${Math.round(rataKalimat)} kata. Pecah kalimat panjang supaya tidak bikin bingung.`],
    cta && PN_ADA(cta.toLowerCase(), ['klik', 'cek', 'komen', 'beli', 'checkout', 'order', 'pesan', 'dm', 'chat', 'simpan', 'save', 'follow', 'keranjang', 'link', 'kunjungi', 'tanya']) ? [true, 'CTA menyuruh satu tindakan yang jelas.'] : [false, cta ? 'CTA belum berisi kata kerja yang jelas (klik, cek, komen, checkout, dll.).' : 'CTA masih kosong. Penonton perlu tahu harus ngapain setelah nonton.']
  ] });

  // 3. Pembeli hemat: worth it atau tidak
  res.push({ nama: 'Pembeli hemat', peran: 'Selalu tanya "harganya berapa, worth it nggak?"', cek: [
    PN_ADA(low, ['harga', 'rp', 'ribu', 'rb', 'murah', 'hemat', 'diskon', 'promo', 'potongan', 'gratis ongkir', 'cashback', 'voucher', 'flash sale']) ? [true, 'Ada info harga atau promo.'] : [false, 'Tidak ada info harga/promo. Sebut kisaran harga atau keuntungan hemat (misalnya "tanpa tukang").'],
    PN_ADA(low, ['awet', 'tahan', 'anti', 'garansi', 'kuat', 'tebal', 'waterproof', 'tidak luntur', 'nggak luntur', 'bisa dicopot', 'lepas pasang', 'bekas', 'tanpa lem', 'tanpa tukang', 'sendiri']) ? [true, 'Ada alasan barang ini sepadan (awet, tahan, bisa pasang sendiri, dll.).'] : [false, 'Belum ada alasan "sepadan". Sebut daya tahan, bahan, atau bisa dipasang sendiri.'],
    PN_ADA(low, ['ukuran', 'cm', 'meter', ' m ', 'roll', 'lembar', 'pcs', 'set', 'luas']) ? [true, 'Ada ukuran/isi paket, pembeli bisa hitung kebutuhan.'] : [false, 'Sebut ukuran atau isi paket supaya pembeli bisa hitung berapa yang perlu dibeli.']
  ] });

  // 4. Penjual saingan: mudah ditiru atau diserang?
  const hookSet = new Set(PN_KATA(hook));
  const mirip = hookSet.size >= 3 ? semua.filter((n) => n.id !== d.id && n.hook).map((n) => {
    const b = new Set(PN_KATA(n.hook)); const sama = [...hookSet].filter((k) => b.has(k)).length;
    return { n, skor: sama / Math.max(hookSet.size, b.size) };
  }).filter((x) => x.skor >= 0.6).sort((a, b) => b.skor - a.skor) : [];
  const lebay = low.match(/paling murah se|termurah|terbaik se|nomor 1|no\.? ?1|100 ?%|dijamin (pasti|100)|satu-satunya/);
  res.push({ nama: 'Penjual saingan', peran: 'Cari celah buat menjatuhkan atau meniru', cek: [
    mirip.length ? [false, `Hook mirip naskah "${mirip[0].n.judul}". Ganti sudut pandangnya supaya feed tidak terasa berulang.`] : [true, 'Hook tidak mengulang naskah lain di bank.'],
    lebay ? [false, `Klaim "${lebay[0]}" gampang diserang saingan dan bisa melanggar aturan iklan. Ganti dengan bukti (hasil, ukuran, testimoni asli).`] : [true, 'Tidak ada klaim berlebihan yang mudah diserang.'],
    PN_ADA(low, ['olelaa', 'kami', 'toko kami', 'khas', 'beda', 'eksklusif', 'desain sendiri', 'produksi sendiri', 'custom', 'original', 'ori']) || (d.akun_nama && low.includes(d.akun_nama.toLowerCase())) ? [true, 'Ada pembeda/brand yang disebut.'] : [false, 'Belum ada pembeda. Sebut apa yang hanya ada di toko ini (desain, custom, produksi sendiri).']
  ] });

  // 5. Admin platform: aman dari pelanggaran?
  const kontak = /(\+62|\b08)\d{7,}|wa\.me|whatsapp|\bwa\b|transfer langsung|beli di luar|di luar (aplikasi|shopee|tiktok)|https?:\/\//i.test(`${isi} ${cta} ${cap}`);
  const ctaPas = { TikTok: ['keranjang', 'checkout', 'klik', 'follow', 'komen', 'simpan', 'link'], Shopee: ['keranjang', 'checkout', 'klik', 'ikuti', 'follow', 'voucher', 'komen'],
    Instagram: ['bio', 'dm', 'link', 'save', 'simpan', 'follow', 'komen', 'share'], Facebook: ['komen', 'pesan', 'messenger', 'bagikan', 'share', 'klik', 'link'], YouTube: ['subscribe', 'komen', 'like', 'link', 'deskripsi', 'klik'] }[plat] || [];
  res.push({ nama: 'Admin platform', peran: `Moderator ${plat}`, cek: [
    kontak && /TikTok|Shopee/.test(plat) ? [false, `Ada nomor/WA/link luar. ${plat} bisa menurunkan jangkauan atau menahan video. Arahkan ke keranjang/chat di aplikasi.`] : [true, 'Tidak mengarahkan transaksi ke luar aplikasi.'],
    tags > 10 ? [false, `${tags} hashtag terlalu banyak. Pakai 3-6 yang relevan.`] : tags === 0 && cap ? [false, 'Caption belum ada hashtag. Tambah 3-6 hashtag yang relevan.'] : [true, tags ? `${tags} hashtag, jumlahnya wajar.` : 'Caption opsional, boleh kosong.'],
    !cta || PN_ADA(cta.toLowerCase(), ctaPas) ? [true, `CTA cocok dengan cara kerja ${plat}.`] : [false, `CTA kurang cocok untuk ${plat}. Contoh kata yang pas: ${ctaPas.slice(0, 3).join(', ')}.`]
  ] });

  return res.map((p) => ({ ...p, lolos: p.cek.every(([ok]) => ok), nilai: p.cek.filter(([ok]) => ok).length }));
}

function pnTampil(d) {
  const box = $('#nNilai');
  const hasil = pnCek(d, kState.naskah || []);
  const total = hasil.reduce((n, p) => n + p.cek.length, 0), ok = hasil.reduce((n, p) => n + p.nilai, 0);
  box.innerHTML = '';
  box.hidden = false;
  const h = node('div', 'k-nilai-h');
  h.appendChild(node('b', '', `Tim penilai: ${hasil.filter((p) => p.lolos).length} dari 5 setuju · ${Math.round(ok / total * 100)}% poin terpenuhi`));
  const x = node('button', 'ghost sm', 'Tutup'); x.type = 'button'; x.onclick = () => { box.hidden = true; };
  h.appendChild(x);
  box.appendChild(h);
  const grid = node('div', 'k-nilai-grid');
  hasil.forEach((p) => {
    const c = node('div', 'k-persona ' + (p.lolos ? 'lolos' : 'perbaiki'));
    const t = node('div', 'k-persona-h');
    t.appendChild(node('b', '', p.nama));
    t.appendChild(node('span', 'k-verdict', p.lolos ? 'Lolos' : 'Perlu diperbaiki'));
    c.appendChild(t);
    c.appendChild(node('small', '', p.peran));
    const ul = node('ul');
    p.cek.forEach(([good, msg]) => ul.appendChild(node('li', good ? 'ok' : 'no', msg)));
    c.appendChild(ul);
    grid.appendChild(c);
  });
  box.appendChild(grid);
  box.appendChild(node('p', 'hint', 'Penilaian memakai aturan tetap di aplikasi (tanpa AI). Anggap sebagai masukan, keputusan tetap di Owner.'));
}

$('#nPeriksa').onclick = () => {
  const d = formData();
  if (!d.hook && !d.isi && !d.cta) { kErr('nErr', 'Tulis hook, isi, atau CTA dulu sebelum diperiksa.'); return; }
  kErr('nErr', '');
  pnTampil({ ...d, id: kState.nId });
  $('#nNilai').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};
formNaskah.addEventListener('input', () => { const b = $('#nNilai'); if (!b.hidden) b.classList.add('basi'); });
$('#nPeriksa').addEventListener('click', () => $('#nNilai').classList.remove('basi'));
