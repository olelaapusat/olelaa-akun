/*
  Tampilan Kantor: kantor pixel-art isometrik, satu karyawan per akun.
  Latar, karakter, perabot, denah meja dan jalur lorong berasal dari proyek Claude Office (W17ANT, lisensi MIT),
  lihat assets/office/LICENSE-claude-office.txt. Semua posisi dalam persen dari ruangan 800x600.

  Perilaku:
  - Akun dibuka: karyawan masuk lewat pintu, berjalan lewat lorong ke mejanya.
  - Akun ditutup: karyawan berjalan keluar lewat pintu.
  - Aksi nyata: Komen -> papan tugas, Reaksi -> pojok dispenser, Posting/Kirim di platform -> layar upload,
    Cetak dokumen (Dokumen Penjualan) -> printer, Ketik/Buka -> di meja sendiri.
  - Error: tanda merah di atas kepala. Jendela diminimalkan: efek tidur.
  Gerak hanya berjalan saat ada karyawan yang bergerak; saat semua diam tidak ada frame yang digambar.
*/
// Pabrik kantor: satu untuk akun di komputer ini (Office), satu untuk tampilan Tim per lantai (TeamOffice)
function makeOffice() {
  const A = 'assets/office/';
  const CHARS = ['employee-1', 'employee-3', 'dev-1', 'dev-2', 'frontend-dev-1', 'explore-1', 'security-audit-1'];
  const CHAR_COWOK = ['employee-1', 'employee-3', 'dev-1', 'explore-1'];
  const CHAR_CEWEK = ['dev-2', 'frontend-dev-1', 'security-audit-1'];
  const charOf = (a) => { const list = a.karakter === 'cewek' ? CHAR_CEWEK : a.karakter === 'cowok' ? CHAR_COWOK : CHARS; return list[hash(a.id) % list.length]; };
  const CHAR_H = 13;     // tinggi karakter, % tinggi ruangan
  const SPEED = 9;       // % per detik
  const TEAM = {
    tiktok: 'TikTok', tiktokshop: 'TikTok Shop', shopee: 'Shopee', instagram: 'Instagram',
    facebook: 'Facebook', threads: 'Threads', whatsapp: 'WhatsApp', gmail: 'Gmail', chatgpt: 'ChatGPT', flow: 'Google Flow', lainnya: 'Lainnya'
  };

  // perabot: [sprite, x, y, tinggi % ruangan]
  const FURNITURE = [
    ['desk-left-rear', 42.4, 50.4, 17], ['desk-left-front', 46.7, 53, 17.7], ['desk-right-front', 39.9, 55.2, 17.7],
    ['desk-left-rear', 31.4, 64.8, 17], ['desk-left-front', 35.4, 67.5, 17.7], ['desk-right-front', 27.9, 70, 17.7],
    ['desk-left-rear', 59, 73.7, 17], ['desk-left-front', 62.6, 76, 17.7], ['desk-right-front', 55.4, 78.7, 17.7],
    ['desk-right-rear', 66.6, 71.1, 17],
    ['coffee-off', 78.5, 50.2, 8.5], ['filing', 45, 56.5, 9.3], ['printer', 85.4, 56.8, 11.5],
    ['plant-monstera', 91.9, 64.7, 11.8], ['plant-snake', 43.2, 37.9, 10.5], ['plant-money', 32, 71.2, 10.5],
    ['plant-money', 89.2, 65.7, 10.5], ['plant-monstera', 60.2, 80.4, 11.8]
  ];
  // meja: urutan pengisian dikelompokkan per kluster supaya satu tim duduk berdekatan
  const DESKS = [
    { x: 25.8, y: 71, f: 'rear-left', z: 85 }, { x: 37.9, y: 68.2, f: 'rear-right', z: 85 }, { x: 26.9, y: 59.2, f: 'front-left', z: 40 },
    { x: 38.5, y: 55.2, f: 'rear-left', z: 58 }, { x: 48.9, y: 52.9, f: 'rear-right', z: 70 }, { x: 38.8, y: 43.6, f: 'front-left', z: 30 },
    { x: 52.7, y: 78.8, f: 'rear-left', z: 95 }, { x: 65.9, y: 75.8, f: 'rear-right', z: 95 }, { x: 55.2, y: 66.8, f: 'front-left', z: 55 },
    { x: 68.7, y: 66.2, f: 'front-right', z: 55 }
  ];
  // tim: tiap orang dapat meja di kluster berbeda dulu (meja sendiri), baru kursi kedua di kluster yang sama
  const SPREAD = [3, 6, 0, 9, 4, 7, 1, 8, 2, 5];
  // tempat berdiri cadangan untuk akun ke-11 dan seterusnya
  const EXTRA = [{ x: 36.3, y: 76.8 }, { x: 76.3, y: 70.5 }, { x: 18.5, y: 59.5 }, { x: 47.4, y: 58.3 }, { x: 57.5, y: 51.6 }, { x: 44.8, y: 63.1 }];
  const STATIONS = {
    buka: { x: 67.5, y: 48.9, f: 'front-right', label: 'Pintu' },
    komen: { x: 73.5, y: 56.7, f: 'rear-left', label: 'Papan tugas (Komen)' },
    reaksi: { x: 56, y: 47.7, f: 'rear-left', label: 'Pojok reaksi' },
    kirim: { x: 81, y: 63, f: 'rear-left', label: 'Printer (cetak dokumen)' },
    upload: { x: 23.5, y: 53.6, f: 'rear-left', label: 'Studio upload (posting & kirim)' },
    gudang: { x: 47.8, y: 57.6, f: 'rear-left', label: 'Rak arsip (buka Gudang)' }
  };
  // Studio upload: karpet, layar besar berdiri (miring mengikuti dinding kiri), lampu ring + HP, papan neon.
  const MIRING = 'matrix(1,-0.5,0,1,0,0)';
  const STUDIO_SVG = `<svg viewBox="0 0 224 252" preserveAspectRatio="none">
    <polygon points="88,146 132,168 88,190 44,168" fill="#262b38" stroke="#11141b" stroke-width="2"/>
    <polygon points="88,152 120,168 88,184 56,168" fill="none" stroke="#ff5a7e" stroke-width="1.5" opacity=".75"/>
    <g transform="translate(-150,4)">
    <path d="M168 178 L168 92" stroke="#2c313d" stroke-width="3"/>
    <path d="M168 178 L156 190 M168 178 L180 190 M168 178 L168 192" stroke="#2c313d" stroke-width="2.5"/>
    <ellipse cx="168" cy="78" rx="15" ry="17" fill="none" stroke="#fff6dc" stroke-width="5" class="st-ring"/>
    <ellipse cx="168" cy="78" rx="15" ry="17" fill="none" stroke="#3a4152" stroke-width="1.2"/>
    <rect x="163.5" y="68" width="9" height="17" rx="1.5" fill="#10131a"/><rect x="164.8" y="69.5" width="6.4" height="13" fill="#25c2d6" opacity=".8"/>
    </g>
    <path d="M52 128 L52 160 M60 124 L60 156" stroke="#2c313d" stroke-width="4"/>
    <polygon points="40,160 72,144 84,150 52,166" fill="#1f232d"/>
    <g transform="translate(8,86) ${MIRING}">
      <rect x="0" y="0" width="98" height="62" rx="3" fill="#10131a"/>
      <rect x="3" y="3" width="92" height="56" rx="1.5" fill="#1b2130"/>
      <rect x="3" y="3" width="92" height="7" fill="#262e42"/>
      <circle cx="7" cy="6.5" r="1.4" fill="#ff5f57"/><circle cx="11" cy="6.5" r="1.4" fill="#febc2e"/><circle cx="15" cy="6.5" r="1.4" fill="#28c840"/>
      <rect x="20" y="4.8" width="22" height="3.4" rx="1.7" fill="#3a4560"/>
      <rect x="6" y="13" width="13" height="5" rx="2.5" fill="#25c2d6"/><rect x="21" y="13" width="13" height="5" rx="2.5" fill="#ee4d2d"/>
      <rect x="36" y="13" width="13" height="5" rx="2.5" fill="#d6409f"/><rect x="51" y="13" width="13" height="5" rx="2.5" fill="#3b82f6"/>
      <rect x="6" y="21" width="40" height="28" rx="1.5" fill="#e9d8b8"/>
      <path d="M6 28 h40 M6 35 h40 M6 42 h40" stroke="#cdb48a" stroke-width="1.2"/>
      <path d="M14 21 v28 M26 21 v28 M38 21 v28" stroke="#d9c39c" stroke-width=".8"/>
      <circle cx="26" cy="35" r="6.5" fill="#000" opacity=".55"/><polygon points="24,31.5 24,38.5 30,35" fill="#fff"/>
      <rect x="6" y="52" width="40" height="3" rx="1.5" fill="#323b52"/>
      <rect x="6" y="52" width="40" height="3" rx="1.5" fill="#7ee2b8" class="st-prog"/>
      <rect x="50" y="21" width="41" height="6" rx="1" fill="#232b3d"/><rect x="52" y="23" width="3" height="2" fill="#28c840"/><rect x="57" y="23" width="26" height="2" rx="1" fill="#5a6782"/>
      <rect x="50" y="29" width="41" height="6" rx="1" fill="#232b3d"/><rect x="52" y="31" width="3" height="2" fill="#28c840"/><rect x="57" y="31" width="20" height="2" rx="1" fill="#5a6782"/>
      <rect x="50" y="37" width="41" height="6" rx="1" fill="#232b3d"/><rect x="52" y="39" width="3" height="2" fill="#febc2e" class="st-kedip"/><rect x="57" y="39" width="23" height="2" rx="1" fill="#5a6782"/>
      <rect x="50" y="46" width="41" height="9" rx="1.5" fill="#ff3b6b"/><rect x="58" y="49.5" width="25" height="2" rx="1" fill="#fff"/>
      <rect x="0" y="0" width="98" height="62" rx="3" fill="none" stroke="#3a4152" stroke-width="2"/>
      <rect x="3" y="3" width="92" height="56" fill="url(#stKilap)" opacity=".18"/>
    </g>
    <defs><linearGradient id="stKilap" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <g transform="translate(16,55) ${MIRING}">
      <rect x="0" y="0" width="84" height="17" rx="2.5" fill="#0d0f15" stroke="#ff5a7e" stroke-width="1.6"/>
      <text x="42" y="12.2" text-anchor="middle" class="st-neon">STUDIO UPLOAD</text>
    </g>
  </svg>`;
  const FX = { komen: 'typing', ketik: 'typing', reaksi: 'thumb-up', kirim: 'rocket', upload: 'rocket', buka: 'star', gudang: 'typing' };
  const WP = {
    'door': [67.5, 48.9, ['door-2', 'door-3']], 'door-2': [64, 46.6, ['door', 'water-1', 'n6']], 'door-3': [69.9, 50.8, ['door', 'coffee-1', 's10', 'n7']],
    'water-1': [53.3, 46.6, ['door-2', 'water-2', 's5']], 'water-2': [56, 47.7, ['water-1', 'door-2', 'n10']],
    's6': [38.8, 43.6, ['s4', 'water-1']], 's4': [38.5, 55.2, ['s6', 's5', 's3', 'filing', 'n19']], 's5': [48.9, 52.9, ['s4', 'water-1', 'filing', 's9']],
    'filing': [47.8, 57.6, ['s4', 's5', 's9', 'n4']], 's3': [26.9, 59.2, ['s4', 's1']], 's1': [25.8, 71, ['s3', 's2', 'n12']],
    's2': [37.9, 68.2, ['s1', 's4', 's7', 'n2']], 's9': [55.2, 66.8, ['filing', 's5', 's7', 's10']], 's10': [68.7, 66.2, ['s9', 's8', 'door-3', 'coffee-1']],
    's7': [52.7, 78.8, ['s9', 's2', 's8']], 's8': [65.9, 75.8, ['s7', 's10', 'n22']], 'coffee-1': [73.5, 56.7, ['door-3', 'coffee-2', 's10']],
    'coffee-2': [76.2, 58.4, ['coffee-1', 'printer']], 'printer': [81, 63, ['coffee-2', 'n23']],
    'n1': [44.8, 63.1, ['n3']], 'n2': [57.5, 51.6, ['s2', 'n5']], 'n3': [37.5, 67.6, ['n1']], 'n4': [44.3, 63.3, ['filing', 'n14']],
    'n5': [47.4, 58.3, ['n2']], 'n6': [57, 52.2, ['door-2', 'n8']], 'n7': [63.9, 46.8, ['door-3']], 'n8': [68.5, 49.9, ['n6']],
    'n10': [55.6, 49.2, ['water-2']], 'n12': [36.3, 76.8, ['s1', 'n13']], 'n13': [25.8, 72.2, ['n12', 'n16']], 'n14': [36.9, 76.7, ['n4']],
    'n16': [18.5, 59.5, ['n13', 'n18', 'upload']], 'upload': [23.5, 53.6, ['n16', 'n18', 'n19']], 'n18': [29.9, 47.1, ['n16', 'n20', 'upload']], 'n19': [18.3, 57.7, ['s4', 'upload']], 'n20': [38.8, 54.2, ['n18']],
    'n22': [76.3, 70.5, ['s8', 'n24']], 'n23': [66.8, 75.6, ['printer']], 'n24': [81.3, 62.5, ['n22']]
  };
  const ADJ = {};
  Object.entries(WP).forEach(([id, [, , cs]]) => cs.forEach((c) => {
    (ADJ[id] ||= new Set()).add(c); (ADJ[c] ||= new Set()).add(id);
  }));

  let host, room, opts, raf = 0, lastT = 0, editMode = false;
  let layout = { bg: null, seats: {}, stations: {} };
  const people = new Map();

  const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const div = (cls, parent) => { const d = document.createElement('div'); d.className = cls; parent && parent.appendChild(d); return d; };
  const isNight = () => { const h = new Date().getHours(); return h < 6 || h >= 18; };
  const station = (k) => ({ ...STATIONS[k], ...(layout.stations[k] || {}) });

  /* ---------- Jalur lewat lorong ---------- */
  function nearest(x, y) {
    let best = null, bd = Infinity;
    for (const [id, [wx, wy]] of Object.entries(WP)) {
      const d = (wx - x) ** 2 + (wy - y) ** 2;
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }
  function route(from, to) {
    if (layout.bg) return [[to.x, to.y]];
    const a = nearest(from[0], from[1]), b = nearest(to.x, to.y);
    const prev = { [a]: null }, q = [a];
    while (q.length) {
      const n = q.shift();
      if (n === b) break;
      for (const m of ADJ[n] || []) if (!(m in prev)) { prev[m] = n; q.push(m); }
    }
    const ids = [];
    if (b in prev) for (let n = b; n; n = prev[n]) ids.unshift(n);
    const pts = ids.map((id) => [WP[id][0], WP[id][1]]);
    // lewati titik awal kalau sudah dekat dengan posisi sekarang
    if (pts.length && Math.hypot(pts[0][0] - from[0], pts[0][1] - from[1]) < 1) pts.shift();
    pts.push([to.x, to.y]);
    return pts;
  }
  function dirOf(dx, dy) {
    if (dy < 0 && dx >= 0) return 'front-left';
    if (dy < 0 && dx < 0) return 'front-right';
    if (dy >= 0 && dx >= 0) return 'rear-left';
    return 'front-left';
  }

  /* ---------- Gambar ---------- */
  function setFacing(ch, f) {
    if (ch.facing === f) return;
    ch.facing = f;
    ch.img.src = `${A}chars/${ch.char}-${f}.png`;
  }
  function place(ch) {
    ch.el.style.left = ch.x + '%';
    ch.el.style.top = ch.y + '%';
    ch.el.style.zIndex = ch.mode === 'seat' ? ch.seat.z : Math.round(ch.y) + 1;
    ch.el.classList.toggle('away', ch.mode === 'away');
    ch.el.classList.toggle('walking', ch.mode === 'walk');
    ch.el.classList.toggle('working', ch.mode === 'work');
    ch.el.classList.toggle('typing', ch.mode === 'seat' && ch.status === 'aktif');
    ch.el.classList.toggle('error', ch.status === 'error' && ch.mode !== 'away');
    const fx = ch.fx || (ch.status === 'jeda' && ch.mode === 'seat' ? 'sleeping' : null);
    if (fx !== ch.fxShown) {
      ch.fxShown = fx;
      ch.fxImg.hidden = !fx;
      if (fx) ch.fxImg.src = `${A}fx/${fx}.png`;
    }
  }
  function say(ch, text, warn) {
    ch.bubble.textContent = text;
    ch.bubble.classList.toggle('warn', !!warn);
    ch.bubble.classList.add('on');
    clearTimeout(ch.hush);
  }
  function hush(ch, ms = 1600) {
    clearTimeout(ch.hush);
    ch.hush = setTimeout(() => { ch.bubble.classList.remove('on'); ch.fx = null; place(ch); }, ms);
  }

  /* ---------- Gerak ---------- */
  function walk(ch, target, then) {
    ch.path = route([ch.x, ch.y], target);
    ch.then = then;
    ch.mode = 'walk';
    wake();
  }
  function wake() { if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
    lastT = t;
    let moving = false;
    for (const ch of people.values()) {
      if (ch.mode === 'walk') {
        moving = true;
        const [tx, ty] = ch.path[0];
        const dx = tx - ch.x, dy = ty - ch.y, d = Math.hypot(dx, dy), step = SPEED * dt;
        setFacing(ch, dirOf(dx, dy));
        if (d <= step) {
          ch.x = tx; ch.y = ty; ch.path.shift();
          if (!ch.path.length) { const f = ch.then; ch.then = null; f && f(); }
        } else { ch.x += dx / d * step; ch.y += dy / d * step; }
        place(ch);
      } else if (ch.mode === 'work' || ch.mode === 'stand') {
        moving = true;
        if (performance.now() > ch.until) step(ch);
      }
    }
    raf = moving ? requestAnimationFrame(tick) : 0;
  }

  function sitDown(ch) {
    ch.x = ch.seat.x; ch.y = ch.seat.y;
    setFacing(ch, ch.seat.f || 'front-left');
    ch.mode = 'seat';
    place(ch);
    next(ch);
  }
  function next(ch) {
    if (ch.queue.length) return start(ch, ch.queue.shift());
    ch.busy = false;
  }
  function step(ch) {
    if (ch.mode === 'work') {
      ch.mode = ch.atDesk ? 'seat' : 'stand';
      ch.until = performance.now() + 1800;
      place(ch);
      if (ch.atDesk) { hush(ch); next(ch); }
      else if (ch.queue.length) start(ch, ch.queue.shift());
      return;
    }
    // berdiri di pos cukup lama: kembali ke meja
    hush(ch, 300);
    walk(ch, ch.seat, () => sitDown(ch));
  }
  function start(ch, job) {
    ch.busy = true;
    const warn = job.kind === 'warn';
    say(ch, job.label, warn);
    ch.fx = warn ? null : FX[job.st] || null;
    const atDesk = warn || job.st === 'ketik' || job.st === 'buka' || !STATIONS[job.st];
    const work = () => {
      ch.atDesk = atDesk;
      if (!atDesk) setFacing(ch, station(job.st).f);
      ch.mode = 'work'; ch.until = performance.now() + 1500;
      place(ch); wake();
    };
    if (atDesk) {
      if (ch.mode === 'seat') work(); else walk(ch, ch.seat, () => { sitDown(ch); ch.busy = true; work(); });
    } else {
      walk(ch, station(job.st), work);
    }
    place(ch);
  }

  /* ---------- API ---------- */
  function pulse(id, job) {
    const ch = people.get(id);
    if (!ch || ch.mode === 'away' || ch.leaving) return;
    if (ch.busy) {
      ch.queue.push(job);
      if (ch.queue.length > 4) ch.queue.splice(0, ch.queue.length - 4);
    } else start(ch, job);
  }

  function paintPc(ch) {
    if (!ch.pc || !opts.desk) return;
    const list = opts.desk(ch.id) || [];
    ch.pc.innerHTML = '';
    ch.pc.hidden = !list.length;
    const n = list.filter((r) => r.status === 'aktif' || r.status === 'memuat').length;
    ch.pc.title = `Komputer ${ch.name}: ${list.length} akun, ${n} sedang dibuka`;
    ch.pc.setAttribute('aria-label', ch.pc.title);
    list.slice(0, 8).forEach((r) => {
      const sc = document.createElement('i');
      sc.className = 'o-scr ' + (r.status === 'aktif' || r.status === 'memuat' ? 'on' : r.status === 'error' ? 'err' : '');
      sc.style.setProperty('--pc', opts.colors[r.platform] || '#8a92a3');
      sc.title = `${r.akun_nama} · ${TEAM[r.platform] || r.platform} · ${r.status === 'aktif' ? 'sedang dibuka' : r.status === 'memuat' ? 'memuat' : r.status === 'error' ? 'error' : 'ditutup'}`;
      ch.pc.appendChild(sc);
    });
    if (list.length > 8) ch.pc.appendChild(Object.assign(document.createElement('b'), { textContent: '+' + (list.length - 8) }));
  }

  // Saat tidak ada aksi: yang akunnya terbuka terlihat mengetik di mejanya, sesekali istirahat ke dispenser/kopi lalu kembali.
  const BREAKS = ['water-1', 'coffee-1'];
  const diam = matchMedia('(prefers-reduced-motion: reduce)');
  setInterval(() => {
    if (!room || editMode || layout.bg || document.hidden || diam.matches) return;
    const now = performance.now();
    people.forEach((ch) => {
      if (ch.busy || ch.mode !== 'seat' || ch.status !== 'aktif' || now < ch.breakAt) return;
      ch.breakAt = now + 180000 + Math.random() * 240000;
      const [bx, by] = WP[BREAKS.at(Math.floor(Math.random() * BREAKS.length))];
      ch.busy = true; ch.atDesk = false;
      walk(ch, { x: bx, y: by }, () => { setFacing(ch, 'rear-right'); ch.mode = 'stand'; ch.until = performance.now() + 5000; place(ch); wake(); });
    });
  }, 5000);

  function setStatus(id, status) {
    const ch = people.get(id); if (!ch) return;
    paintPc(ch);
    const prev = ch.status;
    ch.status = status;
    ch.tag.dataset.status = status;
    ch.el.setAttribute('aria-label', `${ch.name}, ${status}. Klik untuk lihat layar akun.`);
    if (prev === 'mati' && status !== 'mati' && ch.mode === 'away') {
      const door = station('buka');
      ch.x = door.x; ch.y = door.y; ch.leaving = false;
      ch.busy = true; ch.queue.length = 0;
      say(ch, 'Membuka akun');
      walk(ch, ch.seat, () => { sitDown(ch); hush(ch, 1200); });
    } else if (status === 'mati' && prev !== 'mati' && ch.mode !== 'away') {
      ch.queue.length = 0; ch.busy = true; ch.leaving = true; ch.fx = null;
      say(ch, 'Akun ditutup');
      walk(ch, station('buka'), () => { ch.mode = 'away'; ch.busy = false; ch.leaving = false; ch.bubble.classList.remove('on'); place(ch); });
    } else if (status === 'error' && prev !== 'error') {
      say(ch, 'Gagal memuat', true); hush(ch, 2500);
    }
    place(ch);
  }

  function seatFor(i, id) {
    const custom = layout.seats[id];
    const base = DESKS[i] || { ...EXTRA[(i - DESKS.length) % EXTRA.length], f: 'front-left' };
    return custom ? { ...base, x: custom.x, y: custom.y, z: Math.round(custom.y) } : { ...base, z: base.z ?? Math.round(base.y) };
  }

  function mount(container, accounts, o) {
    host = container; opts = o;
    const old = new Map(people);
    people.clear();
    host.innerHTML = '';
    if (!accounts.length) { host.innerHTML = o.emptyHTML; return; }

    room = div('o-room', host);
    room.style.backgroundImage = `url("${layout.bg || A + 'rooms/' + (isNight() ? 'office-night' : 'office-day') + '.jpg'}")`;
    if (!layout.bg) FURNITURE.forEach(([s, x, y, h]) => {
      const img = document.createElement('img');
      img.className = 'o-furn'; img.src = `${A}furniture/${s}.png`; img.alt = ''; img.draggable = false;
      Object.assign(img.style, { left: x + '%', top: y + '%', height: h + '%', zIndex: Math.round(y) });
      room.appendChild(img);
    });

    // layar upload: tempat berdiri saat posting/kirim ke platform
    if (!layout.bg) {
      const up = station('upload');
      const st = div('o-studio', room);
      st.innerHTML = STUDIO_SVG;
      // kotak studio: 28% x 42% ruangan (224 x 252 satuan = piksel ruangan 800x600)
      Object.assign(st.style, { left: (up.x - 12.5) + '%', top: (up.y - 27.3) + '%', zIndex: Math.round(up.y) - 2 });
      st.setAttribute('aria-hidden', 'true');
    }
    // legenda tim
    const counts = {};
    accounts.forEach((a) => (counts[a.platform] = (counts[a.platform] || 0) + 1));
    const legend = div('o-legend', room);
    Object.entries(counts).forEach(([p, n]) => {
      const s = document.createElement('span');
      s.style.setProperty('--pc', o.colors[p] || '#8a92a3');
      s.textContent = `${TEAM[p] || p} · ${n}`;
      legend.appendChild(s);
    });

    // urutan duduk: per platform, mengikuti urutan akun di daftar lengkap
    const order = [...o.all].sort((a, b) => a.platform === b.platform ? 0 : (a.platform < b.platform ? -1 : 1));
    const idx = new Map(order.map((a, i) => [a.id, o.spread ? (SPREAD.at(i) ?? i) : i]));

    accounts.forEach((a) => {
      const seat = seatFor(idx.get(a.id) ?? 0, a.id);
      const prev = old.get(a.id);
      const status = o.statusOf(a.id);
      const ch = {
        id: a.id, name: a.name, platform: a.platform, seat, status,
        char: charOf(a), x: seat.x, y: seat.y, facing: null,
        mode: status === 'mati' ? 'away' : 'seat', queue: [], busy: false, path: [], fx: null
      };
      // karyawan yang sedang di jalan saat tampilan digambar ulang: lanjut dari posisinya
      const resume = prev && prev.mode !== 'seat' && prev.mode !== 'away' && !editMode && status !== 'mati' ? prev : null;
      if (resume) { ch.x = resume.x; ch.y = resume.y; ch.queue = resume.queue; ch.mode = 'stand'; }

      ch.el = document.createElement('button');
      ch.el.className = 'o-char';
      ch.el.onclick = () => { if (!editMode) o.onClick(a.id); };
      ch.el.style.height = CHAR_H + '%';
      ch.el.style.setProperty('--pc', o.colors[a.platform] || '#8a92a3');
      ch.fxImg = document.createElement('img'); ch.fxImg.className = 'o-fx'; ch.fxImg.hidden = true; ch.fxImg.alt = '';
      ch.bubble = div('o-bubble'); ch.bubble.setAttribute('aria-live', 'polite');
      ch.img = document.createElement('img'); ch.img.className = 'o-sprite'; ch.img.alt = ''; ch.img.draggable = false;
      const mark = div('o-mark'); mark.textContent = '!';
      ch.tag = div('o-tag'); ch.tag.innerHTML = '<i></i><span></span>'; ch.tag.querySelector('span').textContent = a.name;
      ch.el.append(ch.bubble, ch.fxImg, mark, ch.img, ch.tag);
      room.appendChild(ch.el);
      if (o.desk) {   // komputer sendiri: satu layar per akun yang dipegang, menyala kalau akunnya sedang dibuka
        ch.pc = div('o-pc', room);
        Object.assign(ch.pc.style, { left: (seat.x + 2.4) + '%', top: (seat.y - 8.6) + '%', zIndex: Math.max(1, (seat.z || Math.round(seat.y)) - 1) });
        ch.pc.addEventListener('click', () => { if (!editMode) o.onClick(a.id); });
        paintPc(ch);
      }
      ch.breakAt = performance.now() + 60000 + Math.random() * 180000;
      people.set(a.id, ch);
      setFacing(ch, ch.mode === 'seat' ? seat.f || 'front-left' : dirOf(0, 1));
      ch.tag.dataset.status = status;
      ch.el.setAttribute('aria-label', `${a.name}, ${status}. Klik untuk lihat layar akun.`);
      place(ch);
      if (resume) {
        ch.busy = true;
        if (resume.bubble.classList.contains('on')) { say(ch, resume.bubble.textContent, resume.bubble.classList.contains('warn')); hush(ch); }
        walk(ch, seat, () => sitDown(ch));
      }
    });
    if ([...people.values()].some((c) => c.mode !== 'seat' && c.mode !== 'away')) wake();
    if (editMode) enableEdit(true);
  }

  /* ---------- Latar sendiri + atur posisi ---------- */
  const okPos = (p) => p && typeof p.x === 'number' && typeof p.y === 'number';
  function setLayout(l) {
    const seats = {}, stations = {};
    Object.entries(l?.seats || {}).forEach(([k, v]) => { if (okPos(v)) seats[k] = v; });
    Object.entries(l?.stations || {}).forEach(([k, v]) => { if (okPos(v)) stations[k] = v; });
    layout = { bg: l?.bg || null, seats, stations };
  }
  function getLayout() { return layout; }

  function enableEdit(on) {
    editMode = on;
    host?.classList.toggle('editing', on);
    room?.querySelectorAll('.o-pin').forEach((p) => p.remove());
    if (!on || !room) return;
    const mkPin = (label, pos, cls, onMove) => {
      const pin = document.createElement('button');
      pin.className = 'o-pin ' + cls; pin.textContent = label; pin.title = 'Geser untuk memindahkan';
      pin.style.left = pos.x + '%'; pin.style.top = pos.y + '%';
      pin.addEventListener('pointerdown', (e) => {
        e.preventDefault(); pin.setPointerCapture?.(e.pointerId);
        const r = room.getBoundingClientRect();
        let last = { x: pos.x, y: pos.y };
        const move = (ev) => {
          last = { x: +Math.max(0, Math.min(100, (ev.clientX - r.left) / r.width * 100)).toFixed(1), y: +Math.max(0, Math.min(100, (ev.clientY - r.top) / r.height * 100)).toFixed(1) };
          pin.style.left = last.x + '%'; pin.style.top = last.y + '%';
          onMove(last, false);
        };
        const up = () => { pin.removeEventListener('pointermove', move); pin.removeEventListener('pointerup', up); onMove(last, true); };
        pin.addEventListener('pointermove', move); pin.addEventListener('pointerup', up);
      });
      room.appendChild(pin);
    };
    Object.keys(STATIONS).forEach((k) => mkPin(STATIONS[k].label, station(k), 'st', (p, done) => {
      if (done) { layout.stations[k] = p; opts.onLayout(layout); }
    }));
    people.forEach((ch) => mkPin(ch.name, ch.seat, 'seat', (p, done) => {
      ch.seat = { ...ch.seat, x: p.x, y: p.y, z: Math.round(p.y) };
      if (ch.mode === 'seat') { ch.x = p.x; ch.y = p.y; place(ch); }
      if (done) { layout.seats[ch.id] = p; opts.onLayout(layout); }
    }));
  }

  // ganti latar siang/malam saat jam berganti
  setInterval(() => {
    if (!room || layout.bg) return;
    const want = `rooms/${isNight() ? 'office-night' : 'office-day'}.jpg`;
    if (!room.style.backgroundImage.includes(want)) room.style.backgroundImage = `url("${A}${want}")`;
  }, 60000);

  const has = (id) => people.has(id);
  return { mount, pulse, setStatus, setLayout, getLayout, enableEdit, has };
}
const Office2D = makeOffice();
const TeamOffice2D = makeOffice();
