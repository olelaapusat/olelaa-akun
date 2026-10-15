/*
  Contoh rencana 90 hari per orang. Owner memakai rencana industri (B2B, suplier, legalitas, relasi),
  staff memakai rencana sesuai divisinya. f = fase (1: hari 1-30, 2: 31-60, 3: 61-90),
  t = anak tangga, j = judul, l = langkah (satu per baris).
*/
const PJ_TANGGA = {
  ilmu: 'Ilmu', skill: 'Skill', komunitas: 'Komunitas', kontribusi: 'Kontribusi',
  relasi: 'Relasi', reputasi: 'Reputasi', akses: 'Akses', peluang: 'Peluang'
};
const PJ_FASE = { 1: 'Hari 1-30 · Rapikan pondasi', 2: 'Hari 31-60 · Buka pintu', 3: 'Hari 61-90 · Ubah jadi hasil' };

const PJ_CONTOH = {
  Owner: [
    { f: 1, t: 'ilmu', j: 'Cek KBLI di NIB lewat OSS', l: 'Login oss.go.id dengan akun perusahaan\nBuka data NIB, catat semua KBLI yang terdaftar\nCocokkan dengan yang dijual: wallpaper, panel, moulding, jasa pasang\nCatat KBLI yang kurang, tanyakan ke konsultan saat konsultasi pajak' },
    { f: 1, t: 'ilmu', j: 'Konsultasi pajak 1 jam', l: 'Cari konsultan pajak lewat rekomendasi HIPMI/Kadin atau kenalan\nSiapkan: omzet setahun terakhir, status PT, laporan yang sudah dilapor\nTanyakan: skema pajak PT sekarang, kapan berakhir, kapan wajib PKP, syarat untuk tender\nCatat jadwal lapor bulanan & tahunan, masukkan ke kalender' },
    { f: 1, t: 'skill', j: 'Buat daftar suplier lengkap', l: 'Buka tab Suplier di Peta Jalan\nIsi semua suplier utama: produk, harga, termin bayar, kontak\nTandai produk yang hanya punya 1 suplier (risiko)\nTetapkan target: 2 suplier untuk setiap produk utama' },
    { f: 1, t: 'skill', j: 'Buat katalog B2B 1 halaman', l: 'Pilih 10 produk paling cocok untuk proyek (kantor, hotel, rumah)\nTulis harga proyek (minimum order) dan waktu kirim\nMinta tim konten mendesain 1 halaman PDF\nSimpan di HP supaya bisa dikirim kapan saja' },
    { f: 1, t: 'reputasi', j: 'Rapikan Google Business Profile & LinkedIn', l: 'Google Business: alamat, jam buka, 10 foto stok & showroom, nomor telepon kantor\nLinkedIn pribadi: foto, judul (Pemilik PT Pusat Interior Indonesia), ringkasan usaha\nMinta 5 pelanggan B2B asli memberi ulasan (tanpa ulasan palsu)' },
    { f: 1, t: 'kontribusi', j: 'Mulai catatan belajar mingguan', l: 'Isi tab Catatan mingguan setiap Sabtu\nTulis 1 hal yang dipelajari minggu ini dan dari mana\nPilih 1 catatan per bulan untuk dijadikan tulisan LinkedIn' },
    { f: 2, t: 'relasi', j: 'Kirim sampel + katalog ke 10 desainer/arsitek', l: 'Cari desainer interior di Instagram & komunitas (Pasuruan, Malang, Surabaya)\nCatat di tab Relasi dengan kategori Desainer\nKirim pesan pembuka + katalog, tawarkan 3 sampel gratis\nAtur follow up 7 hari setelah sampel diterima' },
    { f: 2, t: 'akses', j: 'Hubungi 20 institusi (hotel, kantor, sekolah)', l: 'Buat daftar 20 institusi di Pasuruan-Malang\nTelepon bagian purchasing/umum, tanyakan rencana renovasi\nKirim penawaran resmi lewat Dokumen Penjualan\nCatat semua di tab Relasi dengan status dan tanggal follow up' },
    { f: 2, t: 'komunitas', j: 'Gabung 2 komunitas dan datang ke acaranya', l: 'Pilih 1 komunitas pengusaha (HIPMI/Kadin daerah) dan 1 komunitas desain/kontraktor\nDatang ke minimal 2 acara\nKenalan dengan 5 orang tiap acara, catat di tab Relasi' },
    { f: 2, t: 'skill', j: 'Minta penawaran ke 2 suplier baru', l: 'Pilih produk terlaris\nCari 2 suplier baru (pameran, marketplace B2B, rekomendasi)\nBandingkan harga, kualitas sampel, termin bayar dengan suplier lama\nCatat hasilnya di tab Suplier sebagai Calon' },
    { f: 2, t: 'reputasi', j: 'Tulis 4 tulisan LinkedIn', l: 'Ambil dari catatan belajar mingguan\nTema: proyek, ilmu material, cara membangun sistem, catatan belajar\nTanpa angka keuangan rinci dan tanpa data pelanggan' },
    { f: 3, t: 'peluang', j: 'Tutup minimal 2 order B2B baru', l: 'Follow up semua relasi berstatus Penawaran\nTawarkan kunjungan atau sampel tambahan\nBuat invoice & surat jalan lewat Dokumen Penjualan\nUbah status relasi jadi Deal' },
    { f: 3, t: 'kontribusi', j: 'Jadi narasumber 15 menit di acara komunitas', l: 'Tema: membangun sistem usaha tanpa programmer\nSiapkan 5 slide sederhana dari pengalaman sendiri\nBagikan template SOP sebagai hadiah untuk peserta' },
    { f: 3, t: 'relasi', j: 'Temukan 1 mentor manusia', l: 'Pilih pemilik usaha 1-2 langkah di depan (bidang interior/bahan bangunan)\nMinta waktu 20 menit, datang dengan 1 pertanyaan spesifik\nKalau cocok, minta bertemu sebulan sekali' },
    { f: 3, t: 'ilmu', j: 'Evaluasi margin B2B vs marketplace', l: 'Minta staff Keuangan membuat perbandingan 3 bulan\nBandingkan: margin, lama dibayar, biaya layanan\nPutuskan porsi waktu dan modal untuk 3 bulan berikutnya' }
  ],
  HRD: [
    { f: 1, t: 'skill', j: 'Data skill semua staff', l: 'Buat tabel: nama, divisi, skill yang sudah bisa, skill yang ingin dipelajari\nTanyakan langsung ke setiap staff (5 menit per orang)\nSerahkan ke Owner sebagai dasar rencana belajar' },
    { f: 1, t: 'kontribusi', j: 'Jadwalkan jam belajar mingguan tim', l: 'Tetapkan Jumat 45 menit untuk belajar bersama\nSiapkan topik bergilir: Excel, pengetahuan produk, layanan pelanggan\nCatat kehadiran di Tugas harian' },
    { f: 1, t: 'ilmu', j: 'Pelajari aturan dasar ketenagakerjaan', l: 'Pelajari: kontrak kerja, jam kerja, lembur, cuti, BPJS\nGunakan sumber resmi Kemnaker / BPJS\nTulis ringkasan 1 halaman, tanyakan hal yang belum jelas ke Owner' },
    { f: 2, t: 'kontribusi', j: 'Buat program kakak asuh', l: 'Pasangkan staff senior dengan staff baru\nSenior mengajari 1 pekerjaan per minggu\nCatat hasilnya di catatan mingguan masing-masing' },
    { f: 2, t: 'skill', j: 'Pastikan semua staff mengisi catatan mingguan', l: 'Setiap Sabtu siang cek tab Rekap tim\nIngatkan yang belum mengisi\nLaporkan ke Owner siapa yang rajin dan siapa yang perlu dibantu' },
    { f: 3, t: 'peluang', j: 'Usulkan penghargaan untuk staff yang berkembang', l: 'Lihat progres rencana 90 hari setiap staff\nPilih 2 staff dengan kemajuan terbaik\nUsulkan bentuk penghargaan ke Owner (bonus kecil, pelatihan, atau sertifikat)' }
  ],
  Admin: [
    { f: 1, t: 'skill', j: 'Rapikan arsip dokumen B2B', l: 'Pastikan semua penawaran, invoice, surat jalan B2B dibuat di Dokumen Penjualan\nCek dokumen lama yang masih di kertas, catat nomor dan pelanggannya\nIsi No. PO untuk pelanggan yang memakai PO' },
    { f: 1, t: 'skill', j: 'Kuasai Excel dasar', l: 'Belajar: SUM, SUMIFS, VLOOKUP/XLOOKUP, filter, pivot table\nLatihan: rekap invoice bulan lalu per pelanggan\nTunjukkan hasilnya ke Owner' },
    { f: 1, t: 'ilmu', j: 'Kelola daftar suplier', l: 'Bantu Owner mengisi tab Suplier: kontak, termin, harga terakhir\nPerbarui harga setiap ada pembelian\nTandai suplier cadangan' },
    { f: 2, t: 'relasi', j: 'Follow up penawaran yang belum dijawab', l: 'Setiap Senin cek penawaran berstatus Terkirim lebih dari 7 hari\nTelepon atau WA ke kontak perusahaan (bukan pembeli marketplace)\nCatat hasilnya di tab Relasi dan perbarui tanggal follow up' },
    { f: 2, t: 'skill', j: 'Buat template surat B2B', l: 'Template: surat penawaran, surat konfirmasi pesanan, surat tagihan\nSimpan di satu folder yang bisa diakses tim\nMinta Owner memeriksa isinya' },
    { f: 3, t: 'peluang', j: 'Laporan piutang B2B mingguan', l: 'Daftar invoice belum lunas: pelanggan, nilai, jatuh tempo\nKirim ke Owner setiap Senin\nTandai yang lewat jatuh tempo lebih dari 14 hari' }
  ],
  Gudang: [
    { f: 1, t: 'ilmu', j: 'Catat lama pengiriman dari suplier', l: 'Setiap barang datang, catat: tanggal pesan, tanggal datang, suplier\nHitung rata-rata hari per suplier setiap akhir bulan\nLaporkan ke Owner suplier yang paling sering terlambat' },
    { f: 1, t: 'skill', j: 'Ukur waktu proses 1 pesanan', l: 'Pilih 10 pesanan acak dalam seminggu\nCatat waktu dari mulai ambil barang sampai paket siap\nCari langkah yang paling lama dan usulkan perbaikan' },
    { f: 2, t: 'akses', j: 'Siapkan 10 paket sampel material', l: 'Potong sampel ukuran A4 untuk 10 motif terlaris\nTempel label: nama motif, kode, bahan\nSimpan rapi, siap dikirim ke desainer/kontraktor' },
    { f: 2, t: 'skill', j: 'Belajar Excel untuk stok', l: 'Rekap stok keluar mingguan per motif\nBuat grafik 5 motif paling cepat habis\nBandingkan dengan data di OlelaaGudang' },
    { f: 3, t: 'kontribusi', j: 'Usulkan perbaikan tata letak gudang', l: 'Gambar denah gudang sekarang\nTandai barang yang paling sering diambil\nUsulkan posisi baru supaya jalan lebih pendek, diskusikan dengan Ketua' }
  ],
  Konten: [
    { f: 1, t: 'reputasi', j: 'Buat 4 konten proyek terpasang', l: 'Minta izin pelanggan sebelum memotret proyeknya\nAmbil foto/video sebelum dan sesudah\nTulis: masalah, material yang dipakai, hasil\nTanpa testimoni karangan' },
    { f: 1, t: 'skill', j: 'Desain katalog B2B 1 halaman', l: 'Ambil daftar produk & harga proyek dari Owner\nDesain rapi, mudah dibaca di HP\nSimpan versi PDF dan gambar' },
    { f: 2, t: 'ilmu', j: 'Buat seri edukasi material', l: 'Topik: wallpaper vs wallpanel, cara pilih untuk ruang lembap, cara pasang\n1 konten per minggu\nCatat pertanyaan yang muncul di komentar untuk konten berikutnya' },
    { f: 2, t: 'reputasi', j: 'Isi foto Google Business Profile', l: 'Upload foto stok, showroom, dan proyek (yang sudah diizinkan)\nPerbarui setiap bulan' },
    { f: 3, t: 'skill', j: 'Belajar membaca angka konten', l: 'Pelajari: tayangan, CTR, klik ke toko, pesanan\nBandingkan 5 konten terbaik dan 5 terburuk bulan ini\nTulis 3 pelajaran di catatan mingguan' }
  ],
  CS: [
    { f: 1, t: 'ilmu', j: 'Kuasai spesifikasi semua produk', l: 'Hafalkan: ukuran, bahan, cara pasang, ketahanan air untuk 10 produk terlaris\nBuat contekan 1 halaman\nUji diri: jawab 10 pertanyaan tanpa melihat contekan' },
    { f: 1, t: 'skill', j: 'Kumpulkan 10 pertanyaan pembeli tersering', l: 'Catat pertanyaan yang paling sering di chat toko\nTulis jawaban terbaik untuk masing-masing\nMasukkan ke Template balasan' },
    { f: 2, t: 'skill', j: 'Latihan menjelaskan produk untuk proyek', l: 'Belajar menghitung kebutuhan roll untuk ukuran dinding\nLatihan menjelaskan harga proyek dengan Owner/Ketua\nLayani pertanyaan proyek di chat toko resmi, tidak memindahkan pembeli marketplace ke WA' },
    { f: 2, t: 'skill', j: 'Jaga skor chat di atas 90%', l: 'Cek angka Performa chat toko setiap pagi\nBalas chat lama dulu\nLaporkan ke Ketua kalau angka turun' },
    { f: 3, t: 'kontribusi', j: 'Usulkan perbaikan dari keluhan pembeli', l: 'Rekap keluhan 1 bulan: rusak, salah kirim, lama\nUsulkan 3 perbaikan ke Owner\nCatat di catatan mingguan' }
  ],
  Keuangan: [
    { f: 1, t: 'skill', j: 'Kuasai laporan dasar', l: 'Pahami beda laba rugi, neraca, dan arus kas\nBaca laporan bulanan di OlelaaKeuangan\nJelaskan ke Owner dalam 5 kalimat: untung berapa, kas berapa, apa yang perlu diwaspadai' },
    { f: 1, t: 'ilmu', j: 'Jadwal pajak bulanan & tahunan', l: 'Catat semua jadwal setor dan lapor pajak perusahaan\nKonfirmasi ke konsultan pajak\nBuat pengingat 5 hari sebelum batas waktu' },
    { f: 2, t: 'skill', j: 'Daftar piutang B2B & jatuh tempo', l: 'Ambil dari invoice di Dokumen Penjualan\nUrutkan dari jatuh tempo terdekat\nKirim ke Owner setiap Senin' },
    { f: 2, t: 'skill', j: 'Bandingkan harga suplier', l: 'Pakai tab Suplier\nHitung selisih harga suplier lama vs calon suplier\nHitung pengaruhnya ke HPP dan margin' },
    { f: 3, t: 'peluang', j: 'Perbandingan margin B2B vs marketplace', l: 'Ambil 3 bulan data\nHitung: margin kotor, potongan platform, lama uang masuk\nSajikan dalam 1 tabel untuk keputusan Owner' },
    { f: 3, t: 'ilmu', j: 'Proyeksi arus kas 3 bulan', l: 'Perkirakan uang masuk (penjualan, piutang) dan keluar (suplier, gaji, iklan, pajak)\nTandai bulan yang kasnya tipis\nDiskusikan dengan Owner' }
  ],
  Lainnya: [
    { f: 1, t: 'skill', j: 'Pilih 1 skill untuk dikuasai 90 hari', l: 'Pilih dari: Excel, pengetahuan produk, desain, administrasi, penjualan\nDiskusikan dengan Ketua\nTulis targetnya di catatan mingguan' },
    { f: 1, t: 'ilmu', j: 'Pahami alur kerja usaha', l: 'Ikuti alur 1 pesanan dari chat sampai dikirim\nCatat siapa mengerjakan apa\nTanyakan bagian yang belum dipahami' },
    { f: 2, t: 'skill', j: 'Latihan skill pilihan 3x seminggu', l: 'Latihan minimal 30 menit\nCatat kemajuan di catatan mingguan' },
    { f: 3, t: 'kontribusi', j: 'Ajarkan 1 hal ke rekan kerja', l: 'Pilih hal yang sudah dikuasai\nAjarkan dalam 15 menit saat jam belajar Jumat' }
  ]
};
