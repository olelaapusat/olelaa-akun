/* ---------- Strategi (khusus Owner): PESTEL, Five Forces, VRIO, SWOT, strategi silang, prioritas ----------
   Disimpan per bulan di tabel oa_strategi (RLS: hanya Owner). Bisa diubah langsung di tabel; "Buat bulan ini"
   menyalin isi bulan terakhir supaya cukup diperbarui, tidak mulai dari nol. */
const ST = { tab: 'swot', periode: null, data: null, loading: false, edit: null };

const ST_JENIS = [
  ['swot', 'SWOT'],
  ['tows', 'Strategi silang'],
  ['prioritas', 'Prioritas 90 hari'],
  ['pestel', 'PESTEL'],
  ['lima', 'Five Forces'],
  ['vrio', 'VRIO']
];
const ST_KOLOM = {
  pestel: [['faktor', 'Faktor', 'pilih', ['Politik', 'Ekonomi', 'Sosial', 'Teknologi', 'Lingkungan', 'Hukum']], ['level', 'Dampak', 'pilih', ['merah', 'oranye', 'kuning', 'hijau']], ['temuan', 'Yang terjadi'], ['dampak', 'Dampak ke Olelaa'], ['tindakan', 'Jadi Olelaa harus apa']],
  lima: [['gaya', 'Tekanan', 'pilih', ['Pesaing', 'Pemain baru', 'Pembeli', 'Supplier', 'Produk pengganti', 'Marketplace']], ['kekuatan', 'Kekuatan', 'pilih', ['merah', 'oranye', 'kuning', 'hijau']], ['bukti', 'Bukti / data'], ['artinya', 'Artinya untuk Olelaa']],
  vrio: [['senjata', 'Senjata'], ['v', 'Berharga?'], ['r', 'Langka?'], ['i', 'Susah ditiru?'], ['o', 'Sudah dipakai?'], ['hasil', 'Hasil', 'pilih', ['Kelemahan', 'Setara', 'Setara (bisa jadi jebakan)', 'Unggul sementara', 'Unggul tapi belum dipakai', 'Unggul tahan lama']]],
  swot: [['bagian', 'Bagian', 'pilih', ['kekuatan', 'kelemahan', 'peluang', 'ancaman']], ['isi', 'Isi']],
  tows: [['pasangan', 'Pasangan', 'pilih', ['Kekuatan + Peluang (serang)', 'Kelemahan + Peluang (perbaiki)', 'Kekuatan + Ancaman (bertahan)', 'Kelemahan + Ancaman (jangan terjebak)']], ['strategi', 'Strategi']],
  prioritas: [['prioritas', 'Prioritas'], ['ukuran', 'Diukur dengan'], ['target', 'Target'], ['pic', 'PIC']]
};
const ST_PENJELASAN = {
  pestel: 'Cek "cuaca" di luar toko: Politik, Ekonomi, Sosial, Teknologi, Lingkungan, Hukum. Tiap temuan harus diakhiri "jadi Olelaa harus apa".',
  lima: 'Lima "tangan" yang berebut kue untung: pesaing, pemain baru, pembeli, supplier, produk pengganti (plus marketplace).',
  vrio: 'Uji senjata Olelaa: berharga, langka, susah ditiru, dan sudah benar-benar dipakai. Lolos semua = keunggulan tahan lama.',
  swot: 'Rangkuman: kekuatan & kelemahan (dalam, bisa kita atur), peluang & ancaman (luar, tidak bisa kita atur).',
  tows: 'Empat kotak SWOT dipasangkan supaya keluar tindakan.',
  prioritas: '3 prioritas 90 hari dari SWOT, masing-masing dengan ukuran dan target.'
};
const ST_WARNA = { merah: '🔴 tinggi', oranye: '🟠 sedang-tinggi', kuning: '🟡 sedang', hijau: '🟢 peluang' };
const ST_SWOT = [['kekuatan', '💪 Kekuatan', 'dalam'], ['kelemahan', '⚠️ Kelemahan', 'dalam'], ['peluang', '🌱 Peluang', 'luar'], ['ancaman', '🌪️ Ancaman', 'luar']];

const stBox = () => $('#strategi');
const stBulanIni = () => { const d = new Date(Date.now() + 7 * 3600e3); return d.toISOString().slice(0, 7); };
const stNamaBulan = (p) => new Date(p + '-01T12:00:00').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });

function stToast(m, ok) {
  const box = stBox(); if (!box) return;
  let t = box.querySelector('.pj-toast');
  if (!t) { t = node('p', 'pj-toast'); t.setAttribute('role', 'status'); box.prepend(t); }
  t.className = 'pj-toast ' + (ok ? 'ok' : 'form-err'); t.textContent = m;
  clearTimeout(stToast.t); stToast.t = setTimeout(() => t.remove(), 5000);
}

function stAkses() {
  const btn = $('#viewStrategi');
  const boleh = Team.connected && Team.isOwner;
  if (btn) btn.hidden = !boleh;
  if (!boleh && document.body.dataset.view === 'strategi') applyView('harian');
  if (boleh && document.body.dataset.view === 'strategi') stLoad(true);
}

async function stLoad(force) {
  if (!Team.connected || !Team.isOwner) { stRender(); return; }
  if (ST.loading || (!force && ST.data)) { stRender(); return; }
  ST.loading = true;
  const { data, error } = await Team.from('oa_strategi').select('*').order('periode', { ascending: false }).limit(240);
  ST.loading = false;
  if (error) ST.data = { error: /oa_strategi|does not exist|schema cache/i.test(error.message || '') ? 'Tabel Strategi belum ada di Supabase (strategi-ulasan.sql).' : Team.friendly(error) };
  else {
    ST.data = { rows: data || [] };
    const per = [...new Set(ST.data.rows.map((r) => r.periode))];
    if (!ST.periode || !per.includes(ST.periode)) ST.periode = per[0] || null;
  }
  stRender();
}

const stBaris = (jenis) => ST.data?.rows?.find((r) => r.periode === ST.periode && r.jenis === jenis) || null;

function stRender() {
  const box = stBox(); if (!box) return;
  if (document.body.dataset.view !== 'strategi') return;
  const keep = box.querySelector('.pj-toast');
  box.innerHTML = '';
  if (keep) box.appendChild(keep);
  if (!Team.connected) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Hubungkan Mode tim dulu</b>Strategi disimpan lewat Supabase. Klik "Tim" di atas lalu login.'; return; }
  if (!Team.isOwner) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Khusus Owner</b>Halaman ini hanya untuk Owner.'; return; }
  if (!ST.data) { box.appendChild(node('p', 'team-sum', 'Memuat strategi...')); if (!ST.loading) stLoad(true); return; }
  if (ST.data.error) { const e = node('div', 'empty'); e.appendChild(node('b', '', 'Strategi belum bisa dimuat')); e.append(ST.data.error); box.appendChild(e); return; }

  const head = node('div', 'st-head');
  head.appendChild(node('h2', '', 'Strategi Olelaa'));
  const per = [...new Set(ST.data.rows.map((r) => r.periode))];
  if (per.length) {
    const sel = node('select'); sel.setAttribute('aria-label', 'Periode');
    per.forEach((p) => { const o = node('option', '', stNamaBulan(p)); o.value = p; o.selected = p === ST.periode; sel.appendChild(o); });
    sel.onchange = () => { ST.periode = sel.value; ST.edit = null; stRender(); };
    head.appendChild(sel);
  }
  const bulan = stBulanIni();
  if (!per.includes(bulan)) {
    const b = node('button', 'ghost sm', per.length ? `Buat ${stNamaBulan(bulan)} (salin dari ${stNamaBulan(per[0])})` : `Mulai ${stNamaBulan(bulan)}`);
    b.type = 'button'; b.onclick = () => stBuatBulan(bulan, per[0]);
    head.appendChild(b);
  }
  box.appendChild(head);
  box.appendChild(node('p', 'team-sum', 'Diperbarui tiap bulan. Ini peta arah bisnis: dari kondisi di luar (PESTEL, Five Forces), senjata kita (VRIO), dirangkum di SWOT, lalu jadi strategi dan 3 prioritas.'));

  const seg = node('div', 'seg hj-seg');
  ST_JENIS.forEach(([k, t]) => {
    const b = node('button', k === ST.tab ? 'on' : '', t); b.type = 'button'; b.setAttribute('aria-pressed', k === ST.tab);
    b.onclick = () => { ST.tab = k; ST.edit = null; stRender(); };
    seg.appendChild(b);
  });
  box.appendChild(seg);
  if (!ST.periode) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Belum ada isi</b>Klik "Mulai" di atas untuk membuat strategi bulan ini.'; return; }
  box.appendChild(node('p', 'muted st-jelas', ST_PENJELASAN[ST.tab]));
  if (ST.edit === ST.tab) stFormUbah(box, ST.tab); else stTampil(box, ST.tab);
}

function stTampil(box, jenis) {
  const r = stBaris(jenis), rows = r?.baris || [];
  const aksi = node('div', 'st-aksi');
  const ub = node('button', 'ghost sm', rows.length ? 'Ubah' : 'Isi'); ub.type = 'button';
  ub.onclick = () => { ST.edit = jenis; stRender(); };
  aksi.appendChild(ub);
  if (r?.updated_at) aksi.appendChild(node('small', 'muted', 'Terakhir diubah ' + new Date(r.updated_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })));
  box.appendChild(aksi);
  if (!rows.length) { box.appendChild(node('div', 'empty')).innerHTML = '<b>Belum diisi</b>Klik "Isi" untuk menambah baris.'; }
  else if (jenis === 'swot') {
    const g = node('div', 'st-swot');
    ST_SWOT.forEach(([k, t, sisi]) => {
      const kotak = node('div', 'st-kotak st-' + k);
      const h = node('h3', '', t); h.appendChild(node('small', '', sisi === 'dalam' ? ' (dari dalam)' : ' (dari luar)'));
      kotak.appendChild(h);
      const ul = node('ul');
      rows.filter((x) => x.bagian === k).forEach((x) => ul.appendChild(node('li', '', x.isi)));
      if (!ul.children.length) ul.appendChild(node('li', 'muted', 'Belum ada.'));
      kotak.appendChild(ul); g.appendChild(kotak);
    });
    box.appendChild(g);
  } else {
    const kol = ST_KOLOM[jenis];
    box.appendChild(stTabel(kol.map((k) => k[1]), rows, (x) => kol.map(([k]) => (k === 'level' || k === 'kekuatan') ? (ST_WARNA[x[k]] || x[k]) : x[k])));
  }
  if (r?.catatan) { const c = node('div', 'st-catatan'); c.appendChild(node('b', '', 'Kesimpulan: ')); c.append(r.catatan); box.appendChild(c); }
}

function stTabel(kolom, rows, isi) {
  const w = node('div', 'tbl-wrap'), t = node('table', 'tbl st-tbl'), th = node('thead'), tr = node('tr');
  kolom.forEach((k) => tr.appendChild(node('th', '', k))); th.appendChild(tr); t.appendChild(th);
  const tb = node('tbody');
  rows.forEach((r) => { const x = node('tr'); isi(r).forEach((v) => x.appendChild(node('td', '', v ?? '-'))); tb.appendChild(x); });
  t.appendChild(tb); w.appendChild(t); return w;
}

function stFormUbah(box, jenis) {
  const r = stBaris(jenis), kol = ST_KOLOM[jenis];
  const rows = (r?.baris || []).map((x) => ({ ...x }));
  const form = node('form', 'st-form');
  const tb = node('div', 'st-baris-list');
  const tambahBaris = (x = {}) => {
    const b = node('div', 'st-baris');
    kol.forEach(([k, label, tipe, pilihan]) => {
      const lab = node('label', 'st-sel'); lab.appendChild(node('span', '', label));
      let inp;
      if (tipe === 'pilih') {
        inp = node('select');
        const opsi = [...new Set([...(pilihan || []), ...(x[k] && !pilihan.includes(x[k]) ? [x[k]] : [])])];
        opsi.forEach((p) => { const o = node('option', '', ST_WARNA[p] || p); o.value = p; o.selected = x[k] === p; inp.appendChild(o); });
      } else { inp = node('textarea'); inp.rows = 2; inp.maxLength = 600; inp.value = x[k] || ''; }
      inp.dataset.k = k; lab.appendChild(inp); b.appendChild(lab);
    });
    const hapus = node('button', 'ghost sm st-hapus', 'Hapus baris'); hapus.type = 'button';
    hapus.onclick = () => b.remove();
    b.appendChild(hapus);
    tb.appendChild(b);
  };
  rows.forEach(tambahBaris);
  if (!rows.length) tambahBaris();
  form.appendChild(tb);
  const tambah = node('button', 'ghost sm', '+ Tambah baris'); tambah.type = 'button';
  tambah.onclick = () => { if (tb.children.length >= 60) return stToast('Maksimal 60 baris.'); tambahBaris(); };
  form.appendChild(tambah);
  const cl = node('label', 'st-sel st-kesimpulan'); cl.appendChild(node('span', '', 'Kesimpulan (boleh kosong)'));
  const ct = node('textarea'); ct.rows = 2; ct.maxLength = 4000; ct.value = r?.catatan || ''; cl.appendChild(ct); form.appendChild(cl);
  const aksi = node('div', 'st-aksi');
  const simpan = node('button', 'primary sm', 'Simpan'); simpan.type = 'submit';
  const batal = node('button', 'ghost sm', 'Batal'); batal.type = 'button';
  batal.onclick = () => { ST.edit = null; stRender(); };
  aksi.append(simpan, batal); form.appendChild(aksi);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const baris = [...tb.querySelectorAll('.st-baris')].map((b) => {
      const o = {}; b.querySelectorAll('[data-k]').forEach((i) => { o[i.dataset.k] = i.value.trim(); }); return o;
    }).filter((o) => kol.some(([k, , tipe]) => tipe !== 'pilih' && o[k]));
    simpan.disabled = true;
    const { error } = await Team.from('oa_strategi').upsert({ periode: ST.periode, jenis, baris, catatan: ct.value.trim() || null, updated_at: new Date().toISOString() });
    simpan.disabled = false;
    if (error) return stToast(Team.friendly(error));
    ST.edit = null; stToast('Tersimpan.', true); await stLoad(true);
  };
  box.appendChild(form);
}

async function stBuatBulan(bulan, dari) {
  const src = (ST.data?.rows || []).filter((r) => r.periode === dari);
  const isi = src.length ? src.map((r) => ({ periode: bulan, jenis: r.jenis, baris: r.baris, catatan: r.catatan }))
    : ST_JENIS.map(([j]) => ({ periode: bulan, jenis: j, baris: [], catatan: null }));
  const { error } = await Team.from('oa_strategi').insert(isi);
  if (error) return stToast(Team.friendly(error));
  ST.periode = bulan; stToast(`${stNamaBulan(bulan)} dibuat${src.length ? ', tinggal diperbarui' : ''}.`, true); stLoad(true);
}

$('#viewSeg').addEventListener('click', (e) => { if (e.target.closest('[data-v="strategi"]')) stLoad(true); });
