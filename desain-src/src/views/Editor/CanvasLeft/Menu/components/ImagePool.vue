<template>
  <div class="layout-pool">
    <div class="unggah">
      <FileInput @change="(files: FileList) => tambahGambar(files, false)">
        <el-button type="primary" class="w-full">
          <IconUpload class="mr-1" /> {{ $t('message.uploadImages') }}
        </el-button>
      </FileInput>
      <FileInput @change="(files: FileList) => tambahGambar(files, true)">
        <el-button class="w-full mt-2" :loading="sedangHapus">
          <IconMagicWand class="mr-1" v-if="!sedangHapus" /> {{ sedangHapus ? 'Menghapus latar…' : 'Unggah & hapus latar' }}
        </el-button>
      </FileInput>
      <p class="ket">Foto produk, logo, atau gambar dari laptop (JPG, PNG, WEBP). Bisa juga seret file gambar langsung ke kanvas.</p>
    </div>
    <div class="judul">Unggahan saya</div>
    <p v-if="!daftar.length" class="ket kosong">Belum ada. Gambar yang diunggah akan muncul di sini dan bisa dipakai lagi.</p>
    <div class="grid-unggahan">
      <div v-for="u in daftar" :key="u.id" class="item" :title="'Klik untuk menambah ke desain'">
        <img :src="u.thumb" alt="" @click="pakai(u)" />
        <button type="button" class="hapus" title="Hapus dari daftar" @click.stop="buang(u)">×</button>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { onMounted, ref } from "vue";
import { ElMessage } from "element-plus";
import { getImageDataURL } from "@/utils/image";
import { hapusLatar, siapkanHapusLatar } from "@/utils/hapusLatar";
import { daftarUnggahan, simpanUnggahan, hapusUnggahan, type Unggahan } from "@/utils/unggahan";
import useHandleCreate from "@/hooks/useHandleCreate";

const { createImageElement } = useHandleCreate();
const daftar = ref<Unggahan[]>([]);
const sedangHapus = ref(false);

const muatUlang = async () => { daftar.value = await daftarUnggahan(); };
onMounted(() => { void muatUlang(); siapkanHapusLatar(); });

const tambahGambar = async (files: FileList, tanpaLatar: boolean) => {
  const file = files[0];
  if (!file) return;
  let src = await getImageDataURL(file);
  if (tanpaLatar) {
    sedangHapus.value = true;
    try {
      src = await hapusLatar(src);
    } catch {
      ElMessage({ type: "error", message: "Latar gagal dihapus, gambar asli yang dipakai." });
    } finally {
      sedangHapus.value = false;
    }
  }
  createImageElement(src);
  await simpanUnggahan(src);
  await muatUlang();
};

const pakai = (u: Unggahan) => createImageElement(u.src);
const buang = async (u: Unggahan) => { await hapusUnggahan(u.id); await muatUlang(); };
</script>

<style lang="scss" scoped>
.layout-pool {
  overflow-y: auto;
}
.unggah {
  padding: 20px 14px 6px;
  :deep(.el-button + .el-button) { margin-left: 0; }
}
.ket { font-size: 12px; color: #6b7280; margin-top: 10px; line-height: 1.4; }
.kosong { padding: 0 14px; }
.judul { font-weight: 700; font-size: 14px; padding: 10px 14px 0; }
.grid-unggahan {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  padding: 10px 14px 20px;
}
.item {
  position: relative;
  aspect-ratio: 1;
  border: 1px solid $borderColor;
  border-radius: 6px;
  background: repeating-conic-gradient(#f3f4f6 0% 25%, #fff 0% 50%) 50% / 12px 12px;
  overflow: hidden;
  img { width: 100%; height: 100%; object-fit: contain; cursor: pointer; }
  &:hover { border-color: $themeColor; }
  .hapus {
    position: absolute; top: 2px; right: 2px; width: 18px; height: 18px; border-radius: 50%;
    border: 0; background: rgba(0,0,0,.55); color: #fff; font-size: 13px; line-height: 18px; cursor: pointer; display: none;
  }
  &:hover .hapus { display: block; }
}
</style>
