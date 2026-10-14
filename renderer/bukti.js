/*
  Screenshot bukti posting (terutama TikTok yang diunggah dari HP).
  File di Storage bucket oa-bahan folder bukti/<staff>/, data di tabel oa_bukti.
  Dipakai di Jobdesk (wajib untuk jobdesk TikTok sebelum dikirim review) dan Kalender posting.
*/
const BK = { rows: [], at: 0, loading: null };
const BK_MAX = 10 * 1024 * 1024;
const bkTikTok = (p) => /^tiktok/i.test(p || '');

async function bkLoad(force) {
  if (!Team.connected) { BK.rows = []; return BK.rows; }
  if (BK.loading) return BK.loading;
  if (!force && Date.now() - BK.at < 15000) return BK.rows;
  const dari = new Date(Date.now() - 60 * 86400e3).toISOString();
  BK.loading = Team.from('oa_bukti').select('*').gte('created_at', dari).order('created_at', { ascending: false }).limit(3000)
    .then(({ data, error }) => { if (!error) BK.rows = data || []; BK.at = Date.now(); return BK.rows; }, () => BK.rows)
    .finally(() => { BK.loading = null; });
  return BK.loading;
}
const bkForJob = (id) => BK.rows.filter((b) => b.jobdesk_id === id);
const bkForPost = (akun, plat, tgl) => BK.rows.filter((b) => !b.jobdesk_id && b.tanggal === tgl && b.platform === plat && String(b.akun_nama || '').trim().toLowerCase() === String(akun).trim().toLowerCase());

// Pilih satu gambar dari komputer. Hasil: File atau null kalau dibatalkan.
function bkPick() {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = () => resolve(inp.files[0] || null);
    inp.addEventListener('cancel', () => resolve(null));
    inp.click();
  });
}

async function bkUpload(file, meta) {
  if (!file) throw new Error('Pilih screenshot dulu.');
  if (!/^image\//.test(file.type)) throw new Error('Yang dilampirkan harus gambar (screenshot).');
  if (file.size > BK_MAX) throw new Error('Gambar lebih dari 10 MB. Kirim ulang screenshot-nya dari HP dengan ukuran biasa.');
  const ext = (file.name.match(/\.(png|jpe?g|webp|heic|gif)$/i)?.[1] || 'jpg').toLowerCase();
  const path = `bukti/${Team.uid}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const up = await Team.storage('oa-bahan').upload(path, file, { contentType: file.type, upsert: false });
  if (up.error) {
    const m = String(up.error.message || '');
    throw new Error(/Bucket not found/i.test(m) ? 'Tempat penyimpanan belum dibuat. Owner perlu menjalankan ulang mode-tim.sql.' : /row-level|policy|Unauthorized/i.test(m) ? 'Akses ditolak.' : 'Screenshot gagal diunggah. Cek internet lalu coba lagi.');
  }
  const row = { staff_id: Team.uid, path, jobdesk_id: meta.jobdesk_id || null, akun_nama: meta.akun_nama || null, platform: meta.platform || null };
  const { data, error } = await Team.from('oa_bukti').insert(row).select().single();
  if (error) {
    throw new Error(/oa_bukti|does not exist|schema cache/i.test(error.message || '') ? 'Fitur screenshot belum aktif. Owner perlu menjalankan ulang mode-tim.sql terbaru.' : Team.friendly(error));
  }
  const r = data || { ...row, id: 'x' + Date.now(), created_at: new Date().toISOString() };
  BK.rows.unshift(r);
  return r;
}

// Deretan gambar kecil; klik untuk melihat besar
function bkThumbs(rows) {
  const box = node('div', 'bk-thumbs');
  if (!rows.length) return box;
  rows.forEach((b, i) => {
    const t = node('button', 'bk-thumb'); t.type = 'button';
    t.title = `${namaOrang(b.staff_id)} · ${new Date(b.created_at).toLocaleString('id-ID')}`;
    const img = node('img'); img.alt = 'Screenshot bukti posting';
    t.appendChild(img);
    t.onclick = () => bkView(rows, i);
    box.appendChild(t);
  });
  signedUrls(rows.map((b) => b.path)).then(() => {
    [...box.querySelectorAll('img')].forEach((img, i) => { const u = bhUrl.get(rows[i].path)?.url; if (u) img.src = u; else img.closest('button').classList.add('rusak'); });
  });
  return box;
}

let bkList = [], bkIdx = 0;
async function bkView(rows, i) {
  bkList = rows; bkIdx = i;
  await signedUrls(rows.map((b) => b.path));
  bkPaintView();
  if (!$('#dlgBukti').open) $('#dlgBukti').showModal();
}
function bkPaintView() {
  const b = bkList[bkIdx]; if (!b) return;
  $('#bkImg').src = bhUrl.get(b.path)?.url || '';
  $('#bkInfo').textContent = [namaOrang(b.staff_id), b.akun_nama, b.platform && (platforms?.[b.platform]?.name || b.platform),
    new Date(b.created_at).toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })].filter(Boolean).join(' · ');
  $('#bkPos').textContent = bkList.length > 1 ? `${bkIdx + 1} / ${bkList.length}` : '';
  $('#bkPrev').hidden = $('#bkNext').hidden = bkList.length < 2;
}
$('#bkPrev').onclick = () => { bkIdx = (bkIdx - 1 + bkList.length) % bkList.length; bkPaintView(); };
$('#bkNext').onclick = () => { bkIdx = (bkIdx + 1) % bkList.length; bkPaintView(); };
$('#bkTutup').onclick = () => $('#dlgBukti').close();
