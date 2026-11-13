# Editor Desain Olelaa

Sumber editor di menu **Desain** Olelaa Akun. Diambil dari [dromara/yft-design](https://github.com/dromara/yft-design) (lisensi MIT, lihat `LICENSE`) lalu disesuaikan:

- Bahasa Indonesia (`src/plugins/i18n/lang/id.ts` + teks di kode), tanpa login, GPT, galeri online, dan analytics.
- Ukuran siap pakai Olelaa (`src/configs/olelaa.ts`), font dibundel (@fontsource, OFL), PDF dibuat di laptop (jsPDF).
- Simpan otomatis di laptop (`src/utils/simpanDesain.ts`).

- Hapus latar otomatis di laptop (`src/utils/hapusLatar.ts`): model `silueta.onnx` (rembg, MIT) + onnxruntime-web (MIT).
  File model (44 MB) tidak disimpan dua kali; sebelum build salin dari `../desain/model/silueta.onnx` ke `public/model/`.
- Template Olelaa (`src/configs/templateOlelaa.ts`), Unggahan saya (`src/utils/unggahan.ts`), Ikon Tabler (MIT, `public/ikon.json`).

Build ulang:

```
cd desain-src
npm install --registry=https://registry.npmjs.org
mkdir -p public/model && cp ../desain/model/silueta.onnx public/model/
npx vite build
rm -rf ../desain && cp -r dist ../desain && rm -f ../desain/robots.txt
```
