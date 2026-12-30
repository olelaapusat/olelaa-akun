/*
  Upload Facebook otomatis (proses utama).
  - Hanya Halaman (Fanpage): API resmi Meta tidak menerima akun pribadi.
  - Token Halaman disimpan terenkripsi di laptop ini saja (safeStorage) dan tidak pernah dikirim ke tampilan.
  - Langkah per Halaman: mulai sesi -> kirim file -> terbitkan / jadwalkan -> pantau -> komentar pertama.
  Rujukan: developers.facebook.com/documentation/video-api/guides/reels-publishing
*/
const fs = require('fs');
const http = require('http');
const https = require('https');
const { URL, URLSearchParams } = require('url');

const VERSI = 'v27.0';
const BATAS_24JAM = 30;                 // aturan Meta: 30 Reels per Halaman per 24 jam berjalan
const IZIN = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'pages_manage_engagement'];
const HARI = 24 * 3600e3;
const jeda = (ms) => new Promise((r) => setTimeout(r, ms));

const PESAN = {
  1363040: 'Bentuk videonya tidak didukung. Pakai video tegak 9:16.',
  1363127: 'Resolusi video terlalu kecil. Minimal 540 x 960, disarankan 1080 x 1920.',
  1363128: 'Durasi harus 3 sampai 90 detik.',
  1363129: 'Frame rate video harus 24 sampai 60 fps.'
};
function pesanGalat(e) {
  if (PESAN[e?.error_subcode] || PESAN[e?.code]) return PESAN[e.error_subcode] || PESAN[e.code];
  if (e?.code === 190) return 'Izin Facebook sudah tidak berlaku (misalnya ganti password). Hubungkan ulang.';
  if (e?.code === 10 || (e?.code >= 200 && e?.code < 300)) return 'Izin untuk Halaman ini kurang. Hubungkan ulang dan centang semua izin yang diminta.';
  if ([4, 17, 32, 613].includes(e?.code)) return 'Facebook membatasi sementara karena terlalu banyak permintaan. Coba lagi nanti.';
  return String(e?.error_user_msg || e?.message || 'Facebook menolak permintaan ini.').slice(0, 300);
}
class GalatFb extends Error { constructor(e) { super(pesanGalat(e)); this.kode = e?.code; } }

function buatFacebook({ baca, simpan, enkripsi, dekripsi, graph = 'https://graph.facebook.com', rupload = 'https://rupload.facebook.com', tunggu = 5000, maksPantau = 60 }) {
  let sibuk = false;
  const data = () => { const d = baca() || {}; return { halaman: d.halaman || [], jejak: d.jejak || {} }; };

  function minta(alamat, { method = 'GET', headers = {}, isi, file, kemajuan } = {}) {
    return new Promise((ok, gagal) => {
      const u = new URL(alamat);
      const req = (u.protocol === 'http:' ? http : https).request(u, { method, headers }, (res) => {
        let teks = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { teks += c; });
        res.on('error', gagal);
        res.on('end', () => {
          let j; try { j = JSON.parse(teks); } catch { return gagal(new Error('Jawaban Facebook tidak terbaca. Coba lagi.')); }
          if (j.error || res.statusCode >= 400) return gagal(new GalatFb(j.error || j.debug_info || {}));
          ok(j);
        });
      });
      req.setTimeout(120000, () => req.destroy(new Error('Koneksi ke Facebook terlalu lama tidak menjawab.')));
      req.on('error', (e) => gagal(/^(ENOTFOUND|ECONN|EAI_AGAIN|ENET|EPIPE)/.test(e.code || '') ? new Error('Koneksi internet terputus.') : e));
      if (!file) { if (isi) req.write(isi); req.end(); return; }
      let kirim = 0;
      const s = fs.createReadStream(file.path);
      s.on('data', (c) => { kirim += c.length; kemajuan?.(Math.round((kirim / file.size) * 100)); });
      s.on('error', (e) => req.destroy(e));
      s.pipe(req);
    });
  }
  const ambil = (jalur, q) => minta(`${graph}/${VERSI}/${jalur}?${new URLSearchParams(q)}`);
  const kirim = (jalur, q) => {
    const isi = new URLSearchParams(q).toString();
    return minta(`${graph}/${VERSI}/${jalur}`, { method: 'POST', isi, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(isi) } });
  };

  const terpakai = (d, id) => (d.jejak[id] || []).filter((t) => t > Date.now() - HARI).length;
  function status() {
    const d = data();
    return { sibuk, batas: BATAS_24JAM, halaman: d.halaman.map((h) => ({ id: h.id, nama: h.nama, terpakai: terpakai(d, h.id) })) };
  }

  // Token sementara ditukar jadi token panjang, lalu diambil token tiap Halaman (tidak punya tanggal kedaluwarsa).
  async function hubungkan({ appId, appSecret, token }) {
    appId = String(appId || '').trim(); appSecret = String(appSecret || '').trim(); token = String(token || '').trim();
    if (!/^\d{5,25}$/.test(appId)) throw new Error('App ID harus berupa angka.');
    if (!appSecret || !token) throw new Error('Isi App Secret dan token.');
    const panjang = (await ambil('oauth/access_token', { grant_type: 'fb_exchange_token', client_id: appId, client_secret: appSecret, fb_exchange_token: token })).access_token;
    const punya = ((await ambil('me/permissions', { access_token: panjang })).data || []).filter((p) => p.status === 'granted').map((p) => p.permission);
    const kurang = IZIN.filter((i) => !punya.includes(i));
    if (kurang.length) throw new Error('Izin ini belum dicentang: ' + kurang.join(', '));
    const baru = [];
    let after = '';
    do {
      const r = await ambil('me/accounts', { fields: 'id,name,access_token', limit: 100, access_token: panjang, ...(after && { after }) });
      baru.push(...(r.data || []).filter((h) => h.access_token));
      after = r.paging?.next ? r.paging.cursors?.after || '' : '';
    } while (after);
    if (!baru.length) throw new Error('Tidak ada Halaman yang diizinkan. Ulangi dan centang Halamannya.');
    const d = data();
    for (const h of baru) {
      const isi = { id: String(h.id), nama: h.name, rahasia: enkripsi(h.access_token) };
      const i = d.halaman.findIndex((x) => x.id === isi.id);
      if (i >= 0) d.halaman[i] = isi; else d.halaman.push(isi);
    }
    simpan(d);
    return status();
  }
  function lepas(id) { const d = data(); d.halaman = d.halaman.filter((h) => h.id !== String(id)); simpan(d); return status(); }

  // Tunggu sampai Facebook selesai mengolah. Untuk jadwal cukup sampai olah selesai.
  async function pantau(videoId, token, terjadwal) {
    for (let i = 0; i < maksPantau; i++) {
      await jeda(tunggu);
      let s; try { s = (await ambil(videoId, { fields: 'status', access_token: token })).status || {}; } catch (e) { if (e.kode === 190) throw e; continue; }
      const galat = [s.uploading_phase, s.processing_phase, s.publishing_phase].map((f) => f?.error || f?.errors?.[0]).find(Boolean);
      if (galat || s.video_status === 'error') throw new GalatFb(galat || { message: 'Facebook gagal mengolah video ini.' });
      if (s.publishing_phase?.status === 'complete' || (terjadwal && s.processing_phase?.status === 'complete')) return true;
    }
    return false;
  }

  async function satuHalaman(h, o, file, lapor) {
    const token = dekripsi(h.rahasia);
    lapor('mulai', 'Menyiapkan…');
    const vid = String((await kirim(`${h.id}/video_reels`, { upload_phase: 'start', access_token: token })).video_id || '');
    if (!/^\d+$/.test(vid)) throw new Error('Facebook tidak memberi nomor video. Coba lagi.');
    await minta(`${rupload}/video-upload/${VERSI}/${vid}`, { method: 'POST', file, kemajuan: (p) => lapor('unggah', `Mengunggah ${p}%`),
      headers: { Authorization: 'OAuth ' + token, offset: '0', file_size: String(file.size), 'Content-Type': 'application/octet-stream', 'Content-Length': file.size } });
    lapor('terbit', o.jadwal ? 'Menjadwalkan…' : 'Menerbitkan…');
    try {
      await kirim(`${h.id}/video_reels`, { upload_phase: 'finish', video_id: vid, description: o.caption, access_token: token,
        ...(o.jadwal ? { video_state: 'SCHEDULED', scheduled_publish_time: Math.floor(o.jadwal / 1000) } : { video_state: 'PUBLISHED' }) });
    } catch (e) {
      // koneksi putus di langkah ini: bisa saja sudah tayang, jadi jangan diulang otomatis
      if (!(e instanceof GalatFb)) throw new Error('Koneksi putus saat menerbitkan. Cek dulu Halamannya sebelum mengulang, supaya tidak dobel.');
      throw e;
    }
    const d = data();
    d.jejak[h.id] = [...(d.jejak[h.id] || []).filter((t) => t > Date.now() - HARI), Date.now()];
    simpan(d);
    lapor('olah', 'Facebook sedang mengolah video…');
    const beres = await pantau(vid, token, !!o.jadwal);
    if (!beres) return { ok: true, pesan: 'Sudah dikirim, tapi Facebook masih mengolah. Cek Halamannya beberapa menit lagi.' + (o.komentar ? ' Komentar pertama belum dipasang.' : '') };
    if (o.jadwal) return { ok: true, pesan: 'Terjadwal di Facebook.' };
    if (!o.komentar) return { ok: true, pesan: 'Sudah tayang.' };
    try { await kirim(`${vid}/comments`, { message: o.komentar, access_token: token }); return { ok: true, pesan: 'Sudah tayang, komentar pertama terpasang.' }; }
    catch (e) { return { ok: true, pesan: 'Sudah tayang, tapi komentar pertama gagal: ' + e.message }; }
  }

  // o: { tujuan: [{ id, file, caption }], komentar, jadwal (ms) | null }. Tiap Halaman punya video & caption sendiri.
  async function upload(o, lapor = () => {}) {
    if (sibuk) throw new Error('Upload sebelumnya masih berjalan.');
    const jadwal = o.jadwal ? Number(o.jadwal) : null;
    if (jadwal && !(jadwal > Date.now() + 15 * 60e3 && jadwal < Date.now() + 28 * HARI)) throw new Error('Jadwal harus minimal 15 menit dan maksimal 28 hari dari sekarang.');
    const d = data();
    const tujuan = (o.tujuan || []).map((t) => ({ h: d.halaman.find((h) => h.id === String(t.id)), file: t.file, caption: String(t.caption || '').slice(0, 2000) })).filter((t) => t.h);
    if (!tujuan.length) throw new Error('Pilih minimal satu Halaman.');
    // semua file diperiksa dulu, supaya tidak berhenti di tengah jalan
    for (const t of tujuan) {
      try { t.size = fs.statSync(t.file).size; } catch { throw new Error(`Video untuk ${t.h.nama} tidak ditemukan. Pilih ulang.`); }
      if (!t.size) throw new Error(`File video untuk ${t.h.nama} kosong.`);
    }
    sibuk = true;
    const hasil = [];
    try {
      for (const t of tujuan) {   // satu per satu supaya internet & laptop kecil tidak berat
        let r;
        if (terpakai(data(), t.h.id) >= BATAS_24JAM) r = { ok: false, pesan: `Jatah ${BATAS_24JAM} Reels per 24 jam sudah habis.` };
        else {
          try { r = await satuHalaman(t.h, { caption: t.caption, komentar: jadwal ? '' : String(o.komentar || '').trim().slice(0, 2000), jadwal }, { path: t.file, size: t.size }, (tahap, pesan) => lapor({ id: t.h.id, tahap, pesan })); }
          catch (e) { r = { ok: false, pesan: e.message }; }
        }
        hasil.push({ id: t.h.id, nama: t.h.nama, ...r });
        lapor({ id: t.h.id, tahap: r.ok ? 'selesai' : 'gagal', pesan: r.pesan });
      }
    } finally { sibuk = false; }
    return { hasil, terjadwal: !!jadwal };
  }
  return { status, hubungkan, lepas, upload, sibuk: () => sibuk };
}
module.exports = { buatFacebook };
