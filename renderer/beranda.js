/*
  Beranda (Kantor):
  1. Menu ringkas di kepala aplikasi (Alat / Akun / Pengaturan) supaya tombol tidak berderet.
  2. Toko TikTok Shop & Shopee di kantor 3D "Akun saya" (khusus Owner/Admin), jadi satu dengan akun:
     akun toko yang namanya cocok dengan toko di Keuangan memakai satu ruangan; toko yang belum punya
     akun di aplikasi ini dapat ruangan sendiri.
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

/* ---------- Toko di kantor 3D ---------- */
const Toko = (() => {
  const byId = new Map();                 // id toko (fin_accounts) -> data
  let link = new Map();                   // id akun aplikasi -> id toko
  let kunciRuang = '';                    // susunan ruangan toko terakhir (untuk tahu perlu pasang ulang)
  let lama = new Map(), waktu = null, timer = 0, memuat = false, pilih = null, gagal = '';

  const manajer = () => typeof Team === 'object' && Team.connected && Team.isManager;
  const tampak = () => manajer() && document.body.dataset.view === 'kantor';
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
  // nama tanpa awalan platform, kecuali kalau jadi sama dengan toko lain (mis. Tiktok Bintang & Shopee Bintang)
  const namaPendek = (n) => {
    const p = pendek(n);
    return [...byId.values()].filter((t) => rapi(pendek(t.nama)) === rapi(p)).length > 1 ? n : p;
  };
  const tokoDari = (id) => (String(id).startsWith('toko:') ? byId.get(String(id).slice(5)) : byId.get(link.get(id)));
  const akunDari = (tokoId) => { for (const [a, t] of link) if (t === tokoId) return (typeof accounts !== 'undefined' ? accounts : []).find((x) => x.id === a) || null; return null; };

  function cocokkan(list) {
    link = new Map();
    const dipakai = new Set();
    byId.forEach((t) => {
      const k = rapi(pendek(t.nama));
      const a = list.find((x) => x.platform === platAkun(t) && !dipakai.has(x.id) && k && (rapi(x.name).includes(k) || k.includes(rapi(x.name))));
      if (a) { link.set(a.id, t.id); dipakai.add(a.id); }
    });
  }
  // status ruangan akun toko: koneksi akun error menang, lalu "butuh kamu", lalu akun sedang dipakai, lalu keadaan toko
  function gabung(st, t) {
    if (!t) return st;
    if (st === 'error') return 'error';
    const ts = status(t);
    if (ts === 'panggil' || ts === 'error') return ts;
    if (st === 'aktif' || st === 'memuat') return st;
    return ts;
  }

  /* --- sambungkan ke kantor "Akun saya" --- */
  const asli = { mount: Office.mount, setStatus: Office.setStatus };
  Office.mount = function (c, people, o) {
    const o0 = o?._asli || o;
    const p0 = (people || []).filter((x) => !String(x.id).startsWith('toko:'));
    if (!Office.is3D || !manajer() || !byId.size) { kunciRuang = ''; return asli.mount.call(this, c, p0, o0); }
    cocokkan(p0);
    const sudah = new Set(link.values());
    const tambahan = [...byId.values()].filter((t) => !sudah.has(t.id))
      .map((t) => ({ id: 'toko:' + t.id, name: namaPendek(t.nama), platform: platAkun(t) }));
    kunciRuang = [...link].map((x) => x.join('=')).join(',') + '|' + tambahan.map((x) => x.id).join(',');
    const semua = [...p0, ...tambahan];
    const ada = (id) => !!tokoDari(id);
    const o2 = {
      ...o0, _asli: o0,
      statusOf: (id) => (String(id).startsWith('toko:') ? status(tokoDari(id)) : gabung(o0.statusOf(id), tokoDari(id))),
      subOf: (id) => {
        const t = tokoDari(id); if (!t) return null;
        if (!String(id).startsWith('toko:') && o0.statusOf(id) === 'aktif' && status(t) !== 'panggil') return null;
        return keterangan(t);
      },
      liveCount: (id) => (ada(id) ? tokoDari(id).hari_ini || 0 : null),
      counterLabelOf: (id) => (ada(id) ? 'HARI INI' : null),
      warnOf: (id) => (ada(id) ? tandaPerlu(tokoDari(id)) : '!'),
      onClick: (id) => {
        if (!ada(id)) return o0.onClick?.(id);
        const t = tokoDari(id);
        pilih = pilih === t.id ? null : t.id; gambarDetail();
        if (pilih) $('#tokoDetail').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      },
      bannerOf: () => {
        const l = [...byId.values()];
        const on = p0.filter((x) => o0.statusOf(x.id) !== 'mati').length;
        return ['KANTOR OLELAA', `AKUN AKTIF ${on}/${p0.length} · MENUNGGU ${l.reduce((s, t) => s + menunggu(t), 0)} · BUTUH KAMU ${l.filter((t) => ['panggil', 'error'].includes(status(t))).length}`];
      },
      hint: 'Toko: mengetik = ada pesanan · melambai = butuh kamu · klik ruangan untuk rincian'
    };
    return asli.mount.call(this, c, semua, o2);
  };
  Office.setStatus = (id, st) => asli.setStatus(id, Office.is3D && manajer() ? gabung(st, tokoDari(id)) : st);

  function gambarRingkas() {
    const el = $('#tokoRing');
    const list = [...byId.values()];
    el.hidden = !list.length && !gagal;
    if (gagal) { el.innerHTML = `<span>${esc(gagal)}</span>`; return; }
    const tot = (f) => list.reduce((s, t) => s + f(t), 0);
    const butuh = list.filter((t) => ['panggil', 'error'].includes(status(t)));
    el.innerHTML = `<span>Toko TikTok &amp; Shopee:</span>
      <span><b>${tot((t) => t.hari_ini || 0)}</b> pesanan hari ini</span>
      <span><b>${tot(menunggu)}</b> menunggu dikirim</span>
      <span class="${butuh.length ? 'ada' : ''}"><b>${butuh.length}</b> butuh kamu${butuh.length ? ': ' + butuh.map((t) => esc(namaPendek(t.nama))).join(', ') : ''}</span>
      <span>${waktu ? 'diperbarui ' + waktu.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : ''}${Office.is3D ? '' : ' · klik "Tampilan 3D" untuk melihat tokonya di kantor'}</span>`;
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

  function perbaruiKantor() {
    if (!Office.is3D || typeof render !== 'function') return;
    // ruangan berubah (toko baru / cocok akun berubah): pasang ulang; kalau sama, cukup perbarui angka & status
    const p0 = (typeof accounts !== 'undefined' ? accounts : []).filter((a) => (typeof visible === 'function' ? visible(a) : true));
    const lamaLink = kunciRuang;
    cocokkan(p0);
    const sudah = new Set(link.values());
    const kunci = [...link].map((x) => x.join('=')).join(',') + '|' + [...byId.values()].filter((t) => !sudah.has(t.id)).map((t) => 'toko:' + t.id).join(',');
    if (kunci !== lamaLink) { render(); return; }
    for (const id of [...link.keys(), ...[...byId.keys()].map((k) => 'toko:' + k)]) {
      if (!Office.has(id)) continue;
      asli.setStatus(id, String(id).startsWith('toko:') ? status(tokoDari(id)) : gabung(st0(id), tokoDari(id)));
      Office.refresh(id);
    }
  }
  const st0 = (id) => { try { return st(id).status; } catch { return 'mati'; } };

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
      perbaruiKantor();
      // gerak untuk kejadian nyata sejak pengambilan terakhir
      if (lama.size && Office.is3D) baru.forEach((t, id) => {
        const p = lama.get(id); if (!p) return;
        let rid = 'toko:' + id; for (const [a, tk] of link) if (tk === id) rid = a;
        if (!Office.has(rid)) return;
        const d = (t.hari_ini || 0) - (p.hari_ini || 0);
        const k = (t.terkirim_hari_ini || 0) - (p.terkirim_hari_ini || 0);
        if (d > 0) Office.pulse(rid, { label: `+${d} pesanan baru`, st: 'kirim' });
        else if (k > 0) Office.pulse(rid, { label: `${k} paket terkirim` });
      });
      lama = new Map([...baru].map(([k, v]) => [k, { ...v }]));
    } catch {
      gagal = 'Data toko TikTok & Shopee belum bisa diambil. Coba lagi sebentar.';
    } finally { memuat = false; gambarRingkas(); gambarDetail(); }
  }

  let pindah3D = false;
  function paint() {
    const ok = tampak();
    if (!ok) { $('#tokoRing').hidden = true; $('#tokoDetail').hidden = true; }
    clearInterval(timer); timer = 0;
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
  // ganti 2D/3D: angka toko ikut digambar ulang
  document.querySelectorAll('.k3d-btn').forEach((b) => b.addEventListener('click', () => setTimeout(() => { gambarRingkas(); if (!Office.is3D) { pilih = null; gambarDetail(); } }, 0)));
  return { paint };
})();
function paintToko() { Toko.paint(); }
paintToko();
