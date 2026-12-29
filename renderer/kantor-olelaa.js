/*
  Kantor Olelaa (3D, satu lantai terbuka): toko TikTok Shop & Shopee dan tim duduk di satu kantor.
  - Zona TOKO: tiap toko = satu meja. Mengetik = ada pesanan, melambai + balon merah = butuh Owner,
    tidur = santai, tanda merah = koneksi putus.
  - Zona TIM: tiap staff = satu meja. Online = duduk & bekerja, offline = kursi kosong.
  - Pojok santai (sofa, rak buku, dispenser) & meja rapat hanya hiasan supaya terasa kantor.
  - Daftar di kiri: semua toko & staff dengan status; klik untuk rincian.
  Gambar hanya digambar ulang saat ada yang bergerak (hemat laptop). Pustaka three.js dimuat dari vendor.
*/
function makeKantorOlelaa() {
  const SEL_X = 2.3, SEL_Z = 2.7;            // ukuran satu tempat duduk
  const C = {
    floor: '#cfa77a', floor2: '#c29a6d', glass: '#bcd9ee', frame: '#3c4048', desk: '#f1ece4', leg: '#3c4048',
    chair: '#353a43', mon: '#22252c', skin: '#ef8f6b', skin2: '#d97a5a', lens: '#26272b', leaf: '#4f8a4b', pot: '#f3f1ec',
    sofa: '#5b7c99', rugToko: '#e9d6c0', rugTim: '#d8e3ea', wall: '#efe7da', shelf: '#8b6a4b'
  };
  let host, wrap, canvas, renderer, scene, camera, side, tip, opts = {};
  let seats = new Map(), mounted = false, raf = 0, lastT = 0, busyUntil = 0, gap = 0, ro = null;
  let view = { yaw: -0.62, pitch: 0.92, zoom: 1 }, target = null, dist = 30, drag = null, hoverId = null;
  let kunci = '';
  const T = () => window.THREE;
  const night = () => { const h = new Date().getHours(); return h >= 18 || h < 6; };

  /* ---------- bantuan gambar ---------- */
  function canvasTex(w, h, draw) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'); draw(ctx, w, h);
    const t = new (T().CanvasTexture)(cv); t.colorSpace = T().SRGBColorSpace; t.anisotropy = 4;
    return { cv, ctx, tex: t, redraw(fn) { ctx.clearRect(0, 0, w, h); fn(ctx, w, h); t.needsUpdate = true; } };
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function fit(ctx, text, maxW, size, weight = '800') { let s = size; do { ctx.font = `${weight} ${s}px "Segoe UI", system-ui, sans-serif`; s -= 2; } while (ctx.measureText(text).width > maxW && s > 12); }
  const mats = new Map();
  function mat(color, extra) {
    const k = color + JSON.stringify(extra || {});
    if (!mats.has(k)) mats.set(k, new (T().MeshStandardMaterial)({ color, roughness: 0.85, metalness: 0, ...(extra || {}) }));
    return mats.get(k);
  }
  function box(w, h, d, m, x, y, z, parent) {
    const o = new (T().Mesh)(new (T().BoxGeometry)(w, h, d), m);
    o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
  }
  function cyl(r, h, m, x, y, z, parent, seg = 14) {
    const o = new (T().Mesh)(new (T().CylinderGeometry)(r, r, h, seg), m);
    o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
  }
  function floorTex() {
    return canvasTex(512, 512, (ctx, w, h) => {
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = i % 2 ? C.floor2 : C.floor; ctx.fillRect(0, i * h / 16, w, h / 16);
        ctx.fillStyle = 'rgba(0,0,0,.10)'; ctx.fillRect(0, (i + 1) * h / 16 - 2, w, 2);
        ctx.fillRect((i * 151) % w, i * h / 16, 2, h / 16);
      }
    }).tex;
  }
  function labelFloor(text, w, color) {
    const t = canvasTex(1024, 160, (ctx, cw, ch) => {
      ctx.fillStyle = color; ctx.globalAlpha = 0.85; fit(ctx, text, cw - 40, 92, '900');
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, cw / 2, ch / 2);
    });
    const m = new (T().Mesh)(new (T().PlaneGeometry)(w, w * 160 / 1024), new (T().MeshBasicMaterial)({ map: t.tex, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; return m;
  }

  /* ---------- papan nama di atas kepala ---------- */
  function drawTag(s) {
    return (ctx, w, h) => {
      const off = s.status === 'mati', err = s.status === 'error', call = s.status === 'panggil';
      rr(ctx, 6, 6, w - 12, h - 12, 22);
      ctx.fillStyle = err ? '#b8322c' : off ? 'rgba(70,72,78,.88)' : '#fbf8f2'; ctx.fill();
      ctx.lineWidth = 6; ctx.strokeStyle = call ? '#c73a33' : '#2b2e34'; ctx.stroke();
      ctx.fillStyle = s.color; ctx.fillRect(22, 24, 14, h - 48);
      const ada = s.count != null;
      const tw = w - (ada ? 230 : 70);
      ctx.fillStyle = err || off ? '#fff' : '#1f2227'; ctx.textBaseline = 'middle';
      fit(ctx, s.name.toUpperCase(), tw, 48); ctx.fillText(s.name.toUpperCase(), 52, h * 0.38);
      ctx.font = '600 28px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = err || off ? 'rgba(255,255,255,.85)' : '#5b6170';
      let sub = s.sub || ''; while (ctx.measureText(sub).width > tw && sub.length > 4) sub = sub.slice(0, -2);
      ctx.fillText(sub === (s.sub || '') ? sub : sub + '…', 52, h * 0.72);
      if (ada) {
        const bx = w - 168, bw = 144;
        rr(ctx, bx, 22, bw, h - 44, 14); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#2b2e34'; ctx.stroke();
        ctx.textAlign = 'center'; ctx.fillStyle = '#2b2e34'; ctx.font = '800 20px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(s.countLabel || '', bx + bw / 2, 44);
        ctx.fillStyle = s.pop ? '#1f9d55' : '#1f2227'; ctx.font = '900 50px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(String(s.count), bx + bw / 2, h * 0.64); ctx.textAlign = 'left';
      }
    };
  }
  function bubble(text, warn) {
    return canvasTex(512, 112, (ctx, w, h) => {
      ctx.font = '700 34px "Segoe UI", system-ui, sans-serif';
      const tw = Math.min(w - 30, ctx.measureText(text).width + 44), x = (w - tw) / 2;
      rr(ctx, x, 8, tw, h - 30, 20); ctx.fillStyle = warn ? '#c73a33' : '#fff'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#2b2e34'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w / 2 - 12, h - 23); ctx.lineTo(w / 2, h - 6); ctx.lineTo(w / 2 + 12, h - 23); ctx.fillStyle = warn ? '#c73a33' : '#fff'; ctx.fill();
      ctx.fillStyle = warn ? '#fff' : '#1f2227'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      let t = text; while (ctx.measureText(t).width > tw - 36 && t.length > 4) t = t.slice(0, -2);
      ctx.fillText(t === text ? t : t + '…', w / 2, (h - 22) / 2 + 6);
    });
  }

  /* ---------- karakter ---------- */
  function person(s) {
    const g = new (T().Group)();
    box(0.7, 0.66, 0.48, mat(s.color), 0, 0.92, 0, g);
    box(0.72, 0.1, 0.5, mat('#ffffff'), 0, 1.22, 0, g);
    const head = new (T().Group)(); head.position.set(0, 1.64, 0); g.add(head);
    box(0.9, 0.78, 0.78, mat(C.skin), 0, 0, 0, head);
    box(0.92, 0.16, 0.8, mat(s.kind === 'toko' ? '#2b2e34' : C.skin2), 0, 0.35, 0, head);
    box(0.29, 0.18, 0.05, mat(C.lens), -0.2, 0.04, 0.41, head); box(0.29, 0.18, 0.05, mat(C.lens), 0.2, 0.04, 0.41, head);
    box(0.12, 0.04, 0.05, mat(C.lens), 0, 0.07, 0.41, head);
    box(0.2, 0.05, 0.04, mat('#7a3a2a'), 0, -0.2, 0.41, head);
    if (s.karakter === 'cewek') {
      box(0.96, 0.95, 0.2, mat('#3b2a22'), 0, -0.1, -0.38, head);
      box(0.14, 0.85, 0.62, mat('#3b2a22'), -0.49, -0.08, -0.06, head); box(0.14, 0.85, 0.62, mat('#3b2a22'), 0.49, -0.08, -0.06, head);
    }
    const armL = new (T().Group)(); armL.position.set(-0.45, 1.14, 0.04); g.add(armL);
    const armR = new (T().Group)(); armR.position.set(0.45, 1.14, 0.04); g.add(armR);
    [armL, armR].forEach((a) => { box(0.18, 0.5, 0.18, mat(s.color), 0, -0.22, 0, a); box(0.16, 0.14, 0.16, mat(C.skin), 0, -0.5, 0, a); a.rotation.x = -0.95; });
    box(0.26, 0.46, 0.28, mat('#30343c'), -0.18, 0.4, 0.16, g); box(0.26, 0.46, 0.28, mat('#30343c'), 0.18, 0.4, 0.16, g);
    return { g, head, armL, armR };
  }

  /* ---------- satu tempat duduk ---------- */
  function seat(s, x, z, face) {
    const THREE = T();
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = face; g.userData.id = s.id;
    const hit = box(SEL_X * 0.95, 2.4, SEL_Z * 0.8, new THREE.MeshBasicMaterial({ visible: false }), 0, 1.2, 0.1, g); hit.castShadow = false; hit.userData.id = s.id;
    box(1.9, 0.08, 0.9, mat(C.desk), 0, 0.92, 0.62, g);
    [[-0.88, 0.25], [0.88, 0.25], [-0.88, 1.0], [0.88, 1.0]].forEach(([a, b]) => box(0.06, 0.88, 0.06, mat(C.leg), a, 0.44, b, g));
    s.screen = canvasTex(256, 160, (ctx, w, h) => {});
    s.screenMat = new THREE.MeshStandardMaterial({ map: s.screen.tex, emissive: '#ffffff', emissiveMap: s.screen.tex, emissiveIntensity: 0.5 });
    const mon = new THREE.Group(); mon.position.set(-0.35, 0.96, 0.88); g.add(mon);
    box(0.95, 0.6, 0.05, mat(C.mon), 0, 0.42, 0, mon); box(0.06, 0.14, 0.06, mat(C.mon), 0, 0.07, 0, mon);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.51), s.screenMat); scr.position.set(0, 0.42, -0.03); scr.rotation.y = Math.PI; mon.add(scr);
    box(0.62, 0.03, 0.24, mat('#e9e9e4'), -0.3, 0.97, 0.5, g);
    box(0.36, 0.05, 0.28, mat('#ffffff'), 0.55, 0.98, 0.6, g);
    if (s.kind === 'toko') { box(0.34, 0.26, 0.3, mat('#c89a62'), 0.62, 1.09, 0.82, g); box(0.34, 0.2, 0.3, mat('#b8895a'), 0.62, 1.32, 0.82, g); }   // paket di meja toko
    else cyl(0.08, 0.16, mat('#ffffff'), 0.55, 1.04, 0.85, g);                                                                           // gelas di meja tim
    // kursi
    box(0.8, 0.1, 0.72, mat(C.chair), 0, 0.48, -0.25, g); box(0.8, 0.82, 0.1, mat(C.chair), 0, 0.92, -0.62, g);
    cyl(0.05, 0.42, mat(C.leg), 0, 0.22, -0.25, g, 8);
    s.ch = person(s); s.ch.g.position.set(0, 0, -0.25); g.add(s.ch.g);
    // papan nama & tanda
    s.tag = canvasTex(768, 176, drawTag(s));
    s.tagSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: s.tag.tex, transparent: true, depthTest: false }));
    s.tagSp.scale.set(3.1, 0.71, 1); s.tagSp.position.set(0, 3.3, 0); s.tagSp.renderOrder = 5; g.add(s.tagSp);
    s.warn = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false })); s.warn.renderOrder = 6;
    s.warn.position.set(0, 2.45, -0.25); g.add(s.warn);
    s.zz = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(160, 120, (ctx) => { ctx.font = '900 90px "Segoe UI"'; ctx.fillStyle = '#5b6170'; ctx.fillText('Zz', 10, 95); }).tex, transparent: true, depthTest: false }));
    s.zz.scale.set(0.6, 0.45, 1); s.zz.position.set(0.55, 2.3, -0.25); g.add(s.zz);
    s.group = g;
    apply(s);
    return g;
  }
  function apply(s) {
    const off = s.status === 'mati';
    s.ch.g.visible = !off;
    s.zz.visible = s.status === 'jeda';
    const wt = s.status === 'panggil' || s.status === 'error' ? (s.warnText || '!') : '';
    if (s.wt !== wt) {
      s.wt = wt; s.warn.material.map?.dispose();
      if (wt) { s.warn.material.map = bubble(wt, true).tex; s.warn.material.needsUpdate = true; s.warn.scale.set(wt.length > 2 ? 2.1 : 1.1, wt.length > 2 ? 0.46 : 0.24, 1); }
    }
    s.warn.visible = !!wt;
    s.screen.redraw((ctx, w, h) => {
      ctx.fillStyle = off ? '#15171b' : s.color; ctx.fillRect(0, 0, w, h);
      if (off) return;
      ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fillRect(14, 14, w - 28, 22);
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      for (let i = 0; i < 4; i++) ctx.fillRect(14, 50 + i * 18, (w - 28) * (0.45 + ((i * 37 + s.seed * 10) % 45) / 100), 9);
    });
    s.screenMat.emissiveIntensity = off ? 0 : 0.5;
    s.tag.redraw(drawTag(s));
    if (s.status === 'jeda') { s.ch.head.rotation.set(0.2, 0, 0.25); } else s.ch.head.rotation.set(0, 0, 0);
    if (s.status !== 'panggil') { s.ch.armR.rotation.set(-0.95, 0, 0); s.ch.armL.rotation.set(-0.95, 0, 0); }
  }

  /* ---------- hiasan ---------- */
  function plant(x, z, parent, big) { box(0.5, 0.5, 0.5, mat(C.pot), x, 0.25, z, parent); box(big ? 0.8 : 0.6, big ? 1.3 : 0.8, big ? 0.8 : 0.6, mat(C.leaf), x, big ? 1.15 : 0.9, z, parent); }
  function lounge(x0, x1, zBack, parent) {
    const w = x1 - x0;
    // rak buku di dinding belakang
    for (let i = 0; i < Math.max(1, Math.floor(w / 6)); i++) {
      const x = x0 + 1.6 + i * 6;
      box(2.4, 2.2, 0.45, mat(C.shelf), x, 1.1, zBack + 0.35, parent);
      ['#d65a4a', '#4f7fc4', '#e0b54a', '#5aa36b', '#8a6bc4'].forEach((c, k) => box(0.3, 0.5, 0.3, mat(c), x - 0.8 + k * 0.4, 1.55, zBack + 0.55, parent));
      ['#4f7fc4', '#e0b54a', '#d65a4a'].forEach((c, k) => box(0.4, 0.4, 0.3, mat(c), x - 0.6 + k * 0.6, 0.75, zBack + 0.55, parent));
    }
    // sofa & meja kopi
    const sx = x1 - 4.2;
    box(3.2, 0.5, 1.0, mat(C.sofa), sx, 0.25, zBack + 1.4, parent); box(3.2, 0.7, 0.3, mat(C.sofa), sx, 0.75, zBack + 0.95, parent);
    box(0.3, 0.6, 1.0, mat(C.sofa), sx - 1.6, 0.55, zBack + 1.4, parent); box(0.3, 0.6, 1.0, mat(C.sofa), sx + 1.6, 0.55, zBack + 1.4, parent);
    box(1.6, 0.08, 0.8, mat('#8b6a4b'), sx, 0.45, zBack + 2.7, parent); box(0.1, 0.4, 0.1, mat(C.leg), sx - 0.7, 0.2, zBack + 2.4, parent); box(0.1, 0.4, 0.1, mat(C.leg), sx + 0.7, 0.2, zBack + 3.0, parent);
    cyl(0.1, 0.18, mat('#ffffff'), sx + 0.3, 0.58, zBack + 2.7, parent);
    // dispenser
    box(0.5, 1.0, 0.5, mat('#e8eef3'), x1 - 1.0, 0.5, zBack + 0.5, parent); cyl(0.22, 0.6, mat('#7fb6e0', { transparent: true, opacity: 0.8 }), x1 - 1.0, 1.3, zBack + 0.5, parent);
    plant(x0 + 0.6, zBack + 0.6, parent, true); plant(x1 - 0.6, zBack + 1.6, parent, true);
  }
  function meetingTable(x, z, parent) {
    box(3.0, 0.1, 1.4, mat('#f6f3ee'), x, 0.92, z, parent); cyl(0.12, 0.88, mat(C.leg), x, 0.44, z, parent);
    [-1, 0, 1].forEach((k) => { box(0.6, 0.08, 0.55, mat(C.chair), x + k * 0.95, 0.5, z - 1.05, parent); box(0.6, 0.08, 0.55, mat(C.chair), x + k * 0.95, 0.5, z + 1.05, parent); });
    // papan tulis
    box(2.4, 1.4, 0.06, mat('#ffffff'), x, 1.6, z - 2.0, parent); box(2.5, 0.06, 0.1, mat(C.frame), x, 0.88, z - 2.0, parent);
    ['#f2c94c', '#6fcf97', '#56ccf2', '#eb5757', '#f2c94c', '#bb6bd9'].forEach((c, k) => box(0.26, 0.26, 0.02, mat(c), x - 0.9 + (k % 3) * 0.8, 1.9 - Math.floor(k / 3) * 0.5, z - 1.96, parent));
  }

  /* ---------- susun kantor ---------- */
  // tempat duduk dalam "pod" 2 x 2 (dua menghadap dua)
  function podSpots(n) {
    const pods = Math.max(1, Math.ceil(n / 4)), cols = Math.min(pods, n > 16 ? 3 : 2), rows = Math.ceil(pods / cols);
    const podW = SEL_X * 2 + 1.4, podD = SEL_Z * 2 + 1.2, spots = [];
    for (let i = 0; i < n; i++) {
      const p = Math.floor(i / 4), k = i % 4, pc = p % cols, pr = Math.floor(p / cols);
      const x = pc * podW + (k % 2) * SEL_X + SEL_X / 2;
      const front = k >= 2;
      const z = pr * podD + (front ? SEL_Z * 1.5 : SEL_Z * 0.5);
      spots.push({ x, z, face: front ? Math.PI : 0 });
    }
    return { spots, w: cols * podW - 1.4, d: rows * podD - 1.2 };
  }

  function build(items) {
    const THREE = T();
    const toko = items.filter((s) => s.kind === 'toko'), tim = items.filter((s) => s.kind !== 'toko');
    const A = podSpots(toko.length), B = podSpots(tim.length);
    const gapZona = 3.2, back = 4.2, margin = 1.6;
    const W = margin * 2 + A.w + (tim.length ? gapZona + B.w + 4.2 : 4.2);   // + meja rapat di kanan
    const D = margin + back + Math.max(A.d, B.d, 5) + margin + 1;
    const x0 = -W / 2, z0 = -D / 2;
    // lantai
    const ft = floorTex(); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(W / 6, D / 6);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(W, 0.3, D), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.8 }));
    fl.position.set(0, -0.15, 0); fl.receiveShadow = true; scene.add(fl);
    box(W + 0.6, 0.2, D + 0.6, mat('#9aa2ad'), 0, -0.35, 0, scene);
    // dinding belakang & kiri (padat), depan & kanan kaca rendah
    box(W, 3.2, 0.25, mat(C.wall), 0, 1.6, z0 + 0.12, scene);
    box(0.25, 3.2, D, mat(C.wall), x0 + 0.12, 1.6, 0, scene);
    const kaca = mat(C.glass, { transparent: true, opacity: 0.22, roughness: 0.1 });
    const kd = new THREE.Mesh(new THREE.BoxGeometry(W, 1.3, 0.06), kaca); kd.position.set(0, 0.65, D / 2); scene.add(kd);
    const kk = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.3, D), kaca); kk.position.set(W / 2, 0.65, 0); scene.add(kk);
    box(W, 0.08, 0.12, mat(C.frame), 0, 1.32, D / 2, scene); box(0.12, 0.08, D, mat(C.frame), W / 2, 1.32, 0, scene);
    for (let x = x0; x <= W / 2 + 0.01; x += 3) box(0.08, 1.32, 0.12, mat(C.frame), x, 0.66, D / 2, scene);
    for (let z = z0; z <= D / 2 + 0.01; z += 3) box(0.12, 1.32, 0.08, mat(C.frame), W / 2, 0.66, z, scene);
    // jendela di dinding belakang
    const langit = mat(night() ? '#22344d' : '#a9cbe8', { emissive: night() ? '#0b1626' : '#7fb0d8', emissiveIntensity: 0.35 });
    for (let x = x0 + 3; x < W / 2 - 2; x += 5) box(3.2, 1.3, 0.05, langit, x, 2.25, z0 + 0.27, scene);
    // pojok santai di belakang
    lounge(x0 + 0.4, W / 2 - 0.4, z0 + 0.3, scene);
    const zMeja = z0 + back + margin;
    // zona toko
    const ax = x0 + margin;
    const rugA = box(A.w + 1.2, 0.02, A.d + 1.2, mat(C.rugToko), ax + A.w / 2, 0.01, zMeja + A.d / 2, scene); rugA.castShadow = false;
    const lA = labelFloor('TOKO TIKTOK SHOP & SHOPEE', Math.min(A.w + 1, 9), '#8a5a2b'); lA.position.set(ax + A.w / 2, 0.03, zMeja + A.d + 1.0); scene.add(lA);
    toko.forEach((s, i) => { const p = A.spots[i]; scene.add(seat(s, ax + p.x, zMeja + p.z, p.face)); });
    // zona tim
    let bx = ax + A.w + gapZona;
    if (tim.length) {
      const rugB = box(B.w + 1.2, 0.02, B.d + 1.2, mat(C.rugTim), bx + B.w / 2, 0.01, zMeja + B.d / 2, scene); rugB.castShadow = false;
      const lB = labelFloor('TIM OLELAA', Math.min(B.w + 1, 7), '#3d6280'); lB.position.set(bx + B.w / 2, 0.03, zMeja + B.d + 1.0); scene.add(lB);
      tim.forEach((s, i) => { const p = B.spots[i]; scene.add(seat(s, bx + p.x, zMeja + p.z, p.face)); });
      bx += B.w;
    }
    meetingTable(W / 2 - 2.4, zMeja + 2.6, scene);
    plant(ax + A.w + gapZona / 2, zMeja + 0.6, scene, true);
    plant(W / 2 - 0.8, D / 2 - 0.8, scene, false);
    // lampu
    scene.add(new THREE.HemisphereLight('#fff8ee', '#8a7a68', 2.2), new THREE.AmbientLight('#ffffff', 0.45));
    const sun = new THREE.DirectionalLight('#fff3dc', 2.1);
    sun.position.set(-W * 0.4, 26, D * 0.6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    const e = Math.max(W, D) * 0.7;
    Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 90 });
    scene.add(sun, sun.target);
    return { W, D };
  }

  /* ---------- kamera ---------- */
  function placeCamera() {
    const d = dist * view.zoom;
    camera.position.set(target.x + Math.sin(view.yaw) * Math.cos(view.pitch) * d, target.y + Math.sin(view.pitch) * d, target.z + Math.cos(view.yaw) * Math.cos(view.pitch) * d);
    camera.lookAt(target); kick(0.6);
  }
  function layout() {
    const w = wrap.clientWidth || 900, h = wrap.clientHeight || 560;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    // geser gambar ke kanan supaya kantor tidak tertutup daftar di kiri
    const sw = side && w > 700 ? side.offsetWidth + 24 : 0;
    camera.setViewOffset(w, h, -sw / 2, 0, w, h);
    camera.updateProjectionMatrix();
    const { W, D } = wrap._size;
    const r = Math.hypot(W, D) / 2;
    dist = r / Math.tan((camera.fov * Math.PI / 180) / 2) / Math.min(1, (w - sw) / h) * 0.8;
    target = new (T().Vector3)(0.6, 0, 0.4);
    placeCamera();
  }
  function kick(sec) { busyUntil = Math.max(busyUntil, performance.now() + sec * 1000); if (!raf && mounted) { lastT = performance.now(); raf = requestAnimationFrame(tick); } }
  const live = () => { for (const s of seats.values()) if (['aktif', 'memuat', 'jeda', 'panggil', 'error'].includes(s.status)) return true; return false; };

  function tick(now) {
    raf = 0; if (!mounted) return;
    const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now; gap += dt;
    const visible = wrap.offsetParent !== null && document.visibilityState === 'visible';
    if (visible && (gap >= 1 / 30 || now < busyUntil)) {
      gap = 0; const t = now / 1000;
      for (const s of seats.values()) {
        const ch = s.ch;
        if (s.status === 'aktif') {
          ch.armL.rotation.x = -0.95 + Math.sin(t * 14 + s.seed) * 0.18; ch.armR.rotation.x = -0.95 + Math.sin(t * 14 + s.seed + Math.PI) * 0.18;
          ch.head.position.y = 1.64 + Math.sin(t * 3 + s.seed) * 0.02;
        }
        if (s.status === 'panggil') {
          ch.armR.rotation.x = -2.9; ch.armR.rotation.z = 0.35 + Math.sin(t * 9 + s.seed) * 0.45;
          ch.armL.rotation.x = -0.95 + Math.sin(t * 14 + s.seed) * 0.18;
          s.warn.position.y = 2.45 + Math.sin(t * 3) * 0.04;
        }
        if (s.status === 'jeda') s.zz.position.y = 2.3 + (t * 0.4 + s.seed) % 0.5;
        if (s.status === 'error') s.warn.material.opacity = 0.6 + Math.sin(t * 6) * 0.4;
        if (s.hopUntil > now) ch.g.position.y = Math.sin(Math.min(1, 1 - (s.hopUntil - now) / 600) * Math.PI) * 0.4;
        else if (ch.g.position.y) ch.g.position.y = 0;
        if (s.bub) {
          const left = s.bubUntil - now;
          s.bub.position.y = 2.25 + Math.min(0.12, (2600 - left) / 5000); s.bub.material.opacity = Math.min(1, left / 400);
          if (left <= 0) { s.group.remove(s.bub); s.bub.material.map.dispose(); s.bub.material.dispose(); s.bub = null; }
        }
        if (s.pop && s.popUntil < now) { s.pop = 0; s.tag.redraw(drawTag(s)); }
      }
      renderer.render(scene, camera);
    }
    if (live() || now < busyUntil) raf = requestAnimationFrame(tick);
  }

  /* ---------- interaksi ---------- */
  function pick(ev) {
    const r = canvas.getBoundingClientRect();
    const p = new (T().Vector2)(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    const rc = new (T().Raycaster)(); rc.setFromCamera(p, camera);
    const hit = rc.intersectObjects([...seats.values()].map((s) => s.group), true)[0];
    let o = hit?.object; while (o && !o.userData.id) o = o.parent;
    return o?.userData.id || null;
  }
  function bind() {
    canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch, moved: false }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
        view.yaw = drag.yaw - dx / 300; view.pitch = Math.max(0.45, Math.min(1.35, drag.pitch + dy / 400)); placeCamera(); return;
      }
      const id = pick(e);
      if (id !== hoverId) { hoverId = id; canvas.style.cursor = id ? 'pointer' : 'grab'; }
      const s = id && seats.get(id);
      if (s) { tip.hidden = false; tip.textContent = `${s.name} · ${s.sub || ''}`; const r = wrap.getBoundingClientRect(); tip.style.left = e.clientX - r.left + 14 + 'px'; tip.style.top = e.clientY - r.top + 10 + 'px'; }
      else tip.hidden = true;
    });
    canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
    canvas.addEventListener('pointerup', (e) => { const d = drag; drag = null; if (d && !d.moved) { const id = pick(e); if (id) opts.onClick?.(id); } });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.zoom = Math.max(0.35, Math.min(1.5, view.zoom * (e.deltaY > 0 ? 1.08 : 0.92))); placeCamera(); }, { passive: false });
    canvas.addEventListener('dblclick', () => { view = { yaw: -0.62, pitch: 0.92, zoom: 1 }; placeCamera(); });
  }

  /* ---------- daftar samping ---------- */
  const TITIK = { aktif: '#1f9d55', panggil: '#e5484d', error: '#e5484d', memuat: '#2f6fe4', jeda: '#e3a73a', mati: '#8a8f99' };
  function paintSide() {
    if (!side) return;
    const grup = [['toko', 'Toko'], ['tim', 'Tim']];
    const list = [...seats.values()];
    const butuh = list.filter((s) => s.status === 'panggil' || s.status === 'error').length;
    side.innerHTML = `<div class="ko-side-kepala"><b>Kantor Olelaa</b><span>${list.filter((s) => s.kind === 'tim' && s.status !== 'mati').length} tim online${butuh ? ` · <em>${butuh} butuh kamu</em>` : ''}</span></div>` +
      grup.map(([k, label]) => {
        const l = list.filter((s) => (k === 'toko' ? s.kind === 'toko' : s.kind !== 'toko'));
        if (!l.length) return '';
        return `<div class="ko-side-grup">${label} <small>${l.length}</small></div>` + l.map((s) => `
          <button type="button" class="ko-row" data-id="${esc(s.id)}">
            <i style="background:${TITIK[s.status] || TITIK.mati}"></i>
            <span class="ko-nama" style="--pc:${s.color}">${esc(s.name)}</span>
            <span class="ko-sub">${esc(s.sub || '')}</span>
          </button>`).join('');
      }).join('');
  }

  /* ---------- API ---------- */
  function unmount() {
    mounted = false; if (raf) cancelAnimationFrame(raf); raf = 0; ro?.disconnect(); ro = null;
    if (renderer) { renderer.dispose(); renderer.forceContextLoss?.(); }
    scene?.traverse((o) => { o.geometry?.dispose(); if (o.material?.map) o.material.map.dispose(); });
    mats.forEach((m) => m.dispose()); mats.clear(); seats.clear(); kunci = '';
    renderer = scene = camera = null;
  }
  async function mount(container, items, o) {
    const tok = {}; mount.tok = tok;
    host = container; opts = o || {};
    if (!window.THREE) {
      host.innerHTML = '<div class="o3d-load">Menyiapkan kantor 3D…</div>';
      try { await loadThree(); } catch { host.innerHTML = '<div class="empty"><b>Kantor 3D tidak bisa dibuka</b>Klik "Tampilan 2D" untuk memakai kantor biasa.</div>'; return; }
      if (mount.tok !== tok) return;
    }
    const keep = view;
    unmount();
    const THREE = T();
    host.innerHTML = '';
    wrap = document.createElement('div'); wrap.className = 'ko'; host.appendChild(wrap);
    canvas = document.createElement('canvas'); canvas.className = 'ko-canvas'; wrap.appendChild(canvas);
    side = document.createElement('div'); side.className = 'ko-side'; wrap.appendChild(side);
    side.addEventListener('click', (e) => { const id = e.target.closest('.ko-row')?.dataset.id; if (id) opts.onClick?.(id); });
    tip = document.createElement('div'); tip.className = 'ko-tip'; tip.hidden = true; wrap.appendChild(tip);
    const hint = document.createElement('div'); hint.className = 'ko-hint';
    hint.textContent = 'Geser untuk memutar · scroll untuk zoom · klik meja untuk rincian · klik 2x untuk kembali'; wrap.appendChild(hint);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, 1.6, 0.5, 500);
    items.forEach((s, i) => seats.set(s.id, { ...s, seed: (i * 1.7) % 6.28, hopUntil: 0, pop: 0 }));
    wrap._size = build([...seats.values()]);
    kunci = items.map((s) => s.id).join(',');
    mounted = true; view = keep; bind(); paintSide();
    let lastW = 0;
    ro = new ResizeObserver(() => requestAnimationFrame(() => {
      if (!mounted) return;
      const w = wrap.clientWidth; if (!w || w === lastW) { kick(0.4); return; }
      lastW = w; wrap.style.height = Math.round(Math.min(760, Math.max(440, w * 0.6))) + 'px'; layout();
    }));
    ro.observe(wrap);
    kick(1.5);
  }
  /** perbarui status & tulisan; kalau daftar meja berubah, susun ulang kantor */
  function update(items) {
    if (!mounted) return false;
    if (items.map((s) => s.id).join(',') !== kunci) return false;
    for (const it of items) {
      const s = seats.get(it.id); if (!s) continue;
      const beda = ['status', 'name', 'sub', 'count', 'countLabel', 'warnText', 'color'].some((k) => s[k] !== it[k]);
      if (!beda) continue;
      const bangun = s.status === 'mati' && it.status !== 'mati';
      Object.assign(s, it);
      apply(s);
      if (bangun) s.hopUntil = performance.now() + 600;
    }
    paintSide(); kick(1);
    return true;
  }
  function pulse(id, label, kirim) {
    const s = seats.get(id); if (!s || !mounted) return;
    const now = performance.now();
    s.hopUntil = now + 600;
    if (s.bub) { s.group.remove(s.bub); s.bub.material.map.dispose(); s.bub.material.dispose(); }
    const sp = new (T().Sprite)(new (T().SpriteMaterial)({ map: bubble(String(label || 'Aksi').replace(/^[^:]+:\s*/, ''), false).tex, transparent: true, depthTest: false }));
    sp.scale.set(2.3, 0.5, 1); sp.position.set(0.9, 2.25, -0.25); sp.renderOrder = 7;
    s.group.add(sp); s.bub = sp; s.bubUntil = now + 2600;
    if (kirim) { s.pop = 1; s.popUntil = now + 1500; s.tag.redraw(drawTag(s)); }
    kick(3);
  }
  return { mount, update, pulse, unmount, has: (id) => mounted && seats.has(id) };
}
