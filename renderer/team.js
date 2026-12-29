/*
  Mode Tim: menyambungkan aplikasi ini ke Supabase milik pemilik.
  - Staff: login, lalu status akun dan aksinya dikirim ke tabel oa_status / oa_aktivitas.
  - Owner & Ketua: membaca semua staff, membagi tugas balas komentar, dan mengatur bank template.
  - Owner saja: mengangkat staff jadi Ketua.
  Tabel dan aturan aksesnya ada di supabase/mode-tim.sql.
*/
const Team = (() => {
  const ONLINE_MS = 3 * 60 * 1000;
  let sb = null, cfg = null, user = null, profile = null, hb = 0, chan = null;
  let onChange = () => {}, onRemote = () => {};
  const staff = new Map();     // user_id -> profil
  const statuses = new Map();  // id -> baris oa_status
  const sentStatus = new Map(); // id akun lokal -> status terakhir yang dikirim
  const tugas = new Map();      // id -> baris oa_tugas yang aktif (staff: miliknya saja)
  const kirimHariIni = new Map(); // "staff|akun|platform" -> jumlah Kirim (balasan) hari ini (Owner/Ketua)
  const postHariIni = new Map();  // staff_id -> jumlah "Posting konten" hari ini
  const isPost = (r) => /^Posting konten/.test(r.aksi || '');
  let bank = null;              // teks bank template tim, null kalau belum ada
  const seenAkt = new Set();    // id aktivitas yang sudah diproses (realtime atau ambil ulang)
  let lastAktAt = null, poll = 0, rtStatus = "", lastRefresh = 0, lastKonten = 0;
  let dayKey = '';

  // Pesan ramah untuk pengguna; error mentah database tidak pernah ditampilkan.
  function friendly(err) {
    const m = String(err?.message || err || '');
    if (/Invalid login credentials/i.test(m)) return 'Email atau kata sandi salah.';
    if (/Email not confirmed/i.test(m)) return 'Email ini belum dikonfirmasi. Konfirmasi dulu dari Supabase (Authentication > Users).';
    if (/oa_status_satu_pribadi/.test(m)) return 'Akun pribadi untuk platform ini sudah ada. Satu staff hanya boleh satu akun pribadi per platform.';
    if (/relation .*oa_|does not exist|schema cache/i.test(m)) return 'Tabel Mode Tim belum lengkap di Supabase. Jalankan file mode-tim.sql versi terbaru di SQL Editor.';
    if (/Failed to fetch|NetworkError|fetch failed|ENOTFOUND/i.test(m)) return 'Tidak bisa menghubungi Supabase. Cek internet dan alamat Project URL.';
    if (/Invalid API key|JWT|apikey/i.test(m)) return 'Kunci anon (anon public key) tidak cocok dengan Project URL.';
    if (/row-level security|permission denied/i.test(m)) return 'Akses ditolak. Hanya Owner atau Ketua yang boleh mengubah ini.';
    if (/check constraint/i.test(m)) return 'Isian tidak sesuai aturan (cek panjang teks, shift, atau peran).';
    if (/secret API key|service_role/i.test(m)) return 'Yang dimasukkan kunci rahasia (secret / service_role). Pakai kunci "anon public" atau "Publishable key".';
    if (/Legacy API keys are disabled/i.test(m)) return 'Kunci anon lama sudah dimatikan di Supabase. Pakai "Publishable key" (sb_publishable_...).';
    if (/User not found|user_not_found/i.test(m)) return 'Email ini belum terdaftar di Supabase (Authentication > Users).';
    if (/rate limit|too many/i.test(m)) return 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.';
    if (/paused|inactive/i.test(m)) return 'Project Supabase sedang berhenti (paused). Buka supabase.com lalu klik Restore project.';
    const kode = err?.status || err?.code || '';
    return 'Terjadi kendala saat menghubungi Supabase. Cek lagi Project URL dan kunci anon, lalu coba lagi.' + (kode ? ` (kode ${String(kode).slice(0, 20)})` : '');
  }

  async function init(handlers) {
    onChange = handlers.onChange || onChange;
    onRemote = handlers.onRemote || onRemote;
    cfg = await window.api.getTeamCfg();
    if (cfg?.url && cfg?.key && window.supabase) {
      connect();
      try {
        const { data } = await sb.auth.getSession();
        if (data.session) await afterLogin();
      } catch { /* sesi lama tidak valid: tetap di layar login */ }
    }
    onChange();
  }

  function connect() {
    sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: true, storageKey: 'oa-auth', autoRefreshToken: true } });
  }

  async function login({ url, key, email, password }) {
    // Project URL cukup alamat utamanya (sering ikut tersalin /rest/v1 atau garis miring di akhir)
    let u = url.trim().replace(/^["'\s]+|["'\s]+$/g, '');
    if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
    try { u = new URL(u).origin; } catch { /* dicek di bawah */ }
    const k = key.trim().replace(/^["'\s]+|["'\s]+$/g, '').replace(/\s+/g, '');
    cfg = { url: u, key: k };
    if (!/^https:\/\/[^/]+\.[^/]+$/.test(cfg.url)) throw new Error('Project URL harus seperti https://xxxx.supabase.co');
    if (!cfg.key) throw new Error('Kunci anon wajib diisi.');
    if (/^sb_secret_/.test(cfg.key) || /"role"\s*:\s*"service_role"/.test((() => { try { return atob(cfg.key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')); } catch { return ''; } })()))
      throw new Error('Ini kunci rahasia (secret / service_role), jangan dipakai di aplikasi. Pakai kunci "anon public" atau "Publishable key".');
    connect();
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(friendly(error));
    await window.api.saveTeamCfg(cfg);
    await afterLogin();
    onChange();
  }

  async function afterLogin() {
    const { data, error } = await sb.auth.getUser();
    if (error || !data.user) throw new Error(friendly(error));
    user = data.user;
    const r = await sb.from('oa_staff').select('*').eq('user_id', user.id).maybeSingle();
    if (r.error) throw new Error(friendly(r.error));
    profile = r.data;
    if (profile) start();
  }

  // Tiket sekali pakai dari fungsi server "tiket-masuk" (database Gudang/Keuangan) supaya aplikasi
  // Gudang/Keuangan langsung masuk sebagai orang yang sama. null = belum dipasang / database lain.
  let tiketAlasan = '';
  async function tiket() {
    tiketAlasan = '';
    if (!sb || !profile) { tiketAlasan = 'Mode tim belum tersambung.'; return null; }
    // database lama (Mode tim saja) tidak punya tabel Keuangan
    const cek = await sb.from('fin_accounts').select('id').limit(1);
    if (cek.error && /fin_accounts|does not exist|schema cache/i.test(cek.error.message || '')) {
      tiketAlasan = 'Olelaa Akun masih memakai database Mode tim lama. Selesaikan Mode tim > Pindah ke database Gudang/Keuangan.';
      return null;
    }
    try {
      const { data, error } = await sb.functions.invoke('tiket-masuk', { body: {} });
      if (error) {
        const st = error.context?.status;
        let detail = ''; try { const b = await error.context?.json?.(); detail = b?.detail || b?.error || ''; } catch {}
        tiketAlasan = st === 404 ? 'Fungsi tiket-masuk belum dipasang di Supabase (Edge Functions).'
          : st === 401 ? 'Fungsi tiket-masuk menolak login ini (401). Keluar lalu masuk lagi di Mode tim.'
          : `Fungsi tiket-masuk gagal${st ? ' (kode ' + st + ')' : ''}${detail ? ': ' + String(detail).slice(0, 120) : ''}. ${/fetch|network/i.test(error.message || '') ? 'Cek internet atau pastikan fungsinya sudah di-deploy.' : ''}`;
        return null;
      }
      // versi baru: sesi siap pakai { a: akses, r: refresh }; versi lama: tiket { t }
      if (typeof data?.a === 'string' && typeof data?.r === 'string' && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(data.a) && /^[\w-]{6,200}$/.test(data.r)) return { a: data.a, r: data.r };
      if (typeof data?.t === 'string' && /^[A-Za-z0-9_-]{20,200}$/.test(data.t)) return { t: data.t };
      tiketAlasan = data?.detail ? `Fungsi tiket-masuk: ${String(data.detail).slice(0, 120)}` : 'Jawaban fungsi tiket-masuk tidak dikenal. Pastikan kodenya sama dengan file tiket-masuk.ts.';
      return null;
    } catch (e) { tiketAlasan = 'Fungsi tiket-masuk tidak bisa dihubungi. Cek internet atau pastikan fungsinya sudah di-deploy.'; return null; }
  }

  async function register({ nama, tim }) {
    const row = { user_id: user.id, email: user.email, nama: nama.trim(), tim };
    const { data, error } = await sb.from('oa_staff').insert(row).select().single();
    if (error) throw new Error(friendly(error));
    profile = data;
    start();
    onChange();
  }

  function start() {
    clearInterval(hb);
    beat();
    hb = setInterval(beat, 60000);
    watch();
  }
  async function beat() {
    if (!profile) return;
    await sb.from('oa_staff').update({ last_seen: new Date().toISOString() }).eq('user_id', user.id);
    // absensi: jam masuk & pulang dicatat server selama aplikasi menyala
    const d = new Date(); const tgl = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    try { Promise.resolve(sb.rpc('oa_absen_hadir', { tgl })).catch(() => {}); } catch { /* absensi belum aktif */ }
  }

  async function logout() {
    clearInterval(hb);
    clearInterval(poll);
    seenAkt.clear(); lastAktAt = null;
    if (chan) { sb.removeChannel(chan); chan = null; }
    // keluar hanya di laptop ini; laptop lain yang login dengan akun yang sama tetap masuk
    try { await sb?.auth.signOut({ scope: 'local' }); } catch {}
    user = null; profile = null; bank = null;
    staff.clear(); statuses.clear(); sentStatus.clear(); tugas.clear(); kirimHariIni.clear(); postHariIni.clear();
    onChange();
  }

  /* ---------- Kirim (semua peran) ---------- */
  const sid = (acc) => `${user.id}:${acc.id}`;
  async function sendStatus(acc, status, force) {
    if (!profile) return;
    if (!force && sentStatus.get(acc.id) === status) return;
    sentStatus.set(acc.id, status);
    const { error } = await sb.from('oa_status').upsert({
      id: sid(acc), staff_id: user.id, akun_nama: acc.name, platform: acc.platform,
      jenis: acc.jenis === 'pribadi' ? 'pribadi' : 'brand', status, updated_at: new Date().toISOString()
    });
    if (error) { sentStatus.delete(acc.id); return friendly(error); }
    return null;
  }
  async function sendAction(acc, aksi, pos) {
    if (!profile) return;
    await sb.from('oa_aktivitas').insert({
      staff_id: user.id, akun_nama: acc.name, platform: acc.platform, aksi: String(aksi).slice(0, 60),
      pos: ['buka', 'komen', 'reaksi', 'ketik', 'kirim'].includes(pos) ? pos : null
    });
  }
  async function removeAccount(acc) {
    if (!profile) return;
    sentStatus.delete(acc.id);
    await sb.from('oa_status').delete().eq('id', sid(acc));
  }
  async function syncAll(accounts, statusOf) {
    if (!profile) return [];
    const errs = [];
    // hanya akun milik orang yang login (akun staf lain di laptop yang sama tidak ikut tercatat atas namanya)
    for (const a of accounts.filter((x) => x.pemilik === user.id)) { const e = await sendStatus(a, statusOf(a.id), true); if (e) errs.push(`${a.name}: ${e}`); }
    return errs;
  }

  /* ---------- Pantau perubahan ---------- */
  const isMgr = () => profile?.peran === 'owner' || profile?.peran === 'ketua';
  const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const kKey = (r) => `${r.staff_id}|${r.akun_nama.toLowerCase()}|${r.platform}`;

  async function loadTugas() {
    const r = await sb.from('oa_tugas').select('*').eq('aktif', true);
    tugas.clear();
    (r.data || []).forEach((t) => tugas.set(t.id, t));
  }
  async function loadBank() {
    const r = await sb.from('oa_template_bank').select('*').eq('id', 1).maybeSingle();
    bank = r.data?.teks ?? null;
  }
  async function loadKirimHariIni() {
    kirimHariIni.clear(); postHariIni.clear();
    dayKey = startOfToday().toDateString();
    const r = await sb.from('oa_aktivitas').select('staff_id,akun_nama,platform,pos,aksi,created_at')
      .eq('pos', 'kirim').gte('created_at', startOfToday().toISOString()).limit(20000);
    (r.data || []).forEach(countKirim);
  }

  async function watch() {
    const mgr = isMgr();
    const jobs = [loadTugas(), loadBank()];
    if (mgr) {
      jobs.push(sb.from('oa_staff').select('*'), sb.from('oa_status').select('*'), loadKirimHariIni());
    }
    const [, , s, st] = await Promise.all(jobs);
    let recent = [];
    if (mgr) {
      staff.clear(); statuses.clear();
      (s.data || []).forEach((r) => staff.set(r.user_id, r));
      (st.data || []).forEach((r) => statuses.set(r.id, r));
      const rc = await sb.from('oa_aktivitas').select('*').order('created_at', { ascending: false }).limit(40);
      recent = (rc.data || []).reverse();
      recent.forEach(markAkt);
    }
    onRemote({ type: 'reset', recent });
    if (chan) sb.removeChannel(chan);
    chan = sb.channel('oa-kantor-' + user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'oa_tugas' }, (p) => {
        const row = p.new && p.new.id ? p.new : p.old;
        if (p.eventType !== 'DELETE' && p.new.aktif && (mgr || p.new.staff_id === user.id)) tugas.set(p.new.id, p.new);
        else tugas.delete(row.id);
        onRemote({ type: 'tugas' });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'oa_konten_bank' }, () => onRemote({ type: 'konten' }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'oa_jobdesk' }, () => onRemote({ type: 'konten' }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'oa_naskah' }, () => onRemote({ type: 'konten' }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'oa_bahan' }, () => onRemote({ type: 'konten' }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'oa_jobdesk_jenis' }, () => onRemote({ type: 'konten' }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'oa_lapor_konten' }, () => onRemote({ type: 'lapor' }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'oa_link_toko' }, () => onRemote({ type: 'link' }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'oa_template_bank' }, (p) => {
        bank = p.eventType === 'DELETE' ? null : p.new.teks;
        onRemote({ type: 'bank' });
      });
    if (mgr) {
      chan = chan
        .on('postgres_changes', { event: '*', schema: 'public', table: 'oa_staff' }, (p) => {
          if (p.eventType === 'DELETE') staff.delete(p.old.user_id); else staff.set(p.new.user_id, p.new);
          if (p.new?.user_id === user.id && p.new.peran !== profile.peran) { profile = p.new; start(); onChange(); }
          else if (p.new?.user_id === user.id && p.new.karakter !== profile.karakter) { profile = p.new; onChange(); }
          onRemote({ type: 'staff' });
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'oa_status' }, (p) => {
          if (p.eventType === 'DELETE') statuses.delete(p.old.id); else statuses.set(p.new.id, p.new);
          onRemote({ type: 'status', staffId: (p.new || p.old).staff_id });
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'oa_aktivitas' }, (p) => takeAkt(p.new));
    } else {
      // staff: ikuti perubahan profil sendiri (misalnya diangkat jadi Ketua)
      chan = chan.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'oa_staff', filter: `user_id=eq.${user.id}` }, (p) => {
        if (p.new.peran !== profile.peran) { profile = p.new; start(); onChange(); }
        else if (['akses_dokumen', 'akses_gudang', 'akses_keuangan', 'akses_absen', 'karakter', 'divisi'].some((k) => p.new[k] !== profile[k])) { profile = p.new; onChange(); }
      });
    }
    chan.subscribe((st) => { rtStatus = st; });
    // Cadangan kalau siaran langsung (realtime) Supabase tidak sampai: ambil ulang data secara berkala.
    clearInterval(poll);
    // Hemat kuota data Supabase: siaran langsung sudah mengirim perubahan, jadi cadangan cukup jarang.
    // Kalau siaran langsung putus, tetap cepat (seperti dulu).
    poll = setInterval(() => {
      const putus = rtStatus !== 'SUBSCRIBED';
      const jeda = putus ? (mgr ? 15000 : 60000) : (mgr ? 120000 : 300000);
      if (putus || Date.now() - lastRefresh >= jeda - 1000) refresh();
    }, 15000);
  }

  function newDay() {
    if (dayKey !== startOfToday().toDateString()) { kirimHariIni.clear(); postHariIni.clear(); dayKey = startOfToday().toDateString(); }
  }
  function countKirim(r) {
    if (r.pos !== 'kirim' || (r.created_at && r.created_at < startOfToday().toISOString())) return;
    if (isPost(r)) postHariIni.set(r.staff_id, (postHariIni.get(r.staff_id) || 0) + 1);
    else kirimHariIni.set(kKey(r), (kirimHariIni.get(kKey(r)) || 0) + 1);
  }
  function markAkt(r) {
    seenAkt.add(r.id);
    if (!lastAktAt || r.created_at > lastAktAt) lastAktAt = r.created_at;
    if (seenAkt.size > 5000) seenAkt.clear();
  }
  function takeAkt(r) {
    if (!r || seenAkt.has(r.id)) return;
    markAkt(r);
    newDay();
    countKirim(r);
    onRemote({ type: 'aksi', row: r });
  }

  let refreshing = false;
  async function refresh() {
    if (!profile || refreshing) return;
    refreshing = true;
    lastRefresh = Date.now();
    try {
      await loadTugas();
      // daftar konten (bank, naskah, jobdesk, bahan) paling sering 15 menit sekali; perubahan langsung datang lewat siaran
      if (rtStatus !== 'SUBSCRIBED' || Date.now() - lastKonten > 900000) { lastKonten = Date.now(); onRemote({ type: 'konten' }); }
      if (!isMgr()) {
        onRemote({ type: 'tugas' });
        // cadangan kalau siaran langsung tidak sampai: karakter kantor yang diatur Owner
        const me = await sb.from('oa_staff').select('karakter').eq('user_id', user.id).maybeSingle();
        if (!me.error && me.data && (me.data.karakter || null) !== (profile.karakter || null)) { profile = { ...profile, karakter: me.data.karakter }; onChange(); }
        return;
      }
      const since = lastAktAt || new Date(Date.now() - 3600e3).toISOString();
      const [s, st, ak] = await Promise.all([
        sb.from('oa_staff').select('*'),
        sb.from('oa_status').select('*'),
        sb.from('oa_aktivitas').select('*').gte('created_at', since).order('created_at', { ascending: true }).limit(200)
      ]);
      if (s.error || st.error) return;
      const before = [...staff.keys()].sort().join();
      staff.clear(); (s.data || []).forEach((r) => staff.set(r.user_id, r));
      statuses.clear(); (st.data || []).forEach((r) => statuses.set(r.id, r));
      const changed = before !== [...staff.keys()].sort().join();
      onRemote({ type: 'segar', staffChanged: changed });
      (ak.data || []).forEach(takeAkt);
    } catch { /* jaringan putus sebentar: coba lagi di putaran berikutnya */ }
    finally { refreshing = false; }
  }

  /* ---------- Tugas balas komentar (Owner & Ketua) ---------- */
  async function addTugas(rows) {
    if (!isMgr()) throw new Error('Hanya Owner atau Ketua yang boleh membagi tugas.');
    const clean = rows.map((r) => ({
      akun_nama: r.akun_nama, platform: r.platform, konten: r.konten?.trim() ? r.konten.trim().slice(0, 200) : null,
      staff_id: r.staff_id, shift: r.shift, hari: r.hari, dibuat_oleh: user.id
    }));
    const { data, error } = await sb.from('oa_tugas').insert(clean).select();
    if (error) throw new Error(friendly(error));
    (data || []).forEach((t) => tugas.set(t.id, t));
    return data;
  }
  // Tidak pernah dihapus: hanya dinonaktifkan supaya riwayat tetap ada.
  async function deactivateTugas(ids) {
    if (!ids.length) return;
    const { error } = await sb.from('oa_tugas').update({ aktif: false, nonaktif_at: new Date().toISOString() }).in('id', ids);
    if (error) throw new Error(friendly(error));
    ids.forEach((id) => tugas.delete(id));
  }
  async function setPeran(uid, peran) {
    if (profile?.peran !== 'owner') throw new Error('Hanya Owner yang bisa mengubah peran staff.');
    const { data, error } = await sb.from('oa_staff').update({ peran }).eq('user_id', uid).select().single();
    if (error) throw new Error(/row-level|permission/i.test(error.message || '') ? 'Hanya Owner yang bisa mengubah peran staff.' : friendly(error));
    staff.set(uid, data);
  }
  async function setDivisi(uid, divisi) {
    if (profile?.peran !== 'owner') throw new Error('Hanya Owner yang bisa mengatur divisi.');
    const { data, error } = await sb.from('oa_staff').update({ divisi }).eq('user_id', uid).select().single();
    if (error) throw new Error(/divisi/.test(error.message || '') ? 'Kolom divisi belum ada. Jalankan ulang mode-tim.sql terbaru di Supabase.' : friendly(error));
    staff.set(uid, data);
  }
  async function setKarakter(uid, karakter) {
    if (profile?.peran !== 'owner' && uid !== user?.id) throw new Error('Hanya Owner yang bisa mengatur karakter staff lain.');
    const { data, error } = await sb.from('oa_staff').update({ karakter: karakter || null }).eq('user_id', uid).select().single();
    if (error) throw new Error(/karakter/.test(error.message || '') ? 'Kolom karakter belum ada. Jalankan ulang mode-tim.sql terbaru (versi 13) di Supabase.' : friendly(error));
    staff.set(uid, data);
    if (uid === user?.id) profile = data;
  }
  async function setAksesDokumen(uid, boleh) {
    if (profile?.peran !== 'owner') throw new Error('Hanya Owner yang bisa mengatur akses surat jalan.');
    const { data, error } = await sb.from('oa_staff').update({ akses_dokumen: !!boleh }).eq('user_id', uid).select().single();
    if (error) throw new Error(/akses_dokumen/.test(error.message || '') ? 'Kolom akses belum ada. Jalankan ulang mode-tim.sql terbaru di Supabase.' : friendly(error));
    staff.set(uid, data);
  }
  // ID staff di mesin fingerprint (versi 15); kosong = hapus pasangan
  async function setIdFingerprint(uid, id) {
    if (profile?.peran !== 'owner') throw new Error('Hanya Owner yang bisa mengatur ID fingerprint.');
    const v = String(id || '').trim();
    if (v && !/^\d{1,20}$/.test(v)) throw new Error('ID fingerprint berupa angka (sesuai nomor di mesin).');
    const { data, error } = await sb.from('oa_staff').update({ id_fingerprint: v || null }).eq('user_id', uid).select().single();
    if (error) throw new Error(/id_fingerprint/.test(error.message || '') ? 'Kolom ID fingerprint belum ada. Jalankan ulang mode-tim.sql terbaru (versi 15) di Supabase.' : friendly(error));
    staff.set(uid, data);
    if (uid === user?.id) profile = data;
    return data;
  }
  // akses tombol Gudang / Keuangan (versi 14)
  async function setAksesWeb(uid, kolom, boleh) {
    if (profile?.peran !== 'owner') throw new Error('Hanya Owner yang bisa mengatur akses.');
    if (!['akses_gudang', 'akses_keuangan', 'akses_absen'].includes(kolom)) throw new Error('Akses tidak dikenal.');
    const { data, error } = await sb.from('oa_staff').update({ [kolom]: !!boleh }).eq('user_id', uid).select().single();
    if (error) throw new Error(/akses_(gudang|keuangan|absen)/.test(error.message || '') ? 'Kolom akses belum ada. Jalankan ulang mode-tim.sql terbaru (versi 19) di Supabase.' : friendly(error));
    staff.set(uid, data);
    if (uid === user?.id) profile = data;
    return data;
  }

  async function saveBank(teks) {
    const { error } = await sb.from('oa_template_bank').upsert({ id: 1, teks, updated_by: user.id, updated_at: new Date().toISOString() });
    if (error) throw new Error(friendly(error));
    bank = teks;
  }
  const postOf = (uid) => { if (dayKey) newDay(); return postHariIni.get(uid) || 0; };
  const kirimOf = (uid, akun, platform) => {
    if (dayKey) newDay();
    return kirimHariIni.get(`${uid}|${akun.toLowerCase()}|${platform}`) || 0;
  };

  // Status gabungan satu staff untuk kantor: tidak online = keluar kantor
  function staffStatus(uid) {
    const s = staff.get(uid);
    if (!s || Date.now() - new Date(s.last_seen).getTime() > ONLINE_MS) return 'mati';
    const mine = [...statuses.values()].filter((r) => r.staff_id === uid);
    if (mine.some((r) => r.status === 'error')) return 'error';
    if (mine.some((r) => r.status === 'aktif' || r.status === 'memuat')) return 'aktif';
    return 'jeda';
  }
  const accountsOf = (uid) => [...statuses.values()].filter((r) => r.staff_id === uid);


  // Unggah tahan WiFi lemot: file dipotong 6 MB; kalau sinyal putus, lanjut dari potongan terakhir
  // (bukan dari nol) dan dicoba ulang otomatis. Kalau aplikasi ditutup di tengah jalan, file yang sama
  // dilanjutkan saat diunggah lagi. Hasil: { data: { path }, error } — pakai path dari hasil ini.
  async function unggahTahan(bucket, path, file, onProgress) {
    let token = null;
    try { token = (await sb.auth.getSession()).data?.session?.access_token || null; } catch { /* */ }
    if (!window.tus || !token || !cfg?.url) return sb.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false });
    const endpoint = `${String(cfg.url).replace(/\/+$/, '')}/storage/v1/upload/resumable`;
    return new Promise((resolve) => {
      const up = new window.tus.Upload(file, {
        endpoint,
        chunkSize: 6 * 1024 * 1024,
        retryDelays: [0, 2000, 5000, 10000, 20000, 30000, 45000, 60000, 60000, 60000, 60000, 60000],
        headers: { authorization: `Bearer ${token}`, 'x-upsert': 'false' },
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        metadata: { bucketName: bucket, objectName: path, contentType: file.type || 'application/octet-stream', cacheControl: '3600' },
        onShouldRetry: (e) => { const st = e?.originalResponse?.getStatus?.(); return !st || st >= 500 || st === 423 || st === 429 || st === 408; },
        onBeforeRequest: async (req) => {
          // sesi bisa diperbarui saat unggah lama
          try { const t = (await sb.auth.getSession()).data?.session?.access_token; if (t) req.setHeader('authorization', `Bearer ${t}`); } catch { /* */ }
        },
        onProgress: (kirim, total) => { if (onProgress) onProgress(kirim, total); },
        onSuccess: () => resolve({ data: { path: up.options.metadata.objectName }, error: null }),
        onError: (e) => {
          const st = e?.originalResponse?.getStatus?.();
          const isi = String(e?.originalResponse?.getBody?.() || e?.message || e || '');
          resolve({ data: null, error: { message: st === 413 || /too large|exceeded/i.test(isi) ? 'file too large' : st === 403 || st === 401 ? 'Unauthorized' : isi || 'Gagal mengunggah' } });
        }
      });
      up.findPreviousUploads().then((lama) => {
        const sama = lama.find((x) => x.metadata?.bucketName === bucket);
        if (sama) { up.options.metadata = { ...up.options.metadata, objectName: sama.metadata.objectName }; up.resumeFromPreviousUpload(sama); }
        up.start();
      }).catch(() => up.start());
    });
  }

  return {
    init, login, register, logout, tiket, get tiketAlasan() { return tiketAlasan; }, sendStatus, sendAction, removeAccount, syncAll, staffStatus, accountsOf, friendly,
    addTugas, deactivateTugas, setPeran, setDivisi, setKarakter, setAksesDokumen, setAksesWeb, setIdFingerprint, saveBank, kirimOf, postOf,
    get isManager() { return isMgr(); },
    get isKetua() { return profile?.peran === 'ketua'; },
    get tugas() { return tugas; },
    get statuses() { return statuses; },
    get myTugas() { return user ? [...tugas.values()].filter((t) => t.staff_id === user.id) : []; },
    get bank() { return bank; },
    get uid() { return user?.id; },
    get realtime() { return rtStatus; },
    // akses tabel untuk Studio Konten; aturan RLS di Supabase tetap berlaku
    from: (t) => sb.from(t),
    storage: (b) => sb.storage.from(b),
    unggahTahan,
    rpc: (fn, args) => sb.rpc(fn, args),
    get connected() { return !!profile; },
    get needsProfile() { return !!user && !profile; },
    get isOwner() { return profile?.peran === 'owner'; },
    // Surat jalan & invoice: tanpa Mode tim boleh; di Mode tim hanya Owner dan staff yang diberi akses
    get canDokumen() { return !profile || profile.peran === 'owner' || !!profile.akses_dokumen; },
    // impor absen fingerprint: Owner, Ketua, atau staf yang diberi izin
    get canAbsen() { return isMgr() || !!profile?.akses_absen; },
    get canGudang() { return !!profile && (profile.peran === 'owner' || profile.akses_gudang !== false); },
    get canKeuangan() { return !!profile && (profile.peran === 'owner' || !!profile.akses_keuangan || /^keuangan$/i.test(profile.divisi || '')); },
    get profile() { return profile; },
    get email() { return user?.email; },
    get cfg() { return cfg; },
    get staff() { return staff; }
  };
})();
