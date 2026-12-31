const test = require('node:test'); const assert = require('node:assert');
const B = require('../broadcast');
test('link grup dibakukan, link lain ditolak', () => {
  for (const l of ['https://www.facebook.com/groups/JualBeli.Pas/?ref=share', 'm.facebook.com/groups/jualbeli.pas', 'https://web.facebook.com/groups/jualbeli.pas/permalink/1']) assert.equal(B.linkGrup(l), 'jualbeli.pas');
  for (const l of ['https://facebook.com.jahat.com/groups/a', 'https://facebook.com/olela', 'https://facebook.com/groups/feed', 'javascript:alert(1)', 'https://facebook.com/share/g/abc']) assert.equal(B.linkGrup(l), null);
});
test('satu grup hanya satu akun; nama & baris salah', () => {
  const d = B.rapikan({}); const r = B.tambahGrup(d, 'Jual Beli Pasuruan | https://www.facebook.com/groups/123\nhttps://m.facebook.com/groups/123\nfacebook.com/groups/abc\nngawur', 'x');
  assert.deepEqual([r.baru, r.dobel, r.salah], [2, 1, ['ngawur']]); assert.equal(d.grup[0].nama, 'Jual Beli Pasuruan'); assert.equal(B.tambahGrup(d, 'facebook.com/groups/abc', 'y').dobel, 1); assert.equal(d.grup[1].akun, 'x');
});
test('alamat per platform', () => {
  assert.equal(B.alamat('threads', 'a & b\n#c'), 'https://www.threads.com/intent/post?text=a%20%26%20b%0A%23c');
  assert.match(B.alamat('facebook', '', 'x.MP4'), /reels/); assert.equal(B.alamat('facebook', '', 'x.jpg'), 'https://www.facebook.com/'); assert.equal(B.alamat('gmail', ''), null);
});
test('catatan lama dibuang', () => { const d = B.rapikan({ riwayat: { 'g:a': 1 } }); B.catat(d, 'a:b'); assert.deepEqual(Object.keys(d.riwayat), ['a:b']); assert.throws(() => B.catat(d, '__proto__')); });
