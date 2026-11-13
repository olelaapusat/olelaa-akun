// "Unggahan saya": gambar yang pernah diunggah disimpan di laptop ini (IndexedDB), maksimal 80 terakhir.
export interface Unggahan {
  id: string
  src: string // data URL gambar asli (atau hasil hapus latar)
  thumb: string // data URL kecil untuk daftar
  waktu: number
}

const DB = "olelaa-unggahan"
const STORE = "gambar"
const MAKS = 80

function buka(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function buatThumb(src: string): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image()
    i.onload = () => resolve(i)
    i.onerror = reject
    i.src = src
  })
  const s = 180 / Math.max(img.naturalWidth, img.naturalHeight, 1)
  const c = document.createElement("canvas")
  c.width = Math.max(1, Math.round(img.naturalWidth * Math.min(1, s)))
  c.height = Math.max(1, Math.round(img.naturalHeight * Math.min(1, s)))
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL("image/png")
}

export async function daftarUnggahan(): Promise<Unggahan[]> {
  try {
    const db = await buka()
    const semua = await new Promise<Unggahan[]>((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll()
      req.onsuccess = () => resolve(req.result as Unggahan[])
      req.onerror = () => reject(req.error)
    })
    db.close()
    return semua.sort((a, b) => b.waktu - a.waktu)
  } catch {
    return []
  }
}

export async function simpanUnggahan(src: string): Promise<void> {
  try {
    const item: Unggahan = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, src, thumb: await buatThumb(src), waktu: Date.now() }
    const lama = await daftarUnggahan()
    const db = await buka()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite")
      const st = tx.objectStore(STORE)
      st.put(item)
      lama.slice(MAKS - 1).forEach((x) => st.delete(x.id))
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    /* penyimpanan penuh: abaikan, gambar tetap masuk ke desain */
  }
}

export async function hapusUnggahan(id: string): Promise<void> {
  try {
    const db = await buka()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite")
      tx.objectStore(STORE).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    /* abaikan */
  }
}
