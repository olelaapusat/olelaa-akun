// Hapus latar belakang foto di laptop ini (tanpa internet).
// Model "silueta" (rembg, MIT; turunan U²-Net, Apache-2.0) dijalankan dengan onnxruntime-web (MIT).
// Hasilnya PNG transparan dengan ukuran sama seperti gambar asli.

type Ort = typeof import("onnxruntime-web/wasm")
let ortSiap: Promise<{ ort: Ort; sesi: import("onnxruntime-web/wasm").InferenceSession }> | null = null

const UKURAN = 320
const MEAN = [0.485, 0.456, 0.406]
const STD = [0.229, 0.224, 0.225]

function muatModel() {
  ortSiap ??= (async () => {
    const ort = await import("onnxruntime-web/wasm")
    const dasar = new URL("./", document.baseURI).href
    ort.env.wasm.wasmPaths = dasar + "ort/"
    ort.env.wasm.numThreads = 1 // tanpa SharedArrayBuffer, satu utas saja
    const sesi = await ort.InferenceSession.create(dasar + "model/silueta.onnx", {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    })
    return { ort, sesi }
  })().catch((e) => {
    ortSiap = null
    throw e
  })
  return ortSiap
}

function muatGambar(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error("Gambar tidak bisa dibuka"))
    img.src = src
  })
}

/** Siapkan model lebih awal (dipanggil saat panel gambar dibuka) supaya klik pertama lebih cepat. */
export function siapkanHapusLatar() {
  void muatModel().catch(() => undefined)
}

/** Kembalikan data URL PNG dengan latar transparan. */
export async function hapusLatar(src: string): Promise<string> {
  const [{ ort, sesi }, img] = await Promise.all([muatModel(), muatGambar(src)])
  const W = img.naturalWidth, H = img.naturalHeight

  // 1) Gambar diperkecil ke 320×320 lalu dinormalisasi seperti saat model dilatih
  const kecil = document.createElement("canvas")
  kecil.width = kecil.height = UKURAN
  const kctx = kecil.getContext("2d", { willReadFrequently: true })!
  kctx.drawImage(img, 0, 0, UKURAN, UKURAN)
  const px = kctx.getImageData(0, 0, UKURAN, UKURAN).data
  let maks = 1
  for (let i = 0; i < px.length; i += 4) maks = Math.max(maks, px[i], px[i + 1], px[i + 2])
  const n = UKURAN * UKURAN
  const masuk = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) masuk[c * n + i] = (px[i * 4 + c] / maks - MEAN[c]) / STD[c]
  }

  // 2) Jalankan model: hasilnya peta 320×320 seberapa yakin tiap titik adalah objek utama
  const nama = sesi.inputNames[0]
  const keluar = await sesi.run({ [nama]: new ort.Tensor("float32", masuk, [1, 3, UKURAN, UKURAN]) })
  const peta = keluar[sesi.outputNames[0]].data as Float32Array
  let lo = Infinity, hi = -Infinity
  for (let i = 0; i < n; i++) { lo = Math.min(lo, peta[i]); hi = Math.max(hi, peta[i]) }
  const rentang = hi - lo || 1

  const topeng = document.createElement("canvas")
  topeng.width = topeng.height = UKURAN
  const tctx = topeng.getContext("2d")!
  const td = tctx.createImageData(UKURAN, UKURAN)
  for (let i = 0; i < n; i++) {
    const a = Math.round(((peta[i] - lo) / rentang) * 255)
    td.data[i * 4] = td.data[i * 4 + 1] = td.data[i * 4 + 2] = 0
    td.data[i * 4 + 3] = a
  }
  tctx.putImageData(td, 0, 0)

  // 3) Topeng diperbesar ke ukuran asli, lalu dipakai sebagai transparansi foto
  const hasil = document.createElement("canvas")
  hasil.width = W
  hasil.height = H
  const hctx = hasil.getContext("2d")!
  hctx.imageSmoothingEnabled = true
  hctx.imageSmoothingQuality = "high"
  hctx.drawImage(topeng, 0, 0, W, H)
  hctx.globalCompositeOperation = "source-in"
  hctx.drawImage(img, 0, 0, W, H)
  return hasil.toDataURL("image/png")
}
