<template>
  <div class="ukuran-pool">
    <div class="judul">Template Olelaa</div>
    <p class="ket">Klik untuk memakai. Ganti foto: klik kotak foto lalu "Ganti gambar" di kanan. Ganti teks: klik 2x.</p>
    <div class="grid-template">
      <button v-for="(tp, i) in TEMPLATE_OLELAA" :key="tp.nama" type="button" class="kartu" @click="pakaiTemplate(tp)">
        <img v-if="pratinjau[i]" :src="pratinjau[i]" alt="" />
        <span v-else class="muat">Memuat…</span>
        <b>{{ tp.nama }}</b>
        <small>{{ tp.kategori }}</small>
      </button>
    </div>
    <div class="judul mt">Ukuran siap pakai</div>
    <p class="ket">Klik untuk menambah halaman baru dengan ukuran ini. Desain tersimpan otomatis di laptop ini.</p>
    <div class="daftar">
      <button v-for="u in UKURAN_OLELAA" :key="u.nama" class="ukuran" type="button" @click="tambah(u)">
        <span class="kotak-wrap">
          <span class="kotak" :style="kotakStyle(u)"></span>
        </span>
        <span class="teks">
          <b>{{ u.nama }}</b>
          <small>{{ u.lebar }} × {{ u.tinggi }} px · {{ u.untuk }}</small>
        </span>
      </button>
    </div>
    <div class="judul mt">Mulai dari awal</div>
    <p class="ket">Hapus semua halaman dan mulai desain kosong. Simpan dulu lewat Unduh &gt; JSON kalau masih perlu.</p>
    <el-select v-model="ukuranBaru" class="w-full" placeholder="Pilih ukuran">
      <el-option v-for="u in UKURAN_OLELAA" :key="u.nama" :label="`${u.nama} (${u.lebar}×${u.tinggi})`" :value="u.nama" />
    </el-select>
    <el-button class="w-full mt-2" type="danger" plain @click="desainBaru">Desain baru (kosong)</el-button>
  </div>
</template>

<script lang="ts" setup>
import { ref } from "vue"
import useCanvas from "@/views/Canvas/useCanvas"
import { ElMessageBox } from "element-plus"
import useHandleTemplate from "@/hooks/useHandleTemplate"
import { UKURAN_OLELAA, type UkuranOlelaa } from "@/configs/olelaa"
import { TEMPLATE_OLELAA, type TemplateOlelaa } from "@/configs/templateOlelaa"
import { StaticCanvas } from "fabric"
import { onMounted } from "vue"
import { useTemplatesStore } from "@/store"
import { WorkSpaceDrawType } from "@/configs/canvas"
import useCanvasScale from "@/hooks/useCanvasScale"
import { FONT_OLELAA } from "@/configs/olelaa"

const { tambahHalamanUkuran, desainBaruUkuran, addTemplate } = useHandleTemplate()
const templatesStore = useTemplatesStore()

// Gambar kecil tiap template dibuat sekali saat panel dibuka
const pratinjau = ref<string[]>([])
let sudah = false
onMounted(async () => {
  if (sudah) return
  sudah = true
  await Promise.all(FONT_OLELAA.map((f) => document.fonts.load(`40px "${f.value}"`).catch(() => null)))
  for (let i = 0; i < TEMPLATE_OLELAA.length; i++) {
    try {
      const tpl = TEMPLATE_OLELAA[i].buat() as any
      const ruang = tpl.objects.find((o: any) => o.id === WorkSpaceDrawType)
      const c = new StaticCanvas(undefined, { width: ruang.width, height: ruang.height, renderOnAddRemove: false })
      await c.loadFromJSON({ objects: tpl.objects })
      c.renderAll()
      pratinjau.value[i] = c.toDataURL({ format: "jpeg", quality: 0.8, multiplier: 240 / ruang.width })
      c.dispose()
    } catch {
      /* lewati pratinjau yang gagal */
    }
  }
})

// Halaman ini masih kosong → diganti template; kalau sudah ada isinya → template jadi halaman baru
const pakaiTemplate = async (tp: TemplateOlelaa) => {
  const { setCanvasTransform } = useCanvasScale()
  const tpl = tp.buat()
  const [canvas] = useCanvas()
  const isi = canvas.getObjects().filter((o: any) => o.selectable !== false && !String(o.id || "").startsWith("WorkSpace"))
  if (!isi.length) {
    templatesStore.templates.splice(templatesStore.templateIndex, 1, tpl)
    await templatesStore.renderTemplate()
  } else {
    await addTemplate(tpl)
  }
  setCanvasTransform()
}
const ukuranBaru = ref(UKURAN_OLELAA[0].nama)

const kotakStyle = (u: UkuranOlelaa) => {
  const s = 34 / Math.max(u.lebar, u.tinggi)
  return { width: `${Math.round(u.lebar * s)}px`, height: `${Math.round(u.tinggi * s)}px` }
}

const tambah = (u: UkuranOlelaa) => tambahHalamanUkuran(u.lebar, u.tinggi)

const desainBaru = async () => {
  const u = UKURAN_OLELAA.find((x) => x.nama === ukuranBaru.value) ?? UKURAN_OLELAA[0]
  try {
    await ElMessageBox.confirm("Semua halaman yang sekarang akan dihapus. Lanjut?", "Desain baru", {
      confirmButtonText: "Ya, mulai baru",
      cancelButtonText: "Batal",
      type: "warning",
    })
  } catch {
    return
  }
  await desainBaruUkuran(u.lebar, u.tinggi)
}
</script>

<style lang="scss" scoped>
.ukuran-pool {
  padding: 16px 14px;
  overflow-y: auto;
}
.judul {
  font-weight: 700;
  font-size: 15px;
  &.mt { margin-top: 20px; }
}
.ket {
  font-size: 12px;
  color: #6b7280;
  margin: 4px 0 10px;
  line-height: 1.4;
}
.grid-template {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.kartu {
  display: grid;
  gap: 2px;
  padding: 6px;
  border: 1px solid $borderColor;
  border-radius: 8px;
  background: #fff;
  text-align: left;
  cursor: pointer;
  img { width: 100%; aspect-ratio: 1; object-fit: contain; background: #f5f5f4; border-radius: 4px; }
  .muat { display: grid; place-items: center; aspect-ratio: 1; background: #f5f5f4; font-size: 11px; color: #9ca3af; border-radius: 4px; }
  b { font-size: 12px; line-height: 1.2; }
  small { font-size: 10px; color: #6b7280; }
  &:hover { border-color: $themeColor; }
}
.daftar {
  display: grid;
  gap: 6px;
}
.ukuran {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px;
  border: 1px solid $borderColor;
  border-radius: 6px;
  background: #fff;
  text-align: left;
  cursor: pointer;
  &:hover { border-color: $themeColor; background: #f5f9ff; }
}
.kotak-wrap {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.kotak {
  display: block;
  border: 2px solid $themeColor;
  border-radius: 2px;
}
.teks {
  display: grid;
  b { font-size: 13px; }
  small { font-size: 11px; color: #6b7280; }
}
</style>
