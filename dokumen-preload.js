// Jendela Dokumen Penjualan: laporkan langkah penting (buat, simpan, finalkan, cetak) ke Olelaa Akun
// supaya Owner bisa melihatnya di Kantor. Tidak membaca isi dokumen selain jenis menunya.
const { ipcRenderer, contextBridge } = require('electron');
const AKSI = {
  'new-doc': 'Mulai membuat', 'save-draft': 'Simpan draft', 'finalize-doc': 'Finalkan', 'go-finalize': 'Finalkan',
  'download-pdf': 'Cetak PDF', 'set-status': 'Ubah status', 'open-payment': 'Catat pembayaran', 'revise-doc': 'Revisi'
};
const POS = { 'finalize-doc': 'kirim', 'go-finalize': 'kirim', 'download-pdf': 'kirim' };
window.addEventListener('click', (e) => {
  const el = e.target.closest && e.target.closest('[data-action]');
  if (!el) return;
  const a = el.getAttribute('data-action');
  if (!AKSI[a]) return;
  const modul = (document.querySelector('.topbar-title') || {}).textContent || 'dokumen';
  ipcRenderer.send('dok:aksi', { label: `${AKSI[a]} ${modul}`.slice(0, 60), pos: POS[a] || 'ketik' });
}, true);

// Kode koneksi Firebase: diisi otomatis dari Olelaa Akun (dibagikan Owner lewat Mode tim),
// jadi staff tidak perlu menempel kode koneksi di setiap komputer.
const CFG_KEY = 'dpo_firebase_config', NAME_KEY = 'dpo_viewer_name';
try {
  const d = ipcRenderer.sendSync('dok:cfg') || {};
  if (d.cfg && !localStorage.getItem(CFG_KEY)) localStorage.setItem(CFG_KEY, JSON.stringify(d.cfg));
  if (d.nama && !localStorage.getItem(NAME_KEY)) localStorage.setItem(NAME_KEY, d.nama);
  if (d.owner) localStorage.setItem('dpo_role', 'owner');   // Owner di Olelaa Akun = Owner di sini (bisa buka Pengaturan)
} catch {}
let cfgTerakhir = '';
// kode yang sudah tersimpan di komputer ini juga dilaporkan sekali (supaya Owner bisa membagikannya ke tim)
setInterval(() => {
  let now = ''; try { now = localStorage.getItem(CFG_KEY) || ''; } catch {}
  if (now && now !== cfgTerakhir) { cfgTerakhir = now; try { ipcRenderer.send('dok:cfg-simpan', JSON.parse(now)); } catch {} }
}, 2000);
setTimeout(() => { cfgTerakhir = ''; }, 0);

// Cetak langsung (tanpa jendela print) ke printer yang dipilih di komputer ini
try {
  contextBridge.exposeInMainWorld('olelaaCetak', {
    printers: () => ipcRenderer.invoke('dok:printers'),
    bukaPdf: (data, nama) => ipcRenderer.invoke('dok:buka-pdf', data, String(nama || '')),
    cetak: (o) => ipcRenderer.invoke('dok:cetak', { printer: String(o?.printer || ''), w: Number(o?.w) || 0, h: Number(o?.h) || 0, kertas: ['A4', 'A5'].includes(o?.kertas) ? o.kertas : '' })
  });
} catch {}
