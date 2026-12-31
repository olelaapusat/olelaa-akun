// Aturan Broadcast setengah otomatis: daftar grup, alamat buat posting per platform, catatan sudah posting.
const HARI = 24 * 3600e3;
const isVideo = (f) => /\.(mp4|mov)$/i.test(f || '');

function rapikan(d) { return { grup: Array.isArray(d?.grup) ? d.grup : [], riwayat: d?.riwayat && typeof d.riwayat === 'object' ? d.riwayat : {} }; }

// Terima link grup dalam bentuk apa pun (www/m/web, dengan ekor ?ref=...), simpan bentuk bakunya.
function linkGrup(t) {
  let u; try { u = new URL(/^https?:/i.test(t) ? t : 'https://' + t); } catch { return null; }
  if (!/^(www\.|m\.|web\.)?facebook\.com$/i.test(u.hostname)) return null;
  const m = u.pathname.match(/^\/groups\/([A-Za-z0-9._-]+)/);
  return m && !/^(feed|discover|joins|create)$/i.test(m[1]) ? m[1].toLowerCase() : null;
}
// Satu baris satu grup: "Nama grup | link" atau link saja. Satu grup hanya boleh dipegang satu akun.
function tambahGrup(d, teks, akun) {
  let baru = 0, dobel = 0; const salah = [];
  for (const baris of String(teks || '').split('\n').map((b) => b.trim()).filter(Boolean).slice(0, 300)) {
    const m = baris.match(/(https?:\/\/)?([a-z]+\.)?facebook\.com\/\S+/i), id = m && linkGrup(m[0]);
    if (!id) { salah.push(baris.slice(0, 60)); continue; }
    if (d.grup.some((g) => g.id === id)) { dobel++; continue; }
    const nama = baris.replace(m[0], '').replace(/^[\s|,;:-]+|[\s|,;:-]+$/g, '').slice(0, 80) || id;
    d.grup.push({ id, nama, url: 'https://www.facebook.com/groups/' + id, akun }); baru++;
  }
  return { baru, dobel, salah };
}
function alamat(platform, teks, media) {
  if (platform === 'facebook') return isVideo(media) ? 'https://www.facebook.com/reels/create' : 'https://www.facebook.com/';
  if (platform === 'threads') return 'https://www.threads.com/intent/post?text=' + encodeURIComponent(teks);
  if (platform === 'tiktok') return 'https://www.tiktok.com/tiktokstudio/upload';
  if (platform === 'instagram') return 'https://www.instagram.com/';
  return null;
}
function catat(d, kunci, kini = Date.now()) {
  if (!/^[ga]:/.test(kunci)) throw new Error('Tujuan tidak dikenal.');
  d.riwayat[kunci] = kini;
  for (const k of Object.keys(d.riwayat)) if (d.riwayat[k] < kini - 90 * HARI) delete d.riwayat[k];
}
module.exports = { rapikan, linkGrup, tambahGrup, alamat, catat };
