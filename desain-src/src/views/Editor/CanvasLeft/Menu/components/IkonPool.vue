<template>
  <div class="ikon-pool">
    <el-input v-model="cari" placeholder="Cari ikon: rumah, diskon, bintang, truk…" clearable class="mb-2" />
    <div class="atur">
      <span>Warna</span>
      <el-color-picker v-model="warna" size="small" :predefine="PALET" />
      <span class="ml-auto">Tebal</span>
      <el-select v-model="tebal" size="small" class="w-20">
        <el-option :value="1" label="Tipis" />
        <el-option :value="1.5" label="Sedang" />
        <el-option :value="2" label="Normal" />
        <el-option :value="2.5" label="Tebal" />
      </el-select>
    </div>
    <p v-if="!siap" class="ket">Memuat ikon…</p>
    <p v-else-if="!tampil.length" class="ket">Ikon tidak ketemu. Coba kata lain (bisa bahasa Inggris juga).</p>
    <div class="grid">
      <button v-for="n in tampil" :key="n" type="button" class="ikon" :title="n" @click="tambah(n)">
        <span v-html="svg(n, 28)"></span>
      </button>
    </div>
    <p class="ket kecil">Ikon dari Tabler Icons (lisensi MIT).</p>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from "vue"
import useHandleCreate from "@/hooks/useHandleCreate"

const { createImageElement } = useHandleCreate()
const data = ref<Record<string, string>>({})
const siap = ref(false)
const cari = ref("")
const warna = ref("#111827")
const tebal = ref(2)
const PALET = ["#111827", "#ffffff", "#d97706", "#dc2626", "#16a34a", "#2563eb", "#7c3aed", "#db2777", "#fbbf24", "#78716c"]

// kata Indonesia → kata kunci nama ikon
const ALIAS: Record<string, string[]> = {
  rumah: ["home", "building"], kamar: ["bed", "door", "home"], kasur: ["bed"], sofa: ["sofa", "armchair"], kursi: ["armchair", "chair"],
  meja: ["table", "desk"], lampu: ["bulb", "lamp"], jendela: ["window"], pintu: ["door"], dinding: ["wall", "brick"], tembok: ["wall", "brick"],
  cat: ["paint", "brush", "palette"], kuas: ["brush"], gunting: ["scissors", "cut"], meteran: ["ruler"], penggaris: ["ruler"], palu: ["hammer"], alat: ["tool"],
  diskon: ["discount", "percentage", "tag"], promo: ["speakerphone", "discount", "gift"], harga: ["tag", "currency", "cash"], uang: ["cash", "coin", "wallet"],
  hadiah: ["gift"], keranjang: ["shopping-cart", "basket"], belanja: ["shopping", "basket", "bag"], toko: ["building-store"], kirim: ["truck", "send"],
  truk: ["truck"], paket: ["package", "box"], kotak: ["box", "square"], bintang: ["star"], hati: ["heart"], suka: ["thumb-up", "heart"], centang: ["check", "circle-check"],
  silang: ["x"], panah: ["arrow"], tunjuk: ["hand-finger", "pointer"], jam: ["clock"], waktu: ["clock", "hourglass"], kalender: ["calendar"], tanggal: ["calendar"],
  lokasi: ["map-pin", "location"], peta: ["map"], telepon: ["phone"], hp: ["device-mobile", "phone"], chat: ["message", "brand-whatsapp"], wa: ["brand-whatsapp"],
  whatsapp: ["brand-whatsapp"], tiktok: ["brand-tiktok"], instagram: ["brand-instagram"], facebook: ["brand-facebook"], youtube: ["brand-youtube"],
  orang: ["user", "users"], pelanggan: ["users", "user"], keluarga: ["users"], anak: ["baby", "mood-kid"], senyum: ["mood-smile"], api: ["flame"],
  baru: ["new-section", "sparkles", "rosette"], kilau: ["sparkles"], mahkota: ["crown"], medali: ["medal", "award"], jaminan: ["shield-check", "certificate"],
  aman: ["shield", "lock"], cepat: ["bolt", "rocket"], petir: ["bolt"], air: ["droplet"], tahan: ["shield", "droplet"], bersih: ["spray", "wash"],
  foto: ["photo", "camera"], video: ["video", "movie"], musik: ["music"], info: ["info-circle"], tanya: ["help", "question-mark"], tambah: ["plus"],
  daun: ["leaf", "plant"], bunga: ["flower"], pohon: ["tree"], matahari: ["sun"], bulan: ["moon"], awan: ["cloud"], kopi: ["coffee"],
}
const POPULER = ["home", "bed", "sofa", "armchair", "lamp", "window", "door", "wall", "paint", "brush", "ruler-2", "scissors", "discount-2", "percentage", "tag",
  "gift", "shopping-cart", "building-store", "truck-delivery", "package", "star-filled", "heart-filled", "thumb-up", "circle-check", "check", "arrow-right",
  "arrow-down", "hand-finger", "clock", "calendar", "map-pin", "phone", "brand-whatsapp", "brand-tiktok", "brand-instagram", "sparkles", "flame", "crown",
  "shield-check", "bolt", "droplet", "photo", "speakerphone", "rosette-discount-check", "award", "medal", "users", "mood-smile", "leaf", "sun"]

onMounted(async () => {
  try {
    const r = await fetch(new URL("./ikon.json", document.baseURI).href)
    data.value = await r.json()
  } finally {
    siap.value = true
  }
})

const tampil = computed(() => {
  const semua = Object.keys(data.value)
  const q = cari.value.trim().toLowerCase()
  if (!q) return POPULER.filter((n) => data.value[n]).concat(semua.filter((n) => !POPULER.includes(n)).slice(0, 150))
  const kunci = [q, ...(ALIAS[q] ?? []), ...Object.entries(ALIAS).filter(([k]) => k.startsWith(q)).flatMap(([, v]) => v)]
  // cocokkan per kata nama ikon (mis. "tag" tidak ikut menangkap "octagon")
  const cocok = (n: string, k: string) => k.includes("-") ? n.includes(k) : n.split("-").some((b) => b.startsWith(k))
  return semua.filter((n) => kunci.some((k) => cocok(n, k))).slice(0, 240)
})

const svg = (n: string, ukuran: number) => {
  const isi = data.value[n] || ""
  const isian = isi.startsWith("f:")
  const tubuh = isi.slice(2)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ukuran}" height="${ukuran}" viewBox="0 0 24 24" fill="${isian ? warna.value : "none"}" stroke="${isian ? "none" : warna.value}" stroke-width="${tebal.value}" stroke-linecap="round" stroke-linejoin="round">${tubuh}</svg>`
}

// dimasukkan sebagai gambar 512 px supaya tetap tajam saat diperbesar
const tambah = (n: string) => {
  const s = svg(n, 512)
  createImageElement("data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(s))))
}
</script>

<style lang="scss" scoped>
.ikon-pool { padding: 16px 14px; overflow-y: auto; }
.atur { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #4b5563; margin-bottom: 10px; }
.ket { font-size: 12px; color: #6b7280; margin: 6px 0; &.kecil { font-size: 10px; margin-top: 12px; } }
.grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; }
.ikon {
  display: grid; place-items: center; aspect-ratio: 1; border: 1px solid transparent; border-radius: 6px; background: #f9fafb; cursor: pointer;
  &:hover { border-color: $themeColor; background: #fff; }
}
</style>
