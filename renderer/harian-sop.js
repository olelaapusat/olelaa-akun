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
