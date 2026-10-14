// Jendela Dokumen Penjualan: laporkan langkah penting (buat, simpan, finalkan, cetak) ke Olelaa Akun
// supaya Owner bisa melihatnya di Kantor. Tidak membaca isi dokumen selain jenis menunya.
const { ipcRenderer } = require('electron');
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
