/*
  Analitik konten per akun.
  Sumber data (hanya data nyata, tidak ada angka karangan):
  1. Catatan aksi di aplikasi ini (aktivitas.jsonl): posting/kirim, balas komen, reaksi, dst.
  2. File ekspor analitik platform yang diimpor (CSV/Excel), disimpan di performa.json per akun per tanggal.
  Skor mengikuti pola Edge Score Trade Journal (LuxAlgo, MIT): komponen dinormalisasi 0-100 dengan
  ambang "nilai penuh" yang jelas, bobot tetap, dan skor ditahan kalau datanya terlalu sedikit.
*/
const SCORE_VERSION = 1;
const METRICS = {
  tanggal: { label: 'Tanggal', req: true, re: /^(date|tanggal|tgl|day|hari|waktu|time|period|periode)\b/i },
  tayangan: { label: 'Tayangan', re: /(video views|views|tayangan|penayangan|play|ditonton|impression|tampilan|dilihat)/i },
  suka: { label: 'Suka', re: /(likes?|suka|menyukai)/i },
  komentar: { label: 'Komentar', re: /(comments?|komentar)/i },
  bagikan: { label: 'Bagikan', re: /(shares?|bagikan|dibagikan)/i },
  pengikut: { label: 'Pengikut (total)', re: /^(total )?(followers?|pengikut)( total)?$/i },
  pengikutBaru: { label: 'Pengikut baru', re: /(new followers?|pengikut baru|net followers?|follows)/i },
  postingan: { label: 'Postingan', re: /^(posts?|videos? (posted|published)|postingan|unggahan|konten diunggah)$/i },
  pesanan: { label: 'Pesanan', re: /(orders?|pesanan)/i },
  omzet: { label: 'Omzet (Rp)', re: /(gmv|revenue|omzet|penjualan|sales)/i }
};
const COMP = [
  { key: 'konsistensi', label: 'Konsistensi posting', w: 25 },
  { key: 'respons', label: 'Respons pembeli', w: 20 },
  { key: 'jangkauan', label: 'Jangkauan', w: 20 },
  { key: 'interaksi', label: 'Interaksi', w: 20 },
  { key: 'pertumbuhan', label: 'Pertumbuhan', w: 15 }
];

let anaDays = 28;
let anaAkun = 'semua';
let anaMonth = null;   // 'YYYY-MM' yang sedang dilihat di kalender
let perf = {};         // akunId -> { 'YYYY-MM-DD': {tayangan,...} }
let acts = [];         // aktivitas lokal

const dkey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fmt = (n) => n == null ? '–' : Math.round(n).toLocaleString('id-ID');
const pct = (x) => (x * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%';
const clamp = (x) => Math.max(0, Math.min(100, x));

/* ===================== IMPOR ===================== */
function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/, 1)[0] || '';
  const delim = [';', '\t', ','].reduce((best, d) => (first.split(d).length > first.split(best).length ? d : best), ',');
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim() !== ''));
}

let excelReady = null;
function loadExcel() {
  if (window.ExcelJS) return Promise.resolve();
  excelReady ||= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'vendor/exceljs.min.js';
    s.onload = ok; s.onerror = () => { excelReady = null; fail(new Error('Pustaka Excel gagal dimuat.')); };
    document.head.appendChild(s);
  });
  return excelReady;
}
async function parseXLSX(base64) {
  await loadExcel();
  const bin = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bin.buffer);
  // pilih sheet dengan baris terbanyak
  let best = null;
  wb.eachSheet((ws) => { if (!best || ws.actualRowCount > best.actualRowCount) best = ws; });
  const rows = [];
  best?.eachRow({ includeEmpty: false }, (r) => {
    const vals = [];
    r.eachCell({ includeEmpty: true }, (cell, col) => {
      let v = cell.value;
      if (v && typeof v === 'object') v = v instanceof Date ? v : (v.result ?? v.text ?? v.richText?.map((t) => t.text).join('') ?? '');
      vals[col - 1] = v ?? '';
    });
    rows.push(Array.from(vals, (v) => v ?? ''));
  });
  return rows;
}

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, mei: 4, may: 4, jun: 5, jul: 6, agu: 7, agt: 7, aug: 7, sep: 8, okt: 9, oct: 9, nov: 10, des: 11, dec: 11 };
function parseDate(v) {
  if (v instanceof Date && !isNaN(v)) return dkey(new Date(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate()));
  if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + v * 864e5); return dkey(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); }
  const s = String(v || '').trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return mk(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) {
    let a = +m[1], b = +m[2], y = +m[3]; if (y < 100) y += 2000;
    if (b > 12 && a <= 12) [a, b] = [b, a];     // format bulan/tanggal (Amerika)
    return mk(y, b - 1, a);
  }
  m = s.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})/i);
  if (m && MONTHS[m[2].toLowerCase()] != null) return mk(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
  m = s.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/i);
  if (m && MONTHS[m[1].toLowerCase()] != null) return mk(+m[3], MONTHS[m[1].toLowerCase()], +m[2]);
  return null;
  function mk(y, mo, d) { const x = new Date(y, mo, d); return x.getFullYear() === y && x.getMonth() === mo && x.getDate() === d ? dkey(x) : null; }
}

function parseNum(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v ?? '').trim().toLowerCase().replace(/rp|idr|\s/g, '');
  if (!s || s === '-' || s.endsWith('%')) return null;
  let mult = 1;
  const suf = s.match(/(k|rb|ribu|m|jt|juta)$/);
  if (suf) { mult = { k: 1e3, rb: 1e3, ribu: 1e3, m: 1e6, jt: 1e6, juta: 1e6 }[suf[1]]; s = s.slice(0, -suf[1].length); }
  // "1.234" (gaya Indonesia) dan "1,234" (gaya Inggris) = seribu lebih; "1,5rb" / "1.5K" = desimal
  const dot = s.lastIndexOf('.'), com = s.lastIndexOf(',');
  if (dot >= 0 && com >= 0) s = dot > com ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  else if (com >= 0) s = mult === 1 && /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (dot >= 0 && mult === 1 && /^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return isFinite(n) ? n * mult : null;
}

function findHeader(rows) {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const r = rows[i].map((x) => String(x || '').trim());
    if (r.filter(Boolean).length >= 2 && r.some((h) => METRICS.tanggal.re.test(h))) return i;
  }
  return 0;
}
function autoMap(headers) {
  const map = {};
  Object.entries(METRICS).forEach(([k, m]) => {
    const i = headers.findIndex((h, idx) => m.re.test(String(h).trim()) && !Object.values(map).includes(idx));
    map[k] = i >= 0 ? i : -1;
  });
  return map;
}

let imp = null;  // { name, headers, rows, map }
const impErr = (m) => { $('#impErr').textContent = m || ''; $('#impErr').hidden = !m; };

function openImport() {
  imp = null;
  impErr('');
  $('#impNama').textContent = 'Belum ada file';
  $('#impMap').hidden = true; $('#impPrev').hidden = true; $('#impOk').disabled = true;
  $('#impAkun').innerHTML = accounts.map((a) => `<option value="${a.id}">${esc(a.name)} · ${esc(platforms[a.platform]?.name || a.platform)}</option>`).join('');
  if (anaAkun !== 'semua') $('#impAkun').value = anaAkun;
  $('#dlgImpor').showModal();
}

async function pickImportFile() {
  impErr('');
  const f = await window.api.pickPerfFile();
  if (!f) return;
  if (f.error) { impErr(f.error); return; }
  let rows;
  try {
    if (f.ext === 'csv') rows = parseCSV(new TextDecoder('utf-8').decode(Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0))));
    else if (f.ext === 'xlsx') rows = await parseXLSX(f.base64);
    else { impErr('File .xls lama belum didukung. Buka di Excel lalu simpan sebagai .xlsx atau .csv.'); return; }
  } catch {
    impErr('File tidak bisa dibaca. Pastikan ini file CSV atau Excel (.xlsx) hasil ekspor, bukan file yang rusak atau terkunci kata sandi.');
    return;
  }
  if (!rows.length) { impErr('File ini kosong.'); return; }
  const h = findHeader(rows);
  const headers = rows[h].map((x, i) => String(x || '').trim() || `Kolom ${i + 1}`);
  imp = { name: f.name, headers, rows: rows.slice(h + 1), map: autoMap(headers) };
  $('#impNama').textContent = `${f.name} · ${imp.rows.length.toLocaleString('id-ID')} baris`;
  paintMap();
}

function paintMap() {
  const box = $('#impMap');
  box.hidden = false;
  box.innerHTML = '<p class="sub">Kolom di file → arti di Olelaa Akun</p>';
  const grid = document.createElement('div');
  grid.className = 'map-grid';
  Object.entries(METRICS).forEach(([k, m]) => {
    const lab = document.createElement('label');
    lab.textContent = m.label + (m.req ? ' (wajib)' : '');
    const sel = document.createElement('select');
    sel.innerHTML = `<option value="-1">${m.req ? 'Pilih kolom' : 'Tidak ada'}</option>` + imp.headers.map((h, i) => `<option value="${i}">${esc(h)}</option>`).join('');
    sel.value = String(imp.map[k]);
    sel.onchange = () => { imp.map[k] = +sel.value; paintPreview(); };
    lab.appendChild(sel);
    grid.appendChild(lab);
  });
  box.appendChild(grid);
  paintPreview();
}

function buildImport() {
  const m = imp.map, days = {}; let skipped = 0;
  imp.rows.forEach((r) => {
    const d = m.tanggal >= 0 ? parseDate(r[m.tanggal]) : null;
    if (!d) { skipped++; return; }
    const o = (days[d] ||= {});
    Object.keys(METRICS).forEach((k) => {
      if (k === 'tanggal' || m[k] < 0) return;
      const n = parseNum(r[m[k]]);
      if (n == null) return;
      // pengikut total: ambil yang terbesar di hari itu; lainnya dijumlah (ekspor per video = beberapa baris per hari)
      o[k] = k === 'pengikut' ? Math.max(o[k] ?? 0, n) : (o[k] ?? 0) + n;
    });
  });
  return { days, skipped };
}

function paintPreview() {
  const box = $('#impPrev');
  impErr('');
  if (imp.map.tanggal < 0) { box.hidden = true; $('#impOk').disabled = true; impErr('Pilih kolom Tanggal dulu.'); return; }
  const used = Object.keys(METRICS).filter((k) => k !== 'tanggal' && imp.map[k] >= 0);
  const { days, skipped } = buildImport();
  const keys = Object.keys(days).sort();
  box.hidden = false;
  if (!keys.length) {
    box.innerHTML = '';
    impErr('Tidak ada tanggal yang terbaca di kolom itu. Coba pilih kolom tanggal yang lain.');
    $('#impOk').disabled = true;
    return;
  }
  const head = `<tr><th>Tanggal</th>${used.map((k) => `<th>${METRICS[k].label}</th>`).join('')}</tr>`;
  const body = keys.slice(-6).map((d) => `<tr><td>${new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</td>${used.map((k) => `<td>${fmt(days[d][k])}</td>`).join('')}</tr>`).join('');
  box.innerHTML = `<p class="sub">Pratinjau ${Math.min(6, keys.length)} hari terakhir dari ${keys.length} hari (${new Date(keys[0]).toLocaleDateString('id-ID')} sampai ${new Date(keys.at(-1)).toLocaleDateString('id-ID')})</p>
    <div class="tbl-wrap"><table class="tbl">${head}${body}</table></div>
    ${skipped ? `<p class="warn">${skipped.toLocaleString('id-ID')} baris dilewati karena tanggalnya tidak terbaca (biasanya baris total atau catatan di bawah tabel).</p>` : ''}
    ${!used.length ? '<p class="warn">Belum ada kolom angka yang dipilih. Pilih minimal satu, misalnya Tayangan.</p>' : ''}`;
  $('#impOk').disabled = !used.length;
}

$('#btnImpor').onclick = openImport;
$('#impPilih').onclick = pickImportFile;
$('#impTutup').onclick = () => $('#dlgImpor').close();
$('#formImpor').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!imp) return;
  const akun = $('#impAkun').value;
  const { days } = buildImport();
  perf[akun] = { ...(perf[akun] || {}), ...days };
  await window.api.savePerf(perf);
  $('#dlgImpor').close();
  anaAkun = akun;
  renderAnalytics();
});

/* ===================== HITUNG ===================== */
function dayRange(n) {
  const out = [], t = new Date(); t.setHours(0, 0, 0, 0);
  for (let i = n - 1; i >= 0; i--) out.push(dkey(new Date(t.getFullYear(), t.getMonth(), t.getDate() - i)));
  return out;
}
function actByDay(akunId) {
  const m = {};
  acts.forEach((a) => {
    if (a.id !== akunId) return;
    const k = dkey(new Date(a.t));
    const o = (m[k] ||= { kirim: 0, komen: 0, ketik: 0, reaksi: 0, buka: 0 });
    o[a.pos] = (o[a.pos] || 0) + 1;
  });
  return m;
}

function analyze(akunId, n) {
  const days = dayRange(n);
  const P = perf[akunId] || {}, A = actByDay(akunId);
  const has = (k) => days.some((d) => P[d]?.[k] != null);
  const sum = (k) => days.reduce((s, d) => s + (P[d]?.[k] || 0), 0);
  const actSum = (...ks) => days.reduce((s, d) => s + ks.reduce((x, k) => x + (A[d]?.[k] || 0), 0), 0);
  const dataDays = days.filter((d) => P[d] || A[d]).length;
  const appUsed = days.some((d) => A[d]);
  const c = {}, info = {};

  // 1. Konsistensi posting
  if (appUsed || has('postingan')) {
    const postDays = days.filter((d) => (P[d]?.postingan || 0) > 0 || (A[d]?.kirim || 0) > 0).length;
    c.konsistensi = clamp((postDays / n) * 100);
    info.konsistensi = { postDays };
  }
  // 2. Respons pembeli
  const replies = actSum('komen', 'ketik');
  const comments = sum('komentar');
  if (has('komentar') && comments > 0) {
    c.respons = clamp((replies / comments) / 0.8 * 100);
    info.respons = { replies, comments, mode: 'rasio' };
  } else if (appUsed) {
    const activeDays = days.filter((d) => A[d]).length || 1;
    c.respons = clamp((replies / activeDays) / 5 * 100);
    info.respons = { replies, perDay: replies / activeDays, mode: 'harian' };
  }
  // 3. Jangkauan: 7 hari terakhir dibanding rata-rata hari sebelumnya dalam periode
  const vDays = days.filter((d) => P[d]?.tayangan != null);
  if (vDays.length >= 14 && n >= 14) {
    const recent = days.slice(-7).filter((d) => P[d]?.tayangan != null);
    const base = days.slice(0, -7).filter((d) => P[d]?.tayangan != null);
    const avg = (ds) => ds.reduce((s, d) => s + P[d].tayangan, 0) / ds.length;
    if (recent.length >= 4 && base.length >= 7 && avg(base) > 0) {
      const r = avg(recent) / avg(base);
      c.jangkauan = clamp((r - 0.5) / (1.2 - 0.5) * 100);
      info.jangkauan = { ratio: r, recent: avg(recent), base: avg(base) };
    }
  }
  // 4. Interaksi
  const views = sum('tayangan');
  if (views > 0 && (has('suka') || has('komentar') || has('bagikan'))) {
    const eng = sum('suka') + comments + sum('bagikan');
    c.interaksi = clamp((eng / views) / 0.08 * 100);
    info.interaksi = { rate: eng / views, eng, views };
  }
  // 5. Pertumbuhan
  const fDays = days.filter((d) => P[d]?.pengikut != null);
  if (fDays.length >= 2 && P[fDays[0]].pengikut > 0) {
    const g = (P[fDays.at(-1)].pengikut - P[fDays[0]].pengikut) / P[fDays[0]].pengikut;
    c.pertumbuhan = clamp(g / (0.05 * n / 28) * 100);
    info.pertumbuhan = { growth: g, from: P[fDays[0]].pengikut, to: P[fDays.at(-1)].pengikut, mode: 'total' };
  } else if (has('pengikutBaru') && views > 0) {
    const per1k = sum('pengikutBaru') / views * 1000;
    c.pertumbuhan = clamp(per1k / 2 * 100);
    info.pertumbuhan = { per1k, gained: sum('pengikutBaru'), mode: 'baru' };
  }

  // bulatkan di sini supaya angka yang tampil dan label Kurang/Cukup/Bagus selalu sejalan
  Object.keys(c).forEach((k) => { c[k] = Math.round(c[k]); });
  const avail = COMP.filter((x) => c[x.key] != null);
  const wSum = avail.reduce((s, x) => s + x.w, 0);
  const withheld = dataDays < 7 ? `Baru ${dataDays} hari ada data, butuh minimal 7.` : wSum < 40 ? 'Komponen yang punya data belum cukup (bobot di bawah 40).' : null;
  const score = withheld ? null : Math.round(avail.reduce((s, x) => s + c[x.key] * x.w, 0) / wSum);
  return { c, info, score, withheld, dataDays, days, P, A, views, version: SCORE_VERSION };
}

const grade = (v) => v == null ? null : v < 50 ? 'kurang' : v < 70 ? 'cukup' : 'bagus';
const GRADE_LABEL = { kurang: 'Kurang', cukup: 'Cukup', bagus: 'Bagus' };

// Kalimat "kurangnya di mana" + saran, dari angka nyata
function diagnose(r, n) {
  const out = [];
  const add = (key, text, tip) => out.push({ key, v: r.c[key], text, tip });
  if (r.c.konsistensi != null && r.c.konsistensi < 70) {
    add('konsistensi', `Posting hanya di ${r.info.konsistensi.postDays} dari ${n} hari.`, 'Buat jadwal posting harian. Pakai Voiceover untuk mempercepat pembuatan video.');
  }
  if (r.c.respons != null && r.c.respons < 70) {
    const i = r.info.respons;
    add('respons', i.mode === 'rasio'
      ? `Baru ${fmt(i.replies)} balasan untuk ${fmt(i.comments)} komentar (${pct(i.replies / i.comments)}).`
      : `Rata-rata ${i.perDay.toLocaleString('id-ID', { maximumFractionDigits: 1 })} balasan per hari aktif.`,
    'Buka pintasan Komen masuk tiap pagi dan sore, lalu pakai Template balasan.');
  }
  if (r.c.jangkauan != null && r.c.jangkauan < 70) {
    const i = r.info.jangkauan;
    add('jangkauan', `Tayangan 7 hari terakhir rata-rata ${fmt(i.recent)}/hari, ${i.ratio < 1 ? 'turun' : 'naik'} ${pct(Math.abs(i.ratio - 1))} dari sebelumnya (${fmt(i.base)}/hari).`,
      'Cek video yang tayangannya paling tinggi minggu lalu dan buat versi barunya.');
  }
  if (r.c.interaksi != null && r.c.interaksi < 70) {
    add('interaksi', `Interaksi ${pct(r.info.interaksi.rate)} dari tayangan (target 8%).`, 'Tutup video dengan pertanyaan ke penonton, misalnya "Motif mana yang cocok buat kamar kamu?".');
  }
  if (r.c.pertumbuhan != null && r.c.pertumbuhan < 70) {
    const i = r.info.pertumbuhan;
    add('pertumbuhan', i.mode === 'total'
      ? `Pengikut ${i.growth >= 0 ? 'naik' : 'turun'} ${pct(Math.abs(i.growth))} (${fmt(i.from)} → ${fmt(i.to)}).`
      : `${i.per1k.toLocaleString('id-ID', { maximumFractionDigits: 2 })} pengikut baru per 1.000 tayangan.`,
    'Ajak follow di akhir video dan sematkan video terbaik di profil.');
  }
  out.sort((a, b) => a.v - b.v);
  const missing = COMP.filter((x) => r.c[x.key] == null).map((x) => x.label);
  return { list: out, missing };
}

/* ===================== GAMBAR ===================== */
const SEQ = {
  light: ['#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#256abf'],
  dark: ['#104281', '#1c5cab', '#2a78d6', '#5598e7', '#86b6ef']
};
const theme = () => document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';

let tip = null;
function showTip(html, x, y) {
  if (!tip) { tip = document.createElement('div'); tip.className = 'viz-tip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); }
  tip.innerHTML = html; tip.hidden = false;
  const r = tip.getBoundingClientRect();
  tip.style.left = Math.min(innerWidth - r.width - 8, x + 14) + 'px';
  tip.style.top = Math.max(8, y - r.height - 10) + 'px';
}
const hideTip = () => { if (tip) tip.hidden = true; };

function compBars(r) {
  return `<div class="comp">${COMP.map((x) => {
    const v = r.c[x.key];
    const g = grade(v);
    return `<div class="comp-row">
      <span class="comp-name">${x.label} <small>bobot ${x.w}</small></span>
      <span class="comp-track" aria-hidden="true">${v == null ? '' : `<i style="width:${v}%"></i>`}</span>
      <span class="comp-val">${v == null ? '<em>Belum ada data</em>' : `${Math.round(v)} <b class="g ${g}">${GRADE_LABEL[g]}</b>`}</span>
    </div>`;
  }).join('')}</div>`;
}

function calendarHTML(r, akunId) {
  const now = new Date();
  const [y, m] = (anaMonth || dkey(now).slice(0, 7)).split('-').map(Number);
  const first = new Date(y, m - 1, 1), daysIn = new Date(y, m, 0).getDate();
  const P = perf[akunId] || {}, A = actByDay(akunId);
  const vals = [];
  for (let d = 1; d <= daysIn; d++) { const k = dkey(new Date(y, m - 1, d)); if (P[k]?.tayangan != null) vals.push(P[k].tayangan); }
  const max = Math.max(1, ...vals);
  const bin = (v) => Math.min(4, Math.floor((v / max) * 5));
  const pal = SEQ[theme()];
  const lead = (first.getDay() + 6) % 7; // Senin di kolom pertama
  let cells = '', week = { v: 0, post: 0, has: false }, rows = '';
  const flush = (label) => {
    rows += `<div class="cal-row">${cells}<div class="cal-week"><span>${label}</span><b>${week.has ? fmt(week.v) : '–'}</b><small>${week.post} posting</small></div></div>`;
    cells = ''; week = { v: 0, post: 0, has: false };
  };
  for (let i = 0; i < lead; i++) cells += '<div class="cal-cell blank"></div>';
  let wk = 1;
  for (let d = 1; d <= daysIn; d++) {
    const date = new Date(y, m - 1, d), k = dkey(date);
    const v = P[k]?.tayangan, posts = (P[k]?.postingan || 0) + (A[k]?.kirim || 0), replies = (A[k]?.komen || 0) + (A[k]?.ketik || 0);
    if (v != null) { week.v += v; week.has = true; }
    week.post += posts;
    const fill = v != null ? `style="--fill:${pal[bin(v)]}"` : '';
    const dark = v != null && (theme() === 'light' ? bin(v) >= 3 : bin(v) >= 3);
    cells += `<div class="cal-cell${v != null ? ' has' : ''}${dark ? ' ink-inv' : ''}${k === dkey(now) ? ' today' : ''}" ${fill} tabindex="0"
      data-tip="${esc(date.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' }))}|${v != null ? fmt(v) + ' tayangan' : 'Tayangan belum diimpor'}|${posts} posting · ${replies} balasan">
      <span class="d">${d}</span>${v != null ? `<span class="v">${fmt(v)}</span>` : ''}${posts ? '<i class="post" aria-label="ada posting"></i>' : ''}</div>`;
    if ((lead + d) % 7 === 0) flush(`Minggu ${wk++}`);
  }
  if (cells) { const rest = (7 - ((lead + daysIn) % 7)) % 7; for (let i = 0; i < rest; i++) cells += '<div class="cal-cell blank"></div>'; flush(`Minggu ${wk}`); }
  const title = first.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  return `<div class="card-box">
    <div class="box-head"><h3>Kalender ${title}</h3>
      <div class="cal-nav"><button class="ghost sm" data-cal="-1" aria-label="Bulan sebelumnya">‹</button><button class="ghost sm" data-cal="1" aria-label="Bulan berikutnya">›</button></div></div>
    <div class="cal-dow">${['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((x) => `<span>${x}</span>`).join('')}<span>Total</span></div>
    ${rows}
    <div class="legend-seq"><span>Tayangan per hari:</span><span>sedikit</span>${pal.map((c) => `<i style="background:${c}"></i>`).join('')}<span>banyak</span><span class="dot-key"><i class="post"></i> ada posting</span></div>
  </div>`;
}

function trendHTML(r) {
  const pts = r.days.map((d) => ({ d, v: r.P[d]?.tayangan ?? null }));
  const have = pts.filter((p) => p.v != null);
  if (have.length < 2) return `<div class="card-box"><div class="box-head"><h3>Tayangan per hari</h3></div><p class="empty-mini">Belum ada data tayangan di periode ini. Impor file ekspor analitik untuk melihat grafiknya.</p></div>`;
  const W = 640, H = 200, L = 46, R = 10, T = 12, B = 26;
  const max = Math.max(...have.map((p) => p.v)) * 1.1 || 1;
  const x = (i) => L + (i / (pts.length - 1)) * (W - L - R);
  const y = (v) => T + (1 - v / max) * (H - T - B);
  let path = '', pen = false;
  pts.forEach((p, i) => { if (p.v == null) { pen = false; return; } path += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`; pen = true; });
  const ticks = [0, 0.5, 1].map((f) => max / 1.1 * f);
  const posts = pts.map((p, i) => ((r.P[p.d]?.postingan || 0) + (r.A[p.d]?.kirim || 0)) ? `<circle cx="${x(i)}" cy="${H - B + 9}" r="3" class="post-dot"/>` : '').join('');
  const xl = [0, Math.floor((pts.length - 1) / 2), pts.length - 1].map((i) => `<text x="${x(i)}" y="${H - 2}" text-anchor="${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}">${new Date(pts[i].d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</text>`).join('');
  return `<div class="card-box"><div class="box-head"><h3>Tayangan per hari</h3><span class="muted">titik di bawah garis = hari ada posting</span></div>
    <svg class="trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik tayangan per hari, ${have.length} hari ada data" data-pts='${JSON.stringify(pts.map((p, i) => [x(i), p.v == null ? null : y(p.v), p.d, p.v]))}'>
      ${ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${fmt(t)}</text>`).join('')}
      <path d="${path}" class="line"/>
      ${posts}${xl}
      <line class="cross" x1="0" x2="0" y1="${T}" y2="${H - B}" visibility="hidden"/>
      <circle class="cross-dot" r="4" visibility="hidden"/>
      <rect class="hit" x="${L}" y="0" width="${W - L - R}" height="${H}"/>
    </svg></div>`;
}

function detailHTML(akunId) {
  const a = accounts.find((x) => x.id === akunId);
  const r = analyze(akunId, anaDays);
  const dg = diagnose(r, anaDays);
  const hero = r.score == null
    ? `<div class="hero"><span class="hero-num muted">–</span><div><b>Skor ditahan</b><p>${r.withheld}</p></div></div>`
    : `<div class="hero"><span class="hero-num">${r.score}</span><div><b class="g ${grade(r.score)}">${GRADE_LABEL[grade(r.score)]}</b><p>Skor Konten v${r.version} dari ${r.dataDays} hari ber-data dalam ${anaDays} hari terakhir.</p></div></div>`;
  const diag = dg.list.length
    ? `<ol class="diag">${dg.list.map((d) => `<li><span class="g ${grade(d.v)}">${GRADE_LABEL[grade(d.v)]}</span><div><b>${COMP.find((c) => c.key === d.key).label}</b><p>${esc(d.text)}</p><p class="tip">Saran: ${esc(d.tip)}</p></div></li>`).join('')}</ol>`
    : r.score != null ? '<p class="ok-line">Semua komponen yang punya data sudah di atas 70. Pertahankan.</p>' : '';
  const miss = dg.missing.length ? `<p class="muted small">Belum ada data untuk: ${dg.missing.join(', ')}. ${dg.missing.some((m) => /Jangkauan|Interaksi|Pertumbuhan/.test(m)) ? 'Impor file ekspor analitik platform supaya komponen ini ikut dihitung.' : 'Komponen ini terisi otomatis saat akun dipakai lewat aplikasi ini.'}</p>` : '';
  return `<div class="ana-detail">
    <div class="card-box span2"><div class="box-head"><h3>${esc(a.name)} <small class="muted">${esc(platforms[a.platform]?.name || '')}</small></h3><button class="ghost sm" data-back>← Semua akun</button></div>
      <div class="detail-top">${hero}${compBars(r)}</div></div>
    <div class="card-box span2"><div class="box-head"><h3>Kurangnya di mana</h3></div>${diag}${miss}</div>
    ${trendHTML(r)}
    ${calendarHTML(r, akunId)}
  </div>`;
}

function overviewHTML() {
  const list = accounts.filter(visible).map((a) => ({ a, r: analyze(a.id, anaDays) }));
  if (!list.length) return '<div class="empty"><b>Belum ada akun</b>Tambah akun dulu, lalu impor data performanya.</div>';
  const anyData = list.some((x) => x.r.dataDays > 0);
  list.sort((p, q) => (p.r.score ?? 999) - (q.r.score ?? 999));
  const worst = (r) => { const w = COMP.filter((c) => r.c[c.key] != null).sort((p, q) => r.c[p.key] - r.c[q.key])[0]; return w && r.c[w.key] < 70 ? w.label : null; };
  const rows = list.map(({ a, r }) => `<tr data-akun="${a.id}" tabindex="0">
      <th scope="row"><span class="dotp" style="--pc:${COLORS[a.platform] || COLORS.lainnya}"></span>${esc(a.name)}<small>${esc(platforms[a.platform]?.name || '')}</small></th>
      <td class="num">${r.score == null ? '<span class="muted" title="' + esc(r.withheld) + '">ditahan</span>' : `<b>${r.score}</b> <span class="g ${grade(r.score)}">${GRADE_LABEL[grade(r.score)]}</span>`}</td>
      ${COMP.map((c) => `<td>${r.c[c.key] == null ? '<span class="muted">–</span>' : `<span class="minibar" aria-hidden="true"><i style="width:${r.c[c.key]}%"></i></span><span class="minibar-v">${r.c[c.key]}</span>`}</td>`).join('')}
      <td>${worst(r) ? `<span class="need">${worst(r)}</span>` : r.score == null ? `<span class="muted">${r.dataDays} hari data</span>` : '<span class="muted">Tidak ada</span>'}</td>
    </tr>`).join('');
  return `${anyData ? '' : `<div class="note-box"><b>Belum ada data analitik.</b> Data mulai terkumpul otomatis saat akun dipakai lewat aplikasi ini (posting, balas komen). Untuk tayangan, interaksi, dan pengikut, klik <b>Impor data performa</b> dan pilih file ekspor dari TikTok Studio, Instagram, atau Seller Centre.</div>`}
    <div class="card-box"><div class="box-head"><h3>Semua akun, ${anaDays} hari terakhir</h3><span class="muted">urut dari yang paling butuh perhatian · klik baris untuk detail</span></div>
    <div class="tbl-wrap"><table class="tbl ana-tbl">
      <thead><tr><th>Akun</th><th>Skor</th>${COMP.map((c) => `<th>${c.label}</th>`).join('')}<th>Paling kurang</th></tr></thead>
      <tbody>${rows}</tbody></table></div></div>`;
}

async function renderAnalytics() {
  [perf, acts] = await Promise.all([window.api.getPerf(), window.api.getActivity(120)]);
  $('#anaAkun').innerHTML = `<option value="semua">Semua akun</option>` + accounts.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('');
  if (anaAkun !== 'semua' && !accounts.some((a) => a.id === anaAkun)) anaAkun = 'semua';
  $('#anaAkun').value = anaAkun;
  document.querySelectorAll('#anaPeriod button').forEach((b) => { b.classList.toggle('on', +b.dataset.d === anaDays); b.setAttribute('aria-pressed', +b.dataset.d === anaDays); });
  $('#anaBody').innerHTML = anaAkun === 'semua' ? overviewHTML() : detailHTML(anaAkun);
}

/* ---------- Interaksi ---------- */
$('#anaAkun').onchange = (e) => { anaAkun = e.target.value; anaMonth = null; renderAnalytics(); };
$('#anaPeriod').onclick = (e) => { const d = +e.target.dataset.d; if (d) { anaDays = d; renderAnalytics(); } };
$('#btnRumus').onclick = () => $('#dlgRumus').showModal();
$('#rumusTutup').onclick = () => $('#dlgRumus').close();
$('#anaBody').addEventListener('click', (e) => {
  const tr = e.target.closest('tr[data-akun]');
  if (tr) { anaAkun = tr.dataset.akun; anaMonth = null; renderAnalytics(); return; }
  if (e.target.closest('[data-back]')) { anaAkun = 'semua'; renderAnalytics(); return; }
  const nav = e.target.closest('[data-cal]');
  if (nav) {
    const [y, m] = (anaMonth || dkey(new Date()).slice(0, 7)).split('-').map(Number);
    const d = new Date(y, m - 1 + +nav.dataset.cal, 1);
    anaMonth = dkey(d).slice(0, 7);
    renderAnalytics();
  }
});
$('#anaBody').addEventListener('keydown', (e) => {
  const tr = e.target.closest('tr[data-akun]');
  if (tr && e.key === 'Enter') { anaAkun = tr.dataset.akun; renderAnalytics(); }
});
// tooltip kalender
$('#anaBody').addEventListener('mouseover', (e) => {
  const c = e.target.closest('.cal-cell[data-tip]');
  if (!c) return;
  const [t, a, b] = c.dataset.tip.split('|');
  const r = c.getBoundingClientRect();
  showTip(`<b>${t}</b><span>${a}</span><span>${b}</span>`, r.left + r.width / 2, r.top);
});
$('#anaBody').addEventListener('focusin', (e) => {
  const c = e.target.closest('.cal-cell[data-tip]');
  if (!c) return;
  const [t, a, b] = c.dataset.tip.split('|');
  const r = c.getBoundingClientRect();
  showTip(`<b>${t}</b><span>${a}</span><span>${b}</span>`, r.left + r.width / 2, r.top);
});
$('#anaBody').addEventListener('mouseout', (e) => { if (e.target.closest('.cal-cell')) hideTip(); });
$('#anaBody').addEventListener('focusout', hideTip);
// crosshair grafik tren
$('#anaBody').addEventListener('mousemove', (e) => {
  const svg = e.target.closest('svg.trend');
  if (!svg) return;
  const pts = JSON.parse(svg.dataset.pts);
  const box = svg.getBoundingClientRect();
  const vx = (e.clientX - box.left) / box.width * svg.viewBox.baseVal.width;
  let best = null;
  pts.forEach((p) => { if (p[1] != null && (!best || Math.abs(p[0] - vx) < Math.abs(best[0] - vx))) best = p; });
  if (!best) return;
  const cross = svg.querySelector('.cross'), dot = svg.querySelector('.cross-dot');
  cross.setAttribute('x1', best[0]); cross.setAttribute('x2', best[0]); cross.setAttribute('visibility', 'visible');
  dot.setAttribute('cx', best[0]); dot.setAttribute('cy', best[1]); dot.setAttribute('visibility', 'visible');
  showTip(`<b>${new Date(best[2]).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })}</b><span>${fmt(best[3])} tayangan</span>`, e.clientX, e.clientY);
});
$('#anaBody').addEventListener('mouseleave', () => {
  hideTip();
  $('#anaBody').querySelectorAll('.cross, .cross-dot').forEach((n) => n.setAttribute('visibility', 'hidden'));
}, true);

$('#viewSeg').addEventListener('click', (e) => { if (e.target.dataset.v === 'analitik') renderAnalytics(); });
$('#filters').addEventListener('click', (e) => { if (e.target.dataset.f && document.body.dataset.view === 'analitik') renderAnalytics(); });
$('#filtersJenis').addEventListener('click', (e) => { if (e.target.dataset.j && document.body.dataset.view === 'analitik') renderAnalytics(); });
$('#btnTema').addEventListener('click', () => { if (document.body.dataset.view === 'analitik') renderAnalytics(); });
appReady.then(() => { if (document.body.dataset.view === 'analitik') renderAnalytics(); });
