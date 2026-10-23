/*
  Prompt per akun untuk Google Flow dan ChatGPT.
  Tombol "Prompt" di kartu akun: klik satu prompt = langsung diketik ke kolom yang sedang aktif di jendela akun
  (dan disalin ke clipboard). Setiap akun punya daftar prompt sendiri (mis. akun Flow 1 = karakter Bayu,
  akun Flow 2 = karakter lain). Disimpan bersama data akun di komputer ini.
  Format: baris "## Judul" lalu isi prompt di bawahnya (boleh beberapa baris).
*/
const PROMPT_BAWAAN = {
  flow: `## Karakter: Bayu (tukang pasang)
Pria Indonesia sekitar 35 tahun, kulit sawo matang, rambut pendek rapi, kaos polo abu-abu polos, celana kargo krem, sabuk perkakas berisi cutter, meteran, dan spatula plastik. Gerakannya cekatan dan tenang seperti tukang wallpaper berpengalaman. Tidak berbicara dan tidak menatap kamera.

## Karakter: Laras (pemilik rumah)
Perempuan Indonesia sekitar 30 tahun, hijab polos warna krem, blus putih, wajah ramah. Hanya muncul di akhir video untuk menunjukkan dinding yang sudah jadi dengan gestur tangan terbuka sambil tersenyum. Tidak berbicara.

## Aturan motif (tempel di setiap adegan)
Gunakan foto motif yang dilampirkan sebagai acuan wajib. Motif, warna, ukuran pola, dan arah pola harus sama persis dengan foto. Jangan mengubah, menambah, atau menghilangkan unsur motif. Sambungan antar lembar rapi tanpa celah dan pola menyambung.

## Adegan 1: Sebelum
Gerakan kamera gimbal halus dari kiri ke kanan. Dinding kamar polos dengan cat kusam dan sedikit noda, cahaya siang alami dari jendela, lantai keramik putih. Tanpa orang. Durasi 4 detik.

## Adegan 2: Bayu memasang
Bayu mengukur dinding dengan meteran, memotong wallpaper di meja kerja dengan cutter, lalu menempelkan lembar pertama dari atas ke bawah dan meratakannya dengan spatula plastik. Close-up tangan dan sambungan. Gerakan nyata seperti tukang profesional, tidak terburu-buru. Tidak berbicara. Motif sesuai foto acuan. Durasi 8 detik.

## Adegan 3: Hasil akhir
Wide shot ruangan yang sudah terpasang wallpaper penuh, pencahayaan hangat sore, perabot rapi. Laras masuk dari samping, menunjuk dinding dengan tangan terbuka dan tersenyum. Tidak berbicara. Kamera bergerak pelan mendekat. Durasi 5 detik.

## Label AI (tempel di caption saat posting)
Ilustrasi pemasangan dibuat dengan AI. Motif asli sesuai foto produk, hasil di rumah bisa sedikit berbeda tergantung kondisi dinding.`,
  chatgpt: `## Caption TikTok / Reels
Buatkan 3 pilihan caption TikTok untuk produk di bawah. Bahasa santai, maksimal 150 karakter, buka dengan hook yang bikin orang berhenti scroll, akhiri dengan ajakan cek keranjang kuning, tambahkan 5 hashtag yang relevan. Jangan klaim berlebihan dan jangan menulis testimoni pembeli.
Produk: [nama, ukuran, harga, keunggulan]

## Deskripsi produk marketplace
Buatkan deskripsi produk untuk Shopee dan TikTok Shop. Urutan: 1 kalimat manfaat utama, spesifikasi (ukuran, bahan, cara pasang), cocok untuk ruangan apa, isi paket, cara perawatan. Pakai poin-poin, bahasa jelas, tanpa klaim yang tidak bisa dibuktikan.
Produk: [nama, ukuran, bahan, harga]

## Balasan chat pembeli
Saya admin toko wallpaper Olelaa. Buatkan balasan yang sopan, singkat, dan ramah untuk pertanyaan pembeli di bawah. Jawab untuk chat toko saja: jangan minta nomor WhatsApp dan jangan ajak transaksi di luar aplikasi.
Pertanyaan: [tempel pertanyaan pembeli]

## Broadcast reseller
Buatkan pesan broadcast WhatsApp untuk grup reseller Olelaa, maksimal 8 baris, emoji secukupnya, ada ajakan order ke admin. Jangan menulis testimoni karangan.
Info: [stok baru / promo / motif baru]

## Ide konten mingguan
Buatkan 7 ide video pendek untuk akun toko wallpaper dan dekorasi dinding minggu ini: 3 edukasi (cara pasang, cara memilih motif, perawatan), 2 inspirasi ruangan, 2 promo. Untuk tiap ide tulis hook 1 kalimat, isi singkat, dan ajakan di akhir.

## Analisa penjualan
Ini data penjualan saya (hasil Export CSV Laporan Harian). Tolong ringkas: produk paling laku, platform dan akun paling untung, produk dengan margin paling rendah, dan 3 saran tindakan untuk minggu ini. Jangan mengarang angka yang tidak ada di data.
[tempel data]`
};

function parsePrompt(text) {
  const out = []; let cur = null;
  String(text || '').split('\n').forEach((l) => {
    const m = /^\s*##\s*(.+)$/.exec(l);
    if (m) { cur = { judul: m[1].trim(), isi: [] }; out.push(cur); return; }
    if (cur) cur.isi.push(l); else if (l.trim()) { cur = { judul: 'Prompt', isi: [l] }; out.push(cur); }
  });
  return out.map((p) => ({ judul: p.judul, isi: p.isi.join('\n').trim() })).filter((p) => p.isi);
}
const promptTeks = (a) => (a.prompts != null ? a.prompts : PROMPT_BAWAAN[a.platform] || '');

function paintPromptMenu(tm, a) {
  tm.innerHTML = '';
  const list = parsePrompt(promptTeks(a));
  const head = document.createElement('span'); head.className = 'mt';
  head.textContent = list.length ? 'Klik kolom prompt di jendela akun dulu, lalu pilih. Teks juga disalin.' : 'Belum ada prompt untuk akun ini.';
  tm.appendChild(head);
  list.forEach((p) => {
    const b = document.createElement('button'); b.className = 'tpl-cat';
    b.innerHTML = '<b></b><span></span>';
    b.querySelector('b').textContent = p.judul;
    b.querySelector('span').textContent = p.isi.length > 110 ? p.isi.slice(0, 110) + '…' : p.isi;
    b.onclick = () => { navigator.clipboard?.writeText(p.isi).catch(() => {}); window.api.type(a.id, p.isi); };
    tm.appendChild(b);
  });
  const atur = document.createElement('button'); atur.className = 'tpl-cat';
  atur.innerHTML = '<b>Atur prompt akun ini…</b>';
  atur.onclick = () => aturPrompt(a);
  tm.appendChild(atur);
}

function aturPrompt(a) {
  let d = document.getElementById('dlgPrompt');
  if (!d) { d = document.createElement('dialog'); d.id = 'dlgPrompt'; d.className = 'wide'; document.body.appendChild(d); }
  d.innerHTML = '';
  const h = document.createElement('h2'); h.textContent = 'Prompt untuk ' + a.name; d.appendChild(h);
  const p = document.createElement('p'); p.className = 'hint';
  p.textContent = 'Tulis "## Judul" lalu isi prompt di bawahnya. Contoh: satu akun Flow khusus karakter Bayu, akun lain khusus karakter lain. Disimpan di komputer ini.';
  d.appendChild(p);
  const ta = document.createElement('textarea'); ta.className = 'prompt-ta'; ta.rows = 18; ta.value = promptTeks(a); ta.setAttribute('aria-label', 'Daftar prompt');
  d.appendChild(ta);
  const row = document.createElement('div'); row.className = 'row';
  const mk = (t, c, f) => { const b = document.createElement('button'); b.type = 'button'; b.className = c; b.textContent = t; b.onclick = f; row.appendChild(b); };
  if (PROMPT_BAWAAN[a.platform]) mk('Kembalikan ke bawaan', 'ghost', () => { if (confirm('Ganti isi dengan prompt bawaan? Prompt yang kamu tulis di sini akan diganti.')) ta.value = PROMPT_BAWAAN[a.platform]; });
  mk('Batal', 'ghost', () => d.close());
  mk('Simpan', 'primary', () => {
    const acc = accounts.find((x) => x.id === a.id); if (!acc) return d.close();
    acc.prompts = ta.value.slice(0, 50000);
    save(); d.close();
  });
  d.appendChild(row);
  d.showModal(); ta.focus();
}
