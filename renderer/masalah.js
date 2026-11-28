/*
  Masalah data dari Gudang & Keuangan (retur belum punya batch, retur belum dicocokkan, batch tanpa harga,
  kekurangan stok saat kirim). Dicek dari database (oa_masalah_data) setiap 3 menit dan saat jendela aplikasi dibuka lagi, hanya untuk modul yang
  orang itu pegang. Muncul di daftar pekerjaan (bar kuning/merah) dan sebagai notifikasi Windows saat ada
  masalah baru atau jumlahnya bertambah.
*/
const MD = { items: [], at: 0, kenal: new Map(), muat: false };

function mdBuka(app, jalur) {
  return (async () => {
    try { if (await window.api.pindahWeb?.(app, jalur)) return; } catch {}
    let asal = WEB_ASAL;
    try { const u = await webUrl(app); if (u && !/lovable/i.test(u)) asal = new URL(u).origin; } catch {}
    await window.api.openWeb(app, await masukOtomatis(asal + jalur), true);
  })();
}

async function mdLoad() {
  if (MD.muat || !Team.connected) return;
  MD.muat = true;
  try {
    const { data, error } = await Team.rpc('oa_masalah_data');
    if (error) return;
    const list = Array.isArray(data) ? data : [];
    const baru = [];
    list.forEach((m) => {
      const n = parseInt(m.judul, 10) || 0;
      const lama = MD.kenal.get(m.kode);
      if (MD.at && (lama == null || n > lama)) baru.push(m);
      MD.kenal.set(m.kode, n);
    });
    [...MD.kenal.keys()].forEach((k) => { if (!list.some((m) => m.kode === k)) MD.kenal.delete(k); });
    MD.items = list;
    // notifikasi Windows: masalah baru, atau sudah ada sejak aplikasi dibuka (sekali)
    const kabar = MD.at ? baru : list;
    MD.at = Date.now();
    if (kabar.length && typeof Notification !== 'undefined' && (typeof pwNotifOn !== 'function' || pwNotifOn())) {
      try {
        const n = new Notification(`Olelaa Akun: ${kabar.length} masalah data perlu dicek`, { body: kabar.slice(0, 3).map((m) => m.judul).join('\n') });
        n.onclick = () => { window.api.fokus(); if (typeof pwDaftar === 'function') { pwDaftar(); if (!$('#dlgWarn').open) $('#dlgWarn').showModal(); } };
      } catch {}
    }
    if (typeof pwPaint === 'function') pwPaint();
  } catch {
    // diam saja: notifikasi ini tambahan, jangan ganggu aplikasi kalau gagal
  } finally {
    MD.muat = false;
  }
}

// dipanggil dari pwKumpul (peringatan.js)
function mdMasalahSaya() {
  return MD.items.map((m) => ({
    id: 'md:' + m.kode + ':' + (parseInt(m.judul, 10) || 0),
    lvl: 'sekarang',
    jenis: m.modul === 'keuangan' ? 'Masalah Keuangan' : 'Masalah Gudang',
    judul: m.judul,
    ket: m.ket,
    go: () => mdBuka(m.modul === 'keuangan' ? 'keuangan' : 'gudang', m.jalur)
  }));
}

setTimeout(mdLoad, 15000);
setInterval(mdLoad, 3 * 60 * 1000);
window.addEventListener("focus", () => { if (Date.now() - MD.at > 60 * 1000) mdLoad(); });
