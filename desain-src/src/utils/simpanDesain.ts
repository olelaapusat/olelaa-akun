// Simpan otomatis desain di laptop ini (IndexedDB), supaya jendela Desain boleh ditutup kapan saja
// dan saat dibuka lagi pekerjaan terakhir muncul kembali. Tidak ada yang dikirim ke internet.
import { toRaw } from "vue"
import { useTemplatesStore } from "@/store"
import { propertiesToInclude } from "@/configs/canvas"
import { Template } from "@/types/canvas"
import useCanvas from "@/views/Canvas/useCanvas"

const DB = "olelaa-desain"
const STORE = "desain"
const KUNCI = "terakhir"

function buka(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tulis(nilai: string) {
  const db = await buka()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite")
    tx.objectStore(STORE).put(nilai, KUNCI)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  db.close()
}

export async function muatDesainTersimpan(): Promise<Template[] | null> {
  try {
    const db = await buka()
    const nilai = await new Promise<string | undefined>((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(KUNCI)
      req.onsuccess = () => resolve(req.result as string | undefined)
      req.onerror = () => reject(req.error)
    })
    db.close()
    if (!nilai) return null
    const data = JSON.parse(nilai)
    return Array.isArray(data) && data.length ? (data as Template[]) : null
  } catch {
    return null
  }
}

let terakhir = ""
let siap = false

/** Isi halaman yang sedang dibuka disalin dari kanvas ke daftar halaman, lalu semuanya disimpan. */
export async function simpanSekarang() {
  if (!siap) return
  const [canvas] = useCanvas()
  if (!canvas) return
  const store = useTemplatesStore()
  const halaman = store.currentTemplate
  if (!halaman) return
  const isi = canvas.toObject(propertiesToInclude) as any
  const kini = {
    ...toRaw(halaman),
    objects: isi.objects,
    background: isi.background,
  }
  const semua = toRaw(store.templates).map((t, i) => (i === store.templateIndex ? kini : t))
  const teks = JSON.stringify(semua)
  if (teks === terakhir) return
  try {
    await tulis(teks)
    terakhir = teks
  } catch {
    /* penyimpanan penuh / ditolak: coba lagi di putaran berikutnya */
  }
}

/** Dipanggil setelah desain pertama selesai dimuat, supaya halaman kosong tidak menimpa simpanan lama. */
export function tandaiSiap() {
  siap = true
}

export function pasangSimpanOtomatis() {
  setInterval(() => void simpanSekarang(), 3000)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void simpanSekarang()
  })
  window.addEventListener("pagehide", () => void simpanSekarang())
}
