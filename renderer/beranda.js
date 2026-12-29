/*
  Beranda (Kantor):
  1. Menu ringkas di kepala aplikasi (Alat / Akun / Pengaturan) supaya tombol tidak berderet.
  2. Kantor Olelaa 3D (khusus Owner/Admin, tampilan 3D "Akun saya"): satu lantai terbuka berisi
     meja toko TikTok Shop & Shopee dan meja tim. Akun toko di aplikasi ini & tokonya di Keuangan
     (namanya mirip) memakai satu meja; akun platform lain (TikTok biasa, IG, FB, dll.) tidak masuk kantor.
     - mengetik  = ada pesanan menunggu dikirim
     - melambai  = butuh kamu (pesanan ditahan karena barang kosong, telat >24 jam, retur menunggu)
     - santai    = tidak ada pesanan menunggu
     - tanda merah = koneksi toko putus
     Data dari database Olelaa (fungsi kantor_toko_ringkasan): pesanan Gudang + data API TikTok/Shopee.
     Diambil tiap 2 menit, hanya saat Kantor sedang dilihat (hemat kuota).
*/

/* ---------- menu kepala ---------- */
(() => {
  const menus = [...document.querySelectorAll('header.top details.hmenu')];
  // klik tombol di dalam menu / di luar menu = menu tertutup
  document.addEventListener('click', (e) => {
    menus.forEach((m) => {
      if (!m.open) return;
      if (!m.contains(e.target) || e.target.closest('.menu-list button')) m.open = false;
    });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menus.forEach((m) => { m.open = false; }); });
  menus.forEach((m) => m.addEventListener('toggle', () => { if (m.open) menus.forEach((x) => { if (x !== m) x.open = false; }); }));
  // menu yang semua isinya tersembunyi (sesuai hak akses) ikut disembunyikan
  const rapikan = () => menus.forEach((m) => { const h = ![...m.querySelectorAll('.menu-list > button')].some((b) => !b.hidden); if (m.hidden !== h) m.hidden = h; });
  new MutationObserver(rapikan).observe(document.querySelector('header.top'), { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  rapikan();
})();

/* ---------- Kantor Olelaa: toko + tim ---------- */
const Toko = (() => {
  const K = makeKantorOlelaa();
  const byId = new Map();                 // id toko (fin_accounts) -> data
  let link = new Map();                   // id akun aplikasi -> id toko
  let lama = new Map(), waktu = null, timer = 0, segar = 0, memuat = false, pilih = null, gagal = '', lastArgs = null;
  const WARNA = { tiktokshop: '#25c2d6', shopee: '#ee4d2d' };
  const DIVW = typeof DIV_COLORS === 'object' ? DIV_COLORS : {};
  const LABEL = { mati: 'Belum dibuka', memuat: 'Memuat…', aktif: 'Sedang dibuka', jeda: 'Istirahat', error: 'Gagal memuat' };

  const manajer = () => typeof Team === 'object' && Team.connected && Team.isManager;
  const tampak = () => manajer() && document.body.dataset.view === 'kantor';
  const pakaiK = () => Office.is3D && manajer();
  const menunggu = (t) => Math.max(t.belum_kirim || 0, t.menunggu_platform || 0);
  const perlu = (t) => (t.ditahan || 0) + (t.lewat_24j || 0) + (t.retur || 0);
  function status(t) {
    if (t.ada_error) return 'error';
    if (perlu(t) > 0) return 'panggil';
    if (menunggu(t) > 0) return 'aktif';
    return 'jeda';
  }
  function tandaPerlu(t) {
    if (t.ada_error) return 'Koneksi putus';
    if (t.ditahan) return `${t.ditahan} pesanan ditahan`;
    if (t.lewat_24j) return `${t.lewat_24j} telat >24 jam`;
    if (t.retur) return `${t.retur} retur menunggu`;
    return '!';
  }
  function keterangan(t) {
    const s = status(t);
    if (s === 'error') return 'Koneksi putus, sambung ulang';
    if (s === 'panggil') return 'Butuh kamu';
    if (s === 'aktif') return `${menunggu(t)} menunggu dikirim`;
    return t.terkirim_hari_ini ? `Santai · ${t.terkirim_hari_ini} terkirim hari ini` : 'Santai';
  }
  const pendek = (n) => String(n || '').replace(/^(tiktok|shopee)\s+/i, '').trim() || n;
  const rapi = (n) => String(n || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const platAkun = (t) => (t.platform === 'shopee' ? 'shopee' : 'tiktokshop');
  const namaPendek = (n) => {
    const p = pendek(n);
    return [...byId.values()].filter((t) => rapi(pendek(t.nama)) === rapi(p)).length > 1 ? n : p;
  };
  const tokoDari = (id) => (String(id).startsWith('toko:') ? byId.get(String(id).slice(5)) : byId.get(link.get(id)));
  const akunDari = (tokoId) => { for (const [a, t] of link) if (t === tokoId) return (typeof accounts !== 'undefined' ? accounts : []).find((x) => x.id === a) || null; return null; };
  const ruangDari = (tokoId) => { for (const [a, t] of link) if (t === tokoId) return a; return 'toko:' + tokoId; };

  function cocokkan(list) {
    link = new Map();
    const dipakai = new Set();
    byId.forEach((t) => {
      const k = rapi(pendek(t.nama));
      const a = list.find((x) => x.platform === platAkun(t) && !dipakai.has(x.id) && k && (rapi(x.name).includes(k) || k.includes(rapi(x.name))));
      if (a) { link.set(a.id, t.id); dipakai.add(a.id); }
    });
  }
  // status meja akun toko: koneksi akun error menang, lalu "butuh kamu", lalu akun sedang dipakai, lalu keadaan toko
  function gabung(st, t) {
    if (!t) return st;
    if (st === 'error') return 'error';
    const ts = status(t);
    if (ts === 'panggil' || ts === 'error') return ts;
    if (st === 'aktif' || st === 'memuat') return st;
    return ts;
  }

  function isi(p0, o0) {
    const toko = p0.filter((a) => a.platform === 'tiktokshop' || a.platform === 'shopee');
    cocokkan(toko);
    const items = toko.map((a) => {
      const t = tokoDari(a.id), sa = o0.statusOf(a.id);
      const stt = gabung(sa, t);
      return {
        id: a.id, kind: 'toko', name: t ? namaPendek(t.nama) : a.name, color: WARNA[a.platform], status: stt, karakter: null,
        sub: t ? (sa === 'aktif' && stt === 'aktif' ? `Dibuka · ${menunggu(t)} menunggu` : keterangan(t)) : LABEL[sa] || '',
        count: t ? t.hari_ini || 0 : null, countLabel: 'HARI INI', warnText: t ? tandaPerlu(t) : 'Gagal memuat'
      };
    });
    const sudah = new Set(link.values());
    byId.forEach((t) => {
      if (sudah.has(t.id)) return;
      items.push({ id: 'toko:' + t.id, kind: 'toko', name: namaPendek(t.nama), color: WARNA[platAkun(t)], status: status(t), sub: keterangan(t), count: t.hari_ini || 0, countLabel: 'HARI INI', warnText: tandaPerlu(t), karakter: null });
    });
    const tim = [...(Team.staff?.values?.() || [])].filter((s) => s.divisi !== 'Surat jalan')
      .sort((x, y) => String(x.divisi || '').localeCompare(String(y.divisi || '')) || String(x.nama).localeCompare(String(y.nama)));
    tim.forEach((s) => {
      const stt = Team.staffStatus(s.user_id);
      items.push({ id: 'tim:' + s.user_id, kind: 'tim', name: s.nama || 'Staff', color: DIVW[s.divisi] || '#8a92a3', status: stt, karakter: s.karakter || null,
        sub: `${s.peran === 'owner' ? 'Owner' : s.divisi || 'Tim'} · ${stt === 'mati' ? 'offline' : stt === 'jeda' ? 'online, istirahat' : stt === 'error' ? 'akun error' : 'sedang kerja'}`,
        count: null, countLabel: '', warnText: 'Akun error' });
    });
    return items;
  }

  function klik(id, o0) {
    if (String(id).startsWith('tim:')) { if (typeof openStaff === 'function') openStaff(String(id).slice(4)); return; }
    const t = tokoDari(id);
    if (!t) return o0?.onClick?.(id);
    pilih = pilih === t.id ? null : t.id; gambarDetail();
    if (pilih) $('#tokoDetail').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  /* --- sambungkan ke kantor "Akun saya" --- */
  const asli = { mount: Office.mount, setStatus: Office.setStatus, pulse: Office.pulse, has: Office.has };
  Office.mount = function (c, people, o) {
    const o0 = o?._asli || o;
    lastArgs = [c, people, o0];
    if (!pakaiK()) { K.unmount(); return asli.mount.call(this, c, people, o0); }
    asli.mount.call(this, c, [], { ...o0, emptyHTML: '' });     // hentikan kantor lama di wadah ini
    K.mount(c, isi(people || [], o0), { onClick: (id) => klik(id, o0) });
    clearInterval(segar); segar = setInterval(segarkan, 20000);
  };
  Office.remount = function () { if (lastArgs) this.mount(...lastArgs); };
  Office.has = (id) => K.has(id) || asli.has(id);
  Office.setStatus = (id, st) => { if (K.has(id)) segarkan(); else asli.setStatus(id, st); };
  Office.pulse = (id, job) => { if (K.has(id)) K.pulse(id, job?.label, job?.st === 'kirim' || job?.st === 'upload'); else asli.pulse(id, job); };
  // aktivitas staff dari Mode tim ikut tampil di meja tim
  if (typeof TeamOffice === 'object') {
    const ta = { has: TeamOffice.has, setStatus: TeamOffice.setStatus, pulse: TeamOffice.pulse };
    TeamOffice.has = (id) => ta.has(id) || K.has('tim:' + id);
    TeamOffice.setStatus = (id, s) => { ta.setStatus(id, s); if (K.has('tim:' + id)) segarkan(); };
    TeamOffice.pulse = (id, job) => { ta.pulse(id, job); if (K.has('tim:' + id)) K.pulse('tim:' + id, job?.label, false); };
  }
  function pasangUlang() { if (lastArgs) Office.mount(...lastArgs); else if (typeof render === 'function') render(); }
  function segarkan() {
    if (!pakaiK()) return;
    if (!lastArgs) return pasangUlang();
    const [, people, o0] = lastArgs;
    if (!K.update(isi(people || [], o0))) Office.mount(...lastArgs);
  }

  function gambarRingkas() {
    const el = $('#tokoRing');
    const list = [...byId.values()];
    el.hidden = !list.length && !gagal;
    if (gagal) { el.innerHTML = `<span>${esc(gagal)}</span>`; return; }
    const tot = (f) => list.reduce((s, t) => s + f(t), 0);
    const butuh = list.filter((t) => ['panggil', 'error'].includes(status(t)));
    el.innerHTML = `<span>Toko TikTok Shop &amp; Shopee:</span>
      <span><b>${tot((t) => t.hari_ini || 0)}</b> pesanan hari ini</span>
      <span><b>${tot(menunggu)}</b> menunggu dikirim</span>
      <span class="${butuh.length ? 'ada' : ''}"><b>${butuh.length}</b> butuh kamu${butuh.length ? ': ' + butuh.map((t) => esc(namaPendek(t.nama))).join(', ') : ''}</span>
      <span>${waktu ? 'diperbarui ' + waktu.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : ''}${Office.is3D ? '' : ' · klik "Tampilan 3D" untuk melihat kantornya'}</span>`;
  }

  function gambarDetail() {
    const el = $('#tokoDetail');
    const t = pilih && byId.get(pilih);
    if (!t || !tampak()) { el.hidden = true; return; }
    el.hidden = false;
    const baris = [
      ['Pesanan hari ini', t.hari_ini],
      ['Sudah terkirim hari ini', t.terkirim_hari_ini],
      ['Menunggu dikirim (Gudang)', t.belum_kirim],
      t.api ? [t.platform === 'shopee' ? 'Menunggu dikirim (Shopee)' : 'Menunggu dikirim (TikTok)', t.menunggu_platform] : null,
      ['Telat lebih dari 24 jam', t.lewat_24j, 'warn'],
      ['Ditahan: barang kosong', t.ditahan, 'warn'],
      t.api ? ['Retur / pembatalan menunggu', t.retur, 'warn'] : null
    ].filter(Boolean);
    const akun = akunDari(t.id);
    el.innerHTML = `
      <div class="td-kepala">
        <b>${esc(t.nama)}</b>
        <span class="hint">${t.platform === 'shopee' ? 'Shopee' : 'TikTok Shop'} · ${t.api ? 'tersambung langsung' : 'dari impor pesanan Gudang (API Shopee menunggu persetujuan)'}${akun ? ` · akun di aplikasi: ${esc(akun.name)}` : ''}${t.ada_error ? ' · <b class="err">koneksi putus</b>' : ''}</span>
        <button type="button" class="sm" data-td="tutup">Tutup</button>
      </div>
      <dl class="td-angka">${baris.map(([k, v, w]) => `<div class="${w && v ? 'warn' : ''}"><dt>${k}</dt><dd>${v || 0}</dd></div>`).join('')}</dl>
      <div class="td-aksi">
        ${t.ditahan ? '<button type="button" class="primary sm" data-td="ganti">Putuskan ganti barang</button>' : ''}
        <button type="button" class="sm" data-td="keluar">Buka Pesanan Keluar</button>
        ${t.retur && t.platform !== 'shopee' ? '<button type="button" class="sm" data-td="retur">Buka Retur TikTok</button>' : ''}
        ${akun ? `<button type="button" class="sm" data-td="akun">Lihat layar akun ${esc(akun.name)}</button>` : ''}
      </div>`;
  }

  async function bukaGudang(jalur) {
    let asal = WEB_ASAL;
    try { const u = await webUrl('gudang'); if (u) asal = new URL(u).origin; } catch {}
    window.api.openWeb('gudang', await masukOtomatis(asal + jalur));
  }
  $('#tokoDetail').addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.td; if (!a) return;
    if (a === 'tutup') { pilih = null; gambarDetail(); return; }
    if (a === 'ganti') return bukaGudang('/pesanan/ganti-barang');
    if (a === 'keluar') return bukaGudang('/pesanan');
    if (a === 'retur') return bukaGudang('/retur-tiktok');
    if (a === 'akun') { const ak = akunDari(pilih); if (ak && typeof openLive === 'function') openLive(ak.id); }
  });

  async function muat() {
    if (memuat || !tampak()) return;
    memuat = true;
    try {
      const { data, error } = await Team.rpc('kantor_toko_ringkasan');
      if (error) throw error;
      gagal = '';
      waktu = new Date(data?.waktu || Date.now());
      const baru = new Map((data?.toko || []).map((t) => [t.id, t]));
      byId.clear(); baru.forEach((v, k) => byId.set(k, v));
      if (pakaiK()) segarkan();
      if (lama.size && pakaiK()) baru.forEach((t, id) => {
        const p = lama.get(id); if (!p) return;
        const rid = ruangDari(id); if (!K.has(rid)) return;
        const d = (t.hari_ini || 0) - (p.hari_ini || 0);
        const k = (t.terkirim_hari_ini || 0) - (p.terkirim_hari_ini || 0);
        if (d > 0) K.pulse(rid, `+${d} pesanan baru`, true);
        else if (k > 0) K.pulse(rid, `${k} paket terkirim`, false);
      });
      lama = new Map([...baru].map(([k, v]) => [k, { ...v }]));
    } catch {
      gagal = 'Data toko TikTok Shop & Shopee belum bisa diambil. Coba lagi sebentar.';
    } finally { memuat = false; gambarRingkas(); gambarDetail(); }
  }

  let pindah3D = false, dulu = null;
  function paint() {
    const ok = tampak();
    if (!ok) { $('#tokoRing').hidden = true; $('#tokoDetail').hidden = true; }
    clearInterval(timer); timer = 0;
    // pindah antara Owner/staff (login/keluar Mode tim): kantor dipasang ulang dengan isi yang sesuai
    const sekarang = pakaiK();
    if ((dulu !== null && dulu !== sekarang) || (sekarang && !lastArgs)) pasangUlang();
    dulu = sekarang;
    if (!ok) return;
    // Owner/Admin: kantor 3D jadi tampilan utama (sekali saja; tombol "Tampilan 2D" tetap bisa dipakai)
    try {
      if (!pindah3D && localStorage.getItem('kantor-3d-toko') !== '1') {
        pindah3D = true; localStorage.setItem('kantor-3d-toko', '1');
        if (!Office.is3D && typeof setKantor3D === 'function') { setKantor3D(true); if (typeof paint3DButtons === 'function') paint3DButtons(); if (typeof paintOfficeBar === 'function') paintOfficeBar(); }
      }
    } catch {}
    gambarRingkas();
    if (!waktu || Date.now() - waktu > 30000) muat();
    timer = setInterval(() => { if (document.visibilityState === 'visible') muat(); }, 2 * 60000);
  }
  window.addEventListener('focus', () => { if (tampak() && (!waktu || Date.now() - waktu > 60000)) muat(); });
  document.querySelectorAll('.k3d-btn').forEach((b) => b.addEventListener('click', () => setTimeout(() => { gambarRingkas(); if (!Office.is3D) { pilih = null; gambarDetail(); } }, 0)));
  return { paint };
})();
function paintToko() { Toko.paint(); }
paintToko();
