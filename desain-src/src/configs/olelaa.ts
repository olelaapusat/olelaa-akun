// Ukuran & font untuk konten Olelaa (TikTok, Instagram, Shopee, cetak).
export interface UkuranOlelaa {
  nama: string
  lebar: number
  tinggi: number
  untuk: string
}

export const UKURAN_OLELAA: UkuranOlelaa[] = [
  { nama: "Feed Instagram", lebar: 1080, tinggi: 1350, untuk: "IG/FB feed 4:5" },
  { nama: "Video / Story", lebar: 1080, tinggi: 1920, untuk: "TikTok, Reels, Story" },
  { nama: "Foto produk", lebar: 1080, tinggi: 1080, untuk: "Shopee, TikTok Shop 1:1" },
  { nama: "Banner toko Shopee", lebar: 1200, tinggi: 600, untuk: "banner 2:1" },
  { nama: "Thumbnail YouTube", lebar: 1280, tinggi: 720, untuk: "16:9" },
  { nama: "Sampul Facebook", lebar: 1640, tinggi: 624, untuk: "cover halaman" },
  { nama: "Brosur A4", lebar: 2480, tinggi: 3508, untuk: "cetak A4 300 dpi" },
  { nama: "Kartu nama", lebar: 1050, tinggi: 600, untuk: "cetak 9×5 cm" },
]

export const UKURAN_AWAL = UKURAN_OLELAA[0]

// Font dibundel di aplikasi (tidak perlu internet). Lisensi semua SIL Open Font License.
export const FONT_OLELAA = [
  { label: "Poppins", value: "Poppins" },
  { label: "Montserrat", value: "Montserrat" },
  { label: "Bebas Neue", value: "Bebas Neue" },
  { label: "Anton", value: "Anton" },
  { label: "Oswald", value: "Oswald" },
  { label: "Roboto", value: "Roboto" },
  { label: "Playfair Display", value: "Playfair Display" },
  { label: "Dancing Script", value: "Dancing Script" },
  { label: "Pacifico", value: "Pacifico" },
  { label: "Lobster", value: "Lobster" },
]
