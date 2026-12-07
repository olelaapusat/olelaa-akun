/*
  Laporan konten (tab di Konten):
  - Checklist: staff (mis. Cici, Arsyil) melapor konten yang sudah dibuat/diposting + link-nya.
  - Video naik: Dillah melapor video yang DIA upload dan views-nya sedang naik (link + views), supaya Owner
    tidak perlu mengecek satu per satu akun yang dipegang Dillah.
  - Referensi: Owner mengirim contoh konten (link) untuk ditiru tim, bisa untuk semua atau satu orang.
  - Semua anggota bisa menyalin link (untuk dibagikan / dijadikan iklan). Owner & Ketua menandai "sudah dicek".
  - Ringkasan otomatis dari Claude ada di Kompetitor > Catatan Claude (agen terjadwal membaca tabel ini).
*/
const LK = { data: null, loading: false, at: 0, rentang: 'hari', jenis: 'semua', orang: 'semua', form: null };
const LK_VIRAL_MIN = 10000;

const lkTglLokal = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const lkAngka = (n) => (n == null ? '-' : Number(n).toLocaleString('id-ID'));
const lkPendek = (u) => String(u).replace(/^https?:\/\/(www\.)?/, '').slice(0, 42) + (String(u).length > 50 ? '…' : '');

async function lkLoad(force) {
  if (!Team.connected) { LK.data = { error: 'Hubungkan Mode tim dulu.' }; paintLapor(); return; }
  if (LK.loading || (!force && LK.data && Date.now() - LK.at < 30000)) { paintLapor(); return; }
  LK.loading = true;
  try {
    const dari = new Date(); dari.setDate(dari.getDate() - 60);
    const { data, error } = await Team.from('oa_lapor_konten').select('*').gte('tanggal', lkTglLokal(dari))
      .order('tanggal', { ascending: false }).order('created_at', { ascending: false }).limit(2000);
    LK.data = error ? { error: Team.friendly(error) } : { rows: data || [] };
    LK.at = Date.now();
  } finally { LK.loading = false; }
  paintLapor();
}

function lkToast(m, ok) {
  const box = $('#kLapor'); if (!box) return;
  let t = box.querySelector('.pj-toast');
  if (!t) { t = node('p', 'pj-toast'); t.setAttribute('role', 'status'); box.prepend(t); }
  t.className = 'pj-toast ' + (ok ? 'ok' : 'form-err'); t.textContent = m;
  clearTimeout(lkToast.t); lkToast.t = setTimeout(() => t.remove(), 4000);
}

async function lkSalin(teks, pesan) {
  try { await navigator.clipboard.writeText(teks); lkToast(pesan || 'Link tersalin.', true); }
  catch { lkToast('Gagal menyalin. Coba lagi.'); }
}

function lkSaring(rows) {
  const hari = lkTglLokal(new Date());
  const mulai = new Date(); mulai.setDate(mulai.getDate() - (LK.rentang === '7' ? 6 : LK.rentang === '30' ? 29 : 0));
  const dari = LK.rentang === 'semua' ? '0000' : lkTglLokal(mulai);
  return rows.filter((r) => (LK.rentang === 'hari' ? r.tanggal === hari : r.tanggal >= dari)
    && (LK.jenis === 'semua' || r.jenis === LK.jenis)
    && (LK.orang === 'semua' || r.staff_id === LK.orang));
}

function lkTombolSeg(pilihan, nilai, onPilih, label) {
  const seg = node('div', 'seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', label);
  pilihan.forEach(([v, t]) => {
    const b = node('button', v === nilai ? 'on' : '', t); b.type = 'button'; b.setAttribute('aria-pressed', v === nilai);
    b.onclick = () => onPilih(v); seg.appendChild(b);
  });
  return seg;
}

function paintLapor() {
  const box = $('#kLapor'); if (!box || kState.tab !== 'lapor') return;
  box.innerHTML = '';
  if (!LK.data) { box.appendChild(node('p', 'team-sum', 'Memuat laporan konten...')); return; }
  if (LK.data.error) { const e = node('div', 'empty'); e.appendChild(node('b', '', 'Laporan konten belum bisa dimuat')); e.append(LK.data.error); box.appendChild(e); return; }
  const rows = LK.data.rows, hari = lkTglLokal(new Date()), mgr = Team.isManager;

  // ringkasan hari ini per orang (checklist)
  const hariIni = rows.filter((r) => r.tanggal === hari);
  const perOrang = new Map();
  hariIni.filter((r) => r.jenis !== 'referensi').forEach((r) => {
    const x = perOrang.get(r.staff_id) || { dibuat: 0, viral: 0 };
    x[r.jenis] += 1; perOrang.set(r.staff_id, x);
  });
  const sum = node('div', 'ps-sum' + (hariIni.length ? ' beres' : ' ada'));
  sum.appendChild(node('b', '', hariIni.length ? `Hari ini: ${hariIni.filter((r) => r.jenis === 'dibuat').length} konten dilaporkan, ${hariIni.filter((r) => r.jenis === 'viral').length} video views naik`
    : 'Hari ini belum ada laporan konten.'));
  if (perOrang.size) sum.appendChild(node('span', '', [...perOrang].map(([id, x]) => `${namaOrang(id)}: ${x.dibuat} konten${x.viral ? `, ${x.viral} video naik` : ''} ✓`).join('  ·  ')));
  const belumCek = rows.filter((r) => !r.dicek && r.jenis !== 'referensi').length;
  if (mgr && belumCek) sum.appendChild(node('span', '', `${belumCek} laporan belum kamu cek.`));
  box.appendChild(sum);

  // tombol lapor
  const bar = node('div', 'ps-bar');
  const b1 = node('button', 'primary sm', '+ Lapor konten dibuat'); b1.type = 'button';
  b1.onclick = () => { LK.form = { jenis: 'dibuat' }; paintLapor(); };
  const b2 = node('button', 'primary sm', '+ Video saya views naik'); b2.type = 'button';
  b2.title = 'Video yang kamu upload dan views-nya sedang naik';
  b2.onclick = () => { LK.form = { jenis: 'viral' }; paintLapor(); };
  bar.append(b1, b2);
  if (mgr) {
    const b3 = node('button', 'ghost sm', '+ Kirim referensi konten'); b3.type = 'button';
    b3.title = 'Contoh konten dari luar untuk ditiru tim';
    b3.onclick = () => { LK.form = { jenis: 'referensi' }; paintLapor(); };
    bar.appendChild(b3);
  }
  bar.appendChild(node('span', 'grow'));
  const muat = node('button', 'ghost sm', 'Muat ulang'); muat.type = 'button'; muat.onclick = () => lkLoad(true);
  bar.appendChild(muat);
  box.appendChild(bar);
  if (LK.form) box.appendChild(lkForm(LK.form));
  box.appendChild(lkReferensi(rows));

  // saringan
  const sar = node('div', 'ps-bar');
  sar.appendChild(lkTombolSeg([['hari', 'Hari ini'], ['7', '7 hari'], ['30', '30 hari'], ['semua', '60 hari']], LK.rentang, (v) => { LK.rentang = v; paintLapor(); }, 'Rentang tanggal'));
  sar.appendChild(lkTombolSeg([['semua', 'Semua'], ['dibuat', 'Konten dibuat'], ['viral', 'Video naik']], LK.jenis, (v) => { LK.jenis = v; paintLapor(); }, 'Jenis laporan'));
  const orang = node('select'); orang.setAttribute('aria-label', 'Saring orang');
  orang.appendChild(new Option('Semua orang', 'semua'));
  [...new Set(rows.map((r) => r.staff_id))].forEach((id) => orang.appendChild(new Option(namaOrang(id), id)));
  orang.value = LK.orang; orang.onchange = () => { LK.orang = orang.value; paintLapor(); };
  sar.appendChild(orang);
  box.appendChild(sar);

  const tampil = lkSaring(rows.filter((r) => r.jenis !== 'referensi'));
  if (!tampil.length) {
    box.appendChild(node('div', 'empty')).innerHTML = '<b>Belum ada laporan di rentang ini</b>Klik "+ Lapor konten dibuat" setiap selesai membuat/memposting konten, atau "+ Video saya views naik" kalau video yang kamu upload views-nya sedang naik.';
    return;
  }
  // salin semua link yang tampil (mis. untuk dikirim ke grup WA)
  const salinSemua = node('button', 'ghost sm', `Salin semua link (${tampil.length})`); salinSemua.type = 'button';
  salinSemua.onclick = () => lkSalin(tampil.map((r) => `${r.akun_nama || r.platform}${r.views != null ? ` (${lkAngka(r.views)} views)` : ''}: ${r.link}`).join('\n'), `${tampil.length} link tersalin. Tempel di WA.`);
  const atas = node('div', 'ps-bar'); atas.append(node('span', 'grow'), salinSemua); box.appendChild(atas);

  const urut = LK.jenis === 'viral' ? [...tampil].sort((a, b) => (b.views || 0) - (a.views || 0)) : tampil;
  const t = node('table', 'tbl ps-tbl');
  const hr = node('tr');
  ['Tanggal', 'Orang', 'Jenis', 'Akun', 'Link', 'Views', ''].forEach((h, i) => hr.appendChild(node('th', i === 5 ? 'num' : '', h)));
  t.appendChild(node('thead')).appendChild(hr);
  const tb = t.appendChild(node('tbody'));
  urut.forEach((r) => {
    const tr = node('tr');
    tr.appendChild(node('td', '', new Date(r.tanggal + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })));
    tr.appendChild(node('td', '', namaOrang(r.staff_id)));
    tr.appendChild(node('td', '', r.jenis === 'viral' ? 'Video naik' : 'Dibuat'));
    const tdA = node('td', 'ps-akun'); tdA.appendChild(node('b', '', r.akun_nama || '-')); tdA.appendChild(node('small', '', [r.platform, r.judul].filter(Boolean).join(' · '))); tr.appendChild(tdA);
    const tdL = node('td');
    const a = node('a', '', lkPendek(r.link)); a.href = r.link; a.target = '_blank'; a.rel = 'noopener'; a.title = r.link; tdL.appendChild(a);
    if (r.catatan) tdL.appendChild(node('small', 'muted', ' · ' + r.catatan));
    tr.appendChild(tdL);
    tr.appendChild(node('td', 'num' + (r.views >= LK_VIRAL_MIN ? ' lk-viral' : ''), lkAngka(r.views)));
    const tdB = node('td', 'lk-aksi');
    const salin = node('button', 'ghost sm', 'Salin link'); salin.type = 'button'; salin.onclick = () => lkSalin(r.link);
    tdB.appendChild(salin);
    if (mgr) {
      const cek = node('button', r.dicek ? 'ghost sm on' : 'ghost sm', r.dicek ? '✓ Dicek' : 'Tandai dicek'); cek.type = 'button';
      cek.setAttribute('aria-pressed', r.dicek);
      cek.onclick = async () => {
        cek.disabled = true;
        const { error } = await Team.from('oa_lapor_konten').update({ dicek: !r.dicek, dicek_oleh: r.dicek ? null : Team.uid }).eq('id', r.id);
        if (error) { lkToast(Team.friendly(error)); cek.disabled = false; return; }
        lkLoad(true);
      };
      tdB.appendChild(cek);
    } else if (r.dicek) tdB.appendChild(node('small', 'muted', '✓ dicek Owner'));
    if (r.staff_id === Team.uid) {
      const ubah = node('button', 'ghost sm', 'Ubah'); ubah.type = 'button';
      ubah.onclick = () => { LK.form = { ...r }; paintLapor(); $('#kLapor')?.scrollTo?.({ top: 0 }); };
      tdB.appendChild(ubah);
    }
    if ((r.staff_id === Team.uid && r.tanggal === hari) || mgr) {
      const hapus = node('button', 'ghost sm', 'Hapus'); hapus.type = 'button';
      hapus.onclick = async () => {
        if (!confirm('Hapus laporan ini?')) return;
        const { error } = await Team.from('oa_lapor_konten').delete().eq('id', r.id);
        if (error) { lkToast(Team.friendly(error)); return; }
        lkLoad(true);
      };
      tdB.appendChild(hapus);
    }
    tr.appendChild(tdB);
    tb.appendChild(tr);
  });
  const wrap = node('div', 'tbl-wrap'); wrap.appendChild(t); box.appendChild(wrap);
}

// Referensi konten dari Owner (30 hari terakhir): staff melihat yang untuk dia / semua tim
function lkReferensi(rows) {
  const ref = rows.filter((r) => r.jenis === 'referensi' && (Team.isManager || !r.untuk || r.untuk === Team.uid));
  const box = node('div', 'lk-ref');
  if (!ref.length) return box;
  box.appendChild(node('b', '', `Referensi konten dari Owner (${ref.length})`));
  ref.slice(0, 12).forEach((r) => {
    const row = node('div', 'lk-ref-baris');
    const kiri = node('div', 'lk-ref-isi');
    const a = node('a', '', r.judul || lkPendek(r.link)); a.href = r.link; a.target = '_blank'; a.rel = 'noopener'; a.title = r.link;
    kiri.appendChild(a);
    kiri.appendChild(node('small', 'muted', [new Date(r.tanggal + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }), r.platform,
      r.untuk ? 'untuk ' + namaOrang(r.untuk) : 'untuk semua'].filter(Boolean).join(' · ')));
    if (r.catatan) kiri.appendChild(node('span', '', 'Tiru: ' + r.catatan));
    row.appendChild(kiri);
    const salin = node('button', 'ghost sm', 'Salin link'); salin.type = 'button'; salin.onclick = () => lkSalin(r.link);
    row.appendChild(salin);
    if (Team.isManager) {
      const h = node('button', 'ghost sm', 'Hapus'); h.type = 'button';
      h.onclick = async () => { if (!confirm('Hapus referensi ini?')) return; const { error } = await Team.from('oa_lapor_konten').delete().eq('id', r.id); if (error) return lkToast(Team.friendly(error)); lkLoad(true); };
      row.appendChild(h);
    }
    box.appendChild(row);
  });
  return box;
}

function lkPlatformDariLink(u) {
  const h = (() => { try { return new URL(u).hostname; } catch { return ''; } })();
  return /tiktok/.test(h) ? 'TikTok' : /instagram/.test(h) ? 'Instagram' : /facebook|fb\./.test(h) ? 'Facebook'
    : /shopee/.test(h) ? 'Shopee' : /youtu/.test(h) ? 'YouTube' : 'Lainnya';
}
function lkForm(f) {
  const viral = f.jenis === 'viral', ref = f.jenis === 'referensi';
  const card = node('div', 'hj-form ps-form');
  card.appendChild(node('b', '', f.id ? 'Ubah' : ref ? 'Kirim referensi konten ke tim' : viral ? 'Video yang saya upload, views-nya naik' : 'Lapor konten yang sudah dibuat / diposting'));
  card.appendChild(node('small', 'muted', ref
    ? 'Cukup tempel link contoh kontennya dan tulis apa yang perlu ditiru: hook, angle, format, atau musiknya.'
    : viral
    ? 'Tempel link video yang KAMU upload dan views-nya sedang naik, isi views sekarang. Kalau views naik lagi, klik Ubah dan perbarui angkanya. Owner memakai daftar ini untuk memilih video yang dijadikan iklan.'
    : 'Tempel link postingan setiap selesai membuat konten. Ini jadi checklist harianmu, Owner mengeceknya di sini.'));
  const grid = node('div', 'lk-grid');
  const field = (label, el) => { const l = node('label'); l.append(label); l.appendChild(el); grid.appendChild(l); return el; };
  // Referensi: cukup link + yang perlu ditiru + untuk siapa (platform ditebak dari link)
  let plat = null, akun = null, views = null, judul = null;
  if (!ref) {
    plat = field('Platform', node('select'));
    K_PLATFORMS.forEach((p) => plat.appendChild(new Option(p, p)));
    plat.value = f.platform || 'TikTok';
    akun = field('Akun', node('input')); akun.value = f.akun_nama || ''; akun.placeholder = 'mis. Olela Interior';
    const dl = node('datalist'); dl.id = 'lkAkunList';
    [...new Set([...(typeof brandAccounts === 'function' ? brandAccounts().map((b) => b.nama) : []), ...(LK.data?.rows || []).map((r) => r.akun_nama).filter(Boolean)])]
      .sort().forEach((n) => dl.appendChild(new Option(n)));
    akun.setAttribute('list', 'lkAkunList'); card.appendChild(dl);
  }
  const link = field('Link postingan', node('input')); link.type = 'url'; link.value = f.link || ''; link.placeholder = 'https://www.tiktok.com/@akun/video/...';
  if (!ref) {
    views = field(viral ? 'Views sekarang' : 'Views (kalau sudah ada)', node('input'));
    views.type = 'number'; views.min = '0'; views.value = f.views ?? ''; views.placeholder = viral ? 'mis. 25000' : 'opsional';
    judul = field('Judul / hook singkat', node('input')); judul.value = f.judul || ''; judul.maxLength = 200; judul.placeholder = 'opsional';
  }
  const cat = field(ref ? 'Yang perlu ditiru' : 'Catatan', node('input')); cat.value = f.catatan || ''; cat.maxLength = 300;
  cat.placeholder = ref ? 'mis. hook 3 detik pertama + before-after' : 'opsional, mis. ada keranjang kuning';
  let untuk = null;
  if (ref) {
    untuk = field('Untuk', node('select'));
    untuk.appendChild(new Option('Semua tim', ''));
    [...Team.staff.values()].sort((a, b) => a.nama.localeCompare(b.nama)).forEach((x) => untuk.appendChild(new Option(x.nama, x.user_id)));
    untuk.value = f.untuk || '';
  }
  card.appendChild(grid);
  const err = node('p', 'form-err'); err.hidden = true; err.setAttribute('role', 'alert'); card.appendChild(err);
  const act = node('div', 'ps-bar');
  const simpan = node('button', 'primary sm', 'Simpan'); simpan.type = 'button';
  const batal = node('button', 'ghost sm', 'Batal'); batal.type = 'button'; batal.onclick = () => { LK.form = null; paintLapor(); };
  simpan.onclick = async () => {
    const u = link.value.trim();
    const v = !views || views.value === '' ? null : Math.max(0, Math.round(Number(views.value)));
    const salah = !/^https?:\/\/\S+$/i.test(u) ? 'Tempel link postingan yang lengkap (diawali https://).'
      : viral && (v == null || !Number.isFinite(v)) ? 'Isi jumlah views.'
      : null;
    if (salah) { err.textContent = salah; err.hidden = false; return; }
    simpan.disabled = true;
    const isi = ref
      ? { jenis: f.jenis, platform: lkPlatformDariLink(u), akun_nama: null, link: u, views: null, judul: null, catatan: cat.value.trim() || null }
      : { jenis: f.jenis, platform: plat.value, akun_nama: akun.value.trim() || null, link: u, views: v, judul: judul.value.trim() || null, catatan: cat.value.trim() || null };
    if (ref) isi.untuk = untuk.value || null;
    const q = f.id ? Team.from('oa_lapor_konten').update(isi).eq('id', f.id) : Team.from('oa_lapor_konten').insert(isi);
    const { error } = await q;
    simpan.disabled = false;
    if (error) { err.textContent = Team.friendly(error); err.hidden = false; return; }
    LK.form = null; lkToast(ref ? 'Referensi terkirim ke tim.' : viral ? 'Video terkirim. Owner akan melihatnya.' : 'Laporan konten tersimpan.', true);
    lkLoad(true);
  };
  act.append(simpan, batal); card.appendChild(act);
  setTimeout(() => link.focus(), 0);
  return card;
}
