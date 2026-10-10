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
  const kirimHariIni = new Map(); // "staff|akun|platform" -> jumlah Kirim hari ini (Owner/Ketua)
  let bank = null;              // teks bank template tim, null kalau belum ada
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
    return 'Terjadi kendala saat menghubungi Supabase. Coba lagi sebentar lagi.';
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
    cfg = { url: url.trim().replace(/\/+$/, ''), key: key.trim() };
    if (!/^https:\/\/.+/.test(cfg.url)) throw new Error('Project URL harus diawali https://');
    if (!cfg.key) throw new Error('Kunci anon wajib diisi.');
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
    listenScreenRequests();
  }
  async function beat() {
    if (!profile) return;
    await sb.from('oa_staff').update({ last_seen: new Date().toISOString() }).eq('user_id', user.id);
  }

  async function logout() {
    clearInterval(hb);
    if (chan) { sb.removeChannel(chan); chan = null; }
    stopScreenChannels();
    try { await sb?.auth.signOut(); } catch {}
    user = null; profile = null; bank = null;
    staff.clear(); statuses.clear(); sentStatus.clear(); tugas.clear(); kirimHariIni.clear();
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
    for (const a of accounts) { const e = await sendStatus(a, statusOf(a.id), true); if (e) errs.push(`${a.name}: ${e}`); }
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
    kirimHariIni.clear();
    dayKey = startOfToday().toDateString();
    const r = await sb.from('oa_aktivitas').select('staff_id,akun_nama,platform,pos,created_at')
      .eq('pos', 'kirim').gte('created_at', startOfToday().toISOString()).limit(20000);
    (r.data || []).forEach((x) => kirimHariIni.set(kKey(x), (kirimHariIni.get(kKey(x)) || 0) + 1));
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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'oa_template_bank' }, (p) => {
        bank = p.eventType === 'DELETE' ? null : p.new.teks;
        onRemote({ type: 'bank' });
      });
    if (mgr) {
      chan = chan
        .on('postgres_changes', { event: '*', schema: 'public', table: 'oa_staff' }, (p) => {
          if (p.eventType === 'DELETE') staff.delete(p.old.user_id); else staff.set(p.new.user_id, p.new);
          if (p.new?.user_id === user.id && p.new.peran !== profile.peran) { profile = p.new; start(); onChange(); }
          onRemote({ type: 'staff' });
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'oa_status' }, (p) => {
          if (p.eventType === 'DELETE') statuses.delete(p.old.id); else statuses.set(p.new.id, p.new);
          onRemote({ type: 'status', staffId: (p.new || p.old).staff_id });
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'oa_aktivitas' }, (p) => {
          const r = p.new;
          if (dayKey !== startOfToday().toDateString()) { kirimHariIni.clear(); dayKey = startOfToday().toDateString(); }
          if (r.pos === 'kirim') kirimHariIni.set(kKey(r), (kirimHariIni.get(kKey(r)) || 0) + 1);
          onRemote({ type: 'aksi', row: r });
        });
    } else {
      // staff: ikuti perubahan profil sendiri (misalnya diangkat jadi Ketua)
      chan = chan.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'oa_staff', filter: `user_id=eq.${user.id}` }, (p) => {
        if (p.new.peran !== profile.peran) { profile = p.new; start(); onChange(); }
      });
    }
    chan.subscribe();
  }

  /* ---------- Lihat layar staff ----------
     Lewat realtime broadcast privat: gambar tidak disimpan di database, hanya diteruskan.
     Topik "oa-minta:<staff>" = Owner/Ketua minta dilihat; "oa-layar:<staff>" = gambar dari staff.
     Staff hanya mengirim selama ada yang melihat (permintaan diperbarui tiap 8 detik). */
  let reqChan = null, frameChan = null, watchedUntil = 0, watchedBy = '';
  const priv = { config: { private: true, broadcast: { self: false } } };
  async function realtimeAuth() { try { await sb.realtime.setAuth(); } catch { /* versi lama: otomatis */ } }
  async function listenScreenRequests() {
    stopScreenChannels();
    await realtimeAuth();
    reqChan = sb.channel('oa-minta:' + user.id, priv)
      .on('broadcast', { event: 'lihat' }, ({ payload }) => {
        const first = Date.now() > watchedUntil;
        watchedUntil = Date.now() + 20000;
        watchedBy = String(payload?.oleh || 'Owner').slice(0, 60);
        if (first) onRemote({ type: 'dilihat', by: watchedBy });
      })
      .subscribe();
    frameChan = sb.channel('oa-layar:' + user.id, priv).subscribe();
  }
  function stopScreenChannels() {
    if (reqChan) { sb.removeChannel(reqChan); reqChan = null; }
    if (frameChan) { sb.removeChannel(frameChan); frameChan = null; }
    watchedUntil = 0;
  }
  function sendFrame(payload) {
    if (!frameChan || Date.now() > watchedUntil) return false;
    frameChan.send({ type: 'broadcast', event: 'frame', payload });
    return true;
  }
  // Owner/Ketua: mulai melihat layar satu staff. Mengembalikan fungsi untuk berhenti.
  function watchScreen(staffId, onFrame) {
    if (!isMgr()) return () => {};
    let ask = null, recv = null, t = 0, stopped = false;
    (async () => {
      await realtimeAuth();
      if (stopped) return;
      recv = sb.channel('oa-layar:' + staffId, priv).on('broadcast', { event: 'frame' }, ({ payload }) => onFrame(payload)).subscribe();
      ask = sb.channel('oa-minta:' + staffId, priv).subscribe((st) => {
        if (st !== 'SUBSCRIBED' || stopped) return;
        const send = () => ask.send({ type: 'broadcast', event: 'lihat', payload: { oleh: profile.nama } });
        send();
        t = setInterval(send, 8000);
      });
    })();
    return () => {
      stopped = true;
      clearInterval(t);
      if (ask) sb.removeChannel(ask);
      if (recv) sb.removeChannel(recv);
    };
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
  async function saveBank(teks) {
    const { error } = await sb.from('oa_template_bank').upsert({ id: 1, teks, updated_by: user.id, updated_at: new Date().toISOString() });
    if (error) throw new Error(friendly(error));
    bank = teks;
  }
  const kirimOf = (uid, akun, platform) => {
    if (dayKey && dayKey !== startOfToday().toDateString()) { kirimHariIni.clear(); dayKey = startOfToday().toDateString(); }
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

  return {
    init, login, register, logout, sendStatus, sendAction, removeAccount, syncAll, staffStatus, accountsOf, friendly,
    addTugas, deactivateTugas, setPeran, saveBank, kirimOf, sendFrame, watchScreen,
    get beingWatched() { return Date.now() < watchedUntil; },
    get watchedBy() { return watchedBy; },
    get isManager() { return isMgr(); },
    get isKetua() { return profile?.peran === 'ketua'; },
    get tugas() { return tugas; },
    get statuses() { return statuses; },
    get myTugas() { return user ? [...tugas.values()].filter((t) => t.staff_id === user.id) : []; },
    get bank() { return bank; },
    get uid() { return user?.id; },
    get connected() { return !!profile; },
    get needsProfile() { return !!user && !profile; },
    get isOwner() { return profile?.peran === 'owner'; },
    get profile() { return profile; },
    get email() { return user?.email; },
    get cfg() { return cfg; },
    get staff() { return staff; }
  };
})();
