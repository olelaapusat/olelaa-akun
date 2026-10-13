/*
  Studio Konten (manual, tanpa AI berbayar):
  - Susun naskah: pilih hook & CTA dari bank (sesuai platform), tulis isi video, caption, lalu salin / jadikan jobdesk.
  - Bank hook & CTA: diisi sendiri, per platform, dipakai bersama satu tim (tabel oa_konten_bank).
  - Jobdesk: Owner/Ketua membagi pekerjaan konten ke staff (oa_jobdesk), jenisnya bisa ditambah (oa_jobdesk_jenis).
*/
const JOB_STATUS = { baru: 'Baru', dikerjakan: 'Dikerjakan', review: 'Perlu review', selesai: 'Selesai', batal: 'Dibatalkan' };
const K_PLATFORMS = ['TikTok', 'Instagram', 'Facebook', 'Shopee', 'YouTube'];
const kState = { tab: 'naskah', bank: [], jenis: [], jobs: [], filter: 'aktif', staffFilter: 'semua', bankPlat: 'Semua', loading: false };
const kErr = (id, m) => { const e = $('#' + id); e.textContent = m || ''; e.hidden = !m; };
const node = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const platOf = (x) => x.platform || 'Semua';
const cocokPlat = (x, plat) => !plat || plat === 'Semua' || platOf(x) === 'Semua' || platOf(x) === plat;

/* ---------- Sub-tab ---------- */
$('#kSeg').addEventListener('click', (e) => {
  const k = e.target.closest('button')?.dataset.k; if (!k) return;
  kState.tab = k;
  document.querySelectorAll('#kSeg button').forEach((b) => { b.classList.toggle('on', b.dataset.k === k); b.setAttribute('aria-pressed', b.dataset.k === k); });
  $('#kNaskah').hidden = k !== 'naskah';
  $('#kBank').hidden = k !== 'bank';
  $('#kJob').hidden = k !== 'jobdesk';
  kontenRender();
});
$('#viewSeg').addEventListener('click', (e) => { if (e.target.closest('button')?.dataset.v === 'konten') kontenLoad(); });

/* ---------- Data tim ---------- */
async function kontenLoad() {
  if (!Team.connected) { kState.bank = []; kState.jenis = []; kState.jobs = []; kontenRender(); return; }
  if (kState.loading) return;
  kState.loading = true;
  try {
    const [b, j, d] = await Promise.all([
      Team.from('oa_konten_bank').select('*').eq('aktif', true).order('dipakai', { ascending: false }).limit(500),
      Team.from('oa_jobdesk_jenis').select('*').order('nama', { ascending: true }),
      Team.from('oa_jobdesk').select('*').order('created_at', { ascending: false }).limit(500)
    ]);
    if (b.error || j.error || d.error) {
      const err = b.error || j.error || d.error;
      kErr('bErr', Team.friendly(err)); $('#jInfo').textContent = Team.friendly(err);
    }
    kState.bank = b.data || []; kState.jenis = j.data || []; kState.jobs = d.data || [];
  } finally { kState.loading = false; }
  kontenRender();
}
let kTimer = 0;
function kontenRemote() { clearTimeout(kTimer); kTimer = setTimeout(kontenLoad, 600); }

function kontenRender() {
  paintBadge();
  paintHookCtaSelects();
  paintAkunSelect($('#formNaskah').akun, true);
  $('#nJob').hidden = !(Team.connected && Team.isManager);
  if (kState.tab === 'bank') paintBank();
  if (kState.tab === 'jobdesk') paintJobs();
}

function paintBadge() {
  const mine = kState.jobs.filter((j) => j.staff_id === Team.uid && (j.status === 'baru' || j.status === 'dikerjakan')).length;
  const review = Team.isManager ? kState.jobs.filter((j) => j.status === 'review').length : 0;
  const n = mine + review;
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

// Pilihan hook & CTA mengikuti platform yang dipilih (plus yang ditandai "Semua platform")
function paintHookCtaSelects() {
  const f = $('#formNaskah');
  const plat = f.platform.value;
  for (const jenis of ['hook', 'cta']) {
    const sel = f[jenis + 'Pilih'];
    sel.innerHTML = '';
    const list = kState.bank.filter((x) => x.jenis === jenis && cocokPlat(x, plat));
    sel.appendChild(new Option(list.length ? `Pilih dari bank (${list.length})` : (Team.connected ? 'Bank masih kosong untuk platform ini' : 'Hubungkan Mode tim untuk memakai bank'), ''));
    list.forEach((x) => sel.appendChild(new Option(`${x.kategori}: ${x.teks}`.slice(0, 110), x.id)));
  }
}

/* ---------- Susun naskah (manual) ---------- */
const formNaskah = $('#formNaskah');
const DRAFT_KEY = 'naskah-manual';
function naskahData() {
  const f = formNaskah;
  const [plat, akun] = (f.akun.value || '|').split('|');
  return {
    judul: f.judul.value.trim(), platform: f.platform.value, akun, akunPlat: plat,
    hook: f.hook.value.trim(), isi: f.isi.value.trim(), cta: f.cta.value.trim(), caption: f.caption.value.trim()
  };
}
function naskahText(d = naskahData()) {
  const out = [];
  if (d.judul) out.push(`JUDUL: ${d.judul}`);
  out.push(`PLATFORM: ${d.platform}${d.akun ? ` · ${d.akun}` : ''}`, '', `HOOK: ${d.hook || '-'}`, '', 'ISI VIDEO:', d.isi || '-', '', `CTA: ${d.cta || '-'}`);
  if (d.caption) out.push('', `CAPTION: ${d.caption}`);
  return out.join('\n');
}
function paintNaskahPreview() {
  const d = naskahData();
  $('#nPreview').textContent = naskahText(d);
  const ada = d.hook || d.isi || d.cta;
  for (const id of ['nCopy', 'nVoice', 'nJob']) $('#' + id).disabled = !ada;
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...d, akunVal: formNaskah.akun.value })); } catch {}
}
formNaskah.addEventListener('input', paintNaskahPreview);
formNaskah.addEventListener('change', (e) => {
  if (e.target.name === 'platform') paintHookCtaSelects();
  for (const jenis of ['hook', 'cta']) {
    if (e.target.name === jenis + 'Pilih' && e.target.value) {
      const x = kState.bank.find((b) => b.id === e.target.value);
      if (x) { formNaskah[jenis].value = x.teks; formNaskah[jenis].dataset.bank = x.id; }
      e.target.value = '';
    }
  }
  paintNaskahPreview();
});
formNaskah.addEventListener('submit', (e) => e.preventDefault());
function hitungDipakai() {
  const d = naskahData();
  for (const jenis of ['hook', 'cta']) {
    const x = kState.bank.find((b) => b.id === formNaskah[jenis].dataset.bank && b.teks === d[jenis]);
    if (x && Team.connected) { Team.from('oa_konten_bank').update({ dipakai: (x.dipakai || 0) + 1 }).eq('id', x.id).then(() => {}); x.dipakai = (x.dipakai || 0) + 1; }
    delete formNaskah[jenis].dataset.bank;
  }
}
$('#nCopy').onclick = async () => { await window.api.copy(naskahText()); hitungDipakai(); const b = $('#nCopy'), o = b.textContent; b.textContent = 'Tersalin'; setTimeout(() => { b.textContent = o; }, 1200); };
$('#nVoice').onclick = () => {
  const d = naskahData();
  $('#btnVoice').click();
  formVoice.text.value = [d.hook, d.isi, d.cta].filter(Boolean).join(' ').slice(0, 4096);
  formVoice.text.dispatchEvent(new Event('input'));
};
$('#nJob').onclick = () => {
  const d = naskahData();
  hitungDipakai();
  openJob(null, { judul: d.judul || (d.hook || 'Konten').slice(0, 80), jenis: kState.jenis.find((x) => x.aktif)?.nama, naskah: naskahText(d), akun: formNaskah.akun.value });
};
$('#nReset').onclick = () => {
  if ((formNaskah.isi.value || formNaskah.hook.value) && !confirm('Kosongkan naskah ini?')) return;
  for (const n of ['judul', 'hook', 'isi', 'cta', 'caption']) formNaskah[n].value = '';
  paintNaskahPreview();
};
for (const jenis of ['hook', 'cta']) {
  $(`#nSave${jenis === 'hook' ? 'Hook' : 'Cta'}`).onclick = (e) => saveToBank(jenis, formNaskah[jenis].value, e.target);
}
const copyBtn = (label, text) => {
  const b = node('button', 'ghost sm', label);
  b.type = 'button';
  b.onclick = async () => { await window.api.copy(typeof text === 'function' ? text() : text); const o = b.textContent; b.textContent = 'Tersalin'; setTimeout(() => { b.textContent = o; }, 1200); };
  return b;
};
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
  const on = Team.connected;
  $('#formBank').hidden = !on;
  $('#bPlatFilter').hidden = !on;
  document.querySelectorAll('#bPlatFilter button').forEach((b) => { b.classList.toggle('on', b.dataset.p === kState.bankPlat); b.setAttribute('aria-pressed', b.dataset.p === kState.bankPlat); });
  const shown = kState.bank.filter((x) => kState.bankPlat === 'Semua' || cocokPlat(x, kState.bankPlat));
  $('#bInfo').textContent = on
    ? `${shown.filter((x) => x.jenis === 'hook').length} hook dan ${shown.filter((x) => x.jenis === 'cta').length} CTA${kState.bankPlat === 'Semua' ? '' : ` untuk ${kState.bankPlat}`}. Dipakai bersama seluruh tim, yang paling sering dipakai di atas.`
    : 'Bank hook & CTA dipakai bersama satu tim. Hubungkan Mode tim dulu (tombol Mode tim di atas).';
  for (const [jenis, el] of [['hook', $('#bankHook')], ['cta', $('#bankCta')]]) {
    el.innerHTML = '';
    const list = shown.filter((x) => x.jenis === jenis);
    if (!list.length) { el.appendChild(node('li', 'none', on ? 'Belum ada. Tambah lewat kolom di atas.' : '')); continue; }
    list.forEach((x) => {
      const li = node('li');
      const tx = node('div', 'k-text');
      tx.appendChild(node('small', '', `${platOf(x) === 'Semua' ? 'Semua platform' : platOf(x)} · ${x.kategori} · dipakai ${x.dipakai}x`));
      tx.appendChild(node('span', '', x.teks));
      li.appendChild(tx);
      li.appendChild(copyBtn('Salin', x.teks));
      const use = node('button', 'ghost sm', 'Pakai di naskah'); use.type = 'button';
      use.onclick = () => {
        formNaskah[jenis].value = x.teks; formNaskah[jenis].dataset.bank = x.id;
        if (platOf(x) !== 'Semua') formNaskah.platform.value = platOf(x);
        $('#kSeg [data-k="naskah"]').click(); paintNaskahPreview();
      };
      li.appendChild(use);
      if (Team.isManager) {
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
      const b = node('button', 'primary sm', next[1]); b.type = 'button';
      b.onclick = () => setJobStatus(j, next[0]);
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

async function setJobStatus(j, status) {
  const { error } = await Team.from('oa_jobdesk').update({ status }).eq('id', j.id);
  if (error) { $('#jInfo').textContent = /Staff hanya|membatalkan/.test(error.message || '') ? error.message : Team.friendly(error); return; }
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
  if (res.error) { kErr('jErr', /Staff hanya|membatalkan/.test(res.error.message || '') ? res.error.message : Team.friendly(res.error)); return; }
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
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    if (d) {
      for (const n of ['judul', 'hook', 'isi', 'cta', 'caption']) formNaskah[n].value = d[n] || '';
      if (K_PLATFORMS.includes(d.platform)) formNaskah.platform.value = d.platform;
      formNaskah.dataset.akun = d.akunVal || '';
    }
  } catch {}
  paintAkunSelect(formNaskah.akun, true);
  if (formNaskah.dataset.akun) formNaskah.akun.value = formNaskah.dataset.akun;
  paintHookCtaSelects();
  paintNaskahPreview();
  setTimeout(kontenLoad, 1500);
});
