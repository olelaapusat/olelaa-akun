<template>
  <div class="ukuran-pool">
    <div class="judul">Ukuran siap pakai</div>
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
import { ElMessageBox } from "element-plus"
import useHandleTemplate from "@/hooks/useHandleTemplate"
import { UKURAN_OLELAA, type UkuranOlelaa } from "@/configs/olelaa"

const { tambahHalamanUkuran, desainBaruUkuran } = useHandleTemplate()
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
