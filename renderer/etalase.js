/* ---------- Tugas update etalase ----------
   Owner/Ketua menambah tugas: akun toko + gambar etalase yang diinginkan + catatan.
   Tugas muncul di Tugas harian petugasnya (default Diyan), lengkap dengan gambar dan tombol buka akun.
   Gambar disimpan di bucket oa-bahan (folder etalase/). */
const ET = { data: null, at: 0, muat: false, besar: null, form: { gambar: [] } };

async function etLoad(force) {
  if (!Team.connected) return;
  if (ET.muat || (!force && ET.data && Date.now() - ET.at < 20000)) return;
  ET.muat = true;
  const { data, error } = await Team.from('oa_tugas_etalase').select('*').order('created_at', { ascending: false }).limit(300);
  ET.muat = false; ET.at = Date.now();
  ET.data = error ? { error: /oa_tugas_etalase|does not exist|schema cache/i.test(error.message || '') ? 'Tabel tugas etalase belum ada di Supabase.' : Team.friendly(error) } : data || [];
  if (Array.isArray(ET.data)) {
    const paths = ET.data.flatMap((t) => (t.gambar || []).map((g) => g.path)).filter(Boolean);
    if (paths.length && typeof signedUrls === 'function') { try { await signedUrls(paths); } catch { /* gambar tidak wajib */ } }
  }
  if (typeof hjRender === 'function') hjRender();
}

const etUrl = (p) => (typeof bhUrl !== 'undefined' ? bhUrl.get(p)?.url : null) || '';
const etAkun = (nama) => (typeof semuaAkun !== 'undefined' ? semuaAkun : []).find((a) => (a.name || '').trim().toLowerCase() === String(nama || '').trim().toLowerCase());
const etTgl = (iso) => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });

function etGambar(t) {
  const wrap = node('div', 'et-gbr');
  (t.gambar || []).forEach((g) => {
    const u = etUrl(g.path);
    const b = node('button', 'et-thumb'); b.type = 'button'; b.title = 'Perbesar gambar';
    if (u) { const img = node('img'); img.src = u; img.alt = g.nama || 'Gambar etalase'; img.loading = 'lazy'; b.appendChild(img); }
    else b.textContent = 'gambar';
    b.onclick = () => { ET.besar = ET.besar === g.path ? null : g.path; hjRender(); };
    wrap.appendChild(b);
  });
  return wrap;
}

function etKartu(t, kelola) {
  const li = node('li', 'hj-item et-item' + (t.status === 'selesai' ? ' ok' : ''));
  const row = node('div', 'hj-row');
  const tx = node('div', 'hj-tx');
  const t1 = node('div', 'hj-t1');
  t1.appendChild(node('span', 'hj-jam', t.platform ? `${t.akun_nama} · ${t.platform}` : t.akun_nama));
  t1.appendChild(node('b', '', t.judul));
  tx.appendChild(t1);
  const ket = [`dari ${etTgl(t.created_at)}`];
  if (kelola) ket.push('untuk ' + (Team.staff.get(t.staff_id)?.nama || 'staf'));
  if (t.status === 'dikerjakan') ket.push('sedang dikerjakan');
  if (t.status === 'selesai') ket.push(`selesai ${etTgl(t.selesai_at)}${t.selesai_oleh ? ' oleh ' + t.selesai_oleh : ''}`);
  tx.appendChild(node('small', '', ket.join(' · ')));
  row.appendChild(tx);
  const a = etAkun(t.akun_nama);
  if (a && t.status !== 'selesai') {
    const bk = node('button', 'ghost sm', 'Buka akun'); bk.type = 'button';
    bk.onclick = () => openAcc(a);
    row.appendChild(bk);
  }
  if (!kelola && t.status === 'baru') {
    const mulai = node('button', 'ghost sm', 'Mulai'); mulai.type = 'button';
    mulai.onclick = () => etUbah(t, { status: 'dikerjakan' }, mulai);
    row.appendChild(mulai);
  }
  if (t.status !== 'selesai') {
    const sel = node('button', 'primary sm', 'Selesai'); sel.type = 'button';
    sel.onclick = () => {
      const hasil = li.querySelector('.hj-cat')?.value.trim() || null;
      etUbah(t, { status: 'selesai', hasil, selesai_at: new Date().toISOString(), selesai_oleh: Team.staff.get(HJ_PETUGAS())?.nama || Team.profile?.nama || null }, sel);
    };
    row.appendChild(sel);
  } else if (kelola || t.staff_id === HJ_PETUGAS()) {
    const ul = node('button', 'ghost sm', 'Buka lagi'); ul.type = 'button';
    ul.onclick = () => etUbah(t, { status: 'baru', selesai_at: null, selesai_oleh: null }, ul);
    row.appendChild(ul);
  }
  if (kelola && Team.isManager) {
    const del = node('button', 'ghost sm danger', 'Hapus'); del.type = 'button';
    del.onclick = async () => {
      if (!confirm(`Hapus tugas etalase "${t.judul}"?`)) return;
      del.disabled = true;
      const { error } = await Team.from('oa_tugas_etalase').delete().eq('id', t.id);
      if (error) { del.disabled = false; return hjToast(Team.friendly(error)); }
      const paths = (t.gambar || []).map((g) => g.path).filter(Boolean);
      if (paths.length) await Team.storage('oa-bahan').remove(paths);
      ET.data = ET.data.filter((x) => x.id !== t.id); hjRender();
    };
    row.appendChild(del);
  }
  li.appendChild(row);
  if (t.catatan) li.appendChild(node('p', 'et-cat', t.catatan));
  if ((t.gambar || []).length) li.appendChild(etGambar(t));
  const besar = (t.gambar || []).find((g) => g.path === ET.besar);
  if (besar && etUrl(besar.path)) { const img = node('img', 'et-besar'); img.src = etUrl(besar.path); img.alt = besar.nama || 'Gambar etalase'; li.appendChild(img); }
  if (t.status === 'selesai' && t.hasil) li.appendChild(node('p', 'et-cat', 'Catatan petugas: ' + t.hasil));
  if (!kelola && t.status !== 'selesai') {
    const cat = node('input', 'hj-cat'); cat.placeholder = 'Catatan / kendala (opsional), diisi sebelum klik Selesai'; cat.maxLength = 500;
    li.appendChild(cat);
  }
  return li;
}

async function etUbah(t, isi, btn) {
  if (btn) btn.disabled = true;
  const { data, error } = await Team.from('oa_tugas_etalase').update({ ...isi, updated_at: new Date().toISOString() }).eq('id', t.id).select().single();
  if (btn) btn.disabled = false;
  if (error) return hjToast(Team.friendly(error));
  ET.data = ET.data.map((x) => (x.id === t.id ? data : x));
  hjRender();
}

// Di Tugas harian petugas: tugas etalase yang belum selesai + yang selesai hari ini
function etPanelPetugas(box, uid) {
  if (!ET.data) { etLoad(); return; }
  if (!Array.isArray(ET.data)) return;
  const hari = hjTgl(new Date());
  const list = ET.data.filter((t) => t.staff_id === uid && (t.status !== 'selesai' || (t.selesai_at && hjTgl(new Date(t.selesai_at)) === hari)));
  if (!list.length && !ET.data.some((t) => t.staff_id === uid)) return;
  const sec = node('section', 'et-sec');
  const sisa = list.filter((t) => t.status !== 'selesai').length;
  sec.appendChild(node('h3', 'kp-h', `Tugas update etalase${sisa ? ` (${sisa} belum selesai)` : ''}`));
  if (!list.length) sec.appendChild(node('p', 'team-sum', 'Tidak ada tugas etalase hari ini.'));
  else {
    sec.appendChild(node('p', 'team-sum', 'Samakan etalase di akun yang tertulis dengan gambar dari Owner. Klik gambar untuk memperbesar.'));
    const ul = node('ul', 'hj-list');
    list.sort((a, b) => (a.status === 'selesai') - (b.status === 'selesai') || a.created_at.localeCompare(b.created_at)).forEach((t) => ul.appendChild(etKartu(t, false)));
    sec.appendChild(ul);
  }
  box.appendChild(sec);
}

// Tab "Tugas etalase" (Owner/Ketua): tambah tugas + daftar semua
function etTabKelola(box) {
  if (!ET.data) { box.appendChild(node('p', 'team-sum', 'Memuat tugas etalase…')); etLoad(); return; }
  if (!Array.isArray(ET.data)) { box.appendChild(node('p', 'form-err', ET.data.error)); return; }
  const f = node('form', 'hj-form kp-form et-form'); f.noValidate = true;
  f.appendChild(node('h3', 'kp-h', 'Tambah tugas update etalase'));
  const fld = (label, el) => { const l = node('label', 'kp-f'); l.appendChild(node('span', '', label)); l.appendChild(el); f.appendChild(l); return el; };
  const staf = node('select'); staf.name = 'staf';
  const pilihan = [...Team.staff.values()].filter((s) => s.nama && s.peran !== 'owner').sort((a, b) => a.nama.localeCompare(b.nama));
  pilihan.forEach((s) => staf.appendChild(new Option(s.nama, s.user_id)));
  const diyan = pilihan.find((s) => /diyan/i.test(s.nama));
  if (diyan) staf.value = diyan.user_id;
  fld('Untuk', staf);
  const akun = node('input'); akun.name = 'akun'; akun.maxLength = 120; akun.setAttribute('list', 'etAkunList'); akun.placeholder = 'Nama akun toko, mis. Shopee Bintang';
  const dl = node('datalist'); dl.id = 'etAkunList';
  [...new Set((typeof semuaAkun !== 'undefined' ? semuaAkun : []).map((a) => a.name).filter(Boolean))].sort().forEach((n) => dl.appendChild(new Option(n)));
  f.appendChild(dl);
  fld('Akun yang etalasenya diupdate', akun);
  const plat = node('select'); plat.name = 'plat';
  ['', 'Shopee', 'TikTok Shop', 'TikTok', 'Lazada', 'Tokopedia', 'Facebook', 'Instagram', 'Web'].forEach((p) => plat.appendChild(new Option(p || 'Platform (opsional)', p)));
  fld('Platform', plat);
  const judul = node('input'); judul.name = 'judul'; judul.maxLength = 200; judul.placeholder = 'mis. Ganti urutan etalase: wallfoam 3D paling atas';
  fld('Yang harus dikerjakan', judul);
  const cat = node('textarea'); cat.name = 'cat'; cat.rows = 3; cat.maxLength = 1000; cat.placeholder = 'Rincian (opsional): produk mana, foto sampul, nama etalase, dll.';
  fld('Catatan', cat);
  const file = node('input'); file.type = 'file'; file.accept = 'image/*'; file.multiple = true;
  fld('Gambar etalase (boleh lebih dari 1)', file);
  const err = node('p', 'form-err'); err.hidden = true; f.appendChild(err);
  const aksi = node('div', 'kp-aksi');
  const simpan = node('button', 'primary sm', 'Kirim tugas'); simpan.type = 'submit';
  aksi.appendChild(simpan); f.appendChild(aksi);
  f.onsubmit = async (e) => {
    e.preventDefault(); err.hidden = true;
    if (!akun.value.trim() || !judul.value.trim()) { err.textContent = 'Isi nama akun dan yang harus dikerjakan.'; err.hidden = false; return; }
    const files = [...(file.files || [])].filter((x) => x.type.startsWith('image/'));
    if (files.some((x) => x.size > 15 * 1024 * 1024)) { err.textContent = 'Gambar maksimal 15 MB per file.'; err.hidden = false; return; }
    simpan.disabled = true; simpan.textContent = files.length ? 'Mengunggah gambar…' : 'Menyimpan…';
    const gambar = [];
    for (const x of files) {
      const safe = x.name.normalize('NFKD').replace(/[^\w.\-]+/g, '_').slice(-80) || 'gambar';
      const path0 = `etalase/${Team.uid}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safe}`;
      const up = await Team.unggahTahan('oa-bahan', path0, x);
      const path = up.data?.path || path0;
      if (up.error) { simpan.disabled = false; simpan.textContent = 'Kirim tugas'; err.textContent = `${x.name}: gagal diunggah, cek internet lalu coba lagi.`; err.hidden = false; if (gambar.length) await Team.storage('oa-bahan').remove(gambar.map((g) => g.path)); return; }
      gambar.push({ path, nama: x.name.slice(0, 120) });
    }
    const { data, error } = await Team.from('oa_tugas_etalase').insert({
      staff_id: staf.value, akun_nama: akun.value.trim(), platform: plat.value || null, judul: judul.value.trim(), catatan: cat.value.trim() || null, gambar, dibuat_oleh: Team.uid
    }).select().single();
    simpan.disabled = false; simpan.textContent = 'Kirim tugas';
    if (error) { if (gambar.length) await Team.storage('oa-bahan').remove(gambar.map((g) => g.path)); err.textContent = Team.friendly(error); err.hidden = false; return; }
    ET.data.unshift(data);
    if (gambar.length && typeof signedUrls === 'function') { try { await signedUrls(gambar.map((g) => g.path)); } catch { /* */ } }
    hjToast(`Tugas etalase terkirim ke ${Team.staff.get(staf.value)?.nama || 'staf'}.`);
    hjRender();
  };
  box.appendChild(f);

  const buka = ET.data.filter((t) => t.status !== 'selesai'), beres = ET.data.filter((t) => t.status === 'selesai').slice(0, 20);
  box.appendChild(node('h3', 'kp-h', `Belum selesai (${buka.length})`));
  if (!buka.length) box.appendChild(node('p', 'team-sum', 'Semua tugas etalase sudah selesai.'));
  else { const ul = node('ul', 'hj-list'); buka.forEach((t) => ul.appendChild(etKartu(t, true))); box.appendChild(ul); }
  if (beres.length) {
    box.appendChild(node('h3', 'kp-h', 'Selesai terakhir'));
    const ul = node('ul', 'hj-list'); beres.forEach((t) => ul.appendChild(etKartu(t, true))); box.appendChild(ul);
  }
}

setInterval(() => { if (Team.connected && document.body.dataset.view === 'harian') etLoad(); }, 60000);
