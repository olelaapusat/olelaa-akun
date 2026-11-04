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
  const waktu = new Date(y, mo - 1, d, h, mi, s);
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
async function fpBacaFile(file) {
  if (/\.(xlsx?|xlsm)$/i.test(file.name)) {
    await fpMuatXlsx();
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    return wb.SheetNames.flatMap((n) => fpParseText(XLSX.utils.sheet_to_csv(wb.Sheets[n], { FS: '\t', dateNF: 'yyyy-mm-dd hh:mm:ss' })));
  }
  return fpParseText(await file.text());
}

// per ID per hari: scan pertama = masuk, scan terakhir = pulang
function fpKelompok(rows) {
  const m = new Map();
  rows.forEach((r) => {
    const k = r.id + '|' + r.tgl;
    const g = m.get(k) || { id: r.id, tgl: r.tgl, masuk: r.waktu, pulang: r.waktu, n: 0 };
    if (r.waktu < g.masuk) g.masuk = r.waktu;
    if (r.waktu > g.pulang) g.pulang = r.waktu;
    g.n++; m.set(k, g);
  });
  return [...m.values()].map((g) => ({ ...g, pulang: g.pulang - g.masuk >= 60000 ? g.pulang : null }));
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
    const last = g[g.length - 1], jam = (d) => d ? d.toTimeString().slice(0, 5) : '-';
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
    alert(`Selesai: ${r.n} hari kehadiran tersimpan.${r.lewat ? ` ${r.lewat} hari dilewati karena sudah tercatat izin/sakit/cuti/libur.` : ''}`);
    if (typeof renderHRD === 'function') renderHRD(true);
  };
  row.append(batal, ok); dlg.appendChild(row);
  dlg.showModal();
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
      catatan: (/fingerprint/i.test(cat) ? cat : (cat ? cat + ' · ' : '') + 'fingerprint').slice(0, 300) });
  });
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await Team.from('oa_absen').upsert(rows.slice(i, i + 500), { onConflict: 'staff_id,tanggal' });
    if (error) return { error: /fp_(masuk|pulang)/.test(error.message || '') ? 'Kolom jam fingerprint belum ada. Jalankan ulang mode-tim.sql terbaru (versi 16) di Supabase.' : Team.friendly(error) };
  }
  return { n: rows.length, lewat };
}
