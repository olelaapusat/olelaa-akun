/* Pindah Mode Tim ke database Gudang/Keuangan, supaya satu akun dipakai untuk semuanya.
   - Owner: salin semua data tim dari database lama ke database baru (tidak ada yang dihapus di database lama),
     lalu memasang pemberitahuan pindah di database lama.
   - Staf: saat aplikasi tersambung ke database lama yang sudah ditandai pindah, muncul jendela masuk ulang
     dengan alamat database baru sudah terisi. Sandi tidak pernah disimpan. */
const PINDAH_KUNCI = 'pindah_db';
// urutan penting: tabel yang dirujuk disalin lebih dulu
const PINDAH_TABEL = [
  ['oa_staff', 'user_id'], ['oa_pengaturan', 'kunci'], ['oa_template_bank', 'id'], ['oa_konten_bank', 'id'],
  ['oa_jobdesk_jenis', 'id'], ['oa_jobdesk', 'id'], ['oa_naskah', 'id'], ['oa_bahan', 'id'], ['oa_absen', 'id'],
  ['oa_sop', 'id'], ['oa_sop_cek', 'id'], ['oa_nilai', 'id'], ['oa_target', 'staff_id'], ['oa_jadwal_posting', 'id'],
  ['oa_bukti', 'id'], ['oa_chat_performa', 'id'], ['oa_pj_tugas', 'id'], ['oa_pj_relasi', 'id'], ['oa_pj_mingguan', 'id'],
  ['oa_pj_suplier', 'id'], ['oa_tugas', 'id'], ['oa_akun', 'id'], ['oa_aktivitas', 'id']
];

const pindahAlamat = (url) => {
  let u = String(url || '').trim().replace(/^["'\s]+|["'\s]+$/g, '');
  if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
  try { return new URL(u).origin; } catch { return ''; }
};
const pindahKunciAman = (k) => !/^sb_secret_/.test(k) && !/service_role/.test((() => { try { return atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')); } catch { return ''; } })());

function pindahLog(t, kelas) {
  const li = document.createElement('li');
  li.textContent = t; if (kelas) li.className = kelas;
  $('#pindahLog').appendChild(li);
  li.scrollIntoView({ block: 'nearest' });
  return li;
}
const pindahErr = (t) => { $('#pindahErr').textContent = t || ''; $('#pindahErr').hidden = !t; };
async function coba3(fn) {
  let e;
  for (let i = 0; i < 3; i++) { try { return await fn(); } catch (err) { e = err; await new Promise((r) => setTimeout(r, 1500 * (i + 1))); } }
  throw e;
}
const cekHasil = (r) => { if (r.error) throw r.error; return r.data; };

async function pindahSalin(f) {
  const url = pindahAlamat(f.url.value), key = f.key.value.trim().replace(/\s+/g, '');
  if (!/^https:\/\/[^/]+\.[^/]+$/.test(url)) throw new Error('Project URL database Gudang/Keuangan harus seperti https://xxxx.supabase.co');
  if (!key) throw new Error('Publishable key wajib diisi.');
  if (!pindahKunciAman(key)) throw new Error('Ini kunci rahasia. Pakai "Publishable key" (sb_publishable_...).');
  if (url === Team.cfg?.url) throw new Error('Ini database yang sedang dipakai. Isi alamat database Gudang/Keuangan.');
  const baru = window.supabase.createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const lama = Team;
  const masuk = await baru.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
  if (masuk.error) throw new Error('Gagal masuk ke database baru: ' + Team.friendly(masuk.error));

  // 1. cocokkan staf lama dengan akun di database baru (lewat email)
  pindahLog('Mencocokkan staf…');
  const staf = cekHasil(await lama.from('oa_staff').select('user_id,email,nama'));
  const peta = staf.filter((s) => s.email).map((s) => ({ lama: s.user_id, email: s.email }));
  let mulai;
  try { mulai = cekHasil(await baru.rpc('oa_salin_mulai', { _staf: peta })); }
  catch (err) {
    if (/oa_salin_mulai|schema cache|does not exist/i.test(err?.message || '')) throw new Error('Database baru belum disiapkan. Jalankan file mode-tim.sql versi 19 di SQL Editor database Gudang/Keuangan dulu.');
    if (/Hanya Owner/i.test(err?.message || '')) throw new Error('Akun ini bukan Owner di database Gudang/Keuangan.');
    throw new Error(Team.friendly(err));
  }
  const belum = (mulai.belum || []).map(String);
  const tanpaEmail = staf.filter((s) => !s.email).map((s) => s.nama);
  const lewat = [...belum, ...tanpaEmail];
  if (lewat.length && !confirm(`${lewat.length} staf belum punya akun di database Gudang/Keuangan:\n\n${lewat.join('\n')}\n\nData mereka TIDAK ikut disalin. Buat dulu akunnya (Supabase > Authentication > Add user, email sama), lalu ulangi. Tetap lanjut tanpa mereka?`)) {
    await coba3(async () => cekHasil(await baru.rpc('oa_salin_selesai')));
    throw new Error('Dibatalkan. Belum ada yang berubah di database lama.');
  }

  // 2. salin tabel per 500 baris
  try {
    for (const [tabel, kunci] of PINDAH_TABEL) {
      const li = pindahLog(`${tabel}: menyalin…`);
      let n = 0;
      for (let dari = 0; ; dari += 500) {
        const rows = await coba3(async () => cekHasil(await lama.from(tabel).select('*').order(kunci).range(dari, dari + 499)));
        const kirim = tabel === 'oa_pengaturan' ? rows.filter((r) => r.kunci !== PINDAH_KUNCI) : rows;
        if (kirim.length) n += await coba3(async () => cekHasil(await baru.rpc('oa_salin_baris', { _tabel: tabel, _baris: kirim })));
        li.textContent = `${tabel}: ${n} baris`;
        if (rows.length < 500) break;
      }
      li.textContent = `✅ ${tabel}: ${n} baris`;
    }
    // 3. file bahan konten & bukti kerja
    const fileList = [];
    for (const t of ['oa_bahan', 'oa_bukti']) {
      const rows = await coba3(async () => cekHasil(await lama.from(t).select(t === 'oa_bahan' ? 'path,tipe' : 'path').not('path', 'is', null)));
      rows.forEach((r) => { if (r.path && r.tipe !== 'drive') fileList.push(r.path); });
    }
    const liF = pindahLog(`File: 0 / ${fileList.length}`);
    let ok = 0; const gagal = [];
    for (const p of fileList) {
      try {
        const ada = await baru.storage.from('oa-bahan').list(p.split('/').slice(0, -1).join('/'), { search: p.split('/').pop(), limit: 1 });
        if (!ada.data?.length) {
          const d = await lama.storage('oa-bahan').download(p);
          if (d.error) throw d.error;
          const up = await baru.storage.from('oa-bahan').upload(p, d.data, { contentType: d.data.type || undefined, upsert: false });
          if (up.error && !/exists|Duplicate/i.test(up.error.message || '')) throw up.error;
        }
        ok++;
      } catch { gagal.push(p.split('/').pop()); }
      liF.textContent = `File: ${ok} / ${fileList.length}`;
    }
    liF.textContent = `${gagal.length ? '⚠️' : '✅'} File: ${ok} / ${fileList.length}` + (gagal.length ? ` (gagal: ${gagal.slice(0, 5).join(', ')}${gagal.length > 5 ? '…' : ''}. Ulangi pindah untuk mencoba lagi.)` : '');
  } finally {
    await coba3(async () => cekHasil(await baru.rpc('oa_salin_selesai'))).catch(() => pindahLog('⚠️ Gagal menutup penyalinan. Klik Pindah sekali lagi.', 'err'));
  }
  await baru.auth.signOut({ scope: 'local' }).catch(() => {});

  // 4. tandai database lama: aplikasi staf akan diminta masuk ke database baru
  cekHasil(await lama.from('oa_pengaturan').upsert({ kunci: PINDAH_KUNCI, nilai: JSON.stringify({ url, key }), updated_at: new Date().toISOString() }));
  pindahLog('✅ Staf akan diminta masuk ulang ke database baru saat membuka Olelaa Akun.');

  // 5. aplikasi ini sendiri pindah
  await Team.login({ url, key, email: f.email.value, password: f.password.value });
  f.password.value = '';
  pindahLog('✅ Olelaa Akun ini sudah memakai database Gudang/Keuangan.', 'ok');
}

function bukaPindah() {
  const f = $('#formPindah');
  f.reset(); pindahErr(''); $('#pindahLog').innerHTML = '';
  f.url.value = localStorage.getItem('pindah-url') || '';
  f.email.value = Team.email || '';
  $('#pindahOk').disabled = false; $('#pindahOk').hidden = false;
  $('#dlgPindah').showModal();
}

$('#formPindah').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  pindahErr('');
  if (!f.email.value.trim() || !f.password.value) return pindahErr('Email dan kata sandi Owner di database baru wajib diisi.');
  try { localStorage.setItem('pindah-url', pindahAlamat(f.url.value)); } catch {}
  const btn = $('#pindahOk'); btn.disabled = true; btn.textContent = 'Memindahkan…';
  try {
    await pindahSalin(f);
    btn.hidden = true;
    try { if (typeof paintTimDialog === 'function') paintTimDialog(); } catch {}
  } catch (err) {
    pindahErr(err?.message || Team.friendly(err));
  } finally { btn.disabled = false; btn.textContent = 'Pindah sekarang'; f.password.value = ''; }
});
$('#pindahBatal').onclick = () => $('#dlgPindah').close();
$('#timPindah').onclick = () => { dlgTim.close(); bukaPindah(); };

/* ---------- Staf: database tim sudah pindah ---------- */
let pindahDicek = '';
async function cekPindah() {
  if (!Team.connected || $('#dlgPindahStaf').open) return;
  const asal = Team.cfg?.url || '';
  if (pindahDicek === asal) return;
  pindahDicek = asal;
  let tujuan = null;
  try {
    const { data } = await Team.from('oa_pengaturan').select('nilai').eq('kunci', PINDAH_KUNCI).maybeSingle();
    tujuan = data?.nilai ? JSON.parse(data.nilai) : null;
  } catch { return; }
  const url = pindahAlamat(tujuan?.url), key = String(tujuan?.key || '');
  if (!url || !key || url === asal || !pindahKunciAman(key)) return;
  const f = $('#formPindahStaf');
  f.url.value = url; f.key.value = key; f.email.value = Team.email || ''; f.password.value = '';
  $('#pindahStafErr').hidden = true;
  $('#dlgPindahStaf').showModal();
}
$('#formPindahStaf').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, btn = $('#pindahStafOk');
  if (!f.email.value.trim() || !f.password.value) { $('#pindahStafErr').textContent = 'Email dan kata sandi wajib diisi.'; $('#pindahStafErr').hidden = false; return; }
  btn.disabled = true;
  try {
    await Team.login({ url: f.url.value, key: f.key.value, email: f.email.value, password: f.password.value });
    $('#dlgPindahStaf').close();
    if (typeof Team.syncAll === 'function' && typeof accounts !== 'undefined') Team.syncAll(accounts, (id) => st(id).status).catch(() => {});
  } catch (err) {
    $('#pindahStafErr').textContent = err?.message || Team.friendly(err); $('#pindahStafErr').hidden = false;
  } finally { btn.disabled = false; f.password.value = ''; }
});
$('#pindahStafNanti').onclick = () => $('#dlgPindahStaf').close();
setInterval(() => { cekPindah().catch(() => {}); }, 5000);
