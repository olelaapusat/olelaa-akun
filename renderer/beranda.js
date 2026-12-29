/*
  Beranda (Kantor):
  1. Menu ringkas di kepala aplikasi (Alat / Akun / Pengaturan) supaya tombol tidak berderet.
  2. Kantor Toko 3D (khusus Owner/Admin): tiap toko TikTok Shop & Shopee jadi "karyawan".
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

/* ---------- Kantor Toko ---------- */
const Toko = (() => {
  const kantor = makeOffice3D('toko');
  // TikTok biru-toska, Shopee oranye: dua platform langsung beda di kantor
  const WARNA = { tiktokshop: COLORS?.tiktok || '#25c2d6', shopee: COLORS?.shopee || '#ee4d2d' };
  const byId = new Map();
  let lama = new Map(), waktu = null, timer = 0, memuat = false, dipasang = '', pilih = null, gagal = '';
  let buka = (() => { try { return localStorage.getItem('toko-buka') !== '0'; } catch { return true; } })();

  const boleh = () => typeof Team === 'object' && Team.connected && Team.isManager && document.body.dataset.view === 'kantor';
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
  // nama tanpa awalan platform, kecuali kalau jadi sama dengan toko lain (mis. Tiktok Bintang & Shopee Bintang)
  const namaPendek = (n) => {
    const p = pendek(n);
    return [...byId.values()].filter((t) => pendek(t.nama).toLowerCase() === p.toLowerCase()).length > 1 ? n : p;
  };

  function gambarRingkas() {
    const list = [...byId.values()];
    const tot = (f) => list.reduce((s, t) => s + f(t), 0);
    const butuh = list.filter((t) => status(t) === 'panggil' || status(t) === 'error').length;
    $('#tokoRing').innerHTML = list.length
      ? `<span><b>${tot((t) => t.hari_ini || 0)}</b> pesanan hari ini</span>
         <span><b>${tot(menunggu)}</b> menunggu dikirim</span>
         <span class="${butuh ? 'ada' : ''}"><b>${butuh}</b> toko butuh kamu</span>`
      : '';
    $('#tokoInfo').textContent = gagal
      ? gagal
      : waktu ? `TikTok & Shopee · diperbarui ${waktu.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}` : 'TikTok & Shopee';
  }

  function gambarDetail() {
    const el = $('#tokoDetail');
    const t = pilih && byId.get(pilih);
    if (!t) { el.hidden = true; return; }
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
    const akun = cariAkun(t);
    el.innerHTML = `
      <div class="td-kepala">
        <b>${esc(t.nama)}</b>
        <span class="hint">${t.platform === 'shopee' ? 'Shopee' : 'TikTok Shop'} · ${t.api ? 'tersambung langsung' : 'dari impor pesanan Gudang (API Shopee menunggu persetujuan)'}${t.ada_error ? ' · <b class="err">koneksi putus</b>' : ''}</span>
        <button type="button" class="sm" data-td="tutup">Tutup</button>
      </div>
      <dl class="td-angka">${baris.map(([k, v, w]) => `<div class="${w && v ? 'warn' : ''}"><dt>${k}</dt><dd>${v || 0}</dd></div>`).join('')}</dl>
      <div class="td-aksi">
        ${t.ditahan ? '<button type="button" class="primary sm" data-td="ganti">Putuskan ganti barang</button>' : ''}
        <button type="button" class="sm" data-td="keluar">Buka Pesanan Keluar</button>
        ${t.retur && t.platform !== 'shopee' ? '<button type="button" class="sm" data-td="retur">Buka Retur TikTok</button>' : ''}
        ${akun ? `<button type="button" class="sm" data-td="akun">Buka akun ${esc(akun.name)}</button>` : ''}
      </div>`;
  }

  function cariAkun(t) {
    if (typeof accounts === 'undefined') return null;
    const plat = t.platform === 'shopee' ? 'shopee' : 'tiktokshop';
    const kunci = namaPendek(t.nama).toLowerCase().replace(/[^a-z0-9]/g, '');
    return accounts.find((a) => a.platform === plat && String(a.name).toLowerCase().replace(/[^a-z0-9]/g, '').includes(kunci)) || null;
  }

  async function bukaGudang(jalur) {
    let asal = WEB_ASAL;
    try { const u = await webUrl('gudang'); if (u) asal = new URL(u).origin; } catch {}
    window.api.openWeb('gudang', await masukOtomatis(asal + jalur));
  }
  $('#tokoDetail').addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.td; if (!a) return;
    const t = byId.get(pilih);
    if (a === 'tutup') { pilih = null; gambarDetail(); return; }
    if (a === 'ganti') return bukaGudang('/pesanan/ganti-barang');
    if (a === 'keluar') return bukaGudang('/pesanan');
    if (a === 'retur') return bukaGudang('/retur-tiktok');
    if (a === 'akun' && t) { const ak = cariAkun(t); if (ak) openAcc(ak); }
  });

  function pasang() {
    const list = [...byId.values()];
    const kunci = list.map((t) => t.id).join(',');
    if (kunci === dipasang && kantor.has(list[0]?.id)) {
      list.forEach((t) => { kantor.setStatus(t.id, status(t)); kantor.refresh(t.id); });
      return;
    }
    dipasang = kunci;
    kantor.mount($('#tokoIsi'), list.map((t) => ({ id: t.id, name: namaPendek(t.nama), platform: t.platform === 'shopee' ? 'shopee' : 'tiktokshop' })), {
      colors: WARNA,
      statusOf: (id) => status(byId.get(id) || {}),
      onClick: (id) => { pilih = pilih === id ? null : id; gambarDetail(); },
      emptyHTML: '<div class="empty"><b>Belum ada toko</b>Toko TikTok Shop & Shopee di Keuangan akan muncul di sini.</div>',
      counterLabel: 'HARI INI',
      liveCount: (id) => byId.get(id)?.hari_ini || 0,
      subOf: (id) => { const t = byId.get(id); return t ? keterangan(t) : ''; },
      warnOf: (id) => { const t = byId.get(id); return t ? tandaPerlu(t) : '!'; },
      bannerOf: () => {
        const l = [...byId.values()];
        return ['KANTOR TOKO OLELAA', `MENUNGGU ${l.reduce((s, t) => s + menunggu(t), 0)} · BUTUH KAMU ${l.filter((t) => ['panggil', 'error'].includes(status(t))).length}`];
      },
      hint: 'Mengetik = ada pesanan · melambai = butuh kamu · klik toko untuk rincian',
      maxH: 460
    });
  }

  async function muat() {
    if (memuat || !boleh() || !buka) return;
    memuat = true;
    try {
      const { data, error } = await Team.rpc('kantor_toko_ringkasan');
      if (error) throw error;
      gagal = '';
      waktu = new Date(data?.waktu || Date.now());
      const baru = new Map((data?.toko || []).map((t) => [t.id, t]));
      byId.clear(); baru.forEach((v, k) => byId.set(k, v));
      pasang();
      // gerak untuk kejadian nyata sejak pengambilan terakhir
      if (lama.size) baru.forEach((t, id) => {
        const p = lama.get(id); if (!p) return;
        const d = (t.hari_ini || 0) - (p.hari_ini || 0);
        const k = (t.terkirim_hari_ini || 0) - (p.terkirim_hari_ini || 0);
        if (d > 0) kantor.pulse(id, { label: `+${d} pesanan baru`, st: 'kirim' });
        else if (k > 0) kantor.pulse(id, { label: `${k} paket terkirim` });
      });
      lama = new Map([...baru].map(([k, v]) => [k, { ...v }]));
      gambarRingkas(); gambarDetail();
    } catch {
      gagal = 'Data toko belum bisa diambil. Coba Muat ulang.';
      gambarRingkas();
    } finally { memuat = false; }
  }

  function paint() {
    const ok = boleh();
    $('#tokoPanel').hidden = !ok;
    $('#tokoPanel').classList.toggle('tutup', !buka);
    $('#tokoTutup').textContent = buka ? 'Sembunyikan' : 'Tampilkan';
    clearInterval(timer); timer = 0;
    if (!ok || !buka) { if (!buka) { kantor.unmount(); dipasang = ''; $('#tokoIsi').innerHTML = ''; $('#tokoDetail').hidden = true; } return; }
    if (!dipasang || !waktu || Date.now() - waktu > 30000) muat();
    timer = setInterval(() => { if (document.visibilityState === 'visible') muat(); }, 2 * 60000);
  }

  $('#tokoMuat').onclick = () => muat();
  $('#tokoTutup').onclick = () => { buka = !buka; try { localStorage.setItem('toko-buka', buka ? '1' : '0'); } catch {} paint(); };
  window.addEventListener('focus', () => { if (boleh() && buka && (!waktu || Date.now() - waktu > 60000)) muat(); });
  return { paint };
})();
function paintToko() { Toko.paint(); }
paintToko();
