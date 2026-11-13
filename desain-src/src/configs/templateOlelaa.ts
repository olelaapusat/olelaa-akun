// Template siap edit untuk konten Olelaa. Semua teks, warna, dan foto bisa diganti.
// Foto contoh berupa kotak "Ganti foto": klik, lalu di panel kanan pilih "Ganti gambar".
// Catatan: template ulasan HANYA untuk ulasan asli dari pembeli (tempel screenshot ulasan sungguhan).
import { nanoid } from "nanoid"
import { Template } from "@/types/canvas"

type Obj = Record<string, any>
const ZOOM = 0.4

const dasar = (o: Obj): Obj => ({
  id: nanoid(10),
  originX: "left",
  originY: "top",
  angle: 0,
  scaleX: 1,
  scaleY: 1,
  opacity: 1,
  visible: true,
  selectable: true,
  evented: true,
  fillType: 0,
  padding: 0,
  objectCaching: false,
  transparentCorners: false,
  hasBorders: true,
  lockMovementX: false,
  lockMovementY: false,
  globalCompositeOperation: "source-over",
  version: "6.0.0-beta12",
  ...o,
})

const kotak = (x: number, y: number, w: number, h: number, fill: string, o: Obj = {}): Obj =>
  dasar({ type: "Rect", name: "rect", left: x, top: y, width: w, height: h, fill, color: fill, rx: 0, ry: 0, stroke: null, strokeWidth: 0, ...o })

const teks = (text: string, x: number, y: number, w: number, size: number, o: Obj = {}): Obj =>
  dasar({
    type: "Textbox",
    name: "textbox",
    text,
    left: x,
    top: y,
    width: w,
    fontSize: size,
    fontFamily: "Poppins",
    fontWeight: "normal",
    fontStyle: "normal",
    fill: "#111827",
    color: "#111827",
    textAlign: "center",
    lineHeight: 1.15,
    charSpacing: 0,
    styles: [],
    editable: true,
    splitByGrapheme: false,
    underline: false,
    linethrough: false,
    overline: false,
    stroke: null,
    strokeWidth: 1,
    minWidth: 20,
    ...o,
  })

// Kotak foto contoh (SVG) — diganti dengan foto produk
function fotoSvg(w: number, h: number, label: string, warna = "#d6d3d1") {
  const s = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<rect width="${w}" height="${h}" fill="${warna}"/>
<g fill="none" stroke="#78716c" stroke-width="${Math.max(4, w / 120)}" opacity=".7">
<rect x="${w / 2 - w / 8}" y="${h / 2 - h / 9 - 40}" width="${w / 4}" height="${h / 5}" rx="12"/>
<circle cx="${w / 2}" cy="${h / 2 - 40}" r="${Math.min(w, h) / 18}"/></g>
<text x="50%" y="${h / 2 + h / 8}" font-family="Arial" font-size="${Math.max(22, w / 18)}" fill="#57534e" text-anchor="middle">${label}</text></svg>`
  return "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(s)))
}
const foto = (x: number, y: number, w: number, h: number, label = "Ganti foto", warna?: string): Obj =>
  dasar({ type: "Image", name: "image", left: x, top: y, width: w, height: h, src: fotoSvg(w, h, label, warna), crossOrigin: "anonymous", filters: [], cropX: 0, cropY: 0, stroke: null, strokeWidth: 0 })

function halaman(w: number, h: number, latar: string, objek: Obj[]): Template {
  const ruang = dasar({
    id: "WorkSpaceDrawType", type: "Rect", name: "rect", left: 0, top: 0, width: w, height: h,
    fill: latar, color: latar, selectable: false, evented: false, rx: 0, ry: 0, stroke: "", strokeWidth: 0,
    backgroundColor: "rgba(0,0,0,0)", objectCaching: true,
  })
  return {
    id: nanoid(10),
    version: "6.0.0-beta12",
    background: "rgba(255,255,255,0)",
    objects: [ruang, ...objek],
    workSpace: { fillType: 0, left: 0, top: 0, angle: 0, scaleX: 1, scaleY: 1, color: latar, fill: latar, backgroundColor: "rgba(0,0,0,0)" },
    zoom: ZOOM,
    width: w * ZOOM,
    height: h * ZOOM,
  } as unknown as Template
}

const GELAP = "#1c1917", KREM = "#fef3e2", EMAS = "#d97706", MERAH = "#dc2626", PUTIH = "#ffffff"

export interface TemplateOlelaa {
  nama: string
  kategori: string
  buat: () => Template
}

export const TEMPLATE_OLELAA: TemplateOlelaa[] = [
  {
    nama: "Promo diskon",
    kategori: "Feed Instagram",
    buat: () => halaman(1080, 1350, KREM, [
      kotak(0, 0, 1080, 300, GELAP),
      teks("PROMO WALLPAPER", 60, 70, 960, 64, { fontFamily: "Bebas Neue", fill: PUTIH, color: PUTIH, charSpacing: 120 }),
      teks("Kamar jadi baru tanpa tukang", 60, 170, 960, 40, { fill: "#fde68a", color: "#fde68a" }),
      foto(90, 340, 900, 640),
      kotak(700, 290, 300, 300, MERAH, { rx: 150, ry: 150 }),
      teks("DISKON\n30%", 700, 355, 300, 72, { fontFamily: "Anton", fill: PUTIH, color: PUTIH, lineHeight: 1 }),
      teks("Mulai Rp 25.000 / roll", 60, 1020, 960, 56, { fontFamily: "Poppins", fontWeight: "bold", fill: GELAP, color: GELAP }),
      kotak(290, 1130, 500, 110, EMAS, { rx: 55, ry: 55 }),
      teks("Cek keranjang kuning", 290, 1163, 500, 34, { fontWeight: "bold", fill: PUTIH, color: PUTIH }),
      teks("Olelaa Wallsticker", 60, 1275, 960, 30, { fill: "#78716c", color: "#78716c" }),
    ]),
  },
  {
    nama: "Harga coret",
    kategori: "Foto produk 1:1",
    buat: () => halaman(1080, 1080, PUTIH, [
      foto(0, 0, 1080, 780, "Ganti foto produk"),
      kotak(40, 40, 260, 90, MERAH, { rx: 16, ry: 16 }),
      teks("HEMAT 25%", 40, 62, 260, 44, { fontFamily: "Anton", fill: PUTIH, color: PUTIH }),
      kotak(0, 780, 1080, 300, GELAP),
      teks("Wallpaper Dinding Motif Kayu 10 m", 50, 810, 980, 44, { fontWeight: "bold", fill: PUTIH, color: PUTIH, textAlign: "left" }),
      teks("Rp 120.000", 50, 900, 400, 44, { fill: "#a8a29e", color: "#a8a29e", linethrough: true, textAlign: "left" }),
      teks("Rp 89.000", 50, 950, 600, 96, { fontFamily: "Anton", fill: "#fbbf24", color: "#fbbf24", textAlign: "left" }),
      teks("Lem & alat pasang\nbisa ditambah", 640, 930, 400, 34, { fill: PUTIH, color: PUTIH, textAlign: "right" }),
    ]),
  },
  {
    nama: "Sebelum – sesudah",
    kategori: "Feed Instagram",
    buat: () => halaman(1080, 1350, PUTIH, [
      teks("1 HARI, KAMAR BEDA", 40, 50, 1000, 92, { fontFamily: "Bebas Neue", fill: GELAP, color: GELAP }),
      teks("Pasang sendiri, tanpa tukang", 40, 160, 1000, 38, { fill: "#57534e", color: "#57534e" }),
      foto(40, 250, 490, 860, "Foto sebelum", "#e7e5e4"),
      foto(550, 250, 490, 860, "Foto sesudah", "#fde68a"),
      kotak(60, 270, 220, 70, GELAP, { rx: 35, ry: 35 }),
      teks("SEBELUM", 60, 286, 220, 32, { fontWeight: "bold", fill: PUTIH, color: PUTIH }),
      kotak(570, 270, 220, 70, EMAS, { rx: 35, ry: 35 }),
      teks("SESUDAH", 570, 286, 220, 32, { fontWeight: "bold", fill: PUTIH, color: PUTIH }),
      teks("Motif: ketik kode motif", 40, 1150, 1000, 44, { fontWeight: "bold", fill: GELAP, color: GELAP }),
      teks("Cek keranjang kuning / link di bio", 40, 1230, 1000, 34, { fill: EMAS, color: EMAS }),
    ]),
  },
  {
    nama: "Motif baru",
    kategori: "Video / Story",
    buat: () => halaman(1080, 1920, GELAP, [
      teks("MOTIF BARU", 60, 140, 960, 150, { fontFamily: "Bebas Neue", fill: "#fbbf24", color: "#fbbf24", charSpacing: 80 }),
      teks("Baru datang minggu ini", 60, 320, 960, 48, { fill: PUTIH, color: PUTIH }),
      foto(90, 440, 900, 1000, "Ganti foto motif"),
      teks("Kode: DP1234", 60, 1490, 960, 72, { fontFamily: "Anton", fill: PUTIH, color: PUTIH }),
      teks("Ukuran 10 m · stok terbatas", 60, 1590, 960, 40, { fill: "#d6d3d1", color: "#d6d3d1" }),
      kotak(240, 1700, 600, 120, "#fbbf24", { rx: 60, ry: 60 }),
      teks("Klik keranjang kuning", 240, 1736, 600, 44, { fontWeight: "bold", fill: GELAP, color: GELAP }),
    ]),
  },
  {
    nama: "Tips pasang",
    kategori: "Video / Story",
    buat: () => halaman(1080, 1920, KREM, [
      teks("3 LANGKAH\nPASANG WALLPAPER", 60, 160, 960, 120, { fontFamily: "Bebas Neue", fill: GELAP, color: GELAP, lineHeight: 0.95 }),
      ...[
        ["1", "Bersihkan dinding", "Lap debu, tambal retak kecil, tunggu kering."],
        ["2", "Ukur & potong", "Ukur tinggi dinding, lebihkan 5 cm atas-bawah."],
        ["3", "Tempel dari atas", "Ratakan pakai kape dari tengah ke pinggir."],
      ].flatMap(([no, judul, isi], i) => {
        const y = 560 + i * 380
        return [
          kotak(80, y, 140, 140, EMAS, { rx: 70, ry: 70 }),
          teks(no, 80, y + 22, 140, 80, { fontFamily: "Anton", fill: PUTIH, color: PUTIH }),
          teks(judul, 260, y + 5, 760, 56, { fontWeight: "bold", fill: GELAP, color: GELAP, textAlign: "left" }),
          teks(isi, 260, y + 80, 760, 38, { fill: "#57534e", color: "#57534e", textAlign: "left" }),
        ]
      }),
      teks("Simpan video ini biar nggak lupa!", 60, 1720, 960, 44, { fontWeight: "bold", fill: EMAS, color: EMAS }),
    ]),
  },
  {
    nama: "Ulasan pembeli (asli)",
    kategori: "Feed Instagram",
    buat: () => halaman(1080, 1350, "#f5f5f4", [
      teks("KATA PEMBELI", 60, 80, 960, 96, { fontFamily: "Bebas Neue", fill: GELAP, color: GELAP }),
      teks("Tempel screenshot ulasan ASLI dari Shopee/TikTok", 60, 190, 960, 34, { fill: "#78716c", color: "#78716c" }),
      foto(140, 280, 800, 800, "Screenshot ulasan asli", PUTIH),
      teks("★★★★★", 60, 1110, 960, 72, { fill: "#f59e0b", color: "#f59e0b" }),
      teks("Olelaa Wallsticker", 60, 1220, 960, 40, { fontWeight: "bold", fill: GELAP, color: GELAP }),
    ]),
  },
  {
    nama: "Flash sale tanggal kembar",
    kategori: "Foto produk 1:1",
    buat: () => halaman(1080, 1080, MERAH, [
      teks("12.12", 40, 70, 1000, 230, { fontFamily: "Anton", fill: PUTIH, color: PUTIH }),
      teks("FLASH SALE", 40, 330, 1000, 110, { fontFamily: "Bebas Neue", fill: "#fde68a", color: "#fde68a", charSpacing: 100 }),
      foto(190, 470, 700, 430),
      teks("Jam 12.00 – 14.00 · stok terbatas", 40, 940, 1000, 40, { fontWeight: "bold", fill: PUTIH, color: PUTIH }),
    ]),
  },
  {
    nama: "Katalog 4 motif",
    kategori: "Feed Instagram",
    buat: () => halaman(1080, 1350, PUTIH, [
      teks("PILIH MOTIFMU", 40, 50, 1000, 90, { fontFamily: "Bebas Neue", fill: GELAP, color: GELAP }),
      ...[0, 1, 2, 3].flatMap((i) => {
        const x = 40 + (i % 2) * 510, y = 180 + Math.floor(i / 2) * 560
        return [
          foto(x, y, 490, 470, `Motif ${i + 1}`),
          teks(`Kode DP12${i + 1}0`, x, y + 485, 490, 40, { fontWeight: "bold", fill: GELAP, color: GELAP }),
        ]
      }),
      teks("Komen nomor motif favoritmu 👇", 40, 1290, 1000, 34, { fill: EMAS, color: EMAS }),
    ]),
  },
  {
    nama: "Thumbnail video",
    kategori: "Thumbnail YouTube",
    buat: () => halaman(1280, 720, GELAP, [
      foto(640, 0, 640, 720, "Foto hasil pasang"),
      teks("KAMAR KOS\nJADI MEWAH", 50, 120, 620, 120, { fontFamily: "Anton", fill: PUTIH, color: PUTIH, textAlign: "left", lineHeight: 1 }),
      kotak(50, 420, 470, 100, "#fbbf24", { rx: 16, ry: 16 }),
      teks("Cuma Rp 300 ribuan", 50, 446, 470, 44, { fontWeight: "bold", fill: GELAP, color: GELAP }),
    ]),
  },
  {
    nama: "Banner toko",
    kategori: "Banner Shopee",
    buat: () => halaman(1200, 600, KREM, [
      foto(700, 0, 500, 600, "Foto ruangan"),
      teks("OLELAA", 60, 90, 620, 120, { fontFamily: "Bebas Neue", fill: GELAP, color: GELAP, textAlign: "left", charSpacing: 120 }),
      teks("Wallpaper · Wallfoam · Wallpanel", 60, 230, 620, 40, { fill: "#57534e", color: "#57534e", textAlign: "left" }),
      kotak(60, 330, 380, 100, EMAS, { rx: 50, ry: 50 }),
      teks("Follow toko", 60, 357, 380, 42, { fontWeight: "bold", fill: PUTIH, color: PUTIH }),
    ]),
  },
]
