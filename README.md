# Olelaa Akun

Aplikasi desktop Windows untuk mengelola banyak akun marketplace dan sosmed (TikTok, TikTok Shop, Shopee, Instagram, Facebook, WhatsApp) milik PT Pusat Interior Indonesia.

- Tiap akun punya login terpisah, tampil sebagai karyawan di kantor virtual.
- Mode tim lewat Supabase: Owner, Ketua, Staff; tugas balas komentar per shift; bank template tim.
- Analitik konten (Skor Konten), voiceover lewat VoiceStudio lokal.

## Download
Ambil `OlelaaAkun-Portable.exe` di menu **Releases**, lalu klik dua kali. Tidak perlu install.

## Supabase
Jalankan `supabase/mode-tim.sql` di SQL Editor (aman dijalankan ulang).

## Build dari source
```
npm install
npm run dist
```
Hasil: `dist/OlelaaAkun-Portable.exe`.

Aset kantor dari paket Claude Office (lisensi MIT, lihat `renderer/assets/office/LICENSE-claude-office.txt`).
