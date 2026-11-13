# Editor Desain Olelaa

Sumber editor di menu **Desain** Olelaa Akun. Diambil dari [dromara/yft-design](https://github.com/dromara/yft-design) (lisensi MIT, lihat `LICENSE`) lalu disesuaikan:

- Bahasa Indonesia (`src/plugins/i18n/lang/id.ts` + teks di kode), tanpa login, GPT, galeri online, dan analytics.
- Ukuran siap pakai Olelaa (`src/configs/olelaa.ts`), font dibundel (@fontsource, OFL), PDF dibuat di laptop (jsPDF).
- Simpan otomatis di laptop (`src/utils/simpanDesain.ts`).

Build ulang:

```
cd desain-src
npm install --registry=https://registry.npmjs.org
npx vite build
rm -rf ../desain && cp -r dist ../desain && rm -f ../desain/robots.txt
```
