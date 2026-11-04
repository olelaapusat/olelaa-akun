/*
  Contoh SOP harian per divisi. Owner/Ketua bisa memasukkannya dengan tombol "Isi contoh SOP",
  lalu mengubah, menambah, atau menonaktifkan sesuai kebiasaan kantor.
  hari: 1 = Senin ... 7 = Minggu.
*/
const SOP_KERJA = [1, 2, 3, 4, 5, 6];
const SOP_CONTOH = {
  HRD: [
    { jam: '07.45', judul: 'Cek kehadiran pagi', langkah: [
      'Buka Olelaa Akun > Kantor > HRD, lihat tabel "Kehadiran hari ini".',
      'Jam 08.15 catat siapa saja yang masih "Belum masuk".',
      'Hubungi yang belum masuk lewat WhatsApp: tanya kabar dan jam berapa sampai.',
      'Kalau dia izin/sakit, minta dia mengajukan lewat tombol Tim > Ajukan izin supaya tercatat.',
      'Kalau lebih dari 2 orang belum masuk tanpa kabar, laporkan ke Owner.'] },
    { jam: '08.00', hari: [1], judul: 'Briefing Senin pagi (15 menit)', langkah: [
      'Kumpulkan semua staff jam 08.00 (boleh lewat video call untuk yang jauh).',
      'Sampaikan target minggu ini dari Owner (omzet, jumlah video, pesanan).',
      'Tanyakan kendala minggu lalu satu per satu, maksimal 1 menit per orang.',
      'Ingatkan aturan: datang tepat waktu, Olelaa Akun selalu dibuka, centang tugas harian.',
      'Tulis hasil briefing singkat di catatan tugas ini.'] },
    { jam: '09.00', judul: 'Periksa pengajuan izin, sakit & cuti', langkah: [
      'Buka HRD > bagian "Izin, sakit & cuti".',
      'Pastikan setiap pengajuan ada keterangannya. Kalau kosong, minta staff melengkapi.',
      'Sakit lebih dari 1 hari: minta foto surat dokter.',
      'Atur siapa yang menggantikan pekerjaannya hari itu (lapor ke Ketua/Owner).',
      'Cuti harus diajukan minimal 3 hari sebelumnya. Kalau mendadak, catat dan lapor ke Owner.'] },
    { jam: '15.30', judul: 'Cek checklist tugas harian tim', langkah: [
      'Buka Tugas harian > Rekap tim.',
      'Lihat staff yang checklist-nya masih di bawah 50%.',
      'Ingatkan dengan sopan lewat chat: tugas mana yang belum dan apa kendalanya.',
      'Catat kendala yang sering muncul untuk dibahas dengan Owner.'] },
    { jam: '14.00', hari: [6], judul: 'Rekap kinerja mingguan', langkah: [
      'Buka HRD, pilih "7 hari", klik Ekspor CSV.',
      'Kirim file ke Owner.',
      'Tandai staff dengan skor di bawah 60, siapkan obrolan pembinaan empat mata.',
      'Tandai staff dengan skor tertinggi untuk diberi apresiasi di briefing Senin.'] }
  ],
  Admin: [
    { jam: '08.00', judul: 'Proses pesanan masuk (gelombang 1)', langkah: [
      'Buka akun Shopee Seller dan TikTok Shop di Olelaa Akun.',
      'Masuk menu Pesanan > "Perlu dikirim".',
      'Cek tiap pesanan: kode motif, ukuran, jumlah roll/lembar, dan alamat lengkap.',
      'Pesanan custom atau yang membingungkan: chat pembeli untuk konfirmasi dulu sebelum diproses.',
      'Cetak label pengiriman dan daftar barang (picking list).',
      'Serahkan label + daftar ke Gudang paling lambat jam 09.30.',
      'Pesanan bermasalah (stok habis, alamat tidak jelas): tulis di catatan tugas ini dan lapor Owner.'] },
    { jam: '10.00', judul: 'Buat surat jalan & invoice pesanan offline/reseller', langkah: [
      'Klik tombol "Surat jalan & invoice" di atas.',
      'Pilih kategori: Faktur menyusul (barang dikirim, tagihan belakangan), Invoice (nota jual dengan harga), atau Surat resmi.',
      'Isi Kepada: nomor, nama, alamat, telepon pembeli.',
      'Isi barang: nama motif, jumlah, satuan (roll/lembar/meter), keterangan.',
      'Simpan, lalu cetak 2 lembar: satu untuk Gudang/sopir, satu untuk arsip.',
      'Invoice dengan jatuh tempo: kabari Keuangan nomor invoicenya.'] },
    { jam: '11.00', judul: 'Cek stok & rapikan listing produk', langkah: [
      'Tanya Gudang motif apa yang habis atau tinggal sedikit.',
      'Motif habis: ubah stok jadi 0 di SEMUA toko (Shopee, TikTok Shop) supaya tidak ada pesanan yang batal.',
      'Cek harga sama dengan daftar harga terbaru dari Owner.',
      'Produk baru: unggah minimal 5 foto (1 foto terpasang di ruangan), judul berisi kata kunci (wallpaper dinding, wallsticker, motif, ukuran).',
      'Deskripsi wajib ada: ukuran per roll, bahan, cara pasang, dan cara menghitung kebutuhan.'] },
    { jam: '13.00', judul: 'Proses pesanan masuk (gelombang 2)', langkah: [
      'Ulangi langkah gelombang 1 untuk pesanan yang masuk setelah jam 08.00.',
      'Pastikan semua pesanan hari ini sudah di Gudang sebelum jam 14.00 (jadwal kurir).',
      'Pesanan instan/sameday: proses langsung saat masuk, jangan menunggu gelombang.'] },
    { jam: '16.00', judul: 'Tangani retur, komplain & ulasan', langkah: [
      'Buka menu Pengembalian/Komplain di Shopee dan TikTok Shop.',
      'Balas semua komplain hari ini, jangan lebih dari 24 jam.',
      'Minta foto/video bukti dari pembeli, cocokkan dengan video packing dari Gudang.',
      'Ulasan bintang 1-3: balas dengan sopan, minta maaf, tawarkan solusi lewat chat.',
      'Tulis penyebab komplain di catatan tugas ini (misal: salah motif, rusak di jalan).'] },
    { jam: '16.30', judul: 'Laporan harian ke Owner', langkah: [
      'Hitung jumlah pesanan hari ini per toko.',
      'Sebutkan pesanan yang belum terkirim dan alasannya.',
      'Sebutkan komplain/retur hari ini.',
      'Kirim ke Owner lewat WhatsApp dengan format singkat yang sama setiap hari.'] }
  ],
  Gudang: [
    { jam: '08.00', judul: 'Siapkan area & bahan packing', langkah: [
      'Bersihkan meja packing dan lantai gudang.',
      'Cek persediaan: lakban, plastik, bubble wrap, kardus, tabung/pipa untuk roll, label, spidol.',
      'Kalau ada yang tinggal sedikit, tulis di catatan dan lapor Admin hari ini juga.',
      'Pasang HP/kamera untuk video packing, pastikan baterai dan memori cukup.'] },
    { jam: '09.30', judul: 'Ambil & periksa barang sesuai pesanan', langkah: [
      'Ambil label dan daftar barang dari Admin.',
      'Ambil barang satu per satu, cocokkan KODE MOTIF, ukuran, dan jumlah.',
      'Periksa cacat: sobek, kotor, lem rusak, warna beda. Barang cacat jangan dikirim, ganti yang baru.',
      'Barang cacat dipisah dan dicatat di catatan tugas ini.'] },
    { jam: '10.00', judul: 'Packing pesanan', langkah: [
      'Mulai rekam video packing tanpa putus, tunjukkan label dan isi paket.',
      'Wallpaper roll: bungkus plastik, JANGAN ditekuk, beri bubble wrap di kedua ujung, masukkan tabung/kardus panjang.',
      'Wallsticker/wallfoam/panel: tumpuk rata, beri karton keras di atas-bawah supaya tidak tertekuk.',
      'Tempel label pengiriman di sisi yang rata dan tulis "JANGAN DITEKUK".',
      'Simpan video dengan nama nomor pesanan (untuk bukti kalau ada komplain).'] },
    { jam: '14.00', judul: 'Serahkan paket ke kurir', langkah: [
      'Hitung jumlah paket, cocokkan dengan daftar dari Admin.',
      'Minta kurir scan semua resi atau minta tanda terima.',
      'Foto tumpukan paket yang diserahkan.',
      'Pengiriman sendiri/sopir: pastikan surat jalan dibawa dan ditandatangani penerima.'] },
    { jam: '16.00', judul: 'Catat barang keluar & stok menipis', langkah: [
      'Catat semua barang keluar hari ini di OlelaaGudang (Pesanan Keluar).',
      'Motif yang tinggal kurang dari 5 roll: tulis di catatan dan lapor Admin & Owner.',
      'Rapikan gudang: kelompokkan per motif, roll berdiri/tertata, jangan ditumpuk berat.'] },
    { jam: '15.00', hari: [1], judul: 'Stock opname mingguan', langkah: [
      'Hitung fisik 20 motif terlaris.',
      'Cocokkan dengan jumlah di OlelaaGudang.',
      'Selisih lebih dari 1 roll: hitung ulang, lalu laporkan ke Owner.'] }
  ],
  Konten: [
    { jam: '08.30', judul: 'Cek jobdesk & siapkan bahan', langkah: [
      'Buka Konten > Jobdesk, urutkan dari tenggat paling dekat.',
      'Buka naskahnya di Konten > Naskah, baca hook, isi, dan CTA sampai paham.',
      'Ambil bahan foto/video di Konten > Bahan konten atau folder Google Drive.',
      'Siapkan produk, lokasi, dan alat (HP, lampu, tripod).',
      'Ubah status jobdesk jadi "Dikerjakan".'] },
    { jam: '09.00', judul: 'Rekam video', langkah: [
      'Format tegak 9:16, kamera belakang, lensa dibersihkan dulu.',
      'Cahaya terang dari depan, dinding dan lantai rapi.',
      '3 detik pertama harus sesuai hook di naskah (misalnya dinding kusam lalu langsung hasil jadi).',
      'Rekam minimal 2-3 kali tiap adegan supaya ada pilihan.',
      'Upload video mentah ke Google Drive, folder sesuai tanggal.'] },
    { jam: '13.00', judul: 'Edit video', langkah: [
      'Durasi 15-30 detik, buang bagian yang lambat.',
      'Teks di layar besar dan mudah dibaca, jangan tertutup tombol aplikasi (beri jarak dari bawah dan kanan).',
      'Tulis harga/promo dan CTA sesuai naskah.',
      'Cek ulang ejaan dan kode motif.',
      'Upload hasil ke Konten > Bahan konten, ubah status jobdesk jadi "Perlu review".'] },
    { jam: '16.00', judul: 'Posting sesuai jadwal', langkah: [
      'Buka akun yang tertulis di jobdesk lewat Olelaa Akun.',
      'Pakai caption dari naskah, tambah 3-6 hashtag yang relevan.',
      'Pasang produk/keranjang yang sesuai motif di video.',
      'Setelah tayang, ubah status jobdesk jadi "Selesai".'] },
    { jam: '16.30', judul: 'Cek performa video kemarin', langkah: [
      'Lihat jumlah tonton, suka, komentar, dan simpan video kemarin.',
      'Balas komentar pertanyaan di video sendiri.',
      'Tulis video mana yang paling bagus dan kenapa (hook, motif, musik) di catatan tugas ini.',
      'Usulkan ke Owner untuk dibuat versi barunya.'] }
  ],
  CS: [
    { jam: '08.00', judul: 'Buka semua chat & lihat giliran', langkah: [
      'Buka Olelaa Akun, klik "Buka semua".',
      'Lihat kotak "Giliran kamu sekarang" untuk tahu akun mana yang harus dijaga.',
      'Balas dulu chat yang masuk tadi malam, dari yang paling lama.'] },
    { jam: '08.00-16.00', judul: 'Balas chat pembeli (target di bawah 5 menit)', langkah: [
      'Sapa dengan nama pembeli, bahasa ramah dan singkat.',
      'Pertanyaan ukuran: hitung kebutuhan = (lebar dinding x tinggi dinding) / luas 1 roll, lalu tambah 10% cadangan.',
      'Kirim foto/video asli produk kalau pembeli ragu.',
      'Arahkan untuk checkout di aplikasi (keranjang/voucher), JANGAN arahkan transfer atau transaksi di luar aplikasi.',
      'Jangan janji di luar aturan toko (misal gratis ongkir yang tidak ada). Kalau ragu, tanya Admin/Owner.',
      'Pakai Template balasan supaya cepat, tapi sesuaikan dengan pertanyaannya.'] },
    { jam: '11.00 & 15.00', judul: 'Balas komentar di video', langkah: [
      'Buka komentar video terbaru di semua akun yang jadi giliranmu.',
      'Jawab semua pertanyaan (harga, ukuran, cara pasang).',
      'Komentar negatif: jawab sopan, ajak lanjut lewat chat. Jangan berdebat.',
      'Pakai Template supaya kalimat tidak sama terus.'] },
    { jam: '13.00', judul: 'Follow up pembeli yang belum checkout', langkah: [
      'Cari chat kemarin yang sudah tanya-tanya tapi belum beli.',
      'Kirim satu pesan ramah: ingatkan produknya dan info promo/voucher yang berlaku.',
      'Cukup satu kali follow up, jangan memaksa.',
      'Catat berapa yang akhirnya checkout di catatan tugas ini.'] },
    { jam: '16.30', judul: 'Catat pertanyaan yang sering muncul', langkah: [
      'Tulis 3 pertanyaan yang paling sering ditanya hari ini.',
      'Kirim ke Owner dan tim Konten untuk dijadikan video jawaban atau ditambah ke deskripsi produk.'] }
  ],
  Keuangan: [
    { jam: '09.00', judul: 'Cek dana masuk marketplace', langkah: [
      'Buka Saldo Penjual di Shopee dan TikTok Shop.',
      'Cocokkan dana masuk dengan pesanan yang sudah selesai.',
      'Catat di OlelaaKeuangan per toko.',
      'Dana yang tertahan lebih dari 7 hari setelah pesanan selesai: lapor Admin untuk dicek.'] },
    { jam: '10.00', judul: 'Cek pembayaran invoice & reseller', langkah: [
      'Lihat invoice yang jatuh tempo hari ini dan yang sudah lewat.',
      'Tagih dengan sopan lewat WhatsApp, sertakan nomor invoice dan jumlahnya.',
      'Yang sudah bayar: cek mutasi rekening, tandai lunas.',
      'Lewat jatuh tempo lebih dari 7 hari: lapor Owner.'] },
    { jam: '14.00', judul: 'Catat pengeluaran harian', langkah: [
      'Kumpulkan semua nota hari ini (belanja bahan packing, ongkir, bensin, iklan).',
      'Foto setiap nota dan simpan.',
      'Masukkan ke OlelaaKeuangan dengan kategori yang benar.',
      'Pengeluaran tanpa nota: tanyakan ke yang belanja dan tulis keterangannya.'] },
    { jam: '16.00', judul: 'Rekap kas harian', langkah: [
      'Hitung: saldo awal + uang masuk - uang keluar = saldo akhir.',
      'Cocokkan dengan uang fisik/rekening.',
      'Ada selisih: cek ulang nota, lalu laporkan ke Owner.'] },
    { jam: '15.00', hari: [6], judul: 'Rekap mingguan omzet & laba', langkah: [
      'Jumlahkan omzet minggu ini per toko.',
      'Kurangi modal barang dan biaya (iklan, ongkir, packing, gaji harian).',
      'Kirim ringkasan ke Owner: omzet, biaya, perkiraan laba, dibanding minggu lalu.'] }
  ]
};

/* Tugas harian per PERAN (sama dengan jenis rencana 90 hari di Peta Jalan), diberikan khusus ke orangnya (staff_id). */
const SOP_PERAN = {
  'Owner operasional': [
    { jam: '08.00', hari: [1], judul: 'Rapat Senin 30 menit', langkah: [
      'Buka Peta Jalan > Rekap tim: lihat rencana yang lewat target.',
      'Bahas 4 hal bersama tim: omzet minggu lalu, stok tipis, rencana konten, kendala.',
      'Tutup dengan 3 keputusan: apa, siapa, sampai kapan.',
      'Tulis keputusannya di catatan tugas ini.'] },
    { jam: '11.00', hari: [1, 4], judul: 'Setujui draf PO dari cici', langkah: [
      'Baca draf PO: produk, jumlah, harga terakhir, suplier.',
      'Cek sisa kas di Keuangan dan bandingkan jumlahnya dengan penjualan.',
      'Setujui, ubah jumlah, atau negosiasi dulu dengan suplier.',
      'Balas "OK kirim" ke cici supaya PO dikirim hari ini.'] },
    { jam: '13.00', judul: 'Cek iklan dan ROAS', langkah: [
      'Download laporan iklan tiap toko (Shopee: Iklan Saya > Export; TikTok: GMV Max > Export per hari), lalu upload di Keuangan > Biaya Iklan.',
      'Di tugas ini klik "Isi tabel" > "Ambil dari Biaya Iklan (Keuangan)", cek angkanya, lalu Simpan.',
      'Matikan iklan yang ROAS-nya di bawah batas yang sudah ditetapkan.',
      'Pastikan biaya iklan harian tidak melewati batas.'] },
    { jam: '16.30', judul: 'Baca laporan sore dari cici', langkah: [
      'Lihat pesanan yang belum beres dan kendalanya.',
      'Putuskan yang perlu keputusan Owner (stok kosong, pembatalan, retur).'] },
    { jam: '14.00', hari: [5], judul: 'Tinjau keuangan mingguan', langkah: [
      'Buka Keuangan: omzet, HPP, laba bersih, kas minggu ini.',
      'Baca laporan piutang dari Arsyil.',
      'Catat 1 hal yang diperbaiki minggu depan.'] },
    { jam: '15.00', hari: [6], judul: 'Tanggapi catatan mingguan tim', langkah: [
      'Buka Peta Jalan > Catatan mingguan.',
      'Beri tanggapan singkat ke setiap staff: apa yang bagus, apa yang diperbaiki.'] }
  ],
  'Admin utama & broadcast': [
    { jam: '08.00', judul: 'Cek pesanan baru semua toko', langkah: [
      'Buka setiap toko lewat Olelaa Akun, lihat pesanan baru dan yang belum dikirim.',
      'Cocokkan dengan Pesanan Keluar di Gudang.',
      'Pesanan bermasalah: tanyakan ke pembeli lewat chat toko, bukan WhatsApp.'] },
    { jam: '08.30', hari: [1], judul: 'Broadcast Senin: stok ready & motif baru', langkah: [
      'Pakai template broadcast Senin yang sudah disetujui Owner.',
      'Isi motif yang ready dan motif baru.',
      'Kirim ke grup reseller dan grup afiliasi saja.',
      'Catat tanggal dan isinya.'] },
    { jam: '08.30', hari: [3], judul: 'Broadcast Rabu: tips jualan', langkah: [
      'Pakai bahan konten dari dillah (dikirim Selasa).',
      'Tulis 1 tips jualan singkat + foto/video siap pakai.',
      'Kirim ke grup reseller dan grup afiliasi.'] },
    { jam: '08.30', hari: [5], judul: 'Broadcast Jumat: promo atau challenge', langkah: [
      'Pakai template promo, isi produk, harga reseller, dan batas tanggal.',
      'Kirim ke grup reseller dan grup afiliasi.',
      'Catat pesanan reseller 3 hari sesudahnya.'] },
    { jam: '10.00', hari: [1, 4], judul: 'Buat draf PO dari daftar stok tipis', langkah: [
      'Ambil daftar stok tipis dari Arsyil.',
      'Isi template draf PO, harga terakhir dari Peta Jalan > Suplier.',
      'Kirim ke Owner untuk disetujui.',
      'Setelah disetujui, kirim ke suplier dan catat tanggal pesan di tab Suplier.'] },
    { jam: '11.00', hari: [1], judul: 'Follow up penawaran B2B', langkah: [
      'Cari penawaran di Dokumen Penjualan yang lebih dari 7 hari belum dijawab.',
      'Hubungi kontak perusahaannya (bukan pembeli marketplace).',
      'Perbarui status dan tanggal follow up di Peta Jalan > Relasi.'] },
    { jam: '13.00', judul: 'Cek pesanan siang', langkah: [
      'Ulangi cek pesanan semua toko.',
      'Pastikan pesanan pagi sudah dikirim sebelum batas.'] },
    { jam: '15.00', judul: 'Catat PO dan barang datang', langkah: [
      'Barang dari suplier yang datang hari ini: catat tanggal datangnya di tab Suplier.',
      'PO yang belum datang lewat dari perkiraan: tanyakan ke suplier.'] },
    { jam: '16.30', judul: 'Laporan sore ke Owner', langkah: [
      'Kirim ke Owner: pesanan yang belum beres dan kendalanya.',
      'Kalau semua beres, cukup tulis "Semua pesanan hari ini beres".'] }
  ],
  'Admin kedua': [
    { jam: '08.00', judul: 'Balas chat semua toko (pagi)', langkah: [
      'Buka setiap toko lewat Olelaa Akun, mulai dari chat paling lama.',
      'Pakai Template balasan untuk pertanyaan umum.',
      'Pertanyaan yang belum ada jawabannya: tanyakan ke cici.'] },
    { jam: '09.00', hari: [1, 4], judul: 'Cek stok tipis dan kirim ke cici', langkah: [
      'Buka Gudang, cari motif yang stoknya di bawah batas.',
      'Hitung rata-rata keluar per minggu.',
      'Kirim daftar STOK TIPIS ke cici sebelum jam 10.00.'] },
    { jam: '09.30', hari: [1], judul: 'Laporan piutang B2B', langkah: [
      'Dari Dokumen Penjualan, daftar invoice yang belum lunas.',
      'Urutkan dari jatuh tempo terdekat, tandai yang lewat 14 hari.',
      'Kirim ke Owner.'] },
    { jam: '10.00', judul: 'Rapikan 5 listing produk', langkah: [
      'Mulai dari produk terlaris.',
      'Cek judul, foto, ukuran, dan stok di semua toko.',
      'Samakan stok toko dengan Gudang.'] },
    { jam: '12.30', judul: 'Balas chat semua toko (siang)', langkah: [
      'Balas chat yang masuk sejak pagi.',
      'Chat pembeli yang komplain: catat untuk rekap retur.'] },
    { jam: '15.30', judul: 'Balas chat dan cek skor chat', langkah: [
      'Balas chat sore.',
      'Lihat skor performa chat setiap toko. Di bawah 90%: laporkan ke cici.'] },
    { jam: '10.00', hari: [4], judul: 'Riset kompetitor mingguan', langkah: [
      'Buka Tugas harian > Tabel nilai > Analisa kompetitor, klik "+ Isi analisa hari ini" (daftar minggu lalu otomatis muncul).',
      'Cari produk yang sama dengan produk terlaris kita di TikTok Shop dan Shopee. Ambil 5-10 toko teratas.',
      'Catat harga, jumlah terjual, bintang, dan promo/voucher yang mereka pasang. Isi juga harga kita untuk produk setara.',
      'Beri skor thumbnail dan konten video 1-5, lalu tulis satu hal yang bisa kita tiru.',
      'Kalau harga kita merah (lebih mahal dari 15%), laporkan ke Owner. Jangan ubah harga sendiri.'] },
    { jam: '16.00', judul: 'Cocokkan laporan harian Keuangan', langkah: [
      'Buka Keuangan, pastikan Transaksi dari Gudang hari ini sudah dikonfirmasi.',
      'Cocokkan jumlahnya dengan pesanan yang dikirim.',
      'Ada selisih: laporkan ke Owner, jangan diubah sendiri.'] }
  ],
  'Konten kreator': [
    { jam: '08.00', judul: 'Cek jadwal posting hari ini', langkah: [
      'Buka Konten > Jadwal posting.',
      'Siapkan konten untuk setiap slot hari ini dari bank konten.',
      'Ambil caption, hook, dan CTA dari Paket konten wallpaper.'] },
    { jam: '09.00', hari: [1, 4], judul: 'Rekam konten batch (6-8 video)', langkah: [
      'Siapkan daftar shot, properti, dan motif.',
      'Rekam 6-8 video sesuai naskah.',
      'Simpan file mentah dengan nama tanggal_platform_tema.'] },
    { jam: '10.30', judul: 'Edit konten dan simpan ke bank konten', langkah: [
      'Edit video yang sudah direkam.',
      'Simpan ke bank konten dengan label platform dan rencana tanggal posting.'] },
    { jam: '11.30', judul: 'Posting slot siang', langkah: [
      'Posting sesuai Jadwal posting.',
      'Centang di jadwal setelah naik.'] },
    { jam: '13.00', hari: [2], judul: 'Kirim 3 bahan broadcast ke cici', langkah: [
      'Pilih 3 konten atau foto terbaik minggu ini.',
      'Kirim ke cici dengan teks singkat yang bisa langsung dipakai.'] },
    { jam: '15.30', judul: 'Posting slot sore', langkah: [
      'Posting sesuai Jadwal posting.',
      'Balas komentar baru di konten hari ini lewat Olelaa Akun.'] },
    { jam: '14.00', hari: [3], judul: 'Amati konten kompetitor', langkah: [
      'Buka 5 akun kompetitor di TikTok dan Instagram.',
      'Di Tabel nilai > Analisa kompetitor, isi skor thumbnail, skor konten, dan jumlah video per minggu mereka.',
      'Tulis ide yang bisa ditiru (hook, sudut kamera, teks di layar, musik) dengan gaya Olelaa sendiri. Jangan menyalin video mereka.'] },
    { jam: '10.00', hari: [6], judul: 'Baca angka konten minggu ini', langkah: [
      'Catat 3 konten terbaik dan 3 terburuk (tayangan, durasi tonton, klik ke toko).',
      'Tulis 1 pelajaran di Catatan mingguan Peta Jalan.'] }
  ]
};
