/*
  Kantor 3D: gedung potong dengan satu ruangan per akun (tampilan Akun saya) atau per staff (tampilan Tim).
  Karakter kotak berkacamata duduk di meja. Status nyata menentukan isi ruangan:
  - aktif: lampu ruangan terang, layar menyala, karakter mengetik
  - memuat: lingkaran berputar di atas kepala
  - jeda: karakter tertidur (Zz)
  - error: papan nama merah dan tanda seru
  - mati: ruangan gelap, kursi kosong, papan "Belum dibuka"
  Aksi nyata (balas komen, kirim, posting) membuat karakter melompat, gelembung teks muncul,
  dan penghitung KIRIM di papan nama bertambah. Saat tidak ada yang bergerak, tidak ada frame yang digambar.
  Pustaka 3D (three.js, lisensi MIT) baru dimuat saat Kantor 3D pertama kali dibuka.
*/
let threeReady = null;
function loadThree() {
  if (window.THREE) return Promise.resolve();
  threeReady ||= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'vendor/three.min.js';
    s.onload = ok; s.onerror = () => { threeReady = null; fail(new Error('Pustaka 3D gagal dimuat.')); };
    document.head.appendChild(s);
  });
  return threeReady;
}

function makeOffice3D(kind) {
  const TEAM = { tiktok: 'TikTok', tiktokshop: 'TikTok Shop', shopee: 'Shopee', instagram: 'Instagram', facebook: 'Facebook', threads: 'Threads', whatsapp: 'WhatsApp', gmail: 'Gmail', chatgpt: 'ChatGPT', flow: 'Google Flow', lainnya: 'Lainnya' };
  const W = 5, D = 4.4, H = 3.7;              // ukuran satu ruangan
  const C = {
    floor: '#c99a6c', floor2: '#b88a5e', wall: '#f1e6d3', wallOff: '#7c7468', trim: '#41464f', desk: '#dcbd8e', leg: '#3d4149',
    skin: '#ef8f6b', skin2: '#d97a5a', glass: '#26272b', mon: '#23262d', sky: '#a9cbe8', night: '#22344d', pot: '#f3f1ec', leaf: '#4f8a4b', chair: '#3a3f48'
  };
  const counts = new Map();                  // penghitung KIRIM per id, bertahan saat tampilan digambar ulang
  let host, opts, wrap, canvas, renderer, scene, camera, rooms = new Map();
  let raf = 0, lastT = 0, busyUntil = 0, mounted = false, ro = null, view = { yaw: 0, zoom: 1 }, target, baseDist = 20;
  let drag = null, hover = null, caption, banner;

  const T = () => window.THREE;
  const night = () => { const h = new Date().getHours(); return h >= 18 || h < 6; };

  /* ---------- tekstur tulisan ---------- */
  function textTex(draw, w, h) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    draw(ctx, w, h);
    const t = new (T().CanvasTexture)(cv);
    t.colorSpace = T().SRGBColorSpace; t.anisotropy = 4;
    return { cv, ctx, tex: t, redraw: (fn) => { ctx.clearRect(0, 0, w, h); fn(ctx, w, h); t.needsUpdate = true; } };
  }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function fitText(ctx, text, maxW, size, weight = '800') {
    let s = size;
    do { ctx.font = `${weight} ${s}px "Segoe UI", system-ui, sans-serif`; s -= 2; } while (ctx.measureText(text).width > maxW && s > 14);
  }

  function drawSign(r) {
    return (ctx, w, h) => {
      const off = r.status === 'mati', err = r.status === 'error';
      roundRect(ctx, 6, 6, w - 12, h - 12, 18);
      ctx.fillStyle = err ? '#b8322c' : off ? '#5d5952' : '#fbf8f2'; ctx.fill();
      ctx.lineWidth = 6; ctx.strokeStyle = err ? '#7d1d18' : '#2b2e34'; ctx.stroke();
      ctx.fillStyle = r.color; ctx.fillRect(22, 22, 18, h - 44);
      ctx.fillStyle = err || off ? '#fff' : '#1f2227';
      fitText(ctx, r.name.toUpperCase(), w - 250, 50);
      ctx.textBaseline = 'middle'; ctx.fillText(r.name.toUpperCase(), 58, h * 0.4);
      ctx.font = '600 28px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = err || off ? 'rgba(255,255,255,.85)' : '#5b6170';
      const sub = opts?.subOf ? opts.subOf(r.id) : null;
      ctx.fillText(sub || (off ? 'Belum dibuka' : err ? 'Gagal memuat' : r.status === 'jeda' ? 'Istirahat' : (TEAM[r.platform] || r.platform)), 58, h * 0.74);
      // kotak penghitung
      const bx = w - 176, bw = 150;
      roundRect(ctx, bx, 26, bw, h - 52, 14); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#2b2e34'; ctx.stroke();
      ctx.fillStyle = '#2b2e34'; ctx.font = '800 22px "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(opts?.counterLabelOf?.(r.id) || opts?.counterLabel || 'KIRIM', bx + bw / 2, 52);
      ctx.fillStyle = r.pop > 0 ? '#1f9d55' : '#1f2227'; ctx.font = '900 54px "Segoe UI", system-ui, sans-serif';
      const live = opts?.liveCount ? opts.liveCount(r.id) : null;
      ctx.fillText(String(live ?? (counts.get(r.id) || 0)), bx + bw / 2, h * 0.66);
      ctx.textAlign = 'left';
    };
  }
  function drawScreen(r) {
    return (ctx, w, h) => {
      const on = r.status !== 'mati';
      ctx.fillStyle = on ? r.color : '#15171b'; ctx.fillRect(0, 0, w, h);
      if (!on) return;
      ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fillRect(14, 14, w - 28, 22);
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      for (let i = 0; i < 4; i++) ctx.fillRect(14, 50 + i * 18, (w - 28) * (0.5 + ((i * 37) % 40) / 100), 9);
    };
  }
  function bubbleTex(text, warn) {
    return textTex((ctx, w, h) => {
      ctx.font = '700 34px "Segoe UI", system-ui, sans-serif';
      const tw = Math.min(w - 40, ctx.measureText(text).width + 44);
      const x = (w - tw) / 2;
      roundRect(ctx, x, 8, tw, h - 30, 20); ctx.fillStyle = warn ? '#c73a33' : '#ffffff'; ctx.fill();
      ctx.lineWidth = 5; ctx.strokeStyle = '#2b2e34'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w / 2 - 12, h - 23); ctx.lineTo(w / 2, h - 6); ctx.lineTo(w / 2 + 12, h - 23); ctx.fillStyle = warn ? '#c73a33' : '#fff'; ctx.fill();
      ctx.fillStyle = warn ? '#fff' : '#1f2227'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      let t = text; while (ctx.measureText(t).width > tw - 36 && t.length > 4) t = t.slice(0, -2);
      ctx.fillText(t === text ? t : t + '…', w / 2, (h - 22) / 2 + 6);
    }, 512, 112);
  }

  /* ---------- bahan bangunan ---------- */
  const mats = new Map();
  function mat(color, extra) {
    const key = color + JSON.stringify(extra || {});
    if (!mats.has(key)) mats.set(key, new (T().MeshStandardMaterial)({ color, roughness: 0.85, metalness: 0, ...(extra || {}) }));
    return mats.get(key);
  }
  function box(w, h, d, material, x = 0, y = 0, z = 0, parent) {
    const m = new (T().Mesh)(new (T().BoxGeometry)(w, h, d), material);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
    if (parent) parent.add(m);
    return m;
  }
  function woodTex() {
    return textTex((ctx, w, h) => {
      ctx.fillStyle = C.floor; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? C.floor2 : C.floor; ctx.fillRect(0, i * (h / 8), w, h / 8 - 2);
        ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(0, (i + 1) * (h / 8) - 2, w, 2);
        ctx.fillRect(((i * 97) % w), i * (h / 8), 2, h / 8);
      }
    }, 256, 256).tex;
  }

  function buildCharacter(r) {
    const g = new (T().Group)();
    const body = box(0.78, 0.72, 0.52, mat(r.color), 0, 0.98, 0, g);
    box(0.8, 0.12, 0.54, mat('#ffffff', { roughness: 0.6 }), 0, 1.3, 0.0, g);              // kerah
    const head = new (T().Group)(); head.position.set(0, 1.78, 0); g.add(head);
    box(1.0, 0.86, 0.86, mat(C.skin), 0, 0, 0, head);
    box(1.02, 0.18, 0.88, mat(C.skin2), 0, 0.38, 0, head);                                   // poni
    box(0.32, 0.2, 0.05, mat(C.glass), -0.22, 0.04, 0.45, head);                              // kacamata
    box(0.32, 0.2, 0.05, mat(C.glass), 0.22, 0.04, 0.45, head);
    box(0.14, 0.04, 0.05, mat(C.glass), 0, 0.08, 0.45, head);
    box(0.08, 0.08, 0.04, mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.3 }), -0.26, 0.05, 0.48, head);
    box(0.08, 0.08, 0.04, mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.3 }), 0.18, 0.05, 0.48, head);
    box(0.22, 0.05, 0.04, mat('#7a3a2a'), 0, -0.22, 0.45, head);                              // mulut
    if (r.karakter === 'cewek') {                                                              // rambut panjang
      box(1.06, 1.05, 0.22, mat('#3b2a22'), 0, -0.12, -0.42, head);
      box(0.16, 0.95, 0.7, mat('#3b2a22'), -0.54, -0.1, -0.08, head);
      box(0.16, 0.95, 0.7, mat('#3b2a22'), 0.54, -0.1, -0.08, head);
    }
    const armL = new (T().Group)(); armL.position.set(-0.5, 1.22, 0.05); g.add(armL);
    const armR = new (T().Group)(); armR.position.set(0.5, 1.22, 0.05); g.add(armR);
    box(0.2, 0.55, 0.2, mat(r.color), 0, -0.25, 0, armL); box(0.18, 0.16, 0.18, mat(C.skin), 0, -0.56, 0, armL);
    box(0.2, 0.55, 0.2, mat(r.color), 0, -0.25, 0, armR); box(0.18, 0.16, 0.18, mat(C.skin), 0, -0.56, 0, armR);
    armL.rotation.x = -0.9; armR.rotation.x = -0.9;
    box(0.28, 0.5, 0.3, mat('#30343c'), -0.2, 0.42, 0.18, g); box(0.28, 0.5, 0.3, mat('#30343c'), 0.2, 0.42, 0.18, g);
    return { g, head, armL, armR, body };
  }

  function buildRoom(r, col, floor, cols) {
    const THREE = T();
    const g = new THREE.Group();
    g.position.set((col - (cols - 1) / 2) * W, floor * H, 0);
    g.userData.id = r.id;
    r.wallMat = new THREE.MeshStandardMaterial({ color: C.wall, roughness: 0.95 });
    r.floorMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: woodTex(), roughness: 0.8 });
    const fl = box(W, 0.22, D, r.floorMat, 0, -0.11, 0, g); fl.userData.id = r.id;
    const back = box(W, H, 0.2, r.wallMat, 0, H / 2, -D / 2, g); back.userData.id = r.id;
    box(0.14, H, D, mat(C.wall2 || '#e3d4bb'), -W / 2 + 0.07, H / 2, 0, g).userData.id = r.id;
    box(W, 0.12, 0.24, mat(C.trim), 0, 0.06, -D / 2 + 0.12, g);                              // plint
    // jendela
    r.skyMat = new THREE.MeshStandardMaterial({ color: night() ? C.night : C.sky, emissive: night() ? '#0b1626' : '#7fb0d8', emissiveIntensity: 0.35 });
    box(1.9, 1.15, 0.05, r.skyMat, -0.95, 2.05, -D / 2 + 0.13, g);
    [[-0.95, 2.65, 2.0, 0.08], [-0.95, 1.46, 2.0, 0.08]].forEach(([x, y, w, h]) => box(w, h, 0.08, mat(C.trim), x, y, -D / 2 + 0.16, g));
    [-1.95, -0.95, 0.05].forEach((x) => box(0.08, 1.25, 0.08, mat(C.trim), x, 2.05, -D / 2 + 0.16, g));
    // papan nama
    r.sign = textTex(drawSign(r), 768, 192);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.82), new THREE.MeshBasicMaterial({ map: r.sign.tex, transparent: true }));
    sign.position.set(0, H - 0.66, D / 2 - 0.35); g.add(sign); sign.userData.id = r.id;
    box(0.03, 0.3, 0.03, mat('#2f3238'), -1.4, H - 0.18, D / 2 - 0.35, g); box(0.03, 0.3, 0.03, mat('#2f3238'), 1.4, H - 0.18, D / 2 - 0.35, g);
    // meja, kursi, monitor
    box(2.5, 0.12, 1.0, mat(C.desk), 0, 0.98, 0.35, g);
    [[-1.15, 0.0], [1.15, 0.0], [-1.15, 0.7], [1.15, 0.7]].forEach(([x, z]) => box(0.08, 0.92, 0.08, mat(C.leg), x, 0.46, z, g));
    box(0.95, 0.12, 0.85, mat(C.chair), 0, 0.5, -0.55, g); box(0.95, 1.0, 0.12, mat(C.chair), 0, 1.05, -0.98, g);
    r.screen = textTex(drawScreen(r), 256, 160);
    r.screenMat = new THREE.MeshStandardMaterial({ map: r.screen.tex, emissive: '#ffffff', emissiveMap: r.screen.tex, emissiveIntensity: 0.55 });
    const mon = new THREE.Group(); mon.position.set(-0.78, 1.04, 0.45); mon.rotation.y = 0.45; g.add(mon);
    box(0.95, 0.62, 0.06, mat(C.mon), 0, 0.42, 0, mon); box(0.06, 0.12, 0.06, mat(C.mon), 0, 0.06, 0, mon);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.53), r.screenMat); scr.position.set(0, 0.42, 0.035); mon.add(scr);
    box(0.7, 0.04, 0.3, mat('#e9e9e4'), 0.25, 1.06, 0.45, g);                                 // keyboard
    box(0.5, 0.06, 0.36, mat('#ffffff'), 0.85, 1.07, 0.5, g);                                  // kertas
    // tanaman
    box(0.42, 0.42, 0.42, mat(C.pot), W / 2 - 0.45, 0.21, -D / 2 + 0.5, g);
    box(0.55, 0.6, 0.55, mat(C.leaf), W / 2 - 0.45, 0.72, -D / 2 + 0.5, g);
    // lampu gantung
    box(1.6, 0.08, 0.3, mat('#2f3238'), 0.6, H - 0.5, -1.3, g);
    r.lampMat = new THREE.MeshStandardMaterial({ color: '#fff7e0', emissive: '#fff1c4', emissiveIntensity: 0.9 });
    box(1.5, 0.03, 0.24, r.lampMat, 0.6, H - 0.55, -1.3, g);
    box(0.03, 0.45, 0.03, mat('#2f3238'), 0.0, H - 0.25, -1.3, g); box(0.03, 0.45, 0.03, mat('#2f3238'), 1.2, H - 0.25, -1.3, g);
    // karakter
    r.char = buildCharacter(r); r.char.g.position.set(0, 0, -0.45); g.add(r.char.g);
    // penanda status di atas kepala
    r.ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 8, 24, Math.PI * 1.5), new THREE.MeshBasicMaterial({ color: '#2f6fe4' }));
    r.ring.position.set(0, 2.6, -0.45); g.add(r.ring);
    r.zz = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex((ctx, w, h) => { ctx.font = '900 90px "Segoe UI"'; ctx.fillStyle = '#5b6170'; ctx.fillText('Zz', 10, 95); }, 160, 120).tex, transparent: true }));
    r.zz.scale.set(0.7, 0.52, 1); r.zz.position.set(0.6, 2.4, -0.45); g.add(r.zz);
    r.warn = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex('!', true).tex, transparent: true, depthTest: false }));
    r.warn.renderOrder = 9;
    r.warn.scale.set(1.3, 0.29, 1); r.warn.position.set(0, 2.6, -0.45); g.add(r.warn);
    r.group = g;
    applyStatus(r);
    return g;
  }

  function buildEmpty(col, floor, cols) {
    const g = new (T().Group)();
    g.position.set((col - (cols - 1) / 2) * W, floor * H, 0);
    box(W, 0.22, D, mat('#bfae98'), 0, -0.11, 0, g);
    box(W, H, 0.2, mat('#e9dcc6'), 0, H / 2, -D / 2, g);
    box(0.14, H, D, mat('#e3d4bb'), -W / 2 + 0.07, H / 2, 0, g);
    box(1.9, 1.15, 0.05, mat(night() ? C.night : C.sky), 0, 2.05, -D / 2 + 0.13, g);
    box(0.42, 0.42, 0.42, mat(C.pot), W / 2 - 0.6, 0.21, -D / 2 + 0.6, g);
    box(0.55, 0.7, 0.55, mat(C.leaf), W / 2 - 0.6, 0.77, -D / 2 + 0.6, g);
    box(1.2, 0.5, 0.6, mat('#9c8f7d'), -1.2, 0.25, -D / 2 + 0.5, g);
    return g;
  }

  function applyStatus(r) {
    const off = r.status === 'mati';
    r.char.g.visible = !off;
    r.wallMat.color.set(off ? C.wallOff : C.wall);
    r.floorMat.color.set(off ? '#77706a' : '#ffffff');
    r.lampMat.emissiveIntensity = off ? 0 : 0.9;
    r.screenMat.emissiveIntensity = off ? 0 : 0.55;
    r.ring.visible = r.status === 'memuat';
    r.zz.visible = r.status === 'jeda';
    r.warn.visible = r.status === 'error' || r.status === 'panggil';
    const wText = r.status === 'panggil' || r.status === 'error' ? (opts?.warnOf?.(r.id) || '!') : '!';
    if (r.warnText !== wText) {
      r.warnText = wText; r.warn.material.map?.dispose(); r.warn.material.map = bubbleTex(wText, true).tex; r.warn.material.needsUpdate = true;
      r.warn.scale.set(wText.length > 2 ? 2.2 : 1.3, wText.length > 2 ? 0.48 : 0.29, 1);
    }
    r.warn.position.y = r.status === 'panggil' ? 2.38 : 2.6;
    if (false) {
    }
    if (r.status !== 'panggil') { r.char.armR.rotation.set(-0.9, 0, 0); }
    r.sign.redraw(drawSign(r));
    r.screen.redraw(drawScreen(r));
    if (r.status === 'jeda') { r.char.head.rotation.z = 0.25; r.char.head.rotation.x = 0.2; } else { r.char.head.rotation.set(0, 0, 0); }
  }

  /* ---------- kamera & gerak ---------- */
  function layoutCamera() {
    const w = wrap.clientWidth || 800, h = wrap.clientHeight || 500;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const cols = wrap._cols, floors = wrap._floors;
    const bw = cols * W, bh = floors * H;
    const fitW = (bw / 2 + 0.5) / Math.tan((camera.fov * Math.PI / 180) / 2) / camera.aspect;
    const fitH = (bh / 2 + 0.7) / Math.tan((camera.fov * Math.PI / 180) / 2);
    baseDist = Math.max(fitW, fitH) + D * 0.5;
    target = new (T().Vector3)(0, bh / 2 - 0.15, 0);
    placeCamera();
  }
  function placeCamera() {
    const d = baseDist * view.zoom, yaw = view.yaw;
    camera.position.set(target.x + Math.sin(yaw) * d, target.y + d * 0.1, target.z + Math.cos(yaw) * d);
    camera.lookAt(target);
    kick(1);
  }
  function kick(sec) { busyUntil = Math.max(busyUntil, performance.now() + sec * 1000); if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(tick); } }
  function anyActive() { for (const r of rooms.values()) if (r.status === 'aktif' || r.status === 'memuat' || r.status === 'jeda' || r.status === 'panggil') return true; return false; }

  let frameGap = 0;
  function tick(now) {
    raf = 0;
    if (!mounted) return;
    const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
    frameGap += dt;
    const visible = wrap.offsetParent !== null && document.visibilityState === 'visible';
    const live = anyActive();
    if (visible && (frameGap >= 1 / 30 || now < busyUntil)) {
      frameGap = 0;
      const t = now / 1000;
      for (const r of rooms.values()) {
        const ch = r.char;
        if (r.status === 'aktif') {
          ch.armL.rotation.x = -0.95 + Math.sin(t * 14 + r.seed) * 0.18;
          ch.armR.rotation.x = -0.95 + Math.sin(t * 14 + r.seed + Math.PI) * 0.18;
          ch.head.position.y = 1.78 + Math.sin(t * 3 + r.seed) * 0.02;
        }
        if (r.status === 'memuat') r.ring.rotation.z = -t * 5;
        if (r.status === 'jeda') r.zz.position.y = 2.4 + (t * 0.4 + r.seed) % 0.5;
        if (r.status === 'error') r.warn.material.opacity = 0.6 + Math.sin(t * 6) * 0.4;
        if (r.status === 'panggil') {                                   // melambai: tangan kanan diangkat & digoyang
          ch.armR.rotation.x = -2.9; ch.armR.rotation.z = 0.35 + Math.sin(t * 9 + r.seed) * 0.45;
          ch.armL.rotation.x = -0.95 + Math.sin(t * 14 + r.seed) * 0.18;
          r.warn.position.y = 2.38 + Math.sin(t * 3) * 0.04;
        }
        // lompat saat ada aksi
        if (r.hopUntil > now) { const k = 1 - (r.hopUntil - now) / 600; ch.g.position.y = Math.sin(Math.min(1, k) * Math.PI) * 0.45; }
        else if (ch.g.position.y) ch.g.position.y = 0;
        if (r.bubble) {
          const left = r.bubbleUntil - now;
          r.bubble.position.y = 2.3 + Math.min(0.12, (2600 - left) / 5000);
          r.bubble.material.opacity = Math.min(1, left / 400);
          if (left <= 0) { r.group.remove(r.bubble); r.bubble.material.map.dispose(); r.bubble.material.dispose(); r.bubble = null; }
        }
        if (r.plane) {
          const k = (now - r.plane.start) / 1400;
          if (k >= 1) { r.group.remove(r.plane.mesh); r.plane = null; }
          else { r.plane.mesh.position.set(0.3 + k * 2.2, 1.3 + Math.sin(k * Math.PI) * 1.3, 0.4 - k * 2.4); r.plane.mesh.rotation.y = -0.8; }
        }
        if (r.pop > 0 && r.popUntil < now) { r.pop = 0; r.sign.redraw(drawSign(r)); }
      }
      renderer.render(scene, camera);
    }
    if (live || now < busyUntil) raf = requestAnimationFrame(tick);
  }

  /* ---------- interaksi ---------- */
  const ray = () => new (T().Raycaster)();
  function pick(ev) {
    const rect = canvas.getBoundingClientRect();
    const p = new (T().Vector2)(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
    const rc = ray(); rc.setFromCamera(p, camera);
    const hit = rc.intersectObjects([...rooms.values()].map((r) => r.group), true)[0];
    let o = hit?.object;
    while (o && !o.userData.id) o = o.parent;
    return o?.userData.id || null;
  }
  function bindInput() {
    canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, moved: false }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      if (drag) {
        const dx = e.clientX - drag.x;
        if (Math.abs(dx) > 4) drag.moved = true;
        view.yaw = Math.max(-0.6, Math.min(0.6, drag.yaw - dx / 400));
        placeCamera();
        return;
      }
      const id = pick(e);
      if (id !== hover) { hover = id; canvas.style.cursor = id ? 'pointer' : 'grab'; canvas.title = id ? `${rooms.get(id)?.name || ''}: klik untuk detail` : ''; }
    });
    canvas.addEventListener('pointerup', (e) => {
      const d = drag; drag = null;
      if (d && !d.moved) { const id = pick(e); if (id && opts.onClick) opts.onClick(id); }
    });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.zoom = Math.max(0.45, Math.min(1.4, view.zoom * (e.deltaY > 0 ? 1.08 : 0.92))); placeCamera(); }, { passive: false });
    canvas.addEventListener('dblclick', () => { view = { yaw: 0, zoom: 1 }; placeCamera(); });
  }

  function paintBanner() {
    if (!banner) return;
    const list = [...rooms.values()];
    const on = list.filter((r) => r.status !== 'mati').length;
    if (opts?.bannerOf) { const [b, sp] = opts.bannerOf(); banner.querySelector('b').textContent = b; banner.querySelector('span').textContent = sp; return; }
    banner.querySelector('b').textContent = kind === 'tim' ? 'KANTOR TIM OLELAA' : 'KANTOR OLELAA';
    banner.querySelector('span').textContent = `${kind === 'tim' ? 'ONLINE' : 'AKTIF'} ${on}/${list.length}`;
  }
  function showCaption(text) {
    if (!caption) return;
    caption.textContent = text;
    caption.classList.remove('on'); void caption.offsetWidth; caption.classList.add('on');
    clearTimeout(caption._t); caption._t = setTimeout(() => caption.classList.remove('on'), 3200);
  }

  /* ---------- API sama dengan kantor 2D ---------- */
  function unmount() {
    mounted = false;
    if (raf) cancelAnimationFrame(raf); raf = 0;
    ro?.disconnect(); ro = null;
    if (renderer) { renderer.dispose(); renderer.forceContextLoss?.(); }
    scene?.traverse((o) => { o.geometry?.dispose(); if (o.material?.map) o.material.map.dispose(); });
    mats.forEach((m) => m.dispose()); mats.clear();
    renderer = scene = camera = null;
    rooms.clear();
  }

  async function mount(container, people, o) {
    const token = {}; mount.token = token;
    host = container; opts = o;
    if (!people.length) { unmount(); host.innerHTML = o.emptyHTML; return; }
    if (!window.THREE) {
      host.innerHTML = '<div class="o3d-load">Menyiapkan kantor 3D…</div>';
      try { await loadThree(); } catch (e) { host.innerHTML = '<div class="empty"><b>Kantor 3D tidak bisa dibuka</b>Klik "Tampilan 2D" di atas untuk memakai kantor biasa.</div>'; return; }
      if (mount.token !== token) return;
    }
    const prevView = view;
    unmount();
    const THREE = T();
    host.innerHTML = '';
    wrap = document.createElement('div'); wrap.className = 'o3d'; host.appendChild(wrap);
    canvas = document.createElement('canvas'); canvas.className = 'o3d-canvas'; wrap.appendChild(canvas);
    banner = document.createElement('div'); banner.className = 'o3d-banner'; banner.innerHTML = '<b></b><span></span>'; wrap.appendChild(banner);
    caption = document.createElement('div'); caption.className = 'o3d-caption'; wrap.appendChild(caption);
    const hint = document.createElement('div'); hint.className = 'o3d-hint'; hint.textContent = o.hint || 'Geser untuk memutar · scroll untuk zoom · klik ruangan untuk detail'; wrap.appendChild(hint);

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(28, 1.6, 0.5, 400);
    scene.add(new THREE.HemisphereLight('#fff8ee', '#8a7a68', 2.3), new THREE.AmbientLight('#ffffff', 0.5));
    const sun = new THREE.DirectionalLight('#fff3dc', 2.2);
    const n = people.length, cols = n <= 3 ? n : n <= 8 ? 4 : n <= 15 ? 5 : 6, floors = Math.ceil(n / cols);
    sun.position.set(-cols * W * 0.6, floors * H + 12, 18); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const ext = Math.max(cols * W, floors * H) * 0.75 + 4;
    Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 120 });
    sun.target.position.set(0, floors * H / 2, 0); scene.add(sun, sun.target);
    wrap._cols = cols; wrap._floors = floors;
    // tanah dan atap
    const ground = box(cols * W + 1.2, 0.3, D + 1.2, mat('#cfc4b4'), 0, -0.37, 0.2); scene.add(ground);
    for (let c = 0; c < cols; c++) box(W, 0.26, D + 0.2, mat('#e7dccb'), (c - (cols - 1) / 2) * W, floors * H + 0.02, 0, scene);
    box(0.16, floors * H, D, mat('#e3d4bb'), cols * W / 2 - 0.08, floors * H / 2, 0, scene);

    // urutan: per platform seperti kantor 2D, mengisi dari lantai atas
    const order = [...people].sort((a, b) => (a.platform === b.platform ? 0 : a.platform < b.platform ? -1 : 1));
    order.forEach((p, i) => {
      const r = {
        id: p.id, name: p.name, platform: p.platform, karakter: p.karakter || null, color: o.colors[p.platform] || '#8a92a3',
        status: o.statusOf(p.id), seed: (i * 1.7) % 6.28, pop: 0, popUntil: 0, hopUntil: 0, bubble: null, plane: null
      };
      if (o.countOf && !counts.has(p.id)) counts.set(p.id, o.countOf(p.id) || 0);
      rooms.set(p.id, r);
      const floorIdx = floors - 1 - Math.floor(i / cols);
      scene.add(buildRoom(r, i % cols, floorIdx, cols));
    });

    for (let i = n; i < cols * floors; i++) scene.add(buildEmpty(i % cols, floors - 1 - Math.floor(i / cols), cols));
    mounted = true;
    view = prevView;
    bindInput();
    let lastW = 0;
    ro = new ResizeObserver(() => requestAnimationFrame(() => {
      if (!mounted) return;
      const w = wrap.clientWidth; if (!w || w === lastW) { if (w) kick(0.5); return; }
      lastW = w;
      const h = Math.round(Math.min(opts?.maxH || 720, Math.max(340, w * (floors > 2 ? 0.72 : 0.58))));
      wrap.style.height = h + 'px'; renderer.setSize(w, h, false); layoutCamera();
    }));
    ro.observe(wrap);
    paintBanner();
    kick(1.5);
  }

  function pulse(id, job) {
    const r = rooms.get(id); if (!r || !mounted) return;
    const now = performance.now();
    r.hopUntil = now + 600;
    if (r.bubble) { r.group.remove(r.bubble); r.bubble.material.map.dispose(); r.bubble.material.dispose(); }
    const label = String(job.label || '').replace(/^[^:]+:\s*/, '');
    const sp = new (T().Sprite)(new (T().SpriteMaterial)({ map: bubbleTex(label || 'Aksi', job.kind === 'warn').tex, transparent: true, depthTest: false }));
    sp.scale.set(2.5, 0.55, 1); sp.position.set(1.05, 2.3, -0.45); sp.renderOrder = 10;
    r.group.add(sp); r.bubble = sp; r.bubbleUntil = now + 2600;
    if (job.st === 'kirim' || job.st === 'upload') {
      counts.set(id, (counts.get(id) || 0) + 1);
      r.pop = 1; r.popUntil = now + 1500; r.sign.redraw(drawSign(r));
      const plane = new (T().Mesh)(new (T().ConeGeometry)(0.14, 0.45, 3), mat('#ffffff'));
      plane.rotation.z = -Math.PI / 2; r.group.add(plane); r.plane = { mesh: plane, start: now };
    }
    showCaption(`${r.name} · ${label}`);
    kick(3);
  }
  function setStatus(id, status) {
    const r = rooms.get(id); if (!r || r.status === status) return;
    const prev = r.status; r.status = status;
    applyStatus(r);
    if (kind === 'toko') { r.hopUntil = performance.now() + 600; if (status === 'panggil') showCaption(`${r.name} · ${opts?.warnOf?.(id) || 'perlu dicek'}`); }
    else {
      if (prev === 'mati' && status !== 'mati') { r.hopUntil = performance.now() + 600; showCaption(`${r.name} · ${kind === 'tim' ? 'Masuk kantor' : 'Akun dibuka'}`); }
      if (status === 'mati' && prev !== 'mati') showCaption(`${r.name} · ${kind === 'tim' ? 'Keluar kantor' : 'Akun ditutup'}`);
    }
    paintBanner();
    kick(1.5);
  }
  const has = (id) => rooms.has(id);
  /** gambar ulang papan nama & tanda (angka berubah tanpa ganti status) */
  function refresh(id) { const r = rooms.get(id); if (!r || !mounted) return; applyStatus(r); paintBanner(); kick(1); }
  return { mount, pulse, setStatus, has, unmount, refresh };
}

/* Kantor yang dipakai aplikasi: bisa 3D (bawaan) atau 2D, dipilih lewat tombol di atas kantor */
let kantor3D = (() => { try { return localStorage.getItem('kantor-3d') === '1'; } catch { return false; } })();
function makeKantor(o2d, kind) {
  const o3d = makeOffice3D(kind);
  let last = null;
  const cur = () => (kantor3D ? o3d : o2d);
  return {
    mount(c, p, o) { last = [c, p, o]; if (kantor3D) o3d.mount(c, p, o); else { o3d.unmount(); o2d.mount(c, p, o); } },
    pulse: (id, job) => cur().pulse(id, job),
    setStatus: (id, s) => cur().setStatus(id, s),
    has: (id) => cur().has(id),
    refresh: (id) => { if (kantor3D) o3d.refresh(id); },
    get is3D() { return kantor3D; },
    setLayout: (l) => o2d.setLayout(l),
    getLayout: () => o2d.getLayout(),
    enableEdit: (v) => o2d.enableEdit(v),
    remount() { if (last) this.mount(...last); }
  };
}
const Office = makeKantor(Office2D, 'akun');
const TeamOffice = makeKantor(TeamOffice2D, 'tim');
function setKantor3D(v) {
  kantor3D = !!v;
  try { localStorage.setItem('kantor-3d', kantor3D ? '1' : '0'); } catch {}
  document.body.classList.toggle('kantor-3d', kantor3D);
  Office.remount(); TeamOffice.remount();
}
document.body.classList.toggle('kantor-3d', kantor3D);
