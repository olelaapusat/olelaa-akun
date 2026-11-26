/* ---------- Rapat Rabu (Owner/Ketua) ----------
   1. Bahan rapat: angka 7 hari terakhir dibanding minggu sebelumnya (oa_rapat_angka), tindak lanjut rapat lalu,
      tugas terlambat, keputusan CEO minggu ini, dan catatan Claude (disusun agent terjadwal Rabu pagi).
   2. Notulen: peserta, agenda, ringkasan pembahasan, keputusan & tugas (PIC + tenggat).
      "Finalkan & kirim tugas" membuat tugas di ceo_tugas (Tugas Saya di web, pengingat Jumat) dan
      memberi tahu PIC lewat catatan Olelaa Akun.
   3. Cetak / simpan PDF lewat jendela cetak Windows (pilih "Microsoft Print to PDF").
   Staf melihat tugas rapat miliknya di daftar pekerjaan (rpTugasSaya, dipanggil dari peringatan.js). */
const RP = { tanggal: null, daftar: [], angka: null, rapat: null, muat: false, err: '', tugasSaya: [], tugasAt: 0 };
const RP_AGENDA = [
  '1. Review angka minggu lalu: penjualan, laba, iklan',
  '2. Tindak lanjut tugas rapat sebelumnya',
  '3. Stok & gudang: stok kritis, retur, kekurangan',
  '4. Marketing & konten: kompetitor, konten minggu ini',
  '5. Keputusan & pembagian tugas minggu ini'
].join('\n');

const rpBox = () => $('#rapat');
const rpRp = (v) => (v == null ? '-' : (Number(v) < 0 ? '−Rp' : 'Rp') + Math.abs(Math.round(Number(v))).toLocaleString('id-ID'));
const rpTglPanjang = (t) => new Date(t + 'T12:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const rpTglPendek = (t) => (t ? new Date(t + 'T12:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : '-');
function rpRabuIni() {
  const d = new Date(Date.now() + 7 * 3600e3);           // tanggal WIB
  const hari = d.getUTCDay();                             // 0 Minggu .. 6 Sabtu
  d.setUTCDate(d.getUTCDate() - ((hari + 6) % 7) + 2);    // Senin minggu ini + 2
  return d.toISOString().slice(0, 10);
}
function rpPersen(ini, lalu) {
  if (!lalu || ini == null) return '';
  const p = Math.round(((ini - lalu) / Math.abs(lalu)) * 100);
  return `${p > 0 ? '+' : ''}${p}% vs minggu lalu`;
}

function rpAkses() {
  const btn = $('#viewRapat');
  const boleh = Team.connected && Team.isManager;
  if (btn) btn.hidden = !boleh;
  if (!boleh && document.body.dataset.view === 'rapat') applyView('harian');
  if (boleh && document.body.dataset.view === 'rapat') rpLoad();
}

async function rpLoad(tanggal) {
  if (!Team.connected || !Team.isManager) return;
  RP.tanggal = tanggal || RP.tanggal || rpRabuIni();
  RP.muat = true; RP.err = ''; rpRender();
  // 6 Rabu: minggu ini + 5 sebelumnya (untuk tren & rata-rata 4 minggu)
  const tgl = Array.from({ length: 6 }, (_, i) => pjTambahHari(RP.tanggal, -7 * i));
  const [t1, t2] = [tgl[1], tgl[2]];
  const [d, a, r, ...lalu] = await Promise.all([
    Team.from('oa_rapat').select('id, tanggal, status').order('tanggal', { ascending: false }).limit(26),
    Team.rpc('oa_rapat_angka', { _tanggal: RP.tanggal }),
    Team.from('oa_rapat').select('*').eq('tanggal', RP.tanggal).maybeSingle(),
    ...tgl.slice(1).map((t) => Team.rpc('oa_rapat_angka', { _tanggal: t }))
  ]);
  // tugas per rapat (3 Rabu) untuk baris "keputusan rapat selesai"
  const idRapat = Object.fromEntries((d.data || []).filter((x) => [RP.tanggal, t1, t2].includes(x.tanggal)).map((x) => [x.tanggal, x.id]));
  RP.tugasRapat = {};
  const ids = Object.values(idRapat);
  if (ids.length) {
    const tg = await Team.from('ceo_tugas').select('rapat_id, status').in('rapat_id', ids);
    (tg.data || []).forEach((x) => { const k = RP.tugasRapat[x.rapat_id] || (RP.tugasRapat[x.rapat_id] = { n: 0, selesai: 0 }); k.n++; if (x.status === 'selesai') k.selesai++; });
  }
  RP.banding = tgl.map((t, i) => ({ tanggal: t, a: (i === 0 ? a : lalu[i - 1])?.data || null, rapat: idRapat[t] }));
  try {
    const [k, kt] = await Promise.all([Team.rpc('oa_rapat_kas', { _tanggal: RP.tanggal }), Team.rpc('oa_rapat_konten', { _tanggal: RP.tanggal })]);
    RP.kas = k.error ? null : k.data; RP.konten = kt.error ? null : kt.data;
  } catch { RP.kas = null; RP.konten = null; }
  RP.muat = false;
  if (d.error || a.error || r.error) {
    const e = d.error || a.error || r.error;
    RP.err = /oa_rapat|does not exist|schema cache/i.test(e.message || '') ? 'Tabel rapat belum ada di Supabase (rapat-rabu.sql).' : Team.friendly(e);
  }
  const ada = new Set((d.data || []).map((x) => x.tanggal));
  // 12 Rabu terakhir selalu bisa dipilih (bahan rapatnya dihitung ulang dari data), plus Rabu yang punya notulen
  const rabu = Array.from({ length: 12 }, (_, i) => pjTambahHari(rpRabuIni(), -7 * i));
  RP.daftar = [...new Set([...rabu, RP.tanggal, ...ada])].sort().reverse();
  RP.status = Object.fromEntries((d.data || []).map((x) => [x.tanggal, x.status]));
  RP.angka = a.data || null;
  RP.rapat = r.data || null;
  rpRender();
}

function rpToast(m, ok) {
  const box = rpBox(); if (!box) return;
  let t = box.querySelector('.pj-toast');
  if (!t) { t = node('p', 'pj-toast'); t.setAttribute('role', 'status'); box.prepend(t); }
  t.className = 'pj-toast ' + (ok ? 'ok' : 'form-err'); t.textContent = m;
  clearTimeout(rpToast.t); rpToast.t = setTimeout(() => t.remove(), 6000);
}

function rpTabel(kolom, rows, isi) {
  const wrap = node('div', 'rp-tabel'), t = node('table', 'kp-tbl');
  const hr = node('tr'); kolom.forEach((k) => hr.appendChild(node('th', '', k))); t.appendChild(node('thead')).appendChild(hr);
  const tb = node('tbody');
  rows.forEach((r) => { const tr = node('tr'); isi(r).forEach((v) => { const td = node('td'); if (v instanceof Node) td.appendChild(v); else td.textContent = v ?? '-'; tr.appendChild(td); }); tb.appendChild(tr); });
  t.appendChild(tb); wrap.appendChild(t); return wrap;
}

// teks Claude: "## judul", "- poin", "**tebal**" -> elemen aman (tanpa innerHTML dari data)
function rpTeks(teks) {
  const box = node('div', 'rp-claude');
  let ul = null;
  String(teks || '').split(/\r?\n/).forEach((baris) => {
    const b = baris.trim();
    if (!b) { ul = null; return; }
    const h = /^#{1,4}\s+(.*)$/.exec(b);
    if (h) { ul = null; box.appendChild(node('h4', '', h[1])); return; }
    const li = /^([-*•]|\d+[.)])\s+(.*)$/.exec(b);
    const isi = li ? li[2] : b;
    const el = li ? node('li') : node('p');
    isi.split(/(\*\*[^*]+\*\*)/).forEach((p) => { if (/^\*\*[^*]+\*\*$/.test(p)) el.appendChild(node('b', '', p.slice(2, -2))); else if (p) el.appendChild(document.createTextNode(p)); });
    if (li) { if (!ul) ul = box.appendChild(node('ul')); ul.appendChild(el); } else { ul = null; box.appendChild(el); }
  });
  return box;
}

function rpBahan(box) {
  const a = RP.angka;
  if (!a) return;
  const per = a.periode || {};
  const sec = node('section', 'rp-bagian');
  sec.appendChild(node('h3', 'kp-h', `1. Bahan rapat: ${rpTglPendek(per.dari)} – ${rpTglPendek(per.sampai)}`));
  const pj = a.penjualan || [];
  const jum = (k) => pj.reduce((s, x) => s + (Number(x[k]) || 0), 0);
  const omzet = jum('omzet'), laba = jum('laba'), omzetL = jum('omzet_lalu'), labaL = jum('laba_lalu'), trx = jum('trx');
  const ik = a.iklan || {};
  const kpi = node('div', 'kp-kpi');
  [['Omzet', rpRp(omzet), rpPersen(omzet, omzetL)], ['Laba kotor', rpRp(laba), rpPersen(laba, labaL)],
    ['Margin', omzet ? Math.round((laba / omzet) * 100) + '%' : '-', omzetL ? `minggu lalu ${Math.round((labaL / omzetL) * 100)}%` : ''],
    ['Transaksi', trx.toLocaleString('id-ID'), ''], ['Biaya iklan', rpRp(ik.biaya), rpPersen(ik.biaya, ik.biaya_lalu)],
    ['Laba setelah iklan', rpRp(laba - (Number(ik.biaya) || 0)), ''],
    ['Transaksi laba tipis', String(a.tipis ?? 0), 'laba di bawah 10% omzet'],
    ['Retur minggu ini', String(a.retur?.minggu_ini ?? 0), `${a.retur?.belum_diproses ?? 0} belum diproses di Keuangan`],
    ['Stok kritis', String(a.stok?.kritis ?? 0), `${a.stok?.kekurangan ?? 0} kekurangan stok terbuka`],
    ['Saldo kas terakhir', rpRp(a.kas), '']]
    .forEach(([k, v, ket]) => { const d = node('div'); d.appendChild(node('small', '', k)); d.appendChild(node('b', '', v)); if (ket) d.appendChild(node('small', '', ket)); kpi.appendChild(d); });
  sec.appendChild(kpi);
  rpBanding(sec);
  rpKonten(sec);
  rpKas(sec);

  if (pj.length) {
    sec.appendChild(node('h4', 'rp-sub', 'Penjualan per platform'));
    sec.appendChild(rpTabel(['Platform', 'Omzet', 'Laba kotor', 'Transaksi', 'Omzet minggu lalu', 'Perubahan'], pj, (x) =>
      [x.platform, rpRp(x.omzet), rpRp(x.laba), String(x.trx ?? 0), rpRp(x.omzet_lalu), rpPersen(x.omzet, x.omzet_lalu) || '-']));
  }
  if ((a.produk_top || []).length) {
    sec.appendChild(node('h4', 'rp-sub', '5 produk omzet terbesar'));
    sec.appendChild(rpTabel(['Produk', 'Qty', 'Omzet', 'Laba kotor'], a.produk_top, (x) => [x.produk, String(x.qty ?? 0), rpRp(x.omzet), rpRp(x.laba)]));
  }
  sec.appendChild(node('h4', 'rp-sub', 'Tindak lanjut tugas rapat sebelumnya'));
  if ((a.tindak_lanjut || []).length) sec.appendChild(rpTabel(['Tugas', 'PIC', 'Tenggat', 'Status', 'Catatan PIC'], a.tindak_lanjut, (x) =>
    [x.judul, x.pic || '-', rpTglPendek(x.deadline), x.status, x.catatan || '-']));
  else sec.appendChild(node('p', 'team-sum', 'Belum ada tugas dari rapat sebelumnya.'));
  if ((a.terlambat || []).length) {
    sec.appendChild(node('h4', 'rp-sub', `Tugas lewat tenggat (${a.terlambat.length})`));
    sec.appendChild(rpTabel(['Tugas', 'PIC', 'Tenggat', 'Status'], a.terlambat, (x) => [x.judul, x.pic || '-', rpTglPendek(x.deadline), x.status]));
  }
  if ((a.keputusan_ceo || []).length) {
    sec.appendChild(node('h4', 'rp-sub', 'Usulan keputusan minggu ini (Dasbor CEO)'));
    sec.appendChild(rpTabel(['Keputusan', 'PIC', 'Perkiraan dampak/minggu', 'Status'], a.keputusan_ceo, (x) => [x.judul, x.pic || '-', rpRp(x.dampak_rp), x.persetujuan || 'menunggu']));
  }
  sec.appendChild(node('h4', 'rp-sub', 'Catatan Claude untuk rapat'));
  if (RP.rapat?.bahan_claude) sec.appendChild(rpTeks(RP.rapat.bahan_claude));
  else sec.appendChild(node('p', 'team-sum', 'Belum ada. Disusun otomatis tiap Rabu pagi sebelum rapat.'));
  box.appendChild(sec);
}

// Perbandingan 3 Rabu: minggu ini, Rabu sebelumnya, dan sebelumnya lagi
function rpRingkasAngka(a) {
  if (!a) return null;
  const pj = a.penjualan || [];
  const j = (k) => pj.reduce((s, x) => s + (Number(x[k]) || 0), 0);
  const omzet = j('omzet'), laba = j('laba'), ik = a.iklan || {}, biaya = Number(ik.biaya) || 0;
  const plat = Object.fromEntries(pj.map((x) => [x.platform, Number(x.omzet) || 0]));
  return { omzet, laba, margin: omzet ? (laba / omzet) * 100 : null, trx: j('trx'), biaya, setelah: laba - biaya,
    roas: biaya ? (Number(ik.omzet_iklan) || 0) / biaya : null, retur: a.retur?.minggu_ini ?? null, tipis: a.tipis ?? null, plat };
}
// Analisa perbandingan: temuan otomatis, tabel 3 Rabu + rata-rata 4 minggu + tren 6 minggu, dan sumber perubahan omzet.
const RP_FMT = {
  rp: rpRp,
  pct: (v) => (v == null ? '-' : Math.round(v) + '%'),
  x: (v) => (v == null ? '-' : v.toFixed(1).replace('.', ',') + 'x'),
  n: (v) => (v == null ? '-' : Math.round(Number(v)).toLocaleString('id-ID'))
};
const RP_METRIK = [
  ['Omzet', (n) => n.omzet, 'rp', true],
  ['Laba kotor', (n) => n.laba, 'rp', true],
  ['Margin', (n) => n.margin, 'pct', true],
  ['Transaksi', (n) => n.trx, 'n', true],
  ['Rata-rata per transaksi', (n) => (n.trx ? n.omzet / n.trx : null), 'rp', true],
  ['Biaya iklan', (n) => n.biaya, 'rp', false],
  ['ROAS iklan', (n) => n.roas, 'x', true],
  ['Biaya iklan per omzet', (n) => (n.omzet ? (n.biaya / n.omzet) * 100 : null), 'pct', false],
  ['Laba setelah iklan', (n) => n.setelah, 'rp', true],
  ['Transaksi laba tipis', (n) => n.tipis, 'n', false],
  ['Retur', (n) => n.retur, 'n', false]
];
function rpBeda(v, lalu, f) {
  if (v == null || lalu == null) return null;
  if (f === 'pct') { const d = Math.round(v - lalu); return d ? { naik: d > 0, teks: `${d > 0 ? '+' : ''}${d} poin` } : null; }
  if (f === 'x') { const d = Math.round((v - lalu) * 10) / 10; return d ? { naik: d > 0, teks: `${d > 0 ? '+' : ''}${d.toFixed(1).replace('.', ',')}` } : null; }
  if (!lalu || v === lalu) return null;
  const p = Math.round(((v - lalu) / Math.abs(lalu)) * 100);
  return p ? { naik: v > lalu, teks: `${p > 0 ? '+' : ''}${p}%` } : null;
}
function rpRata(kol, ambil) {
  const v = kol.slice(1, 5).map((k) => (k.n ? ambil(k.n) : null)).filter((x) => x != null);
  return v.length >= 2 ? v.reduce((s, x) => s + x, 0) / v.length : null;
}
function rpSpark(nilai, naikBaik) {
  const ada = nilai.filter((v) => v != null);
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 28'); svg.setAttribute('class', 'rp-spark'); svg.setAttribute('aria-hidden', 'true');
  if (ada.length < 2) return svg;
  const min = Math.min(...ada), max = Math.max(...ada), rentang = max - min || 1;
  const titik = nilai.map((v, i) => (v == null ? null : [4 + (i * 92) / (nilai.length - 1), 24 - ((v - min) / rentang) * 20]));
  const d = titik.filter(Boolean).map((t, i) => `${i ? 'L' : 'M'}${t[0].toFixed(1)},${t[1].toFixed(1)}`).join(' ');
  const garis = document.createElementNS(svgNS, 'path');
  garis.setAttribute('d', d);
  const akhir = ada[ada.length - 1], awal = ada[ada.length - 2];
  garis.setAttribute('class', akhir === awal ? '' : (akhir > awal) === naikBaik ? 'baik' : 'buruk');
  svg.appendChild(garis);
  const t = titik.filter(Boolean).pop();
  const c = document.createElementNS(svgNS, 'circle'); c.setAttribute('cx', t[0]); c.setAttribute('cy', t[1]); c.setAttribute('r', '2.4');
  svg.appendChild(c);
  return svg;
}
// Kalimat temuan otomatis, hanya dari angka yang ada
function rpTemuan(kol) {
  const [ini, lalu] = [kol[0]?.n, kol[1]?.n];
  if (!ini || !lalu) return [];
  const out = [];
  const pct = (v, l) => (l ? Math.round(((v - l) / Math.abs(l)) * 100) : 0);
  const dOm = ini.omzet - lalu.omzet;
  const plat = [...new Set([...Object.keys(ini.plat), ...Object.keys(lalu.plat)])]
    .map((p) => ({ p, d: (ini.plat[p] || 0) - (lalu.plat[p] || 0) })).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  const utama = plat[0];
  out.push(`Omzet ${dOm >= 0 ? 'naik' : 'turun'} ${rpRp(Math.abs(dOm))} (${pct(ini.omzet, lalu.omzet) > 0 ? '+' : ''}${pct(ini.omzet, lalu.omzet)}%) dibanding minggu lalu` +
    (utama && utama.d ? `; penyumbang terbesar ${utama.p} (${utama.d > 0 ? '+' : '−'}${rpRp(Math.abs(utama.d))}).` : '.'));
  const dLaba = ini.setelah - lalu.setelah, dKotor = ini.laba - lalu.laba, dIklan = ini.biaya - lalu.biaya;
  out.push(`Laba setelah iklan ${dLaba >= 0 ? 'naik' : 'turun'} ${rpRp(Math.abs(dLaba))}: laba kotor ${dKotor >= 0 ? '+' : '−'}${rpRp(Math.abs(dKotor))}, biaya iklan ${dIklan >= 0 ? '+' : '−'}${rpRp(Math.abs(dIklan))}.`);
  if (ini.margin != null && lalu.margin != null && Math.round(ini.margin) !== Math.round(lalu.margin))
    out.push(`Margin ${ini.margin > lalu.margin ? 'membaik' : 'menurun'} ${Math.abs(Math.round(ini.margin - lalu.margin))} poin (${Math.round(lalu.margin)}% → ${Math.round(ini.margin)}%).`);
  if (ini.roas != null && lalu.roas != null && ini.roas.toFixed(1) !== lalu.roas.toFixed(1))
    out.push(`ROAS iklan ${ini.roas > lalu.roas ? 'membaik' : 'menurun'} dari ${RP_FMT.x(lalu.roas)} ke ${RP_FMT.x(ini.roas)}: tiap Rp1 iklan menghasilkan omzet ${rpRp(ini.roas)}.`);
  const rOm = rpRata(kol, (n) => n.omzet);
  if (rOm) { const p = pct(ini.omzet, rOm); out.push(`Dibanding rata-rata 4 minggu (${rpRp(rOm)}), omzet minggu ini ${p >= 0 ? 'di atas' : 'di bawah'} ${Math.abs(p)}%.`); }
  if (ini.tipis != null && lalu.tipis != null && ini.tipis !== lalu.tipis)
    out.push(`Transaksi laba tipis (laba < 10% omzet) ${ini.tipis < lalu.tipis ? 'berkurang' : 'bertambah'} dari ${lalu.tipis} ke ${ini.tipis}.`);
  return out;
}
function rpBanding(sec) {
  const kol = (RP.banding || []).map((b) => ({ ...b, n: rpRingkasAngka(b.a) }));
  if (kol.filter((k) => k.n).length < 2) return;
  const tiga = kol.slice(0, 3);
  sec.appendChild(node('h4', 'rp-sub', 'Analisa perbandingan'));

  const temuan = rpTemuan(kol);
  if (temuan.length) {
    const box = node('div', 'rp-temuan');
    box.appendChild(node('b', '', 'Temuan utama'));
    const ul = node('ul'); temuan.forEach((t) => ul.appendChild(node('li', '', t))); box.appendChild(ul);
    sec.appendChild(box);
  }

  sec.appendChild(node('p', 'team-sum', 'Tiap kolom = 7 hari sebelum Rabu itu (Rabu s.d. Selasa). Panah membandingkan dengan kolom di kanannya; "vs rata-rata" membandingkan minggu ini dengan rata-rata 4 minggu sebelumnya. Hijau = membaik, merah = memburuk.'));
  const wrap = node('div', 'rp-tabel'), t = node('table', 'kp-tbl rp-banding');
  const hr = node('tr'); hr.appendChild(node('th', '', 'Angka'));
  tiga.forEach((k, i) => { const th = node('th', 'rp-num'); th.appendChild(node('span', '', i === 0 ? 'Rabu ini' : i === 1 ? 'Rabu lalu' : '2 Rabu lalu')); th.appendChild(node('small', '', ` ${rpTglPendek(k.tanggal)}`)); hr.appendChild(th); });
  ['Rata-rata 4 mgg', 'vs rata-rata', 'Tren 6 mgg'].forEach((x, i) => hr.appendChild(node('th', i === 2 ? 'rp-tren' : 'rp-num', x)));
  t.appendChild(node('thead')).appendChild(hr);
  const tb = node('tbody');
  const baris = (label, ambil, f, naikBaik = true, kelas = '') => {
    const tr = node('tr', kelas); tr.appendChild(node('td', '', label));
    tiga.forEach((k, i) => {
      const td = node('td', 'rp-num'); const v = k.n ? ambil(k.n) : null;
      td.appendChild(document.createTextNode(k.n ? RP_FMT[f](v) : '-'));
      const b = rpBeda(v, kol[i + 1]?.n ? ambil(kol[i + 1].n) : null, f);
      if (b) td.appendChild(node('small', 'rp-delta ' + (b.naik === naikBaik ? 'baik' : 'buruk'), `${b.naik ? '▲' : '▼'} ${b.teks}`));
      tr.appendChild(td);
    });
    const rata = rpRata(kol, ambil);
    tr.appendChild(node('td', 'rp-num rp-rata', rata == null ? '-' : RP_FMT[f](rata)));
    const vs = rpBeda(kol[0].n ? ambil(kol[0].n) : null, rata, f);
    const tdVs = node('td', 'rp-num');
    if (vs) tdVs.appendChild(node('span', 'rp-delta ' + (vs.naik === naikBaik ? 'baik' : 'buruk'), `${vs.naik ? '▲' : '▼'} ${vs.teks}`)); else tdVs.textContent = '-';
    tr.appendChild(tdVs);
    const tdT = node('td', 'rp-tren');
    tdT.appendChild(rpSpark(kol.slice().reverse().map((k) => (k.n ? ambil(k.n) : null)), naikBaik));
    tr.appendChild(tdT);
    tb.appendChild(tr);
  };
  RP_METRIK.forEach(([l, f, fm, nb]) => baris(l, f, fm, nb, l === 'Laba setelah iklan' ? 'rp-utama' : ''));
  const plat = [...new Set(kol.flatMap((k) => Object.keys(k.n?.plat || {})))].sort();
  plat.forEach((p) => baris(`Omzet ${p}`, (n) => n.plat[p] ?? 0, 'rp'));
  const tr = node('tr'); tr.appendChild(node('td', '', 'Tugas rapat selesai'));
  tiga.forEach((k) => { const x = RP.tugasRapat?.[k.rapat]; tr.appendChild(node('td', 'rp-num', !k.rapat ? 'belum ada notulen' : x ? `${x.selesai} dari ${x.n}` : 'tidak ada tugas')); });
  ['', '', ''].forEach(() => tr.appendChild(node('td', 'rp-num', '')));
  tb.appendChild(tr);
  t.appendChild(tb); wrap.appendChild(t); sec.appendChild(wrap);

  // Sumber perubahan omzet per platform (minggu ini vs minggu lalu)
  const [ini, lalu] = [kol[0].n, kol[1].n];
  if (ini && lalu) {
    const dTot = ini.omzet - lalu.omzet;
    const rows = [...new Set([...Object.keys(ini.plat), ...Object.keys(lalu.plat)])]
      .map((p) => ({ p, l: lalu.plat[p] || 0, i: ini.plat[p] || 0 })).map((x) => ({ ...x, d: x.i - x.l }))
      .sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
    const maks = Math.max(1, ...rows.map((x) => Math.abs(x.d)));
    sec.appendChild(node('h4', 'rp-sub', 'Dari mana perubahan omzet?'));
    const w = node('div', 'rp-tabel'), tt = node('table', 'kp-tbl rp-sumber');
    const h = node('tr'); ['Platform', 'Minggu lalu', 'Minggu ini', 'Selisih', 'Porsi perubahan', ''].forEach((x, i) => h.appendChild(node('th', i && i < 5 ? 'rp-num' : '', x)));
    tt.appendChild(node('thead')).appendChild(h);
    const b = node('tbody');
    rows.forEach((x) => {
      const r = node('tr');
      r.appendChild(node('td', '', x.p));
      r.appendChild(node('td', 'rp-num', rpRp(x.l)));
      r.appendChild(node('td', 'rp-num', rpRp(x.i)));
      r.appendChild(node('td', 'rp-num ' + (x.d >= 0 ? 'rp-pos' : 'rp-neg'), `${x.d >= 0 ? '+' : '−'}${rpRp(Math.abs(x.d))}`));
      r.appendChild(node('td', 'rp-num', dTot ? `${Math.round((x.d / dTot) * 100)}%` : '-'));
      const tdB = node('td', 'rp-batang-sel'); const bar = node('span', 'rp-batang ' + (x.d >= 0 ? 'rp-pos' : 'rp-neg'));
      bar.style.width = `${Math.max(2, (Math.abs(x.d) / maks) * 100)}%`; tdB.appendChild(bar); r.appendChild(tdB);
      b.appendChild(r);
    });
    const tot = node('tr', 'rp-utama');
    [['Total', ''], [rpRp(lalu.omzet), 'rp-num'], [rpRp(ini.omzet), 'rp-num'], [`${dTot >= 0 ? '+' : '−'}${rpRp(Math.abs(dTot))}`, 'rp-num ' + (dTot >= 0 ? 'rp-pos' : 'rp-neg')], ['100%', 'rp-num'], ['', '']]
      .forEach(([v, c]) => tot.appendChild(node('td', c, v)));
    b.appendChild(tot);
    tt.appendChild(b); w.appendChild(tt); sec.appendChild(w);
  }
  sec.appendChild(node('p', 'team-sum', 'Stok kritis, kekurangan stok, dan saldo kas hanya ada angka hari ini, jadi tidak dibandingkan.'));
}

// Konten: unggahan vs target Kalender posting, 3 minggu, plus hasil di TikTok
function rpKontenTemuan(m) {
  const [ini, lalu] = m;
  if (!ini || !lalu) return [];
  const out = [];
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  out.push(`Unggahan ${ini.unggahan} dari target ${ini.target} (${pct(ini.unggahan, ini.target)}%), minggu lalu ${lalu.unggahan} (${pct(lalu.unggahan, lalu.target)}%).`);
  out.push(`${ini.akun_tercapai} dari ${ini.akun_jadwal} akun memenuhi target (minggu lalu ${lalu.akun_tercapai}); ${ini.hari_kosong} hari-akun tanpa unggahan (minggu lalu ${lalu.hari_kosong}).`);
  if (lalu.omzet_tiktok) {
    const d = ini.omzet_tiktok - lalu.omzet_tiktok;
    out.push(`Omzet TikTok ${d >= 0 ? 'naik' : 'turun'} ${rpRp(Math.abs(d))} (${pct(ini.omzet_tiktok, lalu.omzet_tiktok) - 100 >= 0 ? '+' : ''}${pct(ini.omzet_tiktok, lalu.omzet_tiktok) - 100}%) saat unggahan ${ini.unggahan >= lalu.unggahan ? 'bertambah' : 'berkurang'} ${Math.abs(ini.unggahan - lalu.unggahan)}.`);
  }
  return out;
}
function rpKonten(sec) {
  const k = RP.konten;
  if (!k || !(k.minggu || []).length) return;
  const m = k.minggu;
  sec.appendChild(node('h4', 'rp-sub', 'Konten: unggahan vs target'));
  const temuan = rpKontenTemuan(m);
  const nol = (k.akun || []).filter((a) => a.jadi === 0);
  if (nol.length) temuan.push(`Tidak ada unggahan sama sekali minggu ini: ${nol.map((a) => `${a.akun} (${a.platform})`).join(', ')}. Cek apakah akunnya masih dipakai atau jadwalnya perlu dihapus.`);
  if (temuan.length) {
    const box = node('div', 'rp-temuan'); box.appendChild(node('b', '', 'Temuan konten'));
    const ul = node('ul'); temuan.forEach((t) => ul.appendChild(node('li', '', t))); box.appendChild(ul); sec.appendChild(box);
  }
  const w = node('div', 'rp-tabel'), t = node('table', 'kp-tbl rp-banding');
  const hr = node('tr'); hr.appendChild(node('th', '', 'Angka'));
  m.forEach((x, i) => { const th = node('th', 'rp-num'); th.appendChild(node('span', '', i === 0 ? 'Rabu ini' : i === 1 ? 'Rabu lalu' : '2 Rabu lalu')); th.appendChild(node('small', '', ` ${rpTglPendek(x.dari)}–${rpTglPendek(x.sampai)}`)); hr.appendChild(th); });
  t.appendChild(node('thead')).appendChild(hr);
  const tb = node('tbody');
  const baris = (label, ambil, f, naikBaik = true, kelas = '') => {
    const tr = node('tr', kelas); tr.appendChild(node('td', '', label));
    m.forEach((x, i) => {
      const v = ambil(x); const td = node('td', 'rp-num', RP_FMT[f](v));
      const b = m[i + 1] ? rpBeda(v, ambil(m[i + 1]), f) : null;
      if (b) td.appendChild(node('small', 'rp-delta ' + (b.naik === naikBaik ? 'baik' : 'buruk'), `${b.naik ? '▲' : '▼'} ${b.teks}`));
      tr.appendChild(td);
    });
    tb.appendChild(tr);
  };
  baris('Unggahan (perkiraan)', (x) => x.unggahan, 'n', true, 'rp-utama');
  baris('Target Kalender posting', (x) => x.target, 'n');
  baris('Target tercapai', (x) => (x.target ? (x.unggahan / x.target) * 100 : null), 'pct');
  baris('Akun memenuhi target', (x) => x.akun_tercapai, 'n');
  baris('Hari-akun tanpa unggahan', (x) => x.hari_kosong, 'n', false);
  baris('Naskah baru', (x) => x.naskah_baru, 'n');
  baris('Omzet TikTok', (x) => x.omzet_tiktok, 'rp');
  baris('Transaksi TikTok', (x) => x.trx_tiktok, 'n');
  baris('Omzet TikTok per unggahan', (x) => (x.unggahan ? x.omzet_tiktok / x.unggahan : null), 'rp');
  t.appendChild(tb); w.appendChild(t); sec.appendChild(w);

  if ((k.akun || []).length) {
    const w2 = node('div', 'rp-tabel'), t2 = node('table', 'kp-tbl rp-sumber');
    const h2 = node('tr'); ['Akun', 'Platform', 'Minggu ini', 'Target', 'Minggu lalu', 'Perubahan', 'Hari kosong'].forEach((x, i) => h2.appendChild(node('th', i >= 2 ? 'rp-num' : '', x)));
    t2.appendChild(node('thead')).appendChild(h2);
    const b2 = node('tbody');
    k.akun.forEach((a) => {
      const r = node('tr');
      r.appendChild(node('td', '', a.akun));
      r.appendChild(node('td', '', a.platform === 'tiktok' ? 'TikTok' : a.platform === 'facebook' ? 'Facebook' : a.platform));
      r.appendChild(node('td', 'rp-num ' + (a.jadi >= a.target ? 'rp-pos' : 'rp-neg'), String(a.jadi)));
      r.appendChild(node('td', 'rp-num', String(a.target)));
      r.appendChild(node('td', 'rp-num', String(a.jadi_lalu)));
      const d = a.jadi - a.jadi_lalu;
      r.appendChild(node('td', 'rp-num ' + (d > 0 ? 'rp-pos' : d < 0 ? 'rp-neg' : ''), d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}` : '0'));
      r.appendChild(node('td', 'rp-num' + (a.hari_kosong > 1 ? ' rp-neg' : ''), String(a.hari_kosong)));
      b2.appendChild(r);
    });
    t2.appendChild(b2); w2.appendChild(t2); sec.appendChild(w2);
  }
  sec.appendChild(node('p', 'team-sum', 'Unggahan dihitung dari tombol Post di Olelaa Akun dan "Sudah posting" (dari HP); klik beruntun kurang dari 30 detik di akun yang sama dihitung satu unggahan, jadi angkanya perkiraan. Target dari Kalender posting di tab Konten. Views/likes belum tersedia karena belum tersambung ke TikTok.'));
}

// Kas & kewajiban: laba setelah iklan dikurangi perkiraan gaji & operasional, dibanding cicilan utang.
function rpHitungKas() {
  const k = RP.kas, n = rpRingkasAngka(RP.angka);
  if (!k || !n) return null;
  const gaji = (k.gaji_minggu || 0) + (k.lembur || 0) - (k.potongan || 0);
  const bersih = n.setelah - gaji - (k.opex_minggu || 0);
  const cicilanMinggu = Math.round((k.cicilan_bulanan || 0) / 4.33);
  return { k, n, gaji, bersih, cicilanMinggu, sisa: bersih - cicilanMinggu };
}
function rpKas(sec) {
  const h = rpHitungKas();
  if (!h) return;
  const { k, n, gaji, bersih, cicilanMinggu, sisa } = h;
  sec.appendChild(node('h4', 'rp-sub', 'Kas & kewajiban'));
  const kpi = node('div', 'kp-kpi');
  [['Laba bersih minggu ini (perkiraan)', rpRp(bersih), 'setelah iklan, gaji & operasional', bersih < 0],
    ['Cicilan utang per minggu', rpRp(cicilanMinggu), `${rpRp(k.cicilan_bulanan)} per bulan`],
    ['Sisa setelah cicilan', rpRp(sisa), sisa >= 0 ? 'laba cukup menutup cicilan' : 'laba BELUM cukup menutup cicilan', sisa < 0],
    ['Jatuh tempo 14 hari ke depan', rpRp(k.cicilan_14hari), `${(k.utang || []).filter((u) => u.lewat).length ? 'ada yang lewat tempo' : 'tidak ada yang lewat tempo'}`, (k.utang || []).some((u) => u.lewat)],
    ['Sisa utang', rpRp(k.sisa_utang), `${(k.utang || []).length} utang berjalan`],
    ['Utang supplier (dibayar dari omzet)', rpRp(k.supplier_sisa || 0), k.supplier_14hari ? `${rpRp(k.supplier_14hari)} jatuh tempo 14 hari` : 'tidak memotong laba'],
    ['Saldo kas terakhir', k.kas == null ? 'belum diisi' : rpRp(k.kas), k.kas_tanggal ? `per ${rpTglPendek(k.kas_tanggal)}` : 'isi di Keuangan > Saldo Kas']]
    .forEach(([l, v, ket, buruk]) => { const d = node('div', buruk ? 'rp-kas-buruk' : ''); d.appendChild(node('small', '', l)); d.appendChild(node('b', '', v)); d.appendChild(node('small', '', ket)); kpi.appendChild(d); });
  sec.appendChild(kpi);

  const w = node('div', 'rp-tabel'), t = node('table', 'kp-tbl rp-sumber');
  const hr = node('tr'); ['Hitungan minggu ini', 'Rupiah', 'Dasar hitungan'].forEach((x, i) => hr.appendChild(node('th', i === 1 ? 'rp-num' : '', x)));
  t.appendChild(node('thead')).appendChild(hr);
  const tb = node('tbody');
  const brs = (label, v, dasar, kelas = '') => { const r = node('tr', kelas); r.appendChild(node('td', '', label)); r.appendChild(node('td', 'rp-num', v)); r.appendChild(node('td', 'rp-dasar', dasar)); tb.appendChild(r); };
  brs('Laba setelah iklan', rpRp(n.setelah), 'laba kotor − biaya iklan 7 hari');
  brs('− Gaji (perkiraan 1 minggu)', rpRp(k.gaji_minggu), !k.gaji_bulan ? 'gaji pokok belum diisi (Keuangan > Lembur & Potongan)' : k.gaji_periode ? `gaji ${rpRp(k.gaji_bulan)}/bulan (kartu Gaji ${rpTglPendek(k.gaji_periode).replace(/^\d+ /, '')}) × 7/30` : `total gaji pokok ${rpRp(k.gaji_bulan)}/bulan × 7/30`);
  brs('− Lembur minggu ini', rpRp(k.lembur), 'dari fingerprint');
  brs('+ Potongan telat/kurang jam', rpRp(k.potongan), 'dari fingerprint');
  brs('− Operasional (perkiraan 1 minggu)', rpRp(k.opex_minggu), k.opex_bulan ? `rata-rata ${rpRp(k.opex_bulan)}/bulan, 3 bulan terakhir (tanpa iklan & cicilan)` : 'belum ada data biaya');
  brs('= Laba bersih (perkiraan)', rpRp(bersih), '', 'rp-utama');
  brs('− Cicilan utang (per minggu)', rpRp(cicilanMinggu), `cicilan pinjaman ${rpRp(k.cicilan_bulanan)}/bulan ÷ 4,33 (utang supplier tidak termasuk: dibayar dari omzet)`);
  brs('= Sisa setelah cicilan', rpRp(sisa), sisa >= 0 ? 'aman' : 'perlu dibahas: laba belum cukup', 'rp-utama');
  t.appendChild(tb); w.appendChild(t); sec.appendChild(w);

  if ((k.utang || []).length) {
    const w2 = node('div', 'rp-tabel'), t2 = node('table', 'kp-tbl rp-sumber');
    const h2 = node('tr'); ['Utang', 'Dibayar dari', 'Cicilan', 'Jatuh tempo berikut', 'Cicilan ke', 'Sisa utang'].forEach((x, i) => h2.appendChild(node('th', i === 2 || i === 5 ? 'rp-num' : '', x)));
    t2.appendChild(node('thead')).appendChild(h2);
    const b2 = node('tbody');
    k.utang.forEach((u) => {
      const r = node('tr');
      r.appendChild(node('td', '', `${u.pihak} · ${u.kategori}`));
      r.appendChild(node('td', 'rp-dasar', u.kategori === 'supplier' ? 'omzet (harga barang)' : 'laba kotor'));
      r.appendChild(node('td', 'rp-num', rpRp(u.cicilan)));
      const tdT = node('td', u.lewat ? 'rp-neg' : '', rpTglPanjang(u.jatuh_tempo) + (u.lewat ? ' · LEWAT TEMPO' : ''));
      r.appendChild(tdT);
      r.appendChild(node('td', '', `${Math.min(u.ke, u.dari)} dari ${u.dari} (${u.interval})`));
      r.appendChild(node('td', 'rp-num', rpRp(u.sisa)));
      b2.appendChild(r);
    });
    t2.appendChild(b2); w2.appendChild(t2); sec.appendChild(w2);
  }
  sec.appendChild(node('p', 'team-sum', 'Laba bersih dan cicilan per minggu adalah perkiraan untuk membandingkan, bukan laporan resmi. Utang tidak mengurangi laba; yang dibandingkan adalah apakah laba cukup untuk membayar cicilan.'));
}

function rpNotulen(box) {
  const r = RP.rapat || {};
  const final = r.status === 'final';
  const f = node('form', 'hj-form kp-form rp-form'); f.noValidate = true;
  f.appendChild(node('h3', 'kp-h', '2. Notulen rapat' + (final ? ' (sudah final)' : '')));
  const fld = (label, el) => { const l = node('label', 'kp-f'); l.appendChild(node('span', '', label)); l.appendChild(el); f.appendChild(l); return el; };
  const judul = fld('Judul rapat', node('input')); judul.name = 'judul'; judul.maxLength = 120; judul.value = r.judul || 'Rapat mingguan';

  const pes = node('fieldset', 'rp-peserta'); pes.appendChild(node('legend', '', 'Peserta hadir'));
  const sudah = new Set(r.peserta || []);
  [...Team.staff.values()].filter((s) => s.nama).sort((x, y) => x.nama.localeCompare(y.nama)).forEach((s) => {
    const l = node('label', 'label inline'); const i = node('input'); i.type = 'checkbox'; i.name = 'peserta'; i.value = s.nama; i.checked = sudah.has(s.nama);
    l.append(i, s.nama); pes.appendChild(l);
  });
  f.appendChild(pes);
  const agenda = fld('Agenda', node('textarea')); agenda.name = 'agenda'; agenda.rows = 5; agenda.maxLength = 4000; agenda.value = r.agenda || RP_AGENDA;
  const ring = fld('Ringkasan pembahasan (poin-poin yang dibahas & alasannya)', node('textarea')); ring.name = 'ringkasan'; ring.rows = 8; ring.maxLength = 12000; ring.value = r.ringkasan || '';
  ring.placeholder = 'mis.\n- Omzet turun 12% karena stok wallfoam 3D kosong 3 hari.\n- Iklan TikTok Bintang ROAS di bawah 3, disepakati dikurangi.';

  f.appendChild(node('b', 'rp-sub', 'Keputusan & tugas'));
  f.appendChild(node('p', 'team-sum', 'Satu baris = satu tugas dengan satu PIC dan tenggat. Saat difinalkan, tugas masuk ke Tugas Saya PIC dan PIC diberi tahu.'));
  const daftar = node('div', 'rp-tugas'); f.appendChild(daftar);
  const staf = [...Team.staff.values()].filter((s) => s.nama).sort((x, y) => x.nama.localeCompare(y.nama));
  const baris = (t = {}) => {
    const row = node('div', 'rp-baris'); row.dataset.tugasId = t.tugas_id || '';
    const j = node('input'); j.placeholder = 'Keputusan / tugas'; j.value = t.judul || ''; j.maxLength = 200; j.setAttribute('aria-label', 'Tugas');
    const rc = node('input'); rc.placeholder = 'Rincian / ukuran berhasil (opsional)'; rc.value = t.rincian || ''; rc.maxLength = 1000; rc.setAttribute('aria-label', 'Rincian');
    const pic = node('select'); pic.setAttribute('aria-label', 'PIC'); pic.appendChild(new Option('PIC…', ''));
    staf.forEach((s) => pic.appendChild(new Option(s.nama, s.user_id))); pic.value = t.staff_id || '';
    const dl = node('input'); dl.type = 'date'; dl.value = t.deadline || ''; dl.setAttribute('aria-label', 'Tenggat');
    const hapus = node('button', 'ghost sm', 'Hapus'); hapus.type = 'button';
    if (t.tugas_id) { pic.disabled = true; hapus.disabled = true; hapus.title = 'Sudah jadi tugas PIC; ubah statusnya di Tugas Saya'; }
    hapus.onclick = () => row.remove();
    row.append(j, rc, pic, dl, hapus);
    if (t.tugas_id) row.appendChild(node('span', 'rp-terkirim', 'terkirim'));
    daftar.appendChild(row);
  };
  (r.tugas && r.tugas.length ? r.tugas : [{}, {}, {}]).forEach(baris);
  const tambah = node('button', 'ghost sm', '+ Tambah baris'); tambah.type = 'button'; tambah.onclick = () => baris();
  f.appendChild(tambah);
  const cat = fld('Catatan lain (opsional)', node('textarea')); cat.name = 'catatan'; cat.rows = 2; cat.maxLength = 4000; cat.value = r.catatan || '';

  const aksi = node('div', 'kp-aksi');
  const draf = node('button', 'ghost sm', 'Simpan draf'); draf.type = 'button';
  const fin = node('button', 'primary sm', final ? 'Simpan & kirim tugas baru' : 'Finalkan & kirim tugas'); fin.type = 'button';
  aksi.append(draf, fin); f.appendChild(aksi);

  const kumpul = () => ({
    _tanggal: RP.tanggal, _judul: judul.value.trim(), _agenda: agenda.value, _ringkasan: ring.value, _catatan: cat.value,
    _peserta: [...f.querySelectorAll('input[name=peserta]:checked')].map((i) => i.value),
    _tugas: [...daftar.querySelectorAll('.rp-baris')].map((row) => {
      const [j, rc, pic, dl] = row.querySelectorAll('input, select');
      return { judul: j.value.trim(), rincian: rc.value.trim(), staff_id: pic.value, deadline: dl.value, tugas_id: row.dataset.tugasId };
    }).filter((t) => t.judul)
  });
  const simpan = async (jadiFinal) => {
    const isi = kumpul();
    if (jadiFinal) {
      const tanpa = isi._tugas.filter((t) => !t.tugas_id && !t.staff_id);
      if (tanpa.length) return rpToast(`${tanpa.length} tugas belum ada PIC-nya. Pilih PIC dulu.`);
      if (!isi._ringkasan.trim()) return rpToast('Isi ringkasan pembahasan dulu sebelum difinalkan.');
    }
    draf.disabled = fin.disabled = true;
    const { data, error } = await Team.rpc('oa_rapat_simpan', { ...isi, _final: jadiFinal });
    draf.disabled = fin.disabled = false;
    if (error) return rpToast(Team.friendly(error));
    await rpLoad(RP.tanggal);
    rpToast(jadiFinal ? `Notulen final. ${data?.tugas_dibuat || 0} tugas baru dikirim ke PIC.` : 'Draf notulen tersimpan.', true);
  };
  draf.onclick = () => simpan(false);
  fin.onclick = () => simpan(true);
  box.appendChild(f);
}

function rpRender() {
  const box = rpBox(); if (!box) return;
  box.innerHTML = '';
  if (!Team.connected || !Team.isManager) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Khusus Owner / Ketua</b>Notulen rapat dan bahan rapat.'; return; }
  const head = node('div', 'hj-head'), ht = node('div');
  ht.appendChild(node('h2', '', 'Rapat Rabu'));
  ht.appendChild(node('p', 'team-sum', RP.tanggal ? rpTglPanjang(RP.tanggal) + (RP.rapat?.status === 'final' ? ' · notulen final' : RP.rapat ? ' · draf' : ' · belum ada notulen') : ''));
  head.appendChild(ht);
  const kanan = node('div', 'kp-aksi');
  const sel = node('select'); sel.setAttribute('aria-label', 'Pilih tanggal rapat');
  RP.daftar.forEach((t) => {
    const beda = Math.round((new Date(rpRabuIni()) - new Date(t)) / (7 * 864e5));
    const ket = beda === 0 ? ' (minggu ini)' : beda === 1 ? ' (minggu lalu)' : beda > 1 ? ` (${beda} minggu lalu)` : '';
    sel.appendChild(new Option(rpTglPendek(t) + ket + (RP.status?.[t] === 'final' ? ' · final' : RP.status?.[t] ? ' · draf' : ''), t));
  });
  sel.value = RP.tanggal; sel.onchange = () => rpLoad(sel.value);
  const cetak = node('button', 'ghost sm', 'Cetak / PDF'); cetak.type = 'button'; cetak.disabled = !RP.angka; cetak.onclick = rpCetak;
  kanan.append(sel, cetak); head.appendChild(kanan); box.appendChild(head);
  if (RP.muat) { box.appendChild(node('p', 'team-sum', 'Memuat bahan rapat…')); return; }
  if (RP.err) { box.appendChild(node('p', 'form-err', RP.err)); return; }
  rpBahan(box);
  rpNotulen(box);
}

/* ---------- Cetak: dokumen notulen rapi (A4) lewat iframe tersembunyi ---------- */
function rpCetak() {
  const a = RP.angka || {}, r = RP.rapat || {};
  const e = (t) => esc(t ?? '');
  const pj = a.penjualan || [];
  const jum = (k) => pj.reduce((s, x) => s + (Number(x[k]) || 0), 0);
  const omzet = jum('omzet'), laba = jum('laba'), ik = a.iklan || {};
  const nama = (id) => Team.staff.get(id)?.nama || '-';
  const tabel = (kol, rows) => rows.length ? `<table><thead><tr>${kol.map((k) => `<th>${e(k)}</th>`).join('')}</tr></thead><tbody>${rows.map((rw) => `<tr>${rw.map((v) => `<td>${e(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p class="muted">-</p>';
  const paragraf = (t) => String(t || '-').split(/\r?\n/).map((b) => `<p>${e(b) || '&nbsp;'}</p>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Notulen ${e(rpTglPanjang(RP.tanggal))}</title><style>
    @page { size: A4; margin: 16mm 14mm; }
    body { font: 11pt/1.45 "Segoe UI", Arial, sans-serif; color: #111; }
    h1 { font-size: 17pt; margin: 0; } h2 { font-size: 12.5pt; margin: 18px 0 6px; border-bottom: 1.5px solid #132e56; padding-bottom: 3px; color: #132e56; }
    .meta { margin: 4px 0 0; color: #444; } .muted { color: #666; }
    table { width: 100%; border-collapse: collapse; margin: 4px 0 8px; font-size: 10pt; } th, td { border: 1px solid #bbb; padding: 4px 6px; text-align: left; vertical-align: top; }
    th { background: #eef1f6; } p { margin: 2px 0; } .kpi { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
    .kpi div { border: 1px solid #ccc; border-radius: 4px; padding: 5px 7px; } .kpi small { display: block; color: #555; font-size: 8.5pt; } .kpi b { font-size: 11.5pt; }
    .ttd { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 36px; text-align: center; } .ttd p:last-child { margin-top: 56px; border-top: 1px solid #111; padding-top: 3px; }
  </style></head><body>
    <h1>${e(r.judul || 'Rapat mingguan')} · Olelaa</h1>
    <p class="meta">PT Pusat Interior Indonesia · ${e(rpTglPanjang(RP.tanggal))} · Status: ${r.status === 'final' ? 'Final' : 'Draf'}</p>
    <p class="meta">Peserta: ${e((r.peserta || []).join(', ') || '-')}</p>
    <h2>Agenda</h2>${paragraf(r.agenda || RP_AGENDA)}
    <h2>Angka ${e(rpTglPendek(a.periode?.dari))} – ${e(rpTglPendek(a.periode?.sampai))}</h2>
    <div class="kpi">${[['Omzet', rpRp(omzet), rpPersen(omzet, jum('omzet_lalu'))], ['Laba kotor', rpRp(laba), rpPersen(laba, jum('laba_lalu'))],
      ['Biaya iklan', rpRp(ik.biaya), rpPersen(ik.biaya, ik.biaya_lalu)], ['Laba setelah iklan', rpRp(laba - (Number(ik.biaya) || 0)), ''],
      ['Transaksi', jum('trx').toLocaleString('id-ID'), ''], ['Retur minggu ini', String(a.retur?.minggu_ini ?? 0), `${a.retur?.belum_diproses ?? 0} belum diproses`],
      ['Stok kritis', String(a.stok?.kritis ?? 0), ''], ['Saldo kas', rpRp(a.kas), '']]
      .map(([k, v, s]) => `<div><small>${e(k)}</small><b>${e(v)}</b>${s ? `<small>${e(s)}</small>` : ''}</div>`).join('')}</div>
    ${tabel(['Platform', 'Omzet', 'Laba kotor', 'Transaksi', 'Perubahan omzet'], pj.map((x) => [x.platform, rpRp(x.omzet), rpRp(x.laba), String(x.trx ?? 0), rpPersen(x.omzet, x.omzet_lalu) || '-']))}
    ${(() => { const semua = (RP.banding || []).map((b) => ({ t: b.tanggal, n: rpRingkasAngka(b.a) })); const k = semua.slice(0, 3);
      if (k.filter((x) => x.n).length < 2) return '';
      const temuan = rpTemuan(semua);
      const r = (l, ambil, f) => { const rata = rpRata(semua, ambil); return [l, ...k.map((x) => (x.n ? RP_FMT[f](ambil(x.n)) : '-')), rata == null ? '-' : RP_FMT[f](rata)]; };
      return `<h2>Analisa perbandingan</h2>` + (temuan.length ? `<ul>${temuan.map((x) => `<li>${e(x)}</li>`).join('')}</ul>` : '') +
        tabel(['Angka', ...k.map((x, i) => (i === 0 ? 'Rabu ini ' : i === 1 ? 'Rabu lalu ' : '2 Rabu lalu ') + rpTglPendek(x.t)), 'Rata-rata 4 mgg'],
          RP_METRIK.map(([l, f, fm]) => r(l, f, fm))); })()}
    ${(() => { const k = RP.konten; if (!k || !(k.minggu || []).length) return ''; const m = k.minggu;
      const r = (l, f) => [l, ...m.map(f)];
      return `<h2>Konten</h2><ul>${rpKontenTemuan(m).map((x) => `<li>${e(x)}</li>`).join('')}</ul>` +
        tabel(['Angka', ...m.map((x, i) => (i === 0 ? 'Rabu ini ' : i === 1 ? 'Rabu lalu ' : '2 Rabu lalu ') + rpTglPendek(x.dari) + '–' + rpTglPendek(x.sampai))],
          [r('Unggahan', (x) => String(x.unggahan)), r('Target', (x) => String(x.target)), r('Akun capai target', (x) => `${x.akun_tercapai}/${x.akun_jadwal}`),
           r('Hari-akun kosong', (x) => String(x.hari_kosong)), r('Omzet TikTok', (x) => rpRp(x.omzet_tiktok))]); })()}
    ${(() => { const h = rpHitungKas(); if (!h) return ''; const { k, n, bersih, cicilanMinggu, sisa } = h;
      return `<h2>Kas & kewajiban</h2>` + tabel(['Hitungan minggu ini', 'Rupiah'], [
        ['Laba setelah iklan', rpRp(n.setelah)], ['− Gaji (perkiraan 1 minggu) + lembur − potongan', rpRp(h.gaji)],
        ['− Operasional (perkiraan 1 minggu)', rpRp(k.opex_minggu)], ['= Laba bersih (perkiraan)', rpRp(bersih)],
        ['− Cicilan utang per minggu', rpRp(cicilanMinggu)], ['= Sisa setelah cicilan', rpRp(sisa)]]) +
        tabel(['Utang', 'Cicilan', 'Jatuh tempo berikut', 'Sisa utang'], (k.utang || []).map((u) => [u.pihak, rpRp(u.cicilan), rpTglPendek(u.jatuh_tempo) + (u.lewat ? ' (lewat)' : ''), rpRp(u.sisa)])); })()}
    <h2>Tindak lanjut rapat sebelumnya</h2>${tabel(['Tugas', 'PIC', 'Tenggat', 'Status'], (a.tindak_lanjut || []).map((x) => [x.judul, x.pic || '-', rpTglPendek(x.deadline), x.status]))}
    <h2>Ringkasan pembahasan</h2>${paragraf(r.ringkasan)}
    <h2>Keputusan & tugas</h2>${tabel(['No', 'Keputusan / tugas', 'Rincian', 'PIC', 'Tenggat'], (r.tugas || []).map((t, i) => [String(i + 1), t.judul, t.rincian || '-', nama(t.staff_id), rpTglPendek(t.deadline)]))}
    ${r.catatan ? `<h2>Catatan lain</h2>${paragraf(r.catatan)}` : ''}
    <div class="ttd"><div><p>Notulis,</p><p>&nbsp;</p></div><div><p>Disetujui,</p><p>Owner</p></div></div>
  </body></html>`;
  const fr = document.createElement('iframe');
  fr.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  document.body.appendChild(fr);
  fr.onload = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } finally { setTimeout(() => fr.remove(), 60000); } };
  fr.srcdoc = html;
}

/* ---------- Tugas rapat/CEO milik saya -> daftar pekerjaan (peringatan.js) ---------- */
async function rpTugasLoad() {
  if (!Team.connected || !Team.uid) return;
  const { data, error } = await Team.from('ceo_tugas').select('id, judul, deadline, status, rapat_id').eq('staff_id', Team.uid).neq('status', 'selesai').limit(50);
  if (error) return;
  RP.tugasSaya = data || []; RP.tugasAt = Date.now();
  if (typeof pwPaint === 'function') pwPaint();
}
function rpTugasSaya() {
  const hari = pjTgl(new Date());
  return RP.tugasSaya
    .filter((t) => !t.deadline || t.deadline <= pjTambahHari(hari, 2))
    .map((t) => ({
      id: 'rt:' + t.id + ':' + t.status + ':' + (t.deadline < hari ? 'telat' : ''),
      lvl: t.deadline && t.deadline < hari ? 'telat' : t.deadline === hari ? 'sekarang' : 'hariini',
      jenis: t.rapat_id ? 'Tugas rapat' : 'Tugas Owner',
      judul: t.judul,
      ket: (t.deadline ? `Tenggat ${rpTglPendek(t.deadline)}` : 'Tanpa tenggat') + ` · status ${t.status}. Ubah status di Tugas Saya.`,
      go: () => mdBuka('gudang', '/tugas-saya')
    }));
}
setTimeout(rpTugasLoad, 20000);
setInterval(rpTugasLoad, 5 * 60 * 1000);
window.addEventListener('focus', () => { if (Date.now() - RP.tugasAt > 120000) rpTugasLoad(); });

$('#viewSeg').addEventListener('click', (e) => { if (e.target.closest('[data-v="rapat"]')) rpLoad(); });
