// Jalankan: node --test uji/facebook.test.js
const test = require('node:test'); const assert = require('node:assert');
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { buatFacebook } = require('../facebook');

async function siap(ubah = {}) {
  const log = []; let simpanan = {};
  const srv = http.createServer((q, s) => {
    const b = []; q.on('data', (c) => b.push(c)); q.on('end', () => {
      const u = new URL(q.url, 'http://x'), p = u.pathname.replace('/v27.0', ''), isi = Buffer.concat(b), form = Object.fromEntries(new URLSearchParams(isi.toString()));
      log.push({ m: q.method, p, form, q: Object.fromEntries(u.searchParams), h: q.headers, n: isi.length });
      const jawab = (j, k = 200) => { s.writeHead(k); s.end(JSON.stringify(j)); };
      if (ubah.jawab && ubah.jawab({ p, form, jawab, q, s })) return;
      if (p === '/oauth/access_token') return jawab({ access_token: 'PANJANG' });
      if (p === '/me/permissions') return jawab({ data: (ubah.izin || ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'pages_manage_engagement']).map((permission) => ({ permission, status: 'granted' })) });
      if (p === '/me/accounts') return jawab(u.searchParams.get('after') ? { data: [{ id: '3', name: 'C', access_token: 'T3' }] } : { data: [{ id: '1', name: 'A', access_token: 'T1' }, { id: '2', name: 'B', access_token: 'T2' }], paging: { next: 'x', cursors: { after: 'k' } } });
      if (form.upload_phase === 'start') return jawab({ video_id: '9' + p.split('/')[1] });
      if (/^\/\d+$/.test(p)) return jawab({ status: { processing_phase: { status: 'complete' }, publishing_phase: { status: 'complete' } } });
      jawab({ success: true });
    });
  });
  await new Promise((r) => srv.listen(0, r)); const asal = 'http://127.0.0.1:' + srv.address().port;
  const fb = buatFacebook({ baca: () => JSON.parse(JSON.stringify(simpanan)), simpan: (d) => { simpanan = d; }, enkripsi: (t) => 'E' + t, dekripsi: (t) => t.slice(1), graph: asal, rupload: asal, tunggu: 1, maksPantau: 3 });
  const file = path.join(os.tmpdir(), `uji-${process.pid}-${asal.split(':')[2]}.mp4`); fs.writeFileSync(file, Buffer.alloc(300000, 7));
  return { fb, log, file, isi: () => simpanan, tutup: () => { srv.close(); srv.closeAllConnections(); fs.rmSync(file); }, konek: () => fb.hubungkan({ appId: '123456', appSecret: 's', token: 't' }) };
}
const semua0 = [{ id: '1', caption: 'satu & #dua' }, { id: '2', caption: 'b' }, { id: '3', caption: 'c' }];

const semua = (x) => semua0.map((t) => ({ ...t, file: x.file }));

test('hubungkan: ambil semua Halaman, token tidak bocor ke status', async () => {
  const x = await siap(); const st = await x.konek();
  assert.deepEqual(st.halaman.map((h) => h.nama), ['A', 'B', 'C']); assert.ok(!JSON.stringify(st).includes('T1')); assert.equal(x.isi().halaman[0].rahasia, 'ET1');
  assert.equal((await x.konek()).halaman.length, 3); x.tutup();
});
test('izin kurang ditolak', async () => { const x = await siap({ izin: ['pages_show_list'] }); await assert.rejects(x.konek(), /pages_manage_posts/); x.tutup(); });
test('upload 3 Halaman + komentar pertama', async () => {
  const x = await siap(); await x.konek(); const r = await x.fb.upload({ tujuan: semua(x), komentar: 'cek link' });
  assert.ok(r.hasil.every((h) => h.ok)); const up = x.log.filter((l) => l.p.startsWith('/video-upload/'));
  assert.equal(up.length, 3); assert.equal(up[0].n, 300000); assert.equal(up[1].h.authorization, 'OAuth T2'); assert.equal(up[0].h.file_size, '300000');
  const fin = x.log.find((l) => l.form.upload_phase === 'finish'); assert.equal(fin.form.description, 'satu & #dua'); assert.equal(fin.form.video_state, 'PUBLISHED');
  assert.equal(x.log.filter((l) => l.p.endsWith('/comments')).length, 3); assert.equal(x.fb.status().halaman[0].terpakai, 1); x.tutup();
});
test('satu Halaman gagal, yang lain lanjut', async () => {
  const x = await siap({ jawab: ({ p, form, jawab }) => p === '/2/video_reels' && form.upload_phase === 'finish' && (jawab({ error: { code: 1363128 } }, 400), true) });
  await x.konek(); const r = await x.fb.upload({ tujuan: semua(x) }); assert.deepEqual(r.hasil.map((h) => h.ok), [true, false, true]); assert.match(r.hasil[1].pesan, /90 detik/); assert.equal(x.fb.sibuk(), false); x.tutup();
});
test('koneksi putus saat terbit: tidak diulang', async () => {
  let n = 0; const x = await siap({ jawab: ({ form, q }) => form.upload_phase === 'finish' && (n++, q.socket.destroy(), true) });
  await x.konek(); const r = await x.fb.upload({ tujuan: [semua(x)[0]] }); assert.match(r.hasil[0].pesan, /dobel/); assert.equal(n, 1); x.tutup();
});
test('jadwal: waktu dikirim, tanpa komentar, waktu lampau ditolak', async () => {
  const x = await siap(); await x.konek(); const j = Date.now() + 3600e3; await x.fb.upload({ tujuan: [semua(x)[0]], komentar: 'k', jadwal: j });
  const fin = x.log.find((l) => l.form.upload_phase === 'finish'); assert.equal(fin.form.video_state, 'SCHEDULED'); assert.equal(fin.form.scheduled_publish_time, String(Math.floor(j / 1000)));
  assert.ok(!x.log.some((l) => l.p.endsWith('/comments'))); await assert.rejects(x.fb.upload({ tujuan: semua(x), jadwal: Date.now() }), /15 menit/); x.tutup();
});
test('jatah 30 per 24 jam', async () => {
  const x = await siap(); await x.konek(); x.isi().jejak = { 1: Array(30).fill(Date.now() - 1000), 2: Array(30).fill(Date.now() - 25 * 3600e3) };
  const r = await x.fb.upload({ tujuan: semua(x) }); assert.deepEqual(r.hasil.map((h) => h.ok), [false, true, true]); x.tutup();
});
test('tiap Halaman dapat video & caption sendiri; file hilang ditolak sebelum mulai', async () => {
  const x = await siap(); await x.konek(); const f2 = x.file + '2.mp4'; fs.writeFileSync(f2, Buffer.alloc(5000));
  await x.fb.upload({ tujuan: [{ id: '1', caption: 'satu', file: x.file }, { id: '2', caption: 'dua', file: f2 }] });
  assert.deepEqual(x.log.filter((l) => l.p.startsWith('/video-upload/')).map((l) => [l.h.authorization, l.n]), [['OAuth T1', 300000], ['OAuth T2', 5000]]);
  assert.deepEqual(x.log.filter((l) => l.form.upload_phase === 'finish').map((l) => [l.p, l.form.description]), [['/1/video_reels', 'satu'], ['/2/video_reels', 'dua']]);
  fs.rmSync(f2); const n = x.log.length; await assert.rejects(x.fb.upload({ tujuan: [{ id: '1', caption: 'a', file: x.file }, { id: '2', caption: 'b', file: f2 }] }), /tidak ditemukan/); assert.equal(x.log.length, n); x.tutup();
});
