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

/*
  Rencana 90 hari per PERAN (dipilih Owner per orang di Rekap tim):
  Owner operasional, Admin utama & broadcast, Admin kedua, Konten kreator.
  Tugas tanpa divisi sendiri (purchasing, keuangan harian, piutang, pajak) dibagi:
  - Purchasing: Admin kedua cek stok tipis -> Admin utama buat draf PO -> Owner setujui & negosiasi.
  - Keuangan harian: Admin kedua; tinjauan mingguan, pajak, legal: Owner.
  - Broadcast reseller & afiliasi: Admin utama (cadangan: Admin kedua). Hanya ke grup yang memang bergabung,
    tidak pernah ke pembeli marketplace.
*/
Object.assign(PJ_CONTOH, {
  'Owner operasional': [
    { f: 1, t: 'skill', j: 'Rapat mingguan 30 menit dengan tim', l: 'Setiap Senin pagi, 30 menit, bersama admin utama, admin kedua, dan konten kreator\nBahas: omzet minggu lalu, stok tipis, rencana konten, kendala\nTulis 3 keputusan dan siapa yang mengerjakan di catatan mingguan\nCek Rekap tim di Peta Jalan: siapa yang tertinggal' },
    { f: 1, t: 'skill', j: 'Jalankan alur pembelian 3 langkah', l: 'Senin & Kamis: admin kedua kirim daftar stok tipis dari OlelaaGudang\nAdmin utama membuat draf PO ke suplier (produk, jumlah, harga terakhir)\nKamu menyetujui atau mengubah draf, lalu negosiasi harga/termin bila perlu\nAdmin utama mengirim PO dan mencatat tanggal datang di tab Suplier' },
    { f: 1, t: 'ilmu', j: 'Tetapkan batas uang keluar', l: 'Tulis aturan: pembelian di atas batas tertentu wajib persetujuan Owner\nSemua pembayaran lewat rekening usaha, bukti disimpan di Keuangan\nTetapkan batas iklan harian per toko\nBagikan aturannya ke kedua admin' },
    { f: 1, t: 'peluang', j: 'Siapkan kampanye 11.11 dan 12.12', l: 'Pilih 10 produk andalan dengan stok cukup\nTentukan harga promo yang masih untung (cek HPP di Keuangan)\nTetapkan anggaran iklan dan batas ROAS, matikan iklan yang rugi\nMinta konten kreator membuat video produk andalan, admin utama menyiapkan broadcast reseller' },
    { f: 1, t: 'skill', j: 'Tinjau angka keuangan tiap Jumat', l: 'Buka OlelaaKeuangan: omzet, HPP, laba bersih, kas\nBaca laporan piutang dari admin kedua\nCatat 1 hal yang perlu diperbaiki minggu depan' },
    { f: 2, t: 'relasi', j: 'Negosiasi ulang 3 suplier utama', l: 'Ambil data pembelian 3 bulan dari tab Suplier\nMinta harga volume atau termin bayar lebih panjang\nBandingkan dengan penawaran calon suplier\nCatat hasilnya, perbarui harga di tab Suplier' },
    { f: 2, t: 'kontribusi', j: 'Obrolan 1-1 dengan setiap staff', l: '15 menit per orang\nTanyakan: apa yang lancar, apa yang menghambat, apa yang ingin dipelajari\nCek kemajuan rencana 90 hari masing-masing\nTanggapi catatan mingguan mereka' },
    { f: 2, t: 'peluang', j: 'Rencana stok Ramadan & Lebaran 2027', l: 'Musim renovasi biasanya naik menjelang Lebaran\nMinta admin kedua merekap penjualan per motif pada musim yang sama tahun lalu\nTentukan motif dan jumlah yang dipesan, pesan paling lambat awal Januari\nHitung modal yang dibutuhkan dan sumbernya' },
    { f: 2, t: 'ilmu', j: 'Proyeksi arus kas 3 bulan', l: 'Bersama admin kedua: uang masuk (penjualan, piutang) dan keluar (suplier, gaji, iklan, pajak)\nTandai bulan yang kasnya tipis\nPutuskan pembelian mana yang bisa ditunda' },
    { f: 3, t: 'skill', j: 'Serahkan PO rutin ke admin utama', l: 'Kalau 60 hari alur pembelian lancar, admin utama boleh mengirim PO rutin di bawah batas tanpa menunggu\nKamu tetap memegang suplier baru, negosiasi, dan pembelian besar\nCek ulang tiap akhir bulan' },
    { f: 3, t: 'peluang', j: 'Putuskan posisi berikutnya yang dibutuhkan', l: 'Lihat pekerjaan yang paling sering menumpuk (purchasing, gudang, CS, keuangan)\nTulis jobdesk 1 halaman untuk posisi itu\nHitung biaya per bulan dan dampaknya ke omzet/waktu' },
    { f: 3, t: 'kontribusi', j: 'Evaluasi 90 hari dan target kuartal berikutnya', l: 'Bandingkan omzet, laba, dan kecepatan kirim sebelum dan sesudah 90 hari\nPilih 3 hal yang dilanjutkan dan 1 yang dihentikan\nBuat rencana 90 hari berikutnya untuk setiap orang' }
  ],
  'Admin utama & broadcast': [
    { f: 1, t: 'skill', j: 'Pegang alur pesanan harian semua toko', l: 'Pagi dan siang: cek pesanan baru di semua toko\nPastikan semua pesanan diproses sebelum batas kirim\nCatat kendala (stok kosong, alamat tidak jelas) dan selesaikan lewat chat toko\nLaporkan pesanan bermasalah ke Owner sebelum jam pulang' },
    { f: 1, t: 'skill', j: 'Buat kalender broadcast reseller & afiliasi', l: 'Hanya untuk 2 grup WhatsApp reseller dan afiliasi yang memang bergabung\nSenin: stok ready & motif baru. Rabu: tips jualan + bahan konten dari konten kreator. Jumat: promo/challenge\nSiapkan 3 template pesan, minta Owner menyetujui\nJangan pernah kirim ke pembeli marketplace di luar aplikasi toko' },
    { f: 1, t: 'skill', j: 'Buat draf PO pembelian ke suplier', l: 'Senin & Kamis terima daftar stok tipis dari admin kedua\nBuat draf PO: produk, jumlah, harga terakhir, suplier\nKirim ke Owner untuk disetujui\nSetelah disetujui, kirim ke suplier dan catat tanggal pesan & tanggal datang di tab Suplier' },
    { f: 1, t: 'ilmu', j: 'Kuasai Dokumen Penjualan', l: 'Latihan buat penawaran, invoice, surat jalan, dan isi No. PO\nCetak lewat aplikasi PDF di printer dot matrix\nPastikan semua pesanan B2B punya dokumen resmi' },
    { f: 1, t: 'peluang', j: 'Broadcast kampanye 11.11 & 12.12', l: 'Kumpulkan foto/video dari konten kreator dan harga reseller dari Owner\nJadwal kirim: H-3, H-1, dan hari H\nCatat pesanan reseller 3 hari setelah tiap broadcast' },
    { f: 2, t: 'relasi', j: 'Rapikan daftar reseller aktif', l: 'Data: nama, kota, produk yang sering diambil, tanggal order terakhir\nTandai yang tidak order lebih dari 30 hari\nSapa mereka di grup atau chat pribadi (reseller yang sudah jadi kontak usaha)\nCatat kontak usaha penting di tab Relasi' },
    { f: 2, t: 'skill', j: 'Ukur hasil setiap broadcast', l: 'Catat: tanggal, isi, jumlah order reseller 3 hari sesudahnya\nBandingkan broadcast mana yang paling berhasil\nUlangi format yang berhasil, hentikan yang tidak' },
    { f: 2, t: 'relasi', j: 'Follow up penawaran B2B tiap Senin', l: 'Cek penawaran yang dikirim lebih dari 7 hari dan belum dijawab\nHubungi kontak perusahaan (bukan pembeli marketplace)\nPerbarui status dan tanggal follow up di tab Relasi' },
    { f: 2, t: 'kontribusi', j: 'Tulis SOP harian admin utama', l: 'Tulis urutan kerja dari pagi sampai pulang\nSertakan template pesan dan cara membuat PO\nSerahkan ke admin kedua sebagai cadangan saat kamu libur' },
    { f: 3, t: 'peluang', j: 'Program PO Ramadan untuk reseller', l: 'Susun daftar stok Ramadan dan harga grosir bersama Owner\nUmumkan di grup: pesan lebih awal supaya stok aman\nRekap pesanan masuk dan kirim ke Owner tiap Jumat' },
    { f: 3, t: 'skill', j: 'Pegang PO rutin di bawah batas', l: 'Setelah disetujui Owner, kirim PO rutin sendiri tanpa menunggu\nTetap laporkan semua PO di rapat Senin\nPembelian besar dan suplier baru tetap lewat Owner' },
    { f: 3, t: 'kontribusi', j: 'Latih admin kedua jadi cadangan', l: 'Ajarkan broadcast dan PO selama 2 minggu\nBiarkan admin kedua menjalankan 1 hari penuh, kamu mengawasi\nCatat yang masih perlu dilatih' }
  ],
  'Admin kedua': [
    { f: 1, t: 'skill', j: 'Jaga chat toko dan performa chat', l: 'Cek chat semua toko pagi, siang, sore\nBalas chat lama dulu, pakai Template balasan\nJaga skor chat di atas 90%\nLaporkan pertanyaan yang belum ada jawabannya' },
    { f: 1, t: 'skill', j: 'Cek stok tipis Senin & Kamis', l: 'Buka OlelaaGudang, cari motif yang stoknya di bawah batas\nBuat daftar: motif, sisa stok, rata-rata keluar per minggu\nKirim ke admin utama untuk dibuatkan draf PO' },
    { f: 1, t: 'skill', j: 'Pastikan laporan harian Keuangan lengkap', l: 'Setiap sore cek Transaksi dari Gudang sudah dikonfirmasi\nCocokkan dengan pesanan yang dikirim hari itu\nLaporkan selisih ke Owner, jangan diubah sendiri' },
    { f: 1, t: 'ilmu', j: 'Kuasai Excel dasar', l: 'Belajar: SUM, SUMIFS, XLOOKUP, filter, pivot table\nLatihan: rekap penjualan bulan lalu per motif\nTunjukkan hasilnya ke Owner' },
    { f: 1, t: 'skill', j: 'Rapikan listing produk', l: 'Cek judul, foto, ukuran, dan stok di semua toko\nPerbaiki 5 listing per hari, mulai dari produk terlaris\nPastikan stok di semua toko sama dengan OlelaaGudang' },
    { f: 2, t: 'skill', j: 'Laporan piutang B2B tiap Senin', l: 'Daftar invoice belum lunas: pelanggan, nilai, jatuh tempo\nTandai yang lewat jatuh tempo lebih dari 14 hari\nKirim ke Owner' },
    { f: 2, t: 'kontribusi', j: 'Rekap retur dan komplain bulanan', l: 'Catat setiap retur: alasan, motif, toko\nCari 3 penyebab terbanyak\nUsulkan perbaikan ke Owner' },
    { f: 2, t: 'skill', j: 'Belajar jadi cadangan broadcast', l: 'Ikuti cara admin utama menyiapkan broadcast reseller & afiliasi\nPegang broadcast saat admin utama libur\nHanya ke grup yang memang bergabung' },
    { f: 3, t: 'peluang', j: 'Data penjualan untuk stok Ramadan', l: 'Rekap penjualan per motif pada musim Ramadan tahun lalu\nUrutkan 20 motif terlaris\nSerahkan ke Owner sebagai dasar pesanan stok' },
    { f: 3, t: 'ilmu', j: 'Bandingkan harga suplier', l: 'Pakai tab Suplier\nHitung selisih harga suplier lama vs calon suplier\nHitung pengaruhnya ke HPP dan margin, serahkan ke Owner' },
    { f: 3, t: 'kontribusi', j: 'Tulis SOP harian admin kedua', l: 'Tulis urutan kerja harian: chat, stok, laporan, listing\nSertakan contoh dan jam targetnya\nSerahkan ke Owner' }
  ],
  'Konten kreator': [
    { f: 1, t: 'skill', j: 'Jalankan jadwal posting semua platform', l: 'Pakai Jadwal posting di menu Konten (jadwal standar per platform)\nAmbil naskah, hook, dan CTA dari Paket konten wallpaper\nCentang setiap posting yang sudah naik' },
    { f: 1, t: 'skill', j: 'Produksi konten 2x seminggu', l: 'Senin & Kamis: rekam 6-8 video sekaligus\nSiapkan daftar shot, properti, dan motif sehari sebelumnya\nEdit dan simpan ke bank konten supaya stok konten selalu ada untuk 1 minggu' },
    { f: 1, t: 'peluang', j: 'Konten kampanye 11.11 & 12.12', l: 'Buat 5 video untuk 10 produk andalan pilihan Owner\nBuat versi pendek untuk broadcast reseller\nPosting bertahap: H-7, H-3, H-1, hari H' },
    { f: 1, t: 'reputasi', j: 'Konten proyek terpasang (dengan izin)', l: 'Minta izin pelanggan sebelum memotret proyeknya\nAmbil foto/video sebelum dan sesudah\nTulis: masalah, material yang dipakai, hasil\nTanpa testimoni karangan, tanpa beli like atau komentar' },
    { f: 1, t: 'ilmu', j: 'Baca angka konten tiap Sabtu', l: 'Catat 3 konten terbaik dan 3 terburuk minggu ini\nLihat: tayangan, durasi tonton, klik ke toko, pesanan\nTulis 1 pelajaran di catatan mingguan' },
    { f: 2, t: 'kontribusi', j: 'Kirim bahan broadcast tiap Selasa', l: 'Pilih 3 konten/foto terbaik minggu ini\nKirim ke admin utama untuk grup reseller & afiliasi\nSertakan teks singkat yang bisa langsung dipakai' },
    { f: 2, t: 'ilmu', j: 'Seri edukasi material wallpaper', l: 'Topik: wallpaper vs wallpanel, pilih untuk ruang lembap, cara pasang, cara hitung kebutuhan roll\n1 konten per minggu\nCatat pertanyaan di komentar untuk konten berikutnya' },
    { f: 2, t: 'relasi', j: 'Contoh video untuk afiliasi', l: 'Buat 3 contoh video yang bisa ditiru afiliasi\nTulis panduan singkat: hook, cara tunjukkan produk, CTA\nSerahkan ke admin utama untuk dibagikan di grup afiliasi' },
    { f: 2, t: 'skill', j: 'Desain katalog B2B 1 halaman', l: 'Ambil daftar produk & harga proyek dari Owner\nDesain rapi, mudah dibaca di HP\nSimpan versi PDF dan gambar' },
    { f: 3, t: 'peluang', j: 'Seri "Dinding baru sebelum Lebaran"', l: 'Siapkan 10 konten tentang renovasi cepat menjelang Ramadan & Lebaran\nTampilkan motif yang stoknya disiapkan Owner\nJadwalkan mulai awal Januari' },
    { f: 3, t: 'skill', j: 'Uji 1 format konten baru', l: 'Pilih 1 format: live, carousel edukasi, atau video before-after\nJalankan 4 minggu, bandingkan angkanya dengan format lama\nLaporkan hasilnya di catatan mingguan' },
    { f: 3, t: 'kontribusi', j: 'Bank konten 30 hari', l: 'Kumpulkan stok konten untuk 30 hari ke depan\nBeri label: platform, tema, tanggal rencana posting\nSupaya posting tetap jalan saat kamu libur' }
  ]
});
const PJ_JENIS = ['Owner operasional', 'Owner', 'Admin utama & broadcast', 'Admin kedua', 'Konten kreator', 'Admin', 'Gudang', 'CS', 'Keuangan', 'HRD', 'Konten', 'Lainnya'];
