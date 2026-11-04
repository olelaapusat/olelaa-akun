/* Panel "Kesehatan Bisnis" di Kantor (khusus Owner): menampilkan halaman ringkas dari aplikasi Keuangan
   (/ringkas/kesehatan) di dalam dashboard. Masuk otomatis dengan akun Mode tim (tiket sekali pakai)
   kalau Mode tim sudah satu database dengan Keuangan. */
const BISNIS_DEFAULT = 'https://olelaa-gudang.netlify.app';
let bisnisVersi = '';
let bisnisBuka = (() => { try { return localStorage.getItem('bisnis-buka') === '1'; } catch { return false; } })();

async function bisnisUrl() {
  // ikuti alamat tombol Keuangan kalau sudah diarahkan ke aplikasi baru; selain itu pakai alamat bawaan
  let asal = BISNIS_DEFAULT;
  try {
    const u = typeof webUrl === 'function' ? await webUrl('keuangan') : '';
    if (u && !/lovable/i.test(u)) asal = new URL(u).origin;
  } catch {}
  return asal + '/ringkas/kesehatan';
}

function tulisInfo(wv) {
  let alasan = ssoAlasan;
  let jalur = ''; try { jalur = wv ? new URL(wv.getURL()).pathname : ''; } catch {}
  if (!alasan && jalur === '/auth') alasan = 'tiket ditolak oleh aplikasi web. Pastikan fungsi tiket-masuk sama persis dengan file tiket-masuk.ts, lalu klik Muat ulang.';
  $('#bisnisInfo').textContent = (alasan ? 'Belum bisa masuk otomatis: ' + alasan : 'Dari aplikasi Keuangan.') + (bisnisVersi ? ` (v${bisnisVersi})` : '');
}

let bisnisMemuat = false;
async function isiBisnis(paksa) {
  const box = $('#bisnisIsi');
  if (bisnisMemuat || (box.querySelector('webview') && !paksa)) return; // jangan minta tiket dua kali bersamaan
  bisnisMemuat = true;
  let url;
  try { url = await masukOtomatis(await bisnisUrl()); } finally { bisnisMemuat = false; }
  let wv = box.querySelector('webview');
  if (!bisnisVersi) { try { bisnisVersi = await window.api.versi(); } catch {} }
  tulisInfo(wv);
  if (wv) { wv.loadURL(url); return; }
  wv = document.createElement('webview');
  wv.setAttribute('partition', 'persist:web-keuangan');
  wv.setAttribute('src', url);
  wv.className = 'bisnis-web';
  wv.addEventListener('did-fail-load', (e) => {
    if (e.errorCode === -3) return; // dibatalkan (pindah halaman)
    $('#bisnisInfo').textContent = 'Halaman tidak bisa dibuka. Cek internet, lalu klik Muat ulang.';
  });
  wv.addEventListener('did-finish-load', () => tulisInfo(wv));
  wv.addEventListener('did-navigate-in-page', () => tulisInfo(wv));
  box.appendChild(wv);
}

function paintBisnis() {
  const v = document.body.dataset.view;
  const boleh = typeof Team === 'object' && Team.connected && Team.isOwner && (v === 'kantor' || v === 'tim');
  $('#btnBisnis').hidden = !boleh;
  $('#btnBisnis').classList.toggle('on', bisnisBuka);
  $('#btnBisnis').setAttribute('aria-pressed', String(bisnisBuka));
  $('#bisnisPanel').hidden = !(boleh && bisnisBuka);
  if (boleh && bisnisBuka) isiBisnis(false);
}

function setBisnis(buka) {
  bisnisBuka = buka;
  try { localStorage.setItem('bisnis-buka', buka ? '1' : '0'); } catch {}
  paintBisnis();
}
$('#btnBisnis').onclick = () => setBisnis(!bisnisBuka);
$('#bisnisTutup').onclick = () => setBisnis(false);
$('#bisnisMuat').onclick = () => isiBisnis(true);
setInterval(paintBisnis, 3000); // ikut berganti saat login/logout atau pindah tampilan
