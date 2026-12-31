/*
  Kabar sistem otomatis (API TikTok/Shopee): masalah & "sudah pulih", per orang sesuai tugas
  (Owner & Syahril semua; Arsyil/Diyan pesanan & resi; Arsyil/Cici retur; Cici keuangan — diatur di database).
  Diambil dari database (notif_sistem_desktop) tiap 1 menit dan saat jendela dibuka lagi, lalu tampil
  sebagai notifikasi Windows. Satu kabar hanya muncul sekali (ditandai sudah tampil di desktop).
  Klik notifikasi = buka halaman yang perlu dicek (Status API untuk Owner, Cetak Resi/Retur/Cek Laporan untuk staf).
*/
const KS = { muat: false, at: 0 };

async function ksBuka(app, jalur) {
  let asal = WEB_ASAL;
  try { const u = await webUrl('gudang'); if (u && !/lovable/i.test(u)) asal = new URL(u).origin; } catch {}
  const jenis = app === 'kendali' ? 'kendali' : 'gudang';
  try { if (await window.api.pindahWeb?.(jenis, jalur)) return; } catch {}
  await window.api.openWeb(jenis, await masukOtomatis(asal + jalur), true);
}

async function ksLoad() {
  if (KS.muat || !Team.connected) return;
  KS.muat = true;
  try {
    const { data, error } = await Team.rpc('notif_sistem_desktop');
    KS.at = Date.now();
    if (error || !Array.isArray(data) || !data.length) return;
    if (typeof Notification === 'undefined') return;
    // banyak kabar sekaligus (mis. aplikasi baru dibuka): tampilkan 3 terakhir saja
    data.slice(-3).forEach((k) => {
      try {
        const n = new Notification(k.judul, { body: k.pesan, silent: k.jenis === 'pulih', requireInteraction: k.jenis === 'masalah' });
        n.onclick = () => { window.api.fokus(); ksBuka(k.app, k.jalur); };
      } catch {}
    });
  } catch {
    // diam saja: notifikasi tambahan, jangan ganggu aplikasi kalau gagal
  } finally {
    KS.muat = false;
  }
}

setTimeout(ksLoad, 20000);
setInterval(ksLoad, 60 * 1000);
window.addEventListener('focus', () => { if (Date.now() - KS.at > 30 * 1000) ksLoad(); });
