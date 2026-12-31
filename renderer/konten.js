/*
  Studio Konten:
  - Naskah: Owner menulis dan menyimpan naskah (oa_naskah); staff hanya membaca dan menyalin.
  - Bank hook & CTA: diisi Owner per platform (oa_konten_bank); staff menyalin.
  - Bahan konten: foto/video di Supabase Storage (bucket oa-bahan + tabel oa_bahan); semua anggota bisa unggah dan unduh.
  - Jobdesk: Owner/Ketua membagi pekerjaan konten ke staff (oa_jobdesk), jenisnya bisa ditambah (oa_jobdesk_jenis).
*/
const JOB_STATUS = { baru: 'Baru', dikerjakan: 'Dikerjakan', review: 'Perlu review', selesai: 'Selesai', batal: 'Dibatalkan' };
const K_PLATFORMS = ['TikTok', 'Instagram', 'Facebook', 'Shopee', 'YouTube'];
const BAHAN_MAX = 50 * 1024 * 1024;
const kState = {
  tab: 'naskah', bank: [], jenis: [], jobs: [], naskah: [], bahan: [], filter: 'aktif', staffFilter: 'semua',
  bankPlat: 'Semua', nId: null, bhTipe: 'semua', loading: false
};
const kErr = (id, m) => { const e = $('#' + id); if (e.classList.contains('form-ok')) e.className = 'form-err'; e.textContent = m || ''; e.hidden = !m; };
const node = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const platOf = (x) => x.platform || 'Semua';
const cocokPlat = (x, plat) => !plat || plat === 'Semua' || platOf(x) === 'Semua' || platOf(x) === plat;
const isOwner = () => Team.connected && Team.isOwner;
const ukuranTeks = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const tglTeks = (iso) => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const namaOrang = (uid) => (uid === Team.uid ? 'Saya' : Team.staff.get(uid)?.nama || 'Tim');

/* ---------- Sub-tab ---------- */
$('#kSeg').addEventListener('click', (e) => {
  const k = e.target.closest('button')?.dataset.k; if (!k) return;
  kState.tab = k;
  document.querySelectorAll('#kSeg button').forEach((b) => { b.classList.toggle('on', b.dataset.k === k); b.setAttribute('aria-pressed', b.dataset.k === k); });
  $('#kNaskah').hidden = k !== 'naskah';
  $('#kBank').hidden = k !== 'bank';
  $('#kBahan').hidden = k !== 'bahan';
  $('#kJob').hidden = k !== 'jobdesk';
  $('#kPost').hidden = k !== 'posting';
  $('#kLapor').hidden = k !== 'lapor';
  $('#kLink').hidden = k !== 'link';
  $('#kFb').hidden = k !== 'facebook';
  if (k === 'facebook') fbLoad();
  $('#kBc').hidden = k !== 'broadcast';
  if (k === 'broadcast') bcLoad();
  if (k === 'posting') psLoad(true);
  if (k === 'lapor') lkLoad(true);
  if (k === 'link') lsLoad(true);
  kontenRender();
});
$('#viewSeg').addEventListener('click', (e) => { if (e.target.closest('button')?.dataset.v === 'konten') kontenLoad(); });

/* ---------- Data tim ---------- */
async function kontenLoad() {
  if (!Team.connected) { Object.assign(kState, { bank: [], jenis: [], jobs: [], naskah: [], bahan: [] }); kontenRender(); return; }
  if (kState.loading) return;
  kState.loading = true;
  try {
    const res = await Promise.all([
      Team.from('oa_konten_bank').select('*').eq('aktif', true).order('dipakai', { ascending: false }).limit(500),
      Team.from('oa_jobdesk_jenis').select('*').order('nama', { ascending: true }),
      Team.from('oa_jobdesk').select('*').order('created_at', { ascending: false }).limit(500),
      Team.from('oa_naskah').select('*').eq('aktif', true).order('updated_at', { ascending: false }).limit(500),
      Team.from('oa_bahan').select('*').order('created_at', { ascending: false }).limit(500),
      Team.from('oa_pengaturan').select('*').eq('kunci', 'drive_bahan').maybeSingle()
    ]);
    kState.driveUrl = res[5].data?.nilai || '';
    const err = res.slice(0, 5).find((r) => r.error)?.error;
    if (err) { const m = Team.friendly(err); kErr('bErr', m); kErr('bhErr', m); $('#jInfo').textContent = m; }
    [kState.bank, kState.jenis, kState.jobs, kState.naskah, kState.bahan] = res.slice(0, 5).map((r) => r.data || []);
    await bkLoad(true);
  } finally { kState.loading = false; kState.at = Date.now(); }
  kontenRender();
}
let kTimer = 0;
function kontenRemote() { clearTimeout(kTimer); kTimer = setTimeout(kontenLoad, 600); }

function kontenRender() {
  paintBadge();
  if (kState.tab === 'naskah') paintNaskahTab();
  if (kState.tab === 'bank') paintBank();
  if (kState.tab === 'bahan') paintBahan();
  if (kState.tab === 'jobdesk') paintJobs();
  if (kState.tab === 'posting') paintPosting();
  if (kState.tab === 'lapor') paintLapor();
}

function paintBadge() {
  const mine = kState.jobs.filter((j) => j.staff_id === Team.uid && (j.status === 'baru' || j.status === 'dikerjakan')).length;
  const review = Team.isManager ? kState.jobs.filter((j) => j.status === 'review').length : 0;
  const n = mine + review + (typeof postBadge === 'function' ? postBadge() : 0);
  $('#kBadge').hidden = !n;
  $('#kBadge').textContent = n;
}

function paintAkunSelect(sel, withAny) {
  const keep = sel.value;
  const list = typeof brandAccounts === 'function' ? brandAccounts() : [];
  sel.innerHTML = '';
  if (withAny) sel.appendChild(new Option('Semua / tidak spesifik', ''));
  list.forEach((b) => sel.appendChild(new Option(`${b.nama} (${platforms[b.platform]?.name || b.platform})`, `${b.platform}|${b.nama}`)));
  if ([...sel.options].some((o) => o.value === keep)) sel.value = keep;
}

const copyBtn = (label, text, cls = 'ghost sm') => {
  const b = node('button', cls, label);
  b.type = 'button';
  b.onclick = async () => { await window.api.copy(typeof text === 'function' ? text() : text); const o = b.textContent; b.textContent = 'Tersalin'; setTimeout(() => { b.textContent = o; }, 1200); };
  return b;
};

/* ---------- Naskah ---------- */
const formNaskah = $('#formNaskah');
const DRAFT_KEY = 'naskah-baru';
function naskahText(d) {
  const out = [];
  if (d.judul) out.push(`JUDUL: ${d.judul}`);
  out.push(`PLATFORM: ${d.platform}${d.akun_nama ? ` · ${d.akun_nama}` : ''}`, '', `HOOK: ${d.hook || '-'}`, '', 'ISI VIDEO:', d.isi || '-', '', `CTA: ${d.cta || '-'}`);
  if (d.caption) out.push('', `CAPTION: ${d.caption}`);
  return out.join('\n');
}
function formData() {
  const f = formNaskah;
  const [plat, akun] = (f.akun.value || '|').split('|');
  return {
    judul: f.judul.value.trim(), platform: f.platform.value, akun_nama: akun || null, akunVal: f.akun.value, akunPlat: plat,
    hook: f.hook.value.trim(), isi: f.isi.value.trim(), cta: f.cta.value.trim(), caption: f.caption.value.trim()
  };
}
function paintHookCtaSelects() {
  const plat = formNaskah.platform.value;
  for (const jenis of ['hook', 'cta']) {
    const sel = formNaskah[jenis + 'Pilih'];
    sel.innerHTML = '';
    const list = kState.bank.filter((x) => x.jenis === jenis && cocokPlat(x, plat));
    sel.appendChild(new Option(list.length ? `Pilih dari bank (${list.length})` : 'Bank masih kosong untuk platform ini', ''));
    list.forEach((x) => sel.appendChild(new Option(`${x.kategori}: ${x.teks}`.slice(0, 110), x.id)));
  }
}
function naskahList() {
  const plat = $('#nFilter').value, q = $('#nCari').value.trim().toLowerCase();
  return kState.naskah.filter((n) => (!plat || n.platform === plat || n.platform === 'Semua')
    && (!q || `${n.judul} ${n.hook || ''} ${n.isi || ''} ${n.cta || ''}`.toLowerCase().includes(q)));
}
function paintNaskahTab() {
  const owner = isOwner();
  $('#nBaru').hidden = !owner;
  $('#nPaket').hidden = !owner;
  if (!owner && !kState.nId && kState.naskah.length) kState.nId = kState.naskah[0].id;
  if (kState.nId && !kState.naskah.some((n) => n.id === kState.nId)) kState.nId = owner ? null : kState.naskah[0]?.id || null;
  // daftar
  const ul = $('#nList');
  ul.innerHTML = '';
  const list = naskahList();
  if (!Team.connected) ul.appendChild(node('li', 'none', 'Hubungkan Mode tim dulu supaya naskah bisa dipakai bersama.'));
  else if (!list.length) ul.appendChild(node('li', 'none', kState.naskah.length ? 'Tidak ada naskah yang cocok.' : (owner ? 'Belum ada naskah. Tulis di sebelah kanan lalu klik Simpan naskah.' : 'Belum ada naskah dari Owner.')));
  list.forEach((n) => {
    const li = node('li', n.id === kState.nId ? 'on' : '');
    li.tabIndex = 0;
    li.appendChild(node('b', '', n.judul));
    li.appendChild(node('small', '', `${n.platform}${n.akun_nama ? ' · ' + n.akun_nama : ''} · ${tglTeks(n.updated_at || n.created_at)}`));
    if (n.hook) li.appendChild(node('span', '', n.hook));
    const pilih = () => { kState.nId = n.id; paintNaskahTab(); };
    li.onclick = pilih;
    li.onkeydown = (e) => { if (e.key === 'Enter') pilih(); };
    ul.appendChild(li);
  });
  // isi kanan
  formNaskah.hidden = !owner;
  $('#nRead').hidden = owner;
  if (owner) paintEditor(); else paintRead();
}
let editorFor = undefined;
function paintEditor() {
  const n = kState.naskah.find((x) => x.id === kState.nId) || null;
  paintAkunSelect(formNaskah.akun, true);
  if (editorFor !== kState.nId) {
    editorFor = kState.nId;
    let src = n;
    if (!n) { try { src = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch { src = null; } }
    src ||= {};
    for (const k of ['judul', 'hook', 'isi', 'cta', 'caption']) formNaskah[k].value = src[k] || '';
    formNaskah.platform.value = K_PLATFORMS.includes(src.platform) ? src.platform : 'TikTok';
    const akunVal = src.akunVal || (src.akun_nama ? `${kState.naskah.find((x) => x.id === kState.nId)?.platform || ''}|${src.akun_nama}` : '');
    formNaskah.akun.value = [...formNaskah.akun.options].some((o) => o.value === akunVal) ? akunVal : '';
    if (src.akun_nama && !formNaskah.akun.value) { formNaskah.akun.appendChild(new Option(src.akun_nama, `|${src.akun_nama}`)); formNaskah.akun.value = `|${src.akun_nama}`; }
    kErr('nErr', '');
    $('#nNilai').hidden = true;
  }
  $('#nTitle').textContent = n ? 'Ubah naskah' : 'Naskah baru';
  $('#nSaved').textContent = n ? `tersimpan ${new Date(n.updated_at).toLocaleString('id-ID')}` : '';
  $('#nHapus').hidden = !n;
  $('#nJob').hidden = !Team.isManager;
  paintHookCtaSelects();
}
function paintRead() {
  const box = $('#nRead');
  box.innerHTML = '';
  const n = kState.naskah.find((x) => x.id === kState.nId);
  if (!n) {
    const e = node('div', 'empty');
    e.appendChild(node('b', '', 'Pilih naskah di sebelah kiri'));
    e.append('Naskah ditulis oleh Owner. Kamu bisa menyalin hook, isi, CTA, atau semuanya sekaligus.');
    box.appendChild(e);
    return;
  }
  const head = node('div', 'k-head');
  head.appendChild(node('h3', '', n.judul));
  const acts = node('div', 'k-acts');
  acts.appendChild(copyBtn('Salin semua', () => naskahText(n), 'primary sm'));
  head.appendChild(acts);
  box.appendChild(head);
  box.appendChild(node('p', 'team-sum', `${n.platform}${n.akun_nama ? ' · ' + n.akun_nama : ''} · diperbarui ${new Date(n.updated_at).toLocaleString('id-ID')}`));
  for (const [label, key] of [['Hook', 'hook'], ['Isi video', 'isi'], ['CTA', 'cta'], ['Caption & hashtag', 'caption']]) {
    if (!n[key]) continue;
    const sec = node('div', 'k-scene');
    const h = node('div', 'k-scene-h');
    h.appendChild(node('b', '', label));
    h.appendChild(copyBtn('Salin', n[key]));
    sec.appendChild(h);
    sec.appendChild(node('p', 'k-pre', n[key]));
    box.appendChild(sec);
  }
}
function saveDraft() {
  if (kState.nId) return;
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(formData())); } catch {}
}
formNaskah.addEventListener('input', saveDraft);
formNaskah.addEventListener('change', (e) => {
  if (e.target.name === 'platform') paintHookCtaSelects();
  for (const jenis of ['hook', 'cta']) {
    if (e.target.name === jenis + 'Pilih' && e.target.value) {
      const x = kState.bank.find((b) => b.id === e.target.value);
      if (x) {
        formNaskah[jenis].value = x.teks;
        Team.from('oa_konten_bank').update({ dipakai: (x.dipakai || 0) + 1 }).eq('id', x.id).then(() => {});
      }
      e.target.value = '';
    }
  }
  saveDraft();
});
formNaskah.addEventListener('submit', (e) => e.preventDefault());
$('#nFilter').addEventListener('change', paintNaskahTab);
$('#nCari').addEventListener('input', paintNaskahTab);
// Paket konten wallpaper: naskah + bank hook & CTA (Owner). Yang sudah ada (judul/teks sama) dilewati.
$('#nPaket').onclick = async () => {
  if (!isOwner()) return;
  const btn = $('#nPaket');
  const adaJudul = new Set((kState.naskah || []).map((n) => n.judul.trim().toLowerCase()));
  const adaTeks = new Set((kState.bank || []).map((b) => b.jenis + '|' + b.teks.trim().toLowerCase()));
  const naskah = PAKET_NASKAH.filter((n) => !adaJudul.has(n.judul.toLowerCase()))
    .map((n) => ({ judul: n.judul, platform: n.platform, akun_nama: null, hook: n.hook, isi: n.isi, cta: n.cta, caption: n.caption, dibuat_oleh: Team.uid }));
  const bank = [...PAKET_HOOK.map((h) => ['hook', ...h]), ...PAKET_CTA.map((c) => ['cta', ...c])]
    .filter(([jenis, , , teks]) => !adaTeks.has(jenis + '|' + teks.toLowerCase()))
    .map(([jenis, kategori, platform, teks]) => ({ jenis, kategori, platform, teks, dibuat_oleh: Team.uid }));
  if (!naskah.length && !bank.length) { kErr('nErr', 'Paket konten wallpaper sudah lengkap di bank.'); return; }
  if (!confirm(`Tambahkan ${naskah.length} naskah dan ${bank.length} hook/CTA wallpaper? Naskah bisa diubah sesudahnya.`)) return;
  btn.disabled = true;
  const r1 = naskah.length ? await Team.from('oa_naskah').insert(naskah) : { error: null };
  const r2 = !r1.error && bank.length ? await Team.from('oa_konten_bank').insert(bank) : { error: null };
  btn.disabled = false;
  const err = r1.error || r2.error;
  if (err) { kErr('nErr', Team.friendly(err)); return; }
  kErr('nErr', '');
  await kontenLoad();
  const info = $('#nSaved'); if (info) { info.textContent = `${naskah.length} naskah & ${bank.length} hook/CTA ditambahkan`; setTimeout(() => { info.textContent = ''; }, 5000); }
};
$('#nBaru').onclick = () => { kState.nId = null; editorFor = undefined; try { localStorage.removeItem(DRAFT_KEY); } catch {} paintNaskahTab(); formNaskah.judul.focus(); };
$('#nSimpan').onclick = async () => {
  kErr('nErr', '');
  if (!Team.connected) { kErr('nErr', 'Hubungkan Mode tim dulu supaya naskah tersimpan untuk tim.'); return; }
  const d = formData();
  if (!d.judul) { kErr('nErr', 'Isi judul naskah dulu.'); formNaskah.judul.focus(); return; }
  if (!d.hook && !d.isi && !d.cta) { kErr('nErr', 'Isi minimal hook, isi video, atau CTA.'); return; }
  const row = { judul: d.judul, platform: d.platform, akun_nama: d.akun_nama, hook: d.hook || null, isi: d.isi || null, cta: d.cta || null, caption: d.caption || null };
  const btn = $('#nSimpan'); btn.disabled = true;
  const res = kState.nId
    ? await Team.from('oa_naskah').update(row).eq('id', kState.nId).select().single()
    : await Team.from('oa_naskah').insert({ ...row, dibuat_oleh: Team.uid }).select().single();
  btn.disabled = false;
  if (res.error) { kErr('nErr', /oa_naskah/.test(res.error.message || '') ? 'Tabel naskah belum ada. Jalankan ulang mode-tim.sql terbaru di Supabase.' : Team.friendly(res.error)); return; }
  if (!kState.nId) { try { localStorage.removeItem(DRAFT_KEY); } catch {} }
  kState.nId = res.data.id; editorFor = res.data.id;
  const i = kState.naskah.findIndex((x) => x.id === res.data.id);
  if (i >= 0) kState.naskah[i] = res.data; else kState.naskah.unshift(res.data);
  paintNaskahTab();
  const o = btn.textContent; btn.textContent = 'Tersimpan'; setTimeout(() => { btn.textContent = o; }, 1300);
};
$('#nHapus').onclick = async () => {
  if (!kState.nId || !confirm('Sembunyikan naskah ini dari tim? Tidak dihapus permanen.')) return;
  const { error } = await Team.from('oa_naskah').update({ aktif: false }).eq('id', kState.nId);
  if (error) { kErr('nErr', Team.friendly(error)); return; }
  kState.naskah = kState.naskah.filter((x) => x.id !== kState.nId);
  kState.nId = null; editorFor = undefined;
  paintNaskahTab();
};
$('#nCopy').onclick = async () => { await window.api.copy(naskahText(formData())); const b = $('#nCopy'), o = b.textContent; b.textContent = 'Tersalin'; setTimeout(() => { b.textContent = o; }, 1200); };
$('#nJob').onclick = () => {
  const d = formData();
  openJob(null, { judul: d.judul || (d.hook || 'Konten').slice(0, 80), jenis: kState.jenis.find((x) => x.aktif)?.nama, naskah: naskahText(d), akun: d.akunVal });
};
for (const jenis of ['hook', 'cta']) {
  $(`#nSave${jenis === 'hook' ? 'Hook' : 'Cta'}`).onclick = (e) => saveToBank(jenis, formNaskah[jenis].value, e.target);
}
async function saveToBank(jenis, teks, btn) {
  kErr('nErr', '');
  teks = String(teks || '').trim();
  if (teks.length < 3) { kErr('nErr', `Tulis ${jenis === 'hook' ? 'hook' : 'CTA'}-nya dulu.`); return; }
  if (!Team.connected) { kErr('nErr', 'Hubungkan Mode tim dulu supaya bank hook & CTA bisa dipakai bersama.'); return; }
  if (kState.bank.some((x) => x.jenis === jenis && x.teks.toLowerCase() === teks.toLowerCase())) { kErr('nErr', 'Teks itu sudah ada di bank.'); return; }
  btn.disabled = true;
  const { error } = await Team.from('oa_konten_bank').insert({ jenis, teks: teks.slice(0, 300), kategori: 'Umum', platform: formNaskah.platform.value, dibuat_oleh: Team.uid });
  btn.disabled = false;
  if (error) { kErr('nErr', Team.friendly(error)); return; }
  const o = btn.textContent; btn.textContent = 'Tersimpan'; setTimeout(() => { btn.textContent = o; }, 1500);
  kontenLoad();
}

/* ---------- Bank hook & CTA ---------- */
$('#bPlatFilter').addEventListener('click', (e) => {
  const p = e.target.closest('button')?.dataset.p; if (!p) return;
  kState.bankPlat = p;
  paintBank();
});
function paintBank() {
  kErr('bErr', '');
  const on = Team.connected, owner = isOwner();
  $('#formBank').hidden = !owner;
  $('#bPlatFilter').hidden = !on;
  document.querySelectorAll('#bPlatFilter button').forEach((b) => { b.classList.toggle('on', b.dataset.p === kState.bankPlat); b.setAttribute('aria-pressed', b.dataset.p === kState.bankPlat); });
  const shown = kState.bank.filter((x) => kState.bankPlat === 'Semua' || cocokPlat(x, kState.bankPlat));
  $('#bInfo').textContent = on
    ? `${shown.filter((x) => x.jenis === 'hook').length} hook dan ${shown.filter((x) => x.jenis === 'cta').length} CTA${kState.bankPlat === 'Semua' ? '' : ` untuk ${kState.bankPlat}`}. ${owner ? 'Dipakai bersama seluruh tim.' : 'Klik Salin untuk memakai.'}`
    : 'Bank hook & CTA dipakai bersama satu tim. Hubungkan Mode tim dulu (tombol Mode tim di atas).';
  for (const [jenis, el] of [['hook', $('#bankHook')], ['cta', $('#bankCta')]]) {
    el.innerHTML = '';
    const list = shown.filter((x) => x.jenis === jenis);
    if (!list.length) { el.appendChild(node('li', 'none', on ? (owner ? 'Belum ada. Tambah lewat kolom di atas.' : 'Belum ada dari Owner.') : '')); continue; }
    list.forEach((x) => {
      const li = node('li');
      const tx = node('div', 'k-text');
      tx.appendChild(node('small', '', `${platOf(x) === 'Semua' ? 'Semua platform' : platOf(x)} · ${x.kategori}${owner ? ` · dipakai ${x.dipakai}x` : ''}`));
      tx.appendChild(node('span', '', x.teks));
      li.appendChild(tx);
      li.appendChild(copyBtn('Salin', x.teks));
      if (owner) {
        const use = node('button', 'ghost sm', 'Pakai di naskah'); use.type = 'button';
        use.onclick = () => {
          formNaskah[jenis].value = x.teks;
          if (platOf(x) !== 'Semua') formNaskah.platform.value = platOf(x);
          saveDraft();
          $('#kSeg [data-k="naskah"]').click();
        };
        li.appendChild(use);
        const off = node('button', 'ghost sm', 'Sembunyikan'); off.type = 'button';
        off.onclick = async () => {
          if (!confirm('Sembunyikan dari bank? Tidak dihapus, hanya tidak tampil lagi.')) return;
          const { error } = await Team.from('oa_konten_bank').update({ aktif: false }).eq('id', x.id);
          if (error) kErr('bErr', Team.friendly(error)); else kontenLoad();
        };
        li.appendChild(off);
      }
      el.appendChild(li);
    });
  }
}
$('#formBank').addEventListener('submit', async (e) => {
  e.preventDefault();
  kErr('bErr', '');
  const f = $('#formBank');
  const teks = f.teks.value.trim();
  if (teks.length < 3) { kErr('bErr', 'Tulis hook atau CTA-nya dulu.'); return; }
  if (kState.bank.some((x) => x.jenis === f.jenis.value && x.teks.toLowerCase() === teks.toLowerCase() && platOf(x) === f.platform.value)) { kErr('bErr', 'Teks itu sudah ada di bank.'); return; }
  const { error } = await Team.from('oa_konten_bank').insert({ jenis: f.jenis.value, teks, kategori: f.kategori.value.trim() || 'Umum', platform: f.platform.value, dibuat_oleh: Team.uid });
  if (error) { kErr('bErr', /platform/.test(error.message || '') ? 'Kolom platform belum ada di Supabase. Jalankan ulang file mode-tim.sql terbaru di SQL Editor.' : Team.friendly(error)); return; }
  f.teks.value = '';
  f.teks.focus();
  kontenLoad();
});

/* ---------- Bahan konten (foto & video) ---------- */
const bhUrl = new Map();   // path -> { url, until }
async function signedUrls(paths) {
  const now = Date.now();
  const need = paths.filter((p) => !(bhUrl.get(p)?.until > now + 60000));
  if (need.length) {
    const { data } = await Team.storage('oa-bahan').createSignedUrls(need, 3600);
    (data || []).forEach((r) => { if (r.signedUrl) bhUrl.set(r.path, { url: r.signedUrl, until: now + 3500000 }); });
  }
}
$('#bhFilter').addEventListener('click', (e) => {
  const t = e.target.closest('button')?.dataset.t; if (!t) return;
  kState.bhTipe = t;
  paintBahan();
});
$('#bhCari').addEventListener('input', () => paintBahan());
async function paintBahan() {
  const on = Team.connected;
  $('#bhDrop').hidden = !on;
  $('#bhDrive').hidden = !on;
  $('#bhLinkForm').hidden = !on;
  const owner = isOwner();
  $('#bhDriveUrl').hidden = !owner;
  $('#bhDriveSave').hidden = !owner;
  if (owner && document.activeElement !== $('#bhDriveUrl')) $('#bhDriveUrl').value = kState.driveUrl || '';
  $('#bhDriveOpen').disabled = !kState.driveUrl;
  $('#bhDriveInfo').textContent = kState.driveUrl
    ? 'Mentahan video besar disimpan di folder Google Drive tim. Klik Buka folder Drive untuk upload atau download, lalu simpan link file-nya di bawah supaya mudah dicari.'
    : (owner ? 'Tempel link folder Google Drive tim (folder yang sudah dibagikan ke staff), lalu klik Simpan folder.' : 'Owner belum mengatur folder Google Drive tim.');
  document.querySelectorAll('#bhFilter button').forEach((b) => { b.classList.toggle('on', b.dataset.t === kState.bhTipe); b.setAttribute('aria-pressed', b.dataset.t === kState.bhTipe); });
  const q = $('#bhCari').value.trim().toLowerCase();
  const list = kState.bahan.filter((x) => (kState.bhTipe === 'semua' || x.tipe === kState.bhTipe) && (!q || `${x.nama} ${x.keterangan || ''}`.toLowerCase().includes(q)));
  const total = kState.bahan.reduce((n, x) => n + Number(x.ukuran || 0), 0);
  $('#bhInfo').textContent = on ? `${kState.bahan.length} bahan · ${ukuranTeks(total)} terpakai dari kuota gratis Supabase 1 GB` : '';
  bhResPaint();
  const box = $('#bhList');
  if (!on) { box.innerHTML = ''; const e = node('div', 'empty'); e.appendChild(node('b', '', 'Bahan konten butuh Mode tim')); e.append('Hubungkan Mode tim dulu lewat tombol Mode tim di atas.'); box.appendChild(e); return; }
  if (!list.length) { box.innerHTML = ''; const e = node('div', 'empty'); e.appendChild(node('b', '', kState.bahan.length ? 'Tidak ada bahan yang cocok' : 'Belum ada bahan konten')); e.append('Klik "Pilih file" di atas untuk menambah foto atau video.'); box.appendChild(e); return; }
  try { await signedUrls(list.filter((x) => x.tipe === 'foto' || x.tipe === 'video').map((x) => x.path)); } catch {}
  box.innerHTML = '';
  list.forEach((x) => {
    const card = node('div', 'k-bh' + (bhPilih.has(x.id) ? ' dipilih' : ''));
    if (bhResMode) {
      const pk = node('label', 'k-bh-pick'); const cb = node('input'); cb.type = 'checkbox'; cb.checked = bhPilih.has(x.id);
      cb.onchange = () => { cb.checked ? bhPilih.add(x.id) : bhPilih.delete(x.id); card.classList.toggle('dipilih', cb.checked); bhResPaint(); };
      pk.append(cb, document.createTextNode(' Bagikan')); card.appendChild(pk);
    }
    const media = node('div', 'k-bh-media');
    const url = bhUrl.get(x.path)?.url;
    if (x.tipe === 'drive') media.appendChild(node('span', 'k-bh-ico k-bh-drive', 'Google Drive'));
    else if (url && x.tipe === 'foto') { const img = node('img'); img.loading = 'lazy'; img.alt = x.nama; img.src = url; media.appendChild(img); }
    else if (url && x.tipe === 'video') { const v = node('video'); v.src = url + '#t=0.5'; v.preload = 'metadata'; v.muted = true; v.controls = true; media.appendChild(v); }
    else media.appendChild(node('span', 'k-bh-ico', x.tipe === 'video' ? 'Video' : 'File'));
    card.appendChild(media);
    const info = node('div', 'k-bh-info');
    info.appendChild(node('b', '', x.nama));
    info.appendChild(node('small', '', `${x.tipe === 'drive' ? 'Link Google Drive' : `${x.tipe === 'video' ? 'Video' : 'Foto'} · ${ukuranTeks(Number(x.ukuran || 0))}`} · ${namaOrang(x.dibuat_oleh)} · ${tglTeks(x.created_at)}`));
    if (x.keterangan) info.appendChild(node('span', '', x.keterangan));
    card.appendChild(info);
    const acts = node('div', 'k-bh-acts');
    const dl = node('button', 'primary sm', x.tipe === 'drive' ? 'Buka di Drive' : 'Unduh'); dl.type = 'button';
    dl.onclick = () => (x.tipe === 'drive' ? window.api.openLink(x.url) : unduhBahan(x, dl));
    acts.appendChild(dl);
    if (x.dibuat_oleh === Team.uid || isOwner()) {
      const del = node('button', 'ghost sm', 'Hapus'); del.type = 'button';
      del.onclick = () => hapusBahan(x);
      acts.appendChild(del);
    }
    card.appendChild(acts);
    box.appendChild(card);
  });
}
/* ---------- Bagikan bahan ke reseller & affiliate (lewat grup WhatsApp) ---------- */
let bhResMode = false;
const bhPilih = new Set();
function bhResPaint() {
  $('#bhResBtn').hidden = !(Team.connected && Team.isManager) || bhResMode;
  $('#bhRes').hidden = !bhResMode;
  $('#bhResSalin').disabled = !bhPilih.size;
  $('#bhResSalin').textContent = bhPilih.size ? `Salin pesan grup WA (${bhPilih.size} bahan)` : 'Salin pesan grup WA';
}
$('#bhResBtn').onclick = () => { bhResMode = true; bhPilih.clear(); bhResPaint(); paintBahan(); };
$('#bhResBatal').onclick = () => { bhResMode = false; bhPilih.clear(); bhResPaint(); paintBahan(); };
$('#bhResSalin').onclick = async () => {
  kErr('bhErr', '');
  const btn = $('#bhResSalin'); btn.disabled = true; const o = btn.textContent; btn.textContent = 'Menyiapkan link…';
  try {
    const rows = kState.bahan.filter((x) => bhPilih.has(x.id));
    const lines = ['*Bahan promosi Olelaa untuk reseller & affiliate*', 'Silakan diunduh dan dipakai untuk posting. Link foto/video berlaku 7 hari.', ''];
    let i = 0;
    for (const x of rows) {
      let url = x.url;
      if (x.tipe !== 'drive') {
        const { data, error } = await Team.storage('oa-bahan').createSignedUrl(x.path, 7 * 86400, { download: x.nama });
        if (error || !data?.signedUrl) continue;
        url = data.signedUrl;
      }
      i++;
      lines.push(`${i}. ${x.keterangan || x.nama}`, url, '');
    }
    if (!i) throw new Error('Link belum bisa dibuat. Cek internet lalu coba lagi.');
    lines.push('Ada pertanyaan soal produk? Langsung chat admin Olelaa ya.');
    await window.api.copy(lines.join('\n'));
    $('#bhResInfo').textContent = `Pesan berisi ${i} bahan sudah disalin. Tempel di grup WhatsApp reseller atau affiliate.`;
  } catch (e) { kErr('bhErr', e.message); }
  finally { btn.disabled = !bhPilih.size; btn.textContent = o; }
};

async function unduhBahan(x, btn) {
  kErr('bhErr', '');
  btn.disabled = true; btn.textContent = 'Menyiapkan…';
  const { data, error } = await Team.storage('oa-bahan').createSignedUrl(x.path, 600, { download: x.nama });
  btn.disabled = false; btn.textContent = 'Unduh';
  if (error || !data?.signedUrl) { kErr('bhErr', 'File tidak bisa diunduh. Mungkin sudah dihapus, atau cek internet.'); return; }
  const a = document.createElement('a');
  a.href = data.signedUrl; a.download = x.nama;
  document.body.appendChild(a); a.click(); a.remove();
  btn.textContent = 'Mengunduh…';
  setTimeout(() => { btn.textContent = 'Unduh'; }, 2500);
}
async function hapusBahan(x) {
  if (!confirm(x.tipe === 'drive' ? `Hapus link "${x.nama}" dari daftar? File di Google Drive tidak ikut terhapus.` : `Hapus "${x.nama}" untuk seluruh tim? File ini akan hilang dari penyimpanan.`)) return;
  kErr('bhErr', '');
  const s = x.tipe === 'drive' ? {} : await Team.storage('oa-bahan').remove([x.path]);
  if (s.error) { kErr('bhErr', 'File tidak bisa dihapus. Hanya pengunggah atau Owner yang boleh menghapus.'); return; }
  const { error } = await Team.from('oa_bahan').delete().eq('id', x.id);
  if (error) { kErr('bhErr', Team.friendly(error)); return; }
  kState.bahan = kState.bahan.filter((b) => b.id !== x.id);
  paintBahan();
}
async function unggahBahan(files) {
  kErr('bhErr', '');
  if (!Team.connected) { kErr('bhErr', 'Hubungkan Mode tim dulu.'); return; }
  files = [...files];
  const bad = files.filter((f) => !/^(image|video)\//.test(f.type));
  const big = files.filter((f) => f.size > BAHAN_MAX);
  files = files.filter((f) => !bad.includes(f) && !big.includes(f));
  const notes = [];
  if (bad.length) notes.push(`${bad.length} file dilewati karena bukan foto/video`);
  if (big.length) notes.push(`${big.length} file lebih dari 50 MB dilewati (${big.map((f) => f.name).join(', ').slice(0, 120)}). Perkecil dulu videonya.`);
  const ket = $('#bhKet').value.trim().slice(0, 300) || null;
  const label = $('#bhDrop .k-filebtn');
  let ok = 0;
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    label.firstChild.textContent = `Mengunggah ${i + 1} dari ${files.length}…`;
    const safe = f.name.normalize('NFKD').replace(/[^\w.\-]+/g, '_').slice(-80) || 'file';
    const path0 = `${Team.uid}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safe}`;
    // sinyal lemot: unggah per potongan, putus → lanjut sendiri; persen ditampilkan
    const up = await Team.unggahTahan('oa-bahan', path0, f, (kirim, total) => {
      label.firstChild.textContent = `Mengunggah ${i + 1} dari ${files.length}… ${Math.floor((kirim / Math.max(1, total)) * 100)}%`;
    });
    const path = up.data?.path || path0;
    if (up.error) {
      const m = String(up.error.message || '');
      notes.push(`${f.name}: ${/Bucket not found/i.test(m) ? 'tempat penyimpanan belum dibuat, jalankan ulang mode-tim.sql' : /exceeded|too large|size/i.test(m) ? 'file terlalu besar' : /row-level|policy|Unauthorized/i.test(m) ? 'akses ditolak' : 'gagal diunggah, cek internet'}`);
      continue;
    }
    const { data, error } = await Team.from('oa_bahan').insert({ nama: f.name.slice(0, 200), path, tipe: f.type.startsWith('video/') ? 'video' : 'foto', mime: f.type.slice(0, 100), ukuran: f.size, keterangan: ket, dibuat_oleh: Team.uid }).select().single();
    if (error) { await Team.storage('oa-bahan').remove([path]); notes.push(`${f.name}: ${Team.friendly(error)}`); continue; }
    kState.bahan.unshift(data);
    ok++;
  }
  label.firstChild.textContent = 'Pilih file';
  if (ok) $('#bhKet').value = '';
  if (notes.length) kErr('bhErr', (ok ? `${ok} file terunggah. ` : '') + notes.join('. ') + '.');
  paintBahan();
}
const DRIVE_RE = /^https:\/\/(drive|docs)\.google\.com\//;
$('#bhDriveOpen').onclick = () => { if (kState.driveUrl) window.api.openLink(kState.driveUrl); };
$('#bhDriveSave').onclick = async () => {
  kErr('bhErr', '');
  const url = $('#bhDriveUrl').value.trim();
  if (url && !DRIVE_RE.test(url)) { kErr('bhErr', 'Link harus dari Google Drive (diawali https://drive.google.com/).'); return; }
  const { error } = await Team.from('oa_pengaturan').upsert({ kunci: 'drive_bahan', nilai: url || null, updated_at: new Date().toISOString() });
  if (error) { kErr('bhErr', /oa_pengaturan/.test(error.message || '') ? 'Tabel pengaturan belum ada. Jalankan ulang mode-tim.sql terbaru di Supabase.' : Team.friendly(error)); return; }
  kState.driveUrl = url;
  paintBahan();
  const b = $('#bhDriveSave'), o = b.textContent; b.textContent = 'Tersimpan'; setTimeout(() => { b.textContent = o; }, 1300);
};
$('#bhLinkForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  kErr('bhErr', '');
  const f = e.target, nama = f.nama.value.trim(), url = f.url.value.trim();
  if (!nama) { kErr('bhErr', 'Isi nama bahannya dulu.'); f.nama.focus(); return; }
  if (!DRIVE_RE.test(url)) { kErr('bhErr', 'Tempel link Google Drive (diawali https://drive.google.com/).'); f.url.focus(); return; }
  const { data, error } = await Team.from('oa_bahan').insert({ nama: nama.slice(0, 200), path: `drive:${Team.uid}:${Date.now()}`, tipe: 'drive', url, ukuran: 0, keterangan: $('#bhKet').value.trim().slice(0, 300) || null, dibuat_oleh: Team.uid }).select().single();
  if (error) { kErr('bhErr', /url|tipe_check/.test(error.message || '') ? 'Database belum mendukung link Drive. Jalankan ulang mode-tim.sql terbaru di Supabase.' : Team.friendly(error)); return; }
  kState.bahan.unshift(data);
  f.reset();
  paintBahan();
});
$('#bhFile').addEventListener('change', (e) => { if (e.target.files.length) unggahBahan(e.target.files); e.target.value = ''; });
const drop = $('#bhDrop');
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files.length) unggahBahan(e.dataTransfer.files); });
window.api.onDownload(({ ok, file, name }) => {
  if (kState.tab !== 'bahan') return;
  if (!ok) { kErr('bhErr', `${name} gagal diunduh. Coba lagi.`); return; }
  const e = $('#bhErr');
  e.hidden = false; e.className = 'form-ok';
  e.textContent = `${name} tersimpan di folder Downloads > Olelaa Bahan. `;
  const b = node('button', 'ghost sm', 'Buka folder'); b.type = 'button';
  b.onclick = () => window.api.showDownload(file);
  e.appendChild(b);
  setTimeout(() => { if (e.className === 'form-ok') { e.hidden = true; e.className = 'form-err'; } }, 8000);
});

/* ---------- Jobdesk ---------- */
const jobStaffName = (uid) => (uid === Team.uid ? 'Saya' : Team.staff.get(uid)?.nama || 'Staff');
const lewat = (j) => j.tenggat && j.tenggat < today() && !['selesai', 'batal'].includes(j.status);

$('#jFilter').addEventListener('click', (e) => {
  const s = e.target.closest('button')?.dataset.s; if (!s) return;
  kState.filter = s;
  document.querySelectorAll('#jFilter button').forEach((b) => { b.classList.toggle('on', b.dataset.s === s); b.setAttribute('aria-pressed', b.dataset.s === s); });
  paintJobs();
});
$('#jStaff').addEventListener('change', (e) => { kState.staffFilter = e.target.value; paintJobs(); });

function paintJobs() {
  const box = $('#jList');
  box.innerHTML = '';
  const mgr = Team.connected && Team.isManager;
  $('#jNew').hidden = !mgr;
  $('#jJenisBtn').hidden = !mgr;
  $('#jStaff').hidden = !mgr;
  if (!Team.connected) {
    $('#jInfo').textContent = '';
    const e = node('div', 'empty'); e.appendChild(node('b', '', 'Jobdesk butuh Mode tim')); e.append('Hubungkan Mode tim dulu lewat tombol Mode tim di atas.');
    box.appendChild(e); return;
  }
  if (mgr) {
    const keep = $('#jStaff').value || 'semua';
    $('#jStaff').innerHTML = '';
    $('#jStaff').appendChild(new Option('Semua staff', 'semua'));
    [...Team.staff.values()].sort((a, b) => a.nama.localeCompare(b.nama)).forEach((s) => $('#jStaff').appendChild(new Option(s.nama, s.user_id)));
    $('#jStaff').value = [...$('#jStaff').options].some((o) => o.value === keep) ? keep : 'semua';
  }
  let list = kState.jobs.filter((j) => {
    if (kState.filter === 'aktif') return !['selesai', 'batal'].includes(j.status);
    if (kState.filter === 'semua') return true;
    return j.status === kState.filter;
  });
  if (mgr && kState.staffFilter !== 'semua') list = list.filter((j) => j.staff_id === kState.staffFilter);
  list.sort((a, b) => (a.tenggat || '9999') .localeCompare(b.tenggat || '9999'));
  const open = kState.jobs.filter((j) => !['selesai', 'batal'].includes(j.status));
  $('#jInfo').textContent = `${open.length} jobdesk belum selesai · ${kState.jobs.filter((j) => j.status === 'review').length} perlu review · ${kState.jobs.filter(lewat).length} lewat tenggat`;
  if (!list.length) {
    const e = node('div', 'empty');
    e.appendChild(node('b', '', 'Tidak ada jobdesk di saringan ini'));
    e.append(mgr ? 'Klik "+ Jobdesk baru", atau buat naskah lalu klik "Jadikan jobdesk".' : 'Belum ada tugas untuk kamu. Tugas dari Owner atau Ketua akan muncul di sini.');
    box.appendChild(e); return;
  }
  const t = node('table', 'tbl');
  const hr = node('tr');
  ['Pekerjaan', 'Jenis', 'Dikerjakan oleh', 'Akun', 'Tenggat', 'Status', ''].forEach((h) => hr.appendChild(node('th', '', h)));
  t.appendChild(node('thead')).appendChild(hr);
  const tb = t.appendChild(node('tbody'));
  list.forEach((j) => {
    const tr = node('tr');
    const tdJ = node('td'); tdJ.appendChild(node('b', '', j.judul)); if (j.catatan) tdJ.appendChild(node('small', '', j.catatan));
    const nSS = bkForJob(j.id).length;
    if (nSS) { const ss = node('button', 'bk-chip', `Screenshot ${nSS}`); ss.type = 'button'; ss.onclick = () => bkView(bkForJob(j.id), 0); tdJ.appendChild(ss); }
    else if (bkTikTok(j.platform) && !['selesai', 'batal'].includes(j.status)) tdJ.appendChild(node('small', 'bk-wajib', 'Wajib lampirkan screenshot posting TikTok'));
    tr.appendChild(tdJ);
    tr.appendChild(node('td', '', j.jenis));
    tr.appendChild(node('td', '', jobStaffName(j.staff_id)));
    tr.appendChild(node('td', '', j.akun_nama ? `${j.akun_nama}` : '-'));
    const tg = node('td', lewat(j) ? 'gap' : '', j.tenggat ? new Date(j.tenggat + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) + (lewat(j) ? ' · lewat' : '') : '-');
    tr.appendChild(tg);
    const st = node('td'); st.appendChild(node('span', 'j-pill ' + j.status, JOB_STATUS[j.status]));
    tr.appendChild(st);
    const act = node('td', 'j-acts');
    const mine = j.staff_id === Team.uid;
    const next = { baru: ['dikerjakan', 'Mulai'], dikerjakan: ['review', 'Kirim untuk review'], review: mgr ? ['selesai', 'Tandai selesai'] : null }[j.status];
    if (next && (mine || mgr)) {
      const perluSS = next[0] === 'review' && bkTikTok(j.platform) && !nSS && !mgr;
      const b = node('button', 'primary sm', perluSS ? 'Lampirkan screenshot & kirim' : next[1]); b.type = 'button';
      b.onclick = perluSS ? () => jobLampirkan(j, b, true) : () => setJobStatus(j, next[0]);
      act.appendChild(b);
    } else if (mine && j.status === 'review' && bkTikTok(j.platform)) {
      const b = node('button', 'ghost sm', '+ Screenshot'); b.type = 'button';
      b.onclick = () => jobLampirkan(j, b, false);
      act.appendChild(b);
    }
    const v = node('button', 'ghost sm', 'Buka'); v.type = 'button';
    v.onclick = () => openJob(j);
    act.appendChild(v);
    tr.appendChild(act);
    tb.appendChild(tr);
  });
  box.appendChild(t);
}

// Lampirkan screenshot bukti ke jobdesk; kirimReview = langsung kirim untuk review setelah terunggah
async function jobLampirkan(j, btn, kirimReview) {
  const f = await bkPick(); if (!f) return;
  const o = btn?.textContent; if (btn) { btn.disabled = true; btn.textContent = 'Mengunggah…'; }
  try {
    await bkUpload(f, { jobdesk_id: j.id, akun_nama: j.akun_nama, platform: j.platform });
    if (kirimReview) await setJobStatus(j, 'review'); else paintJobs();
    if (jobOpen?.id === j.id && dlgJob.open) paintJobBukti(j);
  } catch (e) { $('#jInfo').textContent = e.message; if (dlgJob.open) kErr('jErr', e.message); }
  finally { if (btn) { btn.disabled = false; btn.textContent = o; } }
}
function paintJobBukti(j) {
  const box = $('#jBukti');
  box.innerHTML = '';
  box.hidden = !j;
  if (!j) return;
  const rows = bkForJob(j.id);
  const head = node('div', 'bk-head');
  head.appendChild(node('b', '', `Screenshot bukti posting${rows.length ? ` (${rows.length})` : ''}`));
  if (j.staff_id === Team.uid || Team.isManager) {
    const b = node('button', 'ghost sm', '+ Lampirkan screenshot'); b.type = 'button';
    b.onclick = () => jobLampirkan(j, b, false);
    head.appendChild(b);
  }
  box.appendChild(head);
  if (rows.length) box.appendChild(bkThumbs(rows));
  else box.appendChild(node('p', 'hint', bkTikTok(j.platform)
    ? 'Wajib untuk jobdesk TikTok: screenshot video yang sudah tayang (kelihatan keranjang kuning) sebelum dikirim untuk review.'
    : 'Opsional. Lampirkan screenshot video yang sudah tayang sebagai bukti.'));
}

async function setJobStatus(j, status) {
  const { error } = await Team.from('oa_jobdesk').update({ status }).eq('id', j.id);
  if (error) { $('#jInfo').textContent = /Staff hanya|membatalkan|Lampirkan screenshot/.test(error.message || '') ? error.message : Team.friendly(error); return; }
  j.status = status;
  paintJobs(); paintBadge();
  kontenLoad();
}

/* ---------- Dialog jobdesk ---------- */
const dlgJob = $('#dlgJob');
const formJob = $('#formJob');
let jobOpen = null;
function openJob(j, preset) {
  jobOpen = j;
  kErr('jErr', '');
  const mgr = Team.connected && Team.isManager;
  const editable = mgr;
  const f = formJob;
  f.jenis.innerHTML = '';
  kState.jenis.filter((x) => x.aktif || x.nama === j?.jenis).forEach((x) => f.jenis.appendChild(new Option(x.nama, x.nama)));
  f.staff.innerHTML = '';
  if (mgr) [...Team.staff.values()].sort((a, b) => a.nama.localeCompare(b.nama)).forEach((s) => f.staff.appendChild(new Option(s.nama, s.user_id)));
  else f.staff.appendChild(new Option('Saya', Team.uid));
  paintAkunSelect(f.akun, true);
  const src = j || preset || {};
  f.judul.value = src.judul || '';
  if (src.jenis && ![...f.jenis.options].some((o) => o.value === src.jenis)) f.jenis.appendChild(new Option(src.jenis, src.jenis));
  f.jenis.value = src.jenis || f.jenis.options[0]?.value || '';
  if (j) f.staff.value = j.staff_id;
  f.tenggat.value = src.tenggat || (j ? '' : today());
  f.akun.value = j ? (j.akun_nama ? `${j.platform}|${j.akun_nama}` : '') : (src.akun || '');
  if (j && j.akun_nama && !f.akun.value) { f.akun.appendChild(new Option(j.akun_nama, `${j.platform}|${j.akun_nama}`)); f.akun.value = `${j.platform}|${j.akun_nama}`; }
  f.naskah.value = src.naskah || '';
  f.catatan.value = src.catatan || '';
  for (const el of [f.judul, f.jenis, f.staff, f.tenggat, f.akun, f.naskah]) el.disabled = !editable;
  $('#jTitle').textContent = j ? j.judul : 'Jobdesk baru';
  $('#jMeta').hidden = !j;
  if (j) $('#jMeta').textContent = `${JOB_STATUS[j.status]} · dibuat ${new Date(j.created_at).toLocaleString('id-ID')} · diperbarui ${new Date(j.updated_at).toLocaleString('id-ID')}`;
  paintJobBukti(j);
  const acts = $('#jActs');
  acts.innerHTML = '';
  const close = node('button', 'ghost', 'Tutup'); close.type = 'button'; close.onclick = () => dlgJob.close();
  acts.appendChild(close);
  if (j && f.naskah.value) acts.appendChild(copyBtn('Salin naskah', () => f.naskah.value));
  if (j && mgr && !['selesai', 'batal'].includes(j.status)) {
    const cancel = node('button', 'ghost', 'Batalkan jobdesk'); cancel.type = 'button';
    cancel.onclick = async () => { if (!confirm('Batalkan jobdesk ini? Riwayatnya tetap tersimpan.')) return; await saveJob('batal'); };
    acts.appendChild(cancel);
  }
  const save = node('button', 'primary', j ? 'Simpan' : 'Buat jobdesk');
  acts.appendChild(save);
  dlgJob.showModal();
}
formJob.addEventListener('submit', (e) => { e.preventDefault(); saveJob(); });
async function saveJob(statusOverride) {
  kErr('jErr', '');
  const f = formJob;
  const mgr = Team.isManager;
  const [plat, akun] = (f.akun.value || '|').split('|');
  let res;
  if (!jobOpen) {
    if (f.judul.value.trim().length < 2) { kErr('jErr', 'Judul wajib diisi.'); return; }
    if (!f.staff.value) { kErr('jErr', 'Pilih staff yang mengerjakan.'); return; }
    res = await Team.from('oa_jobdesk').insert({
      judul: f.judul.value.trim(), jenis: f.jenis.value || 'Lainnya', staff_id: f.staff.value, tenggat: f.tenggat.value || null,
      akun_nama: akun || null, platform: plat || null, naskah: f.naskah.value.trim() || null, catatan: f.catatan.value.trim() || null,
      dibuat_oleh: Team.uid
    });
  } else {
    const patch = mgr
      ? { judul: f.judul.value.trim(), jenis: f.jenis.value, staff_id: f.staff.value, tenggat: f.tenggat.value || null, akun_nama: akun || null, platform: plat || null, naskah: f.naskah.value.trim() || null, catatan: f.catatan.value.trim() || null }
      : { catatan: f.catatan.value.trim() || null };
    if (statusOverride) patch.status = statusOverride;
    res = await Team.from('oa_jobdesk').update(patch).eq('id', jobOpen.id);
  }
  if (res.error) { kErr('jErr', /Staff hanya|membatalkan|Lampirkan screenshot/.test(res.error.message || '') ? res.error.message : Team.friendly(res.error)); return; }
  dlgJob.close();
  if (kState.tab !== 'jobdesk') $('#kSeg [data-k="jobdesk"]').click();
  kontenLoad();
}

/* ---------- Jenis jobdesk ---------- */
const dlgJenis = $('#dlgJenis');
function paintJenis() {
  const ul = $('#jenisList');
  ul.innerHTML = '';
  kState.jenis.forEach((x) => {
    const li = node('li');
    li.appendChild(node('span', 'k-text' + (x.aktif ? '' : ' off'), x.aktif ? x.nama : `${x.nama} (disembunyikan)`));
    const b = node('button', 'ghost sm', x.aktif ? 'Sembunyikan' : 'Tampilkan lagi'); b.type = 'button';
    b.onclick = async () => {
      const { error } = await Team.from('oa_jobdesk_jenis').update({ aktif: !x.aktif }).eq('id', x.id);
      if (error) kErr('jjErr', Team.friendly(error)); else { x.aktif = !x.aktif; paintJenis(); }
    };
    li.appendChild(b);
    ul.appendChild(li);
  });
}
$('#jJenisBtn').onclick = () => { kErr('jjErr', ''); paintJenis(); dlgJenis.showModal(); };
$('#jjTutup').onclick = () => { dlgJenis.close(); kontenLoad(); };
$('#formJenis').addEventListener('submit', async (e) => {
  e.preventDefault();
  kErr('jjErr', '');
  const nama = $('#formJenis').nama.value.trim();
  if (nama.length < 2) { kErr('jjErr', 'Tulis nama jenis jobdesk dulu.'); return; }
  if (kState.jenis.some((x) => x.nama.toLowerCase() === nama.toLowerCase())) { kErr('jjErr', 'Jenis itu sudah ada.'); return; }
  const { data, error } = await Team.from('oa_jobdesk_jenis').insert({ nama }).select().single();
  if (error) { kErr('jjErr', Team.friendly(error)); return; }
  kState.jenis.push(data);
  kState.jenis.sort((a, b) => a.nama.localeCompare(b.nama));
  $('#formJenis').nama.value = '';
  paintJenis();
});
$('#jNew').onclick = () => openJob(null, { jenis: kState.jenis.find((x) => x.aktif)?.nama });

/* ---------- Mulai ---------- */
appReady.then(() => {
  paintNaskahTab();
  setTimeout(kontenLoad, 1500);
});
