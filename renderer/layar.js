/*
  Lihat layar staff.
  - Di aplikasi staff: selama Owner/Ketua sedang melihat, kirim gambar kecil layar akun yang terakhir dipakai
    tiap 3 detik, dan tampilkan tanda "Layar sedang dilihat" supaya staff tahu.
  - Di aplikasi Owner/Ketua: dialog detail staff menampilkan gambar itu.
  Gambar hanya diteruskan lewat realtime, tidak disimpan di database.
*/
let lastActiveId = null;
window.api.onFocus(({ id }) => { lastActiveId = id; });
window.api.onPulse(({ id }) => { lastActiveId = id; });

function pickScreen() {
  const live = (id) => { const s = state[id]; return s && s.thumb && (s.status === 'aktif' || s.status === 'memuat'); };
  if (lastActiveId && live(lastActiveId)) return accounts.find((a) => a.id === lastActiveId);
  return accounts.find((a) => live(a.id)) || null;
}

const shrink = (dataUrl) => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => {
    const w = Math.min(760, img.naturalWidth), h = Math.round(img.naturalHeight * (w / img.naturalWidth));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    resolve(c.toDataURL('image/jpeg', 0.6));
  };
  img.onerror = () => resolve(null);
  img.src = dataUrl;
});

let sending = false;
async function screenTick() {
  const pill = $('#watchPill');
  const on = Team.connected && Team.beingWatched;
  pill.hidden = !on;
  if (!on) return;
  pill.textContent = `Layar sedang dilihat ${Team.watchedBy}`;
  if (sending) return;
  sending = true;
  try {
    const a = pickScreen();
    const terbuka = accounts.filter((x) => ['aktif', 'memuat', 'jeda'].includes(st(x.id).status)).map((x) => x.name).slice(0, 20);
    if (!a) { Team.sendFrame({ akun: null, terbuka, at: new Date().toISOString() }); return; }
    const img = await shrink(st(a.id).thumb);
    Team.sendFrame({ akun: a.name, platform: a.platform, img, terbuka, at: new Date().toISOString() });
  } finally { sending = false; }
}
setInterval(screenTick, 3000);

/* ---------- Sisi Owner/Ketua: tampilkan di dialog detail staff ---------- */
let stopScreen = null, screenWait = 0;
function startStaffScreen(uid) {
  stopStaffScreen();
  const img = $('#stfScreen'), info = $('#stfScreenInfo');
  img.removeAttribute('src');
  img.hidden = true;
  if (Team.staffStatus(uid) === 'mati') { info.textContent = 'Staff sedang offline, layarnya tidak bisa dilihat.'; return; }
  info.textContent = 'Menghubungi aplikasi staff…';
  screenWait = setTimeout(() => {
    info.textContent = 'Belum ada gambar. Pastikan aplikasi staff sudah versi terbaru dan file mode-tim.sql terbaru sudah dijalankan di Supabase.';
  }, 15000);
  stopScreen = Team.watchScreen(uid, (p) => {
    clearTimeout(screenWait);
    const when = new Date(p.at || Date.now()).toLocaleTimeString('id-ID');
    const open = p.terbuka?.length ? ` · terbuka: ${p.terbuka.join(', ')}` : '';
    if (!p.img) {
      img.hidden = true;
      info.textContent = `Staff online, tapi belum ada akun yang dibuka (${when})${open}`;
      return;
    }
    img.src = p.img;
    img.hidden = false;
    info.textContent = `${p.akun} (${platforms[p.platform]?.name || p.platform}) · ${when}${open}`;
  });
}
function stopStaffScreen() {
  clearTimeout(screenWait);
  if (stopScreen) { stopScreen(); stopScreen = null; }
}
