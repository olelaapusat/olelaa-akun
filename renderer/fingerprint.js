/*
  Impor log absen dari mesin fingerprint (lewat flashdisk).
  Mesin tanpa jaringan: menu USB/Flash Disk > Download Attendance menghasilkan file .dat/.txt/.csv/.xls(x).
  File dibaca di komputer ini saja (tidak diunggah ke mana pun). Yang dikirim ke Supabase hanya jam masuk & pulang
  per staff per hari ke tabel oa_absen. ID di mesin dicocokkan ke staff lewat oa_staff.id_fingerprint (diatur Owner).
*/
const FP = { rows: [], file: '' };

// satu baris log -> { id, nama, tgl, jam, waktu }
function fpBaris(line) {
  const t = String(line || '').replace(/["']/g, ' ').trim();
  if (!t) return null;
  let y, mo, d, sisa = t, mDate;
  if ((mDate = /(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t))) { [y, mo, d] = [+mDate[1], +mDate[2], +mDate[3]]; }
  else if ((mDate = /(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(t))) { [d, mo, y] = [+mDate[1], +mDate[2], +mDate[3]]; }
  else return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  sisa = t.slice(0, mDate.index) + ' \u0000 ' + t.slice(mDate.index + mDate[0].length);
  const mJam = /(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(sisa);
  if (!mJam) return null;
  const h = +mJam[1], mi = +mJam[2], s = +(mJam[3] || 0);
  if (h > 23 || mi > 59) return null;
  sisa = sisa.slice(0, mJam.index) + ' \u0000 ' + sisa.slice(mJam.index + mJam[0].length);
  // ID = angka pertama di luar tanggal & jam (biasanya kolom pertama)
  const sebelum = sisa.split('\u0000')[0];
  const angka = (sebelum.match(/\b\d{1,9}\b/g) || sisa.match(/\b\d{1,9}\b/g) || []);
  const id = angka.length ? String(Number(angka[0])) : '';
  if (!id) return null;
  // nama (kalau ada) = potongan teks berhuruf di kolom yang dipisah tab/koma/titik koma
  const kolom = t.split(/\t|,|;|\|/).map((x) => x.trim());
  const nama = (kolom.find((x) => /[a-z]{2,}/i.test(x) && !/\d{1,2}[:/.-]\d/.test(x)) || '').slice(0, 40);
  const p2 = (n) => String(n).padStart(2, '0');
  const waktu = new Date(`${y}-${p2(mo)}-${p2(d)}T${p2(h)}:${p2(mi)}:${p2(s)}+07:00`);   // jam mesin = WIB
  const tgl = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return { id, nama, tgl, jam: `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`, waktu };
}
// file berkolom (csv/xls): cari baris judul supaya kolom ID & Nama tepat (bukan kolom "No" urut)
const FP_SEP = /\t|,|;|\|/;
const FP_ID = /^(user ?id|id|ac-?no\.?|no\.? ?(id|ac|absen|pegawai|karyawan)|pin|enroll( ?(no|number|id))?|nik|nip|emp(loyee)? ?(no|id|code)|badge|kode)$/i;
const FP_NAMA = /^(nama|name|nama karyawan|nama pegawai|employee name|user ?name)$/i;
function fpParseText(text) {
  const lines = String(text).split(/\r?\n/);
  let col = null;
  return lines.map((ln) => {
    const k = ln.replace(/["']/g, '').split(FP_SEP).map((x) => x.trim());
    if (k.length > 1 && !/\d{1,2}:\d{2}/.test(ln)) {
      const id = k.findIndex((x) => FP_ID.test(x)), nm = k.findIndex((x) => FP_NAMA.test(x));
      if (id >= 0) col = { id, nm };
      return null;
    }
    const r = fpBaris(ln);
    if (r && col && k.length > col.id) {
      const v = (k[col.id].match(/\d{1,20}/) || [])[0];
      if (v) r.id = String(Number(v));
      if (col.nm >= 0 && k[col.nm]) r.nama = k[col.nm].slice(0, 40);
    }
    return r;
  }).filter(Boolean);
}

function fpMuatXlsx() {
  if (window.XLSX) return Promise.resolve();
  return new Promise((ok, gagal) => { const s = document.createElement('script'); s.src = 'vendor/xlsx.full.min.js'; s.onload = ok; s.onerror = gagal; document.head.appendChild(s); });
}
// scan tepat 00:00:00 = sel tanggal tanpa jam di file Excel (bukan scan), dibuang supaya tidak jadi "masuk 00:00"
async function fpBacaFile(file) {
  return (await fpBacaFileMentah(file)).filter((r) => !(r.waktu.getUTCHours() === 17 && r.waktu.getUTCMinutes() === 0 && r.waktu.getUTCSeconds() === 0));
}
async function fpBacaFileMentah(file) {
  if (/\.(xlsx?|xlsm)$/i.test(file.name)) {
    await fpMuatXlsx();
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    // Laporan standar mesin (sheet "Lap. Log Absen"): semua scan sehari digabung dalam satu sel per tanggal
    const log = wb.SheetNames.flatMap((n) => fpLogLaporan(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' })));
    if (log.length) return log;
    return wb.SheetNames.flatMap((n) => fpParseText(XLSX.utils.sheet_to_csv(wb.Sheets[n], { FS: '\t', dateNF: 'yyyy-mm-dd hh:mm:ss' })));
  }
  return fpParseText(await file.text());
}

/* Format "Lap. Detail Absensi" / "Lap. Log Absen":
   baris periode "2026-11-01 ~ 2026-11-08", baris nomor tanggal (1 2 3 ... 8),
   lalu per staf: baris "ID: | 3 | ... | Nama: | Sahril" dan di bawahnya sel jam per tanggal ("08:1612:1913:3816:59"). */
function fpLogLaporan(aoa) {
  const sel = (v) => String(v ?? '').trim();
  let mulai = null;
  for (const r of aoa) {
    for (const c of r) {
      const m = /(\d{4})-(\d{1,2})-(\d{1,2})\s*~\s*(\d{4})-(\d{1,2})-(\d{1,2})/.exec(sel(c));
      if (m) { mulai = { y: +m[1], mo: +m[2], d: +m[3] }; break; }
    }
    if (mulai) break;
  }
  if (!mulai) return [];
  let kolomHari = null, idx = -1;
  for (let i = 0; i < aoa.length; i++) {
    const r = aoa[i];
    if (!r.some((c) => /^id\s*:?$/i.test(sel(c)))) continue;
    // baris nomor tanggal = baris sebelum "ID:" pertama yang isinya angka 1..31
    for (let j = i - 1; j >= 0; j--) {
      const peta = new Map();
      aoa[j].forEach((c, k) => { const v = sel(c); if (/^\d{1,2}(\.0)?$/.test(v) && +v >= 1 && +v <= 31) peta.set(k, Math.round(+v)); });
      if (peta.size >= 2) { kolomHari = peta; break; }
    }
    idx = i; break;
  }
  if (!kolomHari) return [];
  const out = [];
  for (let i = idx; i < aoa.length; i++) {
    const r = aoa[i].map(sel);
    const pId = r.findIndex((c) => /^id\s*:?$/i.test(c));
    if (pId < 0) continue;
    const id = (r.slice(pId + 1).find((c) => /^\d{1,9}(\.0)?$/.test(c)) || '');
    if (!id) continue;
    const pN = r.findIndex((c) => /^nama\s*:?$/i.test(c));
    const nama = pN >= 0 ? (r.slice(pN + 1).find((c) => c && !/^dept/i.test(c)) || '') : '';
    const jamRow = (aoa[i + 1] || []).map(sel);
    for (const [k, hari] of kolomHari) {
      const jams = (jamRow[k] || '').match(/\d{1,2}:\d{2}/g) || [];
      if (!jams.length) continue;
      let y = mulai.y, mo = mulai.mo;
      if (hari < mulai.d) { mo++; if (mo > 12) { mo = 1; y++; } }   // periode melewati akhir bulan
      const tgl = `${y}-${String(mo).padStart(2, '0')}-${String(hari).padStart(2, '0')}`;
      jams.forEach((j) => {
        const [h, mi] = j.split(':').map(Number);
        if (h > 23 || mi > 59) return;
        out.push({ id: String(Number(id)), nama: nama.slice(0, 40), tgl, jam: j.padStart(5, '0'), waktu: new Date(`${tgl}T${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}:00+07:00`) });
      });
    }
    i++;
  }
  return out;
}

// per ID per hari: scan pertama = masuk, scan terakhir = pulang,
// di antaranya: scan pertama = istirahat, scan kedua = balik istirahat (scan dobel < 2 menit dianggap satu)
function fpKelompok(rows) {
  const m = new Map();
  rows.forEach((r) => {
    const k = r.id + '|' + r.tgl;
    const g = m.get(k) || { id: r.id, tgl: r.tgl, scan: [] };
    g.scan.push(r.waktu); m.set(k, g);
  });
  return [...m.values()].map((g) => {
    const urut = g.scan.slice().sort((a, b) => a - b);
    const s = urut.filter((w, i) => i === 0 || w - urut[i - 1] >= 120000);
    const masuk = s[0], akhir = s[s.length - 1];
    const pulang = s.length >= 2 && akhir - masuk >= 60000 ? akhir : null;
    const tengah = pulang ? s.slice(1, -1) : [];
    let istirahat = null, kembali = null;
    if (tengah.length >= 2) { istirahat = tengah[0]; kembali = tengah[1]; }
    else if (tengah.length === 1 && tengah[0].getHours() >= 10 && tengah[0].getHours() <= 14) istirahat = tengah[0];
    return { id: g.id, tgl: g.tgl, masuk, pulang, istirahat, kembali, n: g.scan.length };
  });
}

// daftar staf: Owner/Ketua sudah memuatnya; staf berizin impor absen membacanya sekali di sini
let fpStaf = null;
async function fpMuatStaf() {
  if (Team.isManager && Team.staff.size) { fpStaf = [...Team.staff.values()]; return; }
  const { data, error } = await Team.from('oa_staff').select('*');
  if (error) throw new Error(Team.friendly(error));
  fpStaf = data || [];
}
function fpCocok(id, nama) {
  const staff = fpStaf || [...Team.staff.values()];
  const byId = staff.find((s) => String(s.id_fingerprint || '').trim() === id);
  if (byId) return byId.user_id;
  const n = String(nama || '').toLowerCase().trim();
  if (!n) return '';
  const byNama = staff.filter((s) => { const a = s.nama.toLowerCase(); return a === n || a.startsWith(n) || n.startsWith(a); });
  return byNama.length === 1 ? byNama[0].user_id : '';
}

async function fpPilihFile() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.dat,.txt,.csv,.xls,.xlsx,.log';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    if (f.size > 20 * 1024 * 1024) { alert('File terlalu besar (lebih dari 20 MB).'); return; }
    try { FP.rows = await fpBacaFile(f); FP.file = f.name; }
    catch { alert('File tidak bisa dibaca. Pastikan ini file hasil download dari mesin fingerprint.'); return; }
    try { await fpMuatStaf(); } catch (e) { alert('Daftar staf tidak bisa dimuat: ' + e.message); return; }
    fpDialog();
  };
  inp.click();
}

function fpDialog() {
  let dlg = document.getElementById('dlgFp');
  if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'dlgFp'; dlg.className = 'fp-dlg'; document.body.appendChild(dlg); }
  dlg.innerHTML = '';
  const h = document.createElement('h2'); h.textContent = 'Impor absen fingerprint'; dlg.appendChild(h);
  if (!FP.rows.length) {
    dlg.appendChild(Object.assign(document.createElement('p'), { className: 'hint', textContent: `Tidak ada data absen yang terbaca di ${FP.file}. Kirim file ini ke admin aplikasi supaya formatnya bisa ditambahkan.` }));
    const t = document.createElement('button'); t.className = 'ghost'; t.textContent = 'Tutup'; t.onclick = () => dlg.close();
    dlg.appendChild(t); dlg.showModal(); return;
  }
  const grup = fpKelompok(FP.rows);
  const tgls = grup.map((g) => g.tgl).sort();
  const ids = [...new Set(grup.map((g) => g.id))].sort((a, b) => a - b);
  const namaOf = (id) => (FP.rows.find((r) => r.id === id && r.nama) || {}).nama || '';
  dlg.appendChild(Object.assign(document.createElement('p'), { className: 'hint',
    textContent: `${FP.file}: ${FP.rows.length} scan, ${ids.length} ID, ${tgls[0]} s.d. ${tgls[tgls.length - 1]}. Cocokkan setiap ID mesin dengan staff, lalu klik Impor. Scan pertama tiap hari = jam masuk, scan terakhir = jam pulang.` }));
  const wrap = document.createElement('div'); wrap.className = 'tbl-wrap';
  const tb = document.createElement('table');
  tb.innerHTML = '<thead><tr><th>ID mesin</th><th>Nama di file</th><th>Staff</th><th class="num">Hari</th><th>Contoh</th></tr></thead><tbody></tbody>';
  const pilihan = new Map();
  ids.forEach((id) => {
    const tr = document.createElement('tr');
    const g = grup.filter((x) => x.id === id).sort((a, b) => a.tgl.localeCompare(b.tgl));
    const cells = [id, namaOf(id) || '-'];
    cells.forEach((c) => { const td = document.createElement('td'); td.textContent = c; tr.appendChild(td); });
    const td = document.createElement('td');
    const sel = document.createElement('select'); sel.setAttribute('aria-label', 'Staff untuk ID ' + id);
    sel.appendChild(new Option('— lewati —', ''));
    (fpStaf || [...Team.staff.values()]).sort((a, b) => a.nama.localeCompare(b.nama)).forEach((s) => sel.appendChild(new Option(s.nama, s.user_id)));
    sel.value = fpCocok(id, namaOf(id));
    pilihan.set(id, sel); td.appendChild(sel); tr.appendChild(td);
    const tdH = document.createElement('td'); tdH.className = 'num'; tdH.textContent = g.length; tr.appendChild(tdH);
    const last = g[g.length - 1], jam = (d) => d ? fpHHMM(d.toISOString()) + ' WIB' : '-';
    const tdC = document.createElement('td'); tdC.textContent = `${last.tgl}: ${jam(last.masuk)}${last.pulang ? '–' + jam(last.pulang) : ' (belum scan pulang)'}`; tr.appendChild(tdC);
    tb.tBodies[0].appendChild(tr);
  });
  wrap.appendChild(tb); dlg.appendChild(wrap);
  const err = Object.assign(document.createElement('p'), { className: 'form-err' }); err.hidden = true; dlg.appendChild(err);
  const row = document.createElement('div'); row.className = 'row';
  const batal = document.createElement('button'); batal.className = 'ghost'; batal.type = 'button'; batal.textContent = 'Batal'; batal.onclick = () => dlg.close();
  const ok = document.createElement('button'); ok.className = 'primary'; ok.type = 'button'; ok.textContent = 'Impor ke absensi';
  ok.onclick = async () => {
    const map = new Map([...pilihan].filter(([, s]) => s.value).map(([id, s]) => [id, s.value]));
    if (!map.size) { err.textContent = 'Pilih staff untuk minimal satu ID.'; err.hidden = false; return; }
    ok.disabled = true; ok.textContent = 'Mengimpor…';
    const r = await fpImpor(grup, map);
    ok.disabled = false; ok.textContent = 'Impor ke absensi';
    if (r.error) { err.textContent = r.error; err.hidden = false; return; }
    dlg.close();
    if (typeof renderHRD === 'function' && Team.isManager) renderHRD(true);
    const tg = pakaiTgl(grup, map);
    fpCekEdit(tg[0], tg[1], `Impor selesai: ${r.n} hari kehadiran tersimpan.${r.lewat ? ` ${r.lewat} hari dilewati karena sudah tercatat izin/sakit/cuti/libur.` : ''} Cek lagi di bawah, betulkan kalau ada yang salah.`);
  };
  row.append(batal, ok); dlg.appendChild(row);
  dlg.showModal();
}

function pakaiTgl(grup, map) {
  const t = grup.filter((g) => map.has(g.id)).map((g) => g.tgl).sort();
  return [t[0], t[t.length - 1]];
}

async function fpImpor(grup, map) {
  // simpan pasangan ID mesin -> staff (hanya Owner) supaya impor berikutnya otomatis
  if (Team.isOwner) {
    for (const [id, uid] of map) {
      const s = (fpStaf || []).find((x) => x.user_id === uid) || Team.staff.get(uid);
      if (s && String(s.id_fingerprint || '') !== id) {
        try { await Team.setIdFingerprint(uid, id); }
        catch (e) { return { error: e.message }; }
      }
    }
  }
  const pakai = grup.filter((g) => map.has(g.id));
  const uids = [...new Set(pakai.map((g) => map.get(g.id)))];
  const tgls = pakai.map((g) => g.tgl).sort();
  const { data: ada, error: e1 } = await Team.from('oa_absen').select('*').in('staff_id', uids).gte('tanggal', tgls[0]).lte('tanggal', tgls[tgls.length - 1]).limit(10000);
  if (e1) return { error: Team.friendly(e1) };
  const lama = new Map((ada || []).map((a) => [a.staff_id + '|' + a.tanggal, a]));
  let lewat = 0;
  const rows = [];
  pakai.forEach((g) => {
    const uid = map.get(g.id), a = lama.get(uid + '|' + g.tgl);
    if (a && a.status !== 'hadir') { lewat++; return; }
    const cat = a?.catatan || '';
    rows.push({ staff_id: uid, tanggal: g.tgl, status: 'hadir', masuk: g.masuk.toISOString(),
      pulang: g.pulang ? g.pulang.toISOString() : (a?.pulang || null),
      fp_masuk: g.masuk.toISOString(), fp_pulang: g.pulang ? g.pulang.toISOString() : (a?.fp_pulang || null),
      fp_istirahat: g.istirahat ? g.istirahat.toISOString() : (a?.fp_istirahat || null),
      fp_kembali: g.kembali ? g.kembali.toISOString() : (a?.fp_kembali || null),
      catatan: (/fingerprint/i.test(cat) ? cat : (cat ? cat + ' · ' : '') + 'fingerprint').slice(0, 300) });
  });
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await Team.from('oa_absen').upsert(rows.slice(i, i + 500), { onConflict: 'staff_id,tanggal' });
    if (error) return { error: /fp_(masuk|pulang)/.test(error.message || '') ? 'Kolom jam fingerprint belum ada. Jalankan ulang mode-tim.sql terbaru (versi 16) di Supabase.' : Team.friendly(error) };
  }
  return { n: rows.length, lewat };
}

/* ---------- Cek & edit hasil absen ----------
   Untuk Owner/Ketua dan staf yang diberi izin impor absen: lihat hasil impor per tanggal,
   betulkan status / jam masuk / istirahat / balik istirahat / pulang / catatan, lalu simpan.
   Semua jam ditulis & ditampilkan dalam WIB, format 24 jam (08:06, 17:30). */
const fpJamWIB = (iso) => iso ? new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
const fpISO = (tgl, hhmm) => (hhmm ? new Date(`${tgl}T${hhmm}:00+07:00`).toISOString() : null);
const fpTglLokal = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
// "8.5", "08.05", "0805", "8:05" -> "08:05"; kosong -> ""; salah -> null
function fpRapikanJam(v) {
  const t = String(v || '').trim();
  if (!t) return '';
  let m = /^(\d{1,2})[:.](\d{2})$/.exec(t) || /^(\d{2})(\d{2})$/.exec(t);
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  if (h > 23 || mi > 59) return null;
  return String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
}
// Setengah hari: ditandai manual (setengah_hari true/false), atau otomatis kalau masuk mulai 12:00 / pulang sebelum 13:00 WIB
// dan jam kerjanya kurang dari jam kerja wajib. Setengah hari tidak kena potongan telat & tidak dihitung kurang jam.
function absenSetengahOtomatis(a) {
  const pada = (hhmm) => new Date(`${a.tanggal}T${hhmm}:00+07:00`);
  const m = a.fp_masuk, p = a.fp_pulang;   // hanya scan fingerprint
  // datang siang tapi tetap kerja penuh (mis. 13:00-21:00) = hari penuh, bukan setengah hari
  const jamKerja = (typeof hrdLemburSet === 'object' && hrdLemburSet.jamKerja) || 8;
  if (m && p && new Date(p) - new Date(m) >= jamKerja * 3600e3) return false;
  return !!((m && new Date(m) >= pada('12:00')) || (p && new Date(p) < pada('13:00')));
}
function absenSetengah(a) {
  if (!a || a.status !== 'hadir') return false;
  if (a.setengah_hari === true || a.setengah_hari === false) return a.setengah_hari;
  return absenSetengahOtomatis(a);
}
const FP_KOLOM = [['fp_masuk', 'Masuk'], ['fp_istirahat', 'Istirahat'], ['fp_kembali', 'Balik istirahat'], ['fp_pulang', 'Pulang']];

async function fpCekEdit(dari, sampai, pesan) {
  try { await fpMuatStaf(); } catch (e) { alert('Daftar staf tidak bisa dimuat: ' + e.message); return; }
  // aturan lembur dari Owner (kalau bisa dibaca); kalau tidak, pakai bawaan
  try {
    const { data } = await Team.from('oa_pengaturan').select('*').eq('kunci', 'lembur').maybeSingle();
    if (data?.nilai && typeof hrdLemburSet === 'object') hrdLemburSet = { ...LEMBUR_DEF, ...JSON.parse(data.nilai) };
  } catch { /* pakai bawaan */ }
  if (!dari || !sampai) {
    const s = new Date(); const a = new Date(); a.setDate(a.getDate() - 13);
    dari = fpTglLokal(a); sampai = fpTglLokal(s);
  }
  let dlg = document.getElementById('dlgFpCek');
  if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'dlgFpCek'; dlg.className = 'fp-dlg fp-dlg-lebar'; document.body.appendChild(dlg); }
  dlg.innerHTML = '';
  dlg.appendChild(Object.assign(document.createElement('h2'), { textContent: 'Cek & edit absen' }));
  if (pesan) dlg.appendChild(Object.assign(document.createElement('p'), { className: 'hint', textContent: pesan }));

  const bar = document.createElement('div'); bar.className = 'row'; bar.style.justifyContent = 'flex-start'; bar.style.flexWrap = 'wrap';
  const inDari = Object.assign(document.createElement('input'), { type: 'date', value: dari }); inDari.setAttribute('aria-label', 'Dari tanggal');
  const inSampai = Object.assign(document.createElement('input'), { type: 'date', value: sampai }); inSampai.setAttribute('aria-label', 'Sampai tanggal');
  const selStaf = document.createElement('select'); selStaf.setAttribute('aria-label', 'Staf');
  selStaf.appendChild(new Option('Semua staf', ''));
  const staf = (fpStaf || []).filter((s) => s.peran !== 'owner').sort((a, b) => a.nama.localeCompare(b.nama));
  staf.forEach((s) => selStaf.appendChild(new Option(s.nama, s.user_id)));
  const muat = Object.assign(document.createElement('button'), { type: 'button', className: 'ghost sm', textContent: 'Tampilkan' });
  bar.append(inDari, inSampai, selStaf, muat);
  dlg.appendChild(bar);

  const info = Object.assign(document.createElement('p'), { className: 'hint' });
  const wrap = document.createElement('div'); wrap.className = 'tbl-wrap';
  const err = Object.assign(document.createElement('p'), { className: 'form-err' }); err.hidden = true;
  dlg.append(info, wrap, err);
  const row = document.createElement('div'); row.className = 'row';
  const tutup = Object.assign(document.createElement('button'), { type: 'button', className: 'ghost', textContent: 'Tutup' });
  const simpan = Object.assign(document.createElement('button'), { type: 'button', className: 'primary', textContent: 'Simpan perubahan' });
  row.append(tutup, simpan); dlg.appendChild(row);

  const ubah = new Map(); // id -> {status, fp_masuk, ..., catatan}
  let data = [];
  const namaOf = (uid) => (staf.find((s) => s.user_id === uid) || (fpStaf || []).find((s) => s.user_id === uid) || {}).nama || '?';
  const bisaLembur = typeof hrdLemburMnt === 'function';
  const teksLembur = (a) => {
    if (!bisaLembur) return '-';
    const mnt = hrdLemburMnt(a), pot = typeof hrdPotong === 'function' ? hrdPotong(a) : 0;
    const bagian = [];
    if (mnt) bagian.push(`${hrdFmtMnt(mnt)} · ${hrdRp(hrdLemburRp(mnt))}`);
    if (pot) bagian.push(`potong -${hrdRp(pot)}`);
    return bagian.length ? bagian.join(' | ') : '-';
  };

  async function tampil() {
    err.hidden = true; ubah.clear(); simpan.disabled = true;
    wrap.textContent = 'Memuat…';
    let q = Team.from('oa_absen').select('*').gte('tanggal', inDari.value).lte('tanggal', inSampai.value).order('tanggal').limit(5000);
    if (selStaf.value) q = q.eq('staff_id', selStaf.value);
    const { data: d, error } = await q;
    if (error) { wrap.textContent = ''; err.textContent = Team.friendly(error); err.hidden = false; return; }
    const owner = new Set((fpStaf || []).filter((s) => s.peran === 'owner').map((s) => s.user_id));
    // baris "hadir" yang hanya dari Olelaa Akun menyala (tanpa scan fingerprint) tidak ditampilkan
    data = (d || []).filter((a) => !owner.has(a.staff_id) && (a.status !== 'hadir' || a.fp_masuk || a.fp_pulang || a.fp_istirahat || a.fp_kembali))
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || namaOf(a.staff_id).localeCompare(namaOf(b.staff_id)));
    info.textContent = `${data.length} catatan absen. Semua jam dalam WIB, format 24 jam (contoh 08:06, 17:30). Betulkan yang salah (mis. setengah hari, lupa scan), lalu klik Simpan perubahan. Lembur dihitung otomatis dari jam masuk & pulang.`;
    const tb = document.createElement('table');
    tb.innerHTML = '<thead><tr><th>Tanggal</th><th>Staf</th><th>Status</th><th title="Centang kalau masuk setengah hari. Otomatis tercentang kalau masuk mulai 12:00 atau pulang sebelum 13:00 dan kerjanya kurang dari 8 jam. Setengah hari tidak kena potongan telat.">½ hari</th>' + FP_KOLOM.map(([, l]) => `<th>${l}</th>`).join('') + '<th class="num">Lembur / potongan</th><th>Catatan</th></tr></thead><tbody></tbody>';
    data.forEach((a) => {
      const tr = document.createElement('tr');
      const cur = { ...a };
      const td = (n, cls) => { const x = document.createElement('td'); if (cls) x.className = cls; if (typeof n === 'string') x.textContent = n; else x.appendChild(n); tr.appendChild(x); return x; };
      td(new Date(a.tanggal + 'T00:00').toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }));
      td(namaOf(a.staff_id));
      const st = document.createElement('select'); st.setAttribute('aria-label', 'Status ' + a.tanggal);
      ['hadir', 'izin', 'sakit', 'cuti', 'libur'].forEach((s) => st.appendChild(new Option((typeof IZIN_LABEL === 'object' && IZIN_LABEL[s]) || s, s)));
      st.value = a.status; td(st);
      const sh = Object.assign(document.createElement('input'), { type: 'checkbox', checked: absenSetengah(a) });
      sh.setAttribute('aria-label', `Setengah hari ${namaOf(a.staff_id)} ${a.tanggal}`);
      td(sh, 'fp-tengah');
      const jamInput = {};
      const tandai = () => tr.classList.toggle('fp-setengah', absenSetengah(cur));
      const isiPlaceholder = () => {
        ['fp_istirahat', 'fp_kembali'].forEach((k) => { if (jamInput[k]) jamInput[k].placeholder = absenSetengah(cur) ? '—' : 'tdk scan'; });
      };
      let tdL;
      const set = (k, v) => {
        const c = ubah.get(a.id) || {}; c[k] = v; ubah.set(a.id, c);
        if (k.startsWith('fp_')) cur[k] = fpISO(a.tanggal, v);
        if (k === 'status') cur.status = v;
        if (k !== 'setengah_hari' && cur.setengah_hari == null) { sh.checked = absenSetengah(cur); tandai(); isiPlaceholder(); }
        simpan.disabled = false; tr.classList.add('fp-ubah');
        tdL.textContent = teksLembur(cur);
      };
      st.onchange = () => set('status', st.value);
      sh.onchange = () => { cur.setengah_hari = sh.checked; set('setengah_hari', sh.checked); tandai(); isiPlaceholder(); };
      FP_KOLOM.forEach(([k, l]) => {
        const inp = Object.assign(document.createElement('input'), { type: 'text', inputMode: 'numeric', maxLength: 5, placeholder: '--:--', value: fpJamWIB(a[k]) });
        inp.className = 'fp-jam'; inp.setAttribute('aria-label', `${l} ${namaOf(a.staff_id)} ${a.tanggal}`);
        jamInput[k] = inp;
        inp.onchange = () => {
          const v = fpRapikanJam(inp.value);
          if (v === null) { inp.classList.add('salah'); err.textContent = `Jam "${inp.value}" tidak dikenal. Tulis seperti 08:05 atau 17:30.`; err.hidden = false; return; }
          inp.classList.remove('salah'); err.hidden = true; inp.value = v; set(k, v);
        };
        td(inp);
      });
      tdL = td(teksLembur(cur), 'num');
      isiPlaceholder(); tandai();
      const c = Object.assign(document.createElement('input'), { value: a.catatan || '', maxLength: 300, placeholder: 'mis. setengah hari' }); c.setAttribute('aria-label', 'Catatan ' + a.tanggal);
      c.onchange = () => set('catatan', c.value.trim()); td(c);
      tb.tBodies[0].appendChild(tr);
    });
    wrap.innerHTML = '';
    if (!data.length) wrap.appendChild(Object.assign(document.createElement('p'), { className: 'hint', textContent: 'Belum ada data absen di rentang ini.' }));
    else wrap.appendChild(tb);
  }

  simpan.onclick = async () => {
    if (!ubah.size) return;
    if (dlg.querySelector('input.fp-jam.salah')) { err.textContent = 'Masih ada jam yang salah tulis (kotak merah).'; err.hidden = false; return; }
    simpan.disabled = true; simpan.textContent = 'Menyimpan…';
    let gagal = '';
    for (const [id, c] of ubah) {
      const a = data.find((x) => x.id === id); if (!a) continue;
      const patch = {};
      if ('status' in c) patch.status = c.status;
      if ('setengah_hari' in c) patch.setengah_hari = c.setengah_hari;
      for (const [k] of FP_KOLOM) if (k in c) patch[k] = fpISO(a.tanggal, c[k]);
      if ('fp_masuk' in c) patch.masuk = patch.fp_masuk;
      if ('fp_pulang' in c) patch.pulang = patch.fp_pulang;
      if ('catatan' in c) patch.catatan = c.catatan || null;
      const jamDiubah = FP_KOLOM.some(([k]) => k in c);
      if (!('catatan' in c) && jamDiubah && !/diedit/i.test(a.catatan || '')) patch.catatan = ((a.catatan ? a.catatan + ' · ' : '') + 'diedit').slice(0, 300);
      const { error } = await Team.from('oa_absen').update(patch).eq('id', id);
      if (error) { gagal = /fp_(istirahat|kembali)/.test(error.message || '') ? 'Kolom jam istirahat belum ada di database. Jalankan supabase/absen-istirahat.sql.' : Team.friendly(error); break; }
    }
    simpan.textContent = 'Simpan perubahan';
    if (gagal) { err.textContent = gagal; err.hidden = false; simpan.disabled = false; return; }
    await tampil();
    info.textContent = 'Tersimpan. ' + info.textContent;
    if (typeof renderHRD === 'function' && Team.isManager) renderHRD(true);
  };
  muat.onclick = tampil;
  tutup.onclick = () => dlg.close();
  dlg.showModal();
  await tampil();
}
