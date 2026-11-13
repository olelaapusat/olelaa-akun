<template>
  <div>
    <el-tour v-model="open" @close="closeTour()" @finish="closeTour()">
      <el-tour-step target=".left-top-tabs" title="">
        <div>Buat desain cepat, buka file, dan atur posisi dengan garis bantu.</div>
      </el-tour-step>
      <el-tour-step target="#left-tabs-editor" :title="$t('message.edit')" description="Susun gambar dan teks dengan mudah." />
      <el-tour-step target="#left-tabs-template" :title="$t('message.template')" description="Pilih ukuran siap pakai untuk TikTok, Instagram, dan Shopee." />
      <el-tour-step target="#left-tabs-material" :title="$t('message.material')" description="Tambahkan bentuk dan garis." />
      <el-tour-step target="#left-tabs-text" :title="$t('message.text')" description="Tambahkan teks mendatar, tegak, atau bergaris tepi." />
      <el-tour-step target="#left-tabs-image" :title="$t('message.image')" description="Unggah foto produk dan logo." />
      <el-tour-step target="#left-tabs-toolkit" :title="$t('message.tool')" description="Buat barcode dan kode QR dengan cepat." />
      <el-tour-step target="#left-tabs-layer" :title="$t('message.layer')" description="Atur urutan, sembunyikan, atau kunci lapisan." />
      <el-tour-step target="#left-tabs-help" :title="$t('message.help')" description="Lihat daftar tombol pintas." />
    </el-tour>
  </div>
</template>

<script setup>
import { ref } from "vue";
import { localStorage } from "@/utils/storage";

const open = ref(localStorage.get("YFT_DESIGN_TOUR") ?? true);
const closeTour = () => {
  open.value = false;
  localStorage.set("YFT_DESIGN_TOUR", false);
};
</script>

<style lang="scss" scoped></style>
