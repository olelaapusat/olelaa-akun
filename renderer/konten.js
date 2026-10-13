/*
  Studio Konten:
  - Buat naskah: AI (API kompatibel OpenAI, misalnya xKiro) menyusun hook, adegan, prompt video, CTA, caption.
  - Bank hook & CTA: dipakai bersama satu tim (tabel oa_konten_bank).
  - Jobdesk: Owner/Ketua membagi pekerjaan konten ke staff (oa_jobdesk), jenisnya bisa ditambah (oa_jobdesk_jenis).
*/
const JOB_STATUS = { baru: 'Baru', dikerjakan: 'Dikerjakan', review: 'Perlu review', selesai: 'Selesai', batal: 'Dibatalkan' };
const kState = { tab: 'naskah', bank: [], jenis: [], jobs: [], filter: 'aktif', staffFilter: 'semua', last: null, loading: false };
const kErr = (id, m) => { const e = $('#' + id); e.textContent = m || ''; e.hidden = !m; };
const node = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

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
      kErr('bErr', Team.friendly(err)); kErr('nErr', ''); $('#jInfo').textContent = Team.friendly(err);
    }
    kState.bank = b.data || []; kState.jenis = j.data || []; kState.jobs = d.data || [];
  } finally { kState.loading = false; }
  kontenRender();
}
let kTimer = 0;
function kontenRemote() { clearTimeout(kTimer); kTimer = setTimeout(kontenLoad, 600); }

let kRole = null;
// Pengaturan AI & Buat naskah hanya untuk Owner; staff dan Ketua cukup Jobdesk dan Bank hook & CTA.
const aiForMe = () => !Team.connected || Team.isOwner;
function paintAiAccess() {
  const off = !aiForMe();
  $('#kSeg [data-k="naskah"]').hidden = off;
  $('#aiSet').hidden = off;
  if (off && kState.tab === 'naskah') $('#kSeg [data-k="jobdesk"]').click();
}
function kontenRender() {
  paintAiAccess();
  const role = Team.connected && Team.isManager;
  if (role !== kRole) { kRole = role; if (kState.last) paintNaskah(kState.last); }
  paintBadge();
  paintHookCtaSelects();
  paintAkunSelect($('#formNaskah').akun, true);
  if (kState.tab === 'bank') paintBank();
  if (kState.tab === 'jobdesk') paintJobs();
  if (kState.tab === 'naskah' && !kState.last && !$('#nOut').children.length) paintNaskahEmpty();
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

function paintHookCtaSelects() {
  const f = $('#formNaskah');
  for (const jenis of ['hook', 'cta']) {
    const sel = f[jenis];
    const keep = sel.value;
    sel.innerHTML = '';
    sel.appendChild(new Option('Biar AI buatkan', ''));
    kState.bank.filter((x) => x.jenis === jenis).forEach((x) => sel.appendChild(new Option(`${x.kategori}: ${x.teks}`.slice(0, 110), x.id)));
    if ([...sel.options].some((o) => o.value === keep)) sel.value = keep;
  }
}

/* ---------- Pengaturan AI ---------- */
async function aiPaint() {
  const c = await window.api.aiGetCfg();
  const f = $('#formNaskah');
  f.aiProv.value = c.url ? c.prov : 'claude';
  f.aiUrl.value = c.url || '';
  f.aiModel.value = c.model || '';
  aiProvPaint();
  f.aiKey.value = '';
  const ready = c.url && c.model && c.hasKey;
  $('#aiState').textContent = ready ? `siap · ${c.model}` : 'belum diisi';
  $('#aiState').classList.toggle('ok', !!ready);
  if (!ready) $('#aiSet').open = true;
  return ready;
}
const AI_HINT = {
  claude: 'Pakai kunci API Claude dari console.anthropic.com (menu API Keys). Ini terpisah dari langganan Claude di HP/web: dibayar per pemakaian dari saldo yang diisi di menu Billing. Kunci disimpan terenkripsi di komputer ini saja.',
  openai: 'Isi alamat API yang kompatibel OpenAI (misalnya dari dasbor xKiro). Kunci disimpan terenkripsi di komputer ini saja, tidak dikirim ke Supabase.'
};
function aiProvPaint() {
  const f = $('#formNaskah');
  const claude = f.aiProv.value === 'claude';
  $('#aiHint').textContent = AI_HINT[f.aiProv.value];
  $('#aiUrlRow').hidden = claude;
  if (claude) { f.aiUrl.value = 'https://api.anthropic.com/v1'; if (!/^claude-/.test(f.aiModel.value)) f.aiModel.value = 'claude-sonnet-5-5'; }
  else if (/anthropic\.com/.test(f.aiUrl.value)) { f.aiUrl.value = ''; if (/^claude-/.test(f.aiModel.value)) f.aiModel.value = ''; }
  f.aiModel.placeholder = claude ? 'claude-sonnet-5-5' : 'nama model, misalnya deepseek-v4-flash';
}
$('#formNaskah').aiProv.addEventListener('change', aiProvPaint);
$('#aiSave').onclick = async () => {
  kErr('aiErr', '');
  const f = $('#formNaskah');
  const r = await window.api.aiSetCfg({ prov: f.aiProv.value, url: f.aiUrl.value, model: f.aiModel.value, key: f.aiKey.value });
  if (!r.ok) { kErr('aiErr', r.error); return; }
  if (await aiPaint()) $('#aiSet').open = false;
};
$('#aiList').onclick = async () => {
  kErr('aiErr', '');
  const f = $('#formNaskah');
  if (f.aiUrl.value || f.aiKey.value) {
    const s = await window.api.aiSetCfg({ prov: f.aiProv.value, url: f.aiUrl.value, model: f.aiModel.value || 'belum-dipilih', key: f.aiKey.value });
    if (!s.ok) { kErr('aiErr', s.error); return; }
  }
  const r = await window.api.aiModels();
  if (!r.ok) { kErr('aiErr', r.error); return; }
  $('#aiModels').innerHTML = '';
  r.models.forEach((m) => $('#aiModels').appendChild(new Option(m, m)));
  kErr('aiErr', '');
  $('#aiState').textContent = `${r.models.length} model tersedia, ketik atau pilih di kolom Model`;
};

/* ---------- Buat naskah ---------- */
const SYSTEM = `Kamu penulis naskah video pendek untuk toko dekorasi rumah di Indonesia (wallsticker, wallpaper, wallfoam, panel dinding).
Tulis dalam Bahasa Indonesia santai, sopan, mudah dipahami pembeli umum.
Aturan wajib:
- Jangan membuat testimoni palsu, jangan mengaku sebagai pembeli, jangan menulis ulasan atau angka penjualan karangan.
- Jangan membuat klaim yang tidak bisa dibuktikan (misalnya "paling murah se-Indonesia", "tahan 10 tahun") kecuali tertulis di catatan.
- "teks_layar" maksimal 6 kata per adegan.
- "prompt_video" dalam bahasa Inggris untuk generator video AI (Google Veo): vertical 9:16, maksimal 8 detik, realistis, tangan dan alat pasang terlihat jelas bila adegan memasang, tulis "exactly the attached pattern" bila motif tampil, tanpa teks di dalam video, tanpa orang berbicara.
- Jumlah total detik semua adegan sama dengan durasi yang diminta.
Jawab HANYA dengan JSON valid persis dengan skema:
{"judul": string, "hook": [string, string, string], "adegan": [{"detik": "0-3", "visual": string, "teks_layar": string, "voiceover": string, "prompt_video": string}], "cta": string, "caption": string, "hashtag": [string]}`;

function parseJSON(text) {
  let t = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) t = t.slice(a, b + 1);
  return JSON.parse(t);
}

$('#formNaskah').addEventListener('submit', async (e) => {
  e.preventDefault();
  kErr('nErr', '');
  const f = $('#formNaskah');
  if (!f.produk.value.trim()) { kErr('nErr', 'Isi produk atau motifnya dulu.'); f.produk.focus(); return; }
  if (!aiForMe()) { kErr('nErr', 'Buat naskah hanya untuk Owner.'); return; }
  if (!(await aiPaint())) { kErr('nErr', 'Lengkapi Pengaturan AI dulu (Base URL, model, kunci API).'); return; }
  const hook = kState.bank.find((x) => x.id === f.hook.value);
  const cta = kState.bank.find((x) => x.id === f.cta.value);
  const [plat, akun] = (f.akun.value || '|').split('|');
  const ask = [
    `Produk / motif: ${f.produk.value.trim()}`,
    akun ? `Akun brand: ${akun} (${platforms[plat]?.name || plat})` : '',
    `Platform tujuan: ${f.platform.value}`,
    `Gaya konten: ${f.gaya.value}`,
    `Durasi total: ${f.durasi.value} detik`,
    hook ? `Gunakan hook ini persis sebagai hook pertama: "${hook.teks}"` : 'Buatkan 3 pilihan hook yang berbeda gaya (pertanyaan, masalah, hasil).',
    cta ? `Gunakan CTA ini persis: "${cta.teks}"` : 'Buatkan CTA yang mengajak klik keranjang atau tanya di chat, tanpa memaksa.',
    f.catatan.value.trim() ? `Catatan: ${f.catatan.value.trim()}` : ''
  ].filter(Boolean).join('\n');
  const btn = $('#nGo');
  btn.disabled = true; btn.textContent = 'AI sedang menulis…';
  $('#nOut').innerHTML = '';
  $('#nOut').appendChild(node('div', 'empty', 'Sedang menyusun naskah. Biasanya 10 sampai 40 detik.'));
  try {
    const r = await window.api.aiChat({ json: true, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: ask }] });
    if (!r.ok) { kErr('nErr', r.error); paintNaskahEmpty(); return; }
    let data;
    try { data = parseJSON(r.text); } catch { kErr('nErr', 'Jawaban AI tidak terbaca. Klik Buat naskah sekali lagi, atau coba model lain.'); paintNaskahEmpty(); return; }
    data.adegan = Array.isArray(data.adegan) ? data.adegan : [];
    data.hook = (Array.isArray(data.hook) ? data.hook : [data.hook]).filter(Boolean).map(String);
    data.hashtag = (Array.isArray(data.hashtag) ? data.hashtag : String(data.hashtag || '').split(/\s+/)).filter(Boolean).map(String);
    data.meta = { produk: f.produk.value.trim(), akun, platform: plat, gaya: f.gaya.value, durasi: f.durasi.value };
    kState.last = data;
    try { localStorage.setItem('naskah-terakhir', JSON.stringify(data)); } catch {}
    for (const x of [hook, cta]) if (x) Team.from('oa_konten_bank').update({ dipakai: (x.dipakai || 0) + 1 }).eq('id', x.id).then(() => {});
    paintNaskah(data);
  } finally { btn.disabled = false; btn.textContent = 'Buat naskah'; }
});

function paintNaskahEmpty() {
  const out = $('#nOut');
  out.innerHTML = '';
  const e = node('div', 'empty');
  e.appendChild(node('b', '', 'Naskah muncul di sini'));
  e.appendChild(document.createTextNode('Isi produk dan pilih gaya konten, lalu klik Buat naskah. Hasilnya berisi pilihan hook, adegan per detik, prompt video untuk Flow, CTA, caption, dan hashtag.'));
  out.appendChild(e);
}

function naskahText(d) {
  const lines = [`JUDUL: ${d.judul || ''}`, '', 'HOOK:', ...d.hook.map((h, i) => `${i + 1}. ${h}`), '', 'ADEGAN:'];
  d.adegan.forEach((a, i) => {
    lines.push(`${i + 1}) ${a.detik || ''} detik`);
    if (a.visual) lines.push(`   Visual: ${a.visual}`);
    if (a.teks_layar) lines.push(`   Teks layar: ${a.teks_layar}`);
    if (a.voiceover) lines.push(`   Voiceover: ${a.voiceover}`);
    if (a.prompt_video) lines.push(`   Prompt video: ${a.prompt_video}`);
  });
  lines.push('', `CTA: ${d.cta || ''}`, '', `CAPTION: ${d.caption || ''}`, d.hashtag.join(' '));
  return lines.join('\n');
}
const copyBtn = (label, text) => {
  const b = node('button', 'ghost sm', label);
  b.type = 'button';
  b.onclick = async () => { await window.api.copy(typeof text === 'function' ? text() : text); const o = b.textContent; b.textContent = 'Tersalin'; setTimeout(() => { b.textContent = o; }, 1200); };
  return b;
};
async function saveToBank(jenis, teks, btn) {
  if (!Team.connected) { kErr('nErr', 'Hubungkan Mode tim dulu supaya bank hook & CTA bisa dipakai bersama.'); return; }
  const kategori = (kState.last?.meta?.gaya || 'Umum').split(' (')[0].slice(0, 40);
  btn.disabled = true;
  const { error } = await Team.from('oa_konten_bank').insert({ jenis, teks: String(teks).slice(0, 300), kategori, dibuat_oleh: Team.uid });
  if (error) { btn.disabled = false; kErr('nErr', Team.friendly(error)); return; }
  btn.textContent = 'Tersimpan';
  kontenLoad();
}

function paintNaskah(d) {
  const out = $('#nOut');
  out.innerHTML = '';
  const head = node('div', 'k-head');
  head.appendChild(node('h3', '', d.judul || 'Naskah'));
  const acts = node('div', 'k-acts');
  acts.appendChild(copyBtn('Salin semua', () => naskahText(d)));
  const vo = node('button', 'ghost sm', 'Buat voiceover');
  vo.type = 'button';
  vo.onclick = () => {
    const teks = [d.hook[0], ...d.adegan.map((a) => a.voiceover), d.cta].filter(Boolean).join(' ');
    $('#btnVoice').click();
    formVoice.text.value = teks.slice(0, 4096);
    formVoice.text.dispatchEvent(new Event('input'));
  };
  acts.appendChild(vo);
  if (Team.connected && Team.isManager) {
    const jb = node('button', 'primary sm', 'Jadikan jobdesk');
    jb.type = 'button';
    jb.onclick = () => openJob(null, { judul: d.judul, jenis: 'Buat video AI', naskah: naskahText(d), akun: d.meta?.akun ? `${d.meta.platform}|${d.meta.akun}` : '' });
    acts.appendChild(jb);
  }
  head.appendChild(acts);
  out.appendChild(head);

  out.appendChild(node('h4', 'k-h', 'Pilihan hook'));
  const hl = node('ul', 'k-list');
  d.hook.forEach((h) => {
    const li = node('li');
    li.appendChild(node('span', 'k-text', h));
    const s = node('button', 'ghost sm', 'Simpan ke bank'); s.type = 'button';
    s.onclick = () => saveToBank('hook', h, s);
    li.appendChild(s);
    hl.appendChild(li);
  });
  out.appendChild(hl);

  out.appendChild(node('h4', 'k-h', 'Adegan'));
  d.adegan.forEach((a, i) => {
    const c = node('div', 'k-scene');
    const t = node('div', 'k-scene-h');
    t.appendChild(node('b', '', `Adegan ${i + 1}`));
    t.appendChild(node('span', 'k-dur', `${a.detik || ''} detik`));
    c.appendChild(t);
    if (a.visual) { const p = node('p'); p.appendChild(node('em', '', 'Visual: ')); p.append(a.visual); c.appendChild(p); }
    if (a.teks_layar) { const p = node('p'); p.appendChild(node('em', '', 'Teks layar: ')); p.append(a.teks_layar); c.appendChild(p); }
    if (a.voiceover) { const p = node('p'); p.appendChild(node('em', '', 'Voiceover: ')); p.append(a.voiceover); c.appendChild(p); }
    if (a.prompt_video) {
      const pv = node('div', 'k-prompt');
      pv.appendChild(node('code', '', a.prompt_video));
      pv.appendChild(copyBtn('Salin prompt', a.prompt_video));
      c.appendChild(pv);
    }
    out.appendChild(c);
  });

  out.appendChild(node('h4', 'k-h', 'CTA'));
  const cl = node('ul', 'k-list');
  const li = node('li');
  li.appendChild(node('span', 'k-text', d.cta || ''));
  const s = node('button', 'ghost sm', 'Simpan ke bank'); s.type = 'button';
  s.onclick = () => saveToBank('cta', d.cta, s);
  li.appendChild(s);
  cl.appendChild(li);
  out.appendChild(cl);

  out.appendChild(node('h4', 'k-h', 'Caption dan hashtag'));
  const cap = node('div', 'k-prompt');
  const full = `${d.caption || ''}\n\n${d.hashtag.join(' ')}`.trim();
  cap.appendChild(node('code', '', full));
  cap.appendChild(copyBtn('Salin caption', full));
  out.appendChild(cap);
}

/* ---------- Bank hook & CTA ---------- */
function paintBank() {
  kErr('bErr', '');
  const on = Team.connected;
  $('#formBank').hidden = !on;
  $('#bInfo').textContent = on
    ? `${kState.bank.filter((x) => x.jenis === 'hook').length} hook dan ${kState.bank.filter((x) => x.jenis === 'cta').length} CTA tersimpan untuk seluruh tim. Yang paling sering dipakai di atas.`
    : 'Bank hook & CTA dipakai bersama satu tim. Hubungkan Mode tim dulu (tombol Mode tim di atas).';
  for (const [jenis, el] of [['hook', $('#bankHook')], ['cta', $('#bankCta')]]) {
    el.innerHTML = '';
    const list = kState.bank.filter((x) => x.jenis === jenis);
    if (!list.length) { el.appendChild(node('li', 'none', on ? 'Belum ada. Tambah lewat kolom di atas, atau simpan dari hasil Buat naskah.' : '')); continue; }
    list.forEach((x) => {
      const li = node('li');
      const tx = node('div', 'k-text');
      tx.appendChild(node('small', '', `${x.kategori} · dipakai ${x.dipakai}x`));
      tx.appendChild(node('span', '', x.teks));
      li.appendChild(tx);
      li.appendChild(copyBtn('Salin', x.teks));
      if (aiForMe()) {
        const use = node('button', 'ghost sm', 'Pakai di naskah'); use.type = 'button';
        use.onclick = () => { $('#formNaskah')[jenis].value = x.id; $('#kSeg [data-k="naskah"]').click(); };
        li.appendChild(use);
      }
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
  const { error } = await Team.from('oa_konten_bank').insert({ jenis: f.jenis.value, teks, kategori: f.kategori.value.trim() || 'Umum', dibuat_oleh: Team.uid });
  if (error) { kErr('bErr', Team.friendly(error)); return; }
  f.teks.value = '';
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
appReady.then(async () => {
  await aiPaint();
  try { const d = JSON.parse(localStorage.getItem('naskah-terakhir') || 'null'); if (d && Array.isArray(d.adegan)) { kState.last = d; paintNaskah(d); } } catch {}
  if (!kState.last) paintNaskahEmpty();
  setTimeout(kontenLoad, 1500);
});
