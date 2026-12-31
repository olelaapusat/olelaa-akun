const COLORS = {
  tiktok: '#25c2d6', tiktokshop: '#ff3b6b', shopee: '#ee4d2d', instagram: '#d6409f',
  facebook: '#3b82f6', threads: '#6b7280', whatsapp: '#25b85a', gmail: '#ea4335', chatgpt: '#10a37f', flow: '#4285f4', lainnya: '#8a92a3'
};
const STATUS_LABEL = { mati: 'Mati', memuat: 'Memuat', aktif: 'Aktif', error: 'Error', jeda: 'Jeda' };
const STATIONS = ['buka', 'komen', 'reaksi', 'ketik', 'kirim'];

let accounts = [];      // akun yang tampil untuk orang yang sedang login
let semuaAkun = [];     // semua akun yang tersimpan di laptop ini (akun.json)
let idTampil = new Set();
let perangkat = '';     // id laptop ini
let platforms = {};
let filter = 'semua';
let filterJenis = 'semua';
let tplLocal = '';     // teks template milik aplikasi ini (format kategori)
let editingId = null;
let editing = false;   // mode atur posisi kantor
let liveId = null;
const state = {}; // id -> { status, logs, thumb, bot }

const $ = (s, el = document) => el.querySelector(s);
const grid = $('#grid');
const feed = $('#feed');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = (t) => new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const newBot = () => ({ st: 'buka', papered: new Set(), last: null, queue: [], busy: false });
const st = (id) => (state[id] ||= { status: 'mati', logs: [], thumb: null, bot: newBot() });
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cardEl = (id) => grid.querySelector(`.card[data-id="${id}"]`);

/* ---------- Tema terang / gelap ---------- */
function getTheme() {
  try { const t = localStorage.getItem('tema'); if (t) return t; } catch {}
  return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  $('#btnTema').textContent = t === 'dark' ? 'Tema terang' : 'Tema gelap';
}
$('#btnTema').onclick = () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('tema', t); } catch {}
  applyTheme(t);
};
applyTheme(getTheme());

/* ---------- Mode hemat (laptop RAM kecil) ---------- */
const HEMAT_LABEL = { otomatis: 'Otomatis', nyala: 'Nyala', mati: 'Mati' };
function paintHemat(c) {
  const b = $('#btnHemat'); if (!b || !c) return;
  b.textContent = `Hemat: ${HEMAT_LABEL[c.mode]}${c.mode === 'otomatis' ? (c.aktif ? ' (nyala)' : ' (mati)') : ''}`;
  b.classList.toggle('on', c.aktif);
  b.title = c.aktif
    ? `Mode hemat nyala (RAM laptop ${c.ramGb} GB): maksimal ${c.maxBuka} akun terbuka, akun yang ${c.tidurMenit} menit tidak dipakai ditidurkan. Login tetap tersimpan. Klik untuk ganti.`
    : `Mode hemat mati (RAM laptop ${c.ramGb} GB): semua akun boleh terbuka terus. Klik untuk ganti.`;
}
$('#btnHemat').onclick = async () => {
  const c = await window.api.hematGet();
  const urut = ['otomatis', 'nyala', 'mati'];
  paintHemat(await window.api.hematSet(urut[(urut.indexOf(c.mode) + 1) % urut.length]));
};
window.api.hematGet().then(paintHemat).catch(() => {});

/* ---------- Browser untuk akun Google (Gmail, ChatGPT "Continue with Google", dll.) ---------- */
const BROWSER_LABEL = { otomatis: 'Otomatis', chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox' };
function paintBrowser(c) {
  const b = $('#btnBrowser'); if (!b || !c) return;
  b.textContent = `Login Google: ${BROWSER_LABEL[c.pakai]}${c.pakai === 'otomatis' && c.dipakai ? ` (${BROWSER_LABEL[c.dipakai]})` : ''}`;
  b.title = c.ada.length
    ? `Akun Gmail & akun yang login lewat Google dibuka di jendela ${BROWSER_LABEL[c.dipakai] || '-'} khusus per akun. Terpasang di laptop ini: ${c.ada.map((x) => BROWSER_LABEL[x]).join(', ')}. Klik untuk ganti.`
    : 'Chrome, Edge, atau Firefox belum terpasang di laptop ini.';
}
$('#btnBrowser').onclick = async () => {
  const c = await window.api.browserGet();
  const urut = ['otomatis', ...c.ada];
  paintBrowser(await window.api.browserSet(urut[(urut.indexOf(c.pakai) + 1) % urut.length]));
};
window.api.browserGet().then(paintBrowser).catch(() => {});

/* ---------- Tampilan Kantor / Kartu ---------- */
function applyView(v) {
  document.body.dataset.view = v;
  window.api.thumbWant({ view: v, liveId });
  // Tim sekarang bagian dari Kantor: tombol Kantor tetap menyala saat melihat tim
  const top = v === 'tim' ? 'kantor' : v;
  document.querySelectorAll('#viewSeg button').forEach((b) => {
    b.classList.toggle('on', b.dataset.v === top);
    b.setAttribute('aria-pressed', b.dataset.v === top);
  });
  if (typeof paintKantorSeg === 'function') paintKantorSeg();
  if (v === 'kartu') requestAnimationFrame(() => accounts.forEach((a) => { const el = cardEl(a.id); if (el) placeBot(el, a.id); }));
}
$('#viewSeg').addEventListener('click', (e) => {
  const v = e.target.dataset.v; if (!v) return;
  try { localStorage.setItem('tampilan', v); } catch {}
  applyView(v);
});
applyView((() => { try { return localStorage.getItem('tampilan') || 'kantor'; } catch { return 'kantor'; } })());

/* ---------- Data ---------- */
async function init() {
  const res = await window.api.list();
  semuaAkun = res.accounts;
  perangkat = res.perangkat || '';
  platforms = res.platforms;
  // akun lama (sebelum fitur ini) = akun laptop ini
  semuaAkun.forEach((a) => { a.rumah ||= perangkat; });
  // Mode tim aktif: tunggu tahu siapa yang login dulu, jangan tampilkan akun orang lain sekejap pun
  const timAda = !!(await window.api.getTeamCfg())?.url;
  setTampil(timAda ? [] : semuaAkun.filter((a) => a.rumah === perangkat));
  tplLocal = toTplText(await window.api.getTemplates());
  Office.setLayout(await window.api.getLayout());
  paintOfficeBar();
  semuaAkun.forEach((a) => { a.jenis ||= 'brand'; if (!a.shortcuts) a.shortcuts = defShortcuts(a.platform); });
  $('#selPlatform').innerHTML = Object.entries(platforms)
    .map(([k, p]) => `<option value="${k}">${esc(p.name)}</option>`).join('');
  renderFilters();
  render();
}

function setTampil(list) { accounts = list; idTampil = new Set(list.map((a) => a.id)); }
function save() {
  semuaAkun = semuaAkun.filter((a) => !idTampil.has(a.id)).concat(accounts);
  idTampil = new Set(accounts.map((a) => a.id));
  window.api.save(semuaAkun);
  clearTimeout(save.t); save.t = setTimeout(() => dorongAkunKeServer(), 1500);
}

/* ---------- Daftar akun ikut orangnya (Mode tim) ----------
   Yang tampil hanya akun milik orang yang login. Daftar akun (tanpa catatan, sandi, atau cookie)
   disimpan di server supaya muncul di laptop mana pun; login marketplace tetap dilakukan per laptop.
   Akun "tamu" (bukan dari laptop ini) dihapus beserta data loginnya begitu orangnya logout / berganti. */
let akunSiapUntuk = null;
const dataAkunServer = (a) => {
  const { id, note, pemilik, rumah, tamu, ...isi } = a;   // catatan tidak pernah dikirim
  return isi;
};
// Hanya akun yang memang diambil dari server sebagai "tamu" di laptop ini yang boleh dibersihkan.
// Akun yang dibuat di laptop ini tidak pernah dihapus otomatis, walaupun penanda laptopnya berubah.
async function bersihkanTamu(uidKini) {
  const tamu = semuaAkun.filter((a) => a.tamu && a.rumah !== perangkat && a.pemilik !== uidKini);
  for (const a of tamu) { try { await window.api.clearSession(a.id); } catch {} delete state[a.id]; }
  if (tamu.length) semuaAkun = semuaAkun.filter((a) => !tamu.includes(a));
  return tamu.length;
}
async function dorongAkunKeServer() {
  if (!Team.connected || !Team.uid) return;
  const rows = accounts.filter((a) => a.pemilik === Team.uid)
    .map((a) => ({ id: a.id, staff_id: Team.uid, data: dataAkunServer(a), rumah: a.rumah || perangkat, aktif: true }));
  if (!rows.length) return;
  try { const { error } = await Team.from('oa_akun').upsert(rows, { onConflict: 'id' }); if (error) console.warn('oa_akun', error.message); } catch {}
}
async function nonaktifkanAkunDiServer(id) {
  if (!Team.connected) return;
  try { await Team.from('oa_akun').update({ aktif: false }).eq('id', id); } catch {}
}
/* Setelah pindah database, id staf berubah: akun di laptop ini yang masih tercatat atas id dari
   database lama ditanyakan ke orang yang login ("ini milikmu?"), lalu ikut pindah ke id barunya. */
async function klaimAkunDatabaseLama(u) {
  const calon = semuaAkun.filter((a) => a.rumah === perangkat && a.pemilik && a.pemilik !== u);
  const ids = [...new Set(calon.map((a) => a.pemilik))];
  if (!ids.length) return;
  let lama = [];
  try {
    const { data, error } = await Team.rpc('oa_id_tidak_dikenal', { _ids: ids });
    if (error) return;   // fungsi belum dipasang di database: lewati
    lama = data || [];
  } catch { return; }
  const nama = Team.profile?.nama || 'akun ini';
  for (const idLama of lama) {
    const kunci = `tolak-klaim-lama:${u}:${idLama}`;
    try { if (localStorage.getItem(kunci) === '1') continue; } catch {}
    const grup = calon.filter((a) => a.pemilik === idLama);
    const daftar = grup.slice(0, 12).map((a) => `• ${a.name}`).join('\n') + (grup.length > 12 ? `\n• dan ${grup.length - 12} lainnya` : '');
    const milikSaya = confirm(`Akun ini dari aplikasi sebelum pindah database:\n${daftar}\n\nApakah ini akun milik ${nama}?\n\nOK = ya, milik saya (akun muncul lagi, tidak perlu login ulang).\nBatal = milik orang lain di laptop ini.`);
    if (milikSaya) grup.forEach((a) => { a.pemilik = u; });
    else { try { localStorage.setItem(kunci, '1'); } catch {} }
  }
}
async function akunUntukPengguna() {
  const u = Team.connected && Team.uid ? Team.uid : '';
  if (akunSiapUntuk === u) return;
  akunSiapUntuk = u;
  if (!u) {
    await bersihkanTamu(null);
    setTampil(semuaAkun.filter((a) => a.rumah === perangkat));
    semuaAkun.filter((a) => !idTampil.has(a.id)).forEach((a) => window.api.close(a.id));
    window.api.save(semuaAkun); render();
    return;
  }
  // pertama kali setelah update: akun laptop ini yang belum punya pemilik ditanyakan dulu pemiliknya
  const tanpaPemilik = semuaAkun.filter((a) => !a.pemilik && a.rumah === perangkat);
  let tolak = false;
  try { tolak = localStorage.getItem('tolak-klaim:' + u) === '1'; } catch {}
  if (tanpaPemilik.length && !tolak) {
    const nama = Team.profile?.nama || 'akun ini';
    const daftar = tanpaPemilik.slice(0, 12).map((a) => `• ${a.name}`).join('\n') + (tanpaPemilik.length > 12 ? `\n• dan ${tanpaPemilik.length - 12} lainnya` : '');
    const milikSaya = confirm(`Akun di laptop ini:\n${daftar}\n\nApakah ini akun milik ${nama}?\n\nOK = ya, milik saya.\nBatal = milik orang lain (akan disembunyikan sampai pemiliknya login).`);
    if (milikSaya) tanpaPemilik.forEach((a) => { a.pemilik = u; });
    else { try { localStorage.setItem('tolak-klaim:' + u, '1'); } catch {} }
  }
  await klaimAkunDatabaseLama(u);
  try {
    const { data, error } = await Team.from('oa_akun').select('id,data,rumah,aktif').eq('staff_id', u);
    if (!error) {
      for (const r of data || []) {
        const lok = semuaAkun.find((a) => a.id === r.id);
        if (!r.aktif) {   // dihapus dari laptop lain
          if (lok && lok.pemilik === u) { try { await window.api.clearSession(r.id); } catch {} semuaAkun = semuaAkun.filter((a) => a !== lok); }
          continue;
        }
        const isi = { ...r.data, pemilik: u, rumah: r.rumah || lok?.rumah || perangkat };
        if (lok) Object.assign(lok, isi);
        else semuaAkun.push({ id: r.id, ...isi, tamu: isi.rumah !== perangkat });
      }
    }
  } catch { /* server tidak terjangkau: tetap pakai daftar di laptop */ }
  await bersihkanTamu(u);
  setTampil(semuaAkun.filter((a) => a.pemilik === u));
  // jendela akun milik orang lain yang masih terbuka ditutup
  semuaAkun.filter((a) => !idTampil.has(a.id)).forEach((a) => window.api.close(a.id));
  accounts.forEach((a) => { a.jenis ||= 'brand'; if (!a.shortcuts) a.shortcuts = defShortcuts(a.platform); });
  window.api.save(semuaAkun);
  render();
  dorongAkunKeServer();
}
const defShortcuts = (p) => (platforms[p]?.shortcuts || []).map(([label, url]) => ({ label, url }));
const scToText = (list) => list.map((x) => `${x.label} | ${x.url}`).join('\n');
const textToSc = (t) => t.split('\n').map((l) => l.split('|').map((x) => x.trim()))
  .filter(([l, u]) => l && /^https?:\/\//.test(u || '')).map(([label, url]) => ({ label, url }));
const visible = (a) => (filter === 'semua' || a.platform === filter) && (filterJenis === 'semua' || a.jenis === filterJenis);

function renderFilters() {
  const J = { semua: 'Semua akun', brand: 'Brand / toko', pribadi: 'Pribadi' };
  $('#filtersJenis').innerHTML = Object.entries(J).map(([k, v]) =>
    `<button data-j="${k}" class="${k === filterJenis ? 'on' : ''}" aria-pressed="${k === filterJenis}">${v}</button>`).join('');
  const keys = ['semua', ...Object.keys(platforms)];
  $('#filters').innerHTML = keys.map((k) =>
    `<button data-f="${k}" class="${k === filter ? 'on' : ''}" aria-pressed="${k === filter}">${k === 'semua' ? 'Semua platform' : esc(platforms[k].name)}</button>`
  ).join('');
}
$('#filtersJenis').addEventListener('click', (e) => {
  const j = e.target.dataset.j; if (!j) return;
  filterJenis = j; renderFilters(); render();
});
$('#filters').addEventListener('click', (e) => {
  const f = e.target.dataset.f; if (!f) return;
  filter = f; renderFilters(); render();
});

/* ---------- Kartu ---------- */
function render() {
  const list = accounts.filter(visible);
  // Atur posisi / Ganti latar baru berguna setelah ada akun
  $('.office-bar').classList.toggle('no-acc', !accounts.length);
  if (!accounts.length && editing) { editing = false; Office.enableEdit(false); paintOfficeBar(); }
  const emptyHTML = accounts.length
    ? '<div class="empty"><b>Tidak ada akun di saringan ini</b>Pilih saringan lain di atas, atau tambah akun baru.</div>'
    : '<div class="empty"><b>Belum ada akun</b>Klik "+ Tambah akun" untuk mulai. Tiap akun punya login sendiri, tidak saling tercampur.</div>';
  // di komputer staff, semua karyawan di "Akun saya" memakai karakter staff itu (cowok/cewek) yang diatur Owner
  const kar = (typeof Team === 'object' && Team.connected && Team.profile?.karakter) || null;
  Office.mount($('#office'), kar ? list.map((a) => ({ ...a, karakter: a.karakter || kar })) : list, {
    colors: COLORS, statusOf: (id) => st(id).status, onClick: openLive, emptyHTML, all: accounts,
    onLayout: (l) => { window.api.saveLayout(l); render(); }
  });
  paintAway();
  grid.innerHTML = list.length ? '' : emptyHTML;
  list.forEach((a, i) => {
    const el = buildCard(a);
    el.style.animationDelay = i * 40 + 'ms';
    grid.appendChild(el);
  });
  requestAnimationFrame(() => list.forEach((a) => { const el = cardEl(a.id); if (el) placeBot(el, a.id); }));
  updateStats();
}

// Akun yang belum dibuka belum "masuk kantor", jadi tidak terlihat di ruangan. Tampilkan tombolnya di atas kantor.
function paintAway() {
  const box = $('#officeAway');
  const off = accounts.filter((a) => visible(a) && st(a.id).status === 'mati');
  box.hidden = !off.length;
  box.innerHTML = '';
  if (!off.length) return;
  box.appendChild(Object.assign(document.createElement('span'), { textContent: 'Belum dibuka, klik untuk login:' }));
  off.forEach((a) => {
    const b = document.createElement('button');
    b.className = 'ghost sm';
    b.style.setProperty('--pc', COLORS[a.platform] || COLORS.lainnya);
    b.innerHTML = '<i></i>';
    b.append(a.name);
    b.onclick = () => openAcc(a);
    box.appendChild(b);
  });
}

function buildCard(a) {
  const el = $('#tplCard').content.firstElementChild.cloneNode(true);
  el.dataset.id = a.id;
  el.style.setProperty('--pc', COLORS[a.platform] || COLORS.lainnya);
  $('.chip', el).textContent = platforms[a.platform]?.name || 'Lainnya';
  $('.ph b', el).textContent = (a.name[0] || '?').toUpperCase();
  $('h3', el).textContent = a.name;
  $('.note', el).textContent = a.note || '';
  const li = $('.login-id', el);
  li.hidden = !a.login;
  li.textContent = a.login ? `Login: ${a.login}` : '';
  li.title = 'Email / nomor HP untuk login ulang kalau PC ganti. Password disimpan di password manager, bukan di sini.';
  const jn = $('.jenis', el);
  jn.textContent = a.jenis === 'pribadi' ? 'Pribadi' : 'Brand';
  jn.classList.add(a.jenis);
  const sc = $('.sc', el);
  (a.shortcuts || []).forEach((x) => {
    const b = document.createElement('button');
    b.textContent = x.label;
    b.onclick = () => window.api.goto(a, x.label, x.url);
    sc.appendChild(b);
  });
  $('.track', el).appendChild($('#tplRobot').content.firstElementChild.cloneNode(true));
  paintCard(el, a.id);

  $('.screen', el).onclick = () => openLive(a.id);
  $('.act-open', el).onclick = () => openAcc(a);
  $('.act-reload', el).onclick = () => window.api.reload(a.id);
  $('.act-close', el).onclick = () => window.api.close(a.id);
  const menu = $('.more-menu', el);
  $('.act-more', el).onclick = (e) => { e.stopPropagation(); closeMenus(); menu.classList.add('on'); menu.querySelector('button').focus(); };
  const tm = $('.tpl-menu', el);
  if (typeof PROMPT_BAWAAN !== 'undefined' && PROMPT_BAWAAN[a.platform]) $('.act-tpl', el).textContent = 'Prompt';
  $('.act-tpl', el).onclick = (e) => {
    e.stopPropagation(); closeMenus();
    paintTplMenu(tm, a);
    tm.classList.add('on');
    tm.querySelector('button')?.focus();
  };
  $('.m-edit', el).onclick = () => openForm(a);
  $('.m-clear', el).onclick = async () => {
    if (confirm(`Hapus data login "${a.name}"? Akun perlu login ulang.`)) await window.api.clearSession(a.id);
  };
  $('.m-del', el).onclick = async () => {
    if (!confirm(`Hapus akun "${a.name}" dari daftar? Data loginnya juga dihapus.`)) return;
    await window.api.clearSession(a.id);
    accounts = accounts.filter((x) => x.id !== a.id);
    delete state[a.id];
    save(); render();
    Team.removeAccount(a);
    nonaktifkanAkunDiServer(a.id);
  };
  return el;
}
function closeMenus() { document.querySelectorAll('.menu.on').forEach((m) => m.classList.remove('on')); }
document.addEventListener('click', closeMenus);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });

const PH_TEXT = {
  mati: 'Belum dibuka. Klik Buka untuk login.',
  error: 'Gagal memuat. Cek internet lalu klik Muat ulang.',
  memuat: 'Menyiapkan tampilan…',
  aktif: 'Menyiapkan tampilan…',
  jeda: 'Jendela diminimalkan, tampilan dijeda.'
};
function paintCard(el, id) {
  const s = st(id);
  el.dataset.status = s.status;
  $('.pill em', el).textContent = STATUS_LABEL[s.status];
  $('.act-open', el).textContent = s.status === 'mati' ? 'Buka' : 'Fokus';
  $('.ph span', el).textContent = PH_TEXT[s.status];
  const img = $('.screen img', el);
  if (s.thumb && s.status !== 'mati' && s.status !== 'error') { img.src = s.thumb; img.classList.add('on'); }
  else img.classList.remove('on');
  $('.mini', el).innerHTML = s.logs.length
    ? s.logs.slice(0, 3).map((l) => `<li><time>${clock(l.at)}</time>${esc(l.text)}</li>`).join('')
    : '<li class="none">Belum ada aktivitas</li>';
  paintStations(el, s.bot);
}
function paintStations(el, bot) {
  el.querySelectorAll('.stations li').forEach((li) => {
    li.classList.toggle('papered', bot.papered.has(li.dataset.st));
    li.classList.toggle('last', bot.last === li.dataset.st);
  });
}

/* ---------- Robot ---------- */
function stationLeft(el, key) {
  const li = el.querySelector(`.stations li[data-st="${key}"]`);
  return li.offsetLeft + li.offsetWidth / 2 - 22;
}
function sideClass(bot, key) {
  const i = STATIONS.indexOf(key);
  bot.classList.toggle('at-left', i === 0);
  bot.classList.toggle('at-right', i === STATIONS.length - 1);
}
function placeBot(el, id) {
  const s = st(id);
  if (s.bot.busy) return;
  const bot = $('.bot', el);
  bot.style.setProperty('--dur', '0s');
  bot.style.left = stationLeft(el, s.bot.st) + 'px';
  sideClass(bot, s.bot.st);
}

function enqueue(id, job) {
  const b = st(id).bot;
  b.queue.push(job);
  if (b.queue.length > 4) b.queue.splice(0, b.queue.length - 4); // jangan tertinggal jauh dari kejadian nyata
  runBot(id);
}

async function runBot(id) {
  const s = st(id);
  const b = s.bot;
  if (b.busy) return;
  b.busy = true;
  while (b.queue.length) {
    const job = b.queue.shift();
    const key = STATIONS.includes(job.st) ? job.st : 'reaksi';
    const el = cardEl(id);
    if (!el || !el.isConnected || !$('.stations li', el).offsetWidth) {
      if (job.kind !== 'warn') b.papered.add(key);
      b.last = key; b.st = key;
      continue;
    }
    const bot = $('.bot', el);
    clearTimeout(bot._hush);
    const bubble = $('.bubble', bot);
    bubble.textContent = job.label;
    bot.classList.toggle('warn', job.kind === 'warn');
    bot.classList.add('talk');

    // berjalan ke pos
    const from = bot.offsetLeft;
    const to = stationLeft(el, key);
    const dist = Math.abs(to - from);
    if (dist > 2) {
      const dur = Math.max(0.3, dist / 140);
      bot.classList.toggle('face-left', to < from);
      bot.style.setProperty('--dur', dur + 's');
      bot.classList.add('walk');
      bot.style.left = to + 'px';
      await wait(dur * 1000);
      bot.classList.remove('walk', 'face-left');
    }
    sideClass(bot, key);
    b.st = key;

    // bekerja di pos: pasang wallpaper
    if (job.kind !== 'warn') {
      bot.classList.add('work');
      await wait(420);
      b.papered.add(key);
      b.last = key;
      paintStations(el, b);
      await wait(480);
      bot.classList.remove('work');
    } else {
      await wait(900);
    }
  }
  b.busy = false;
  const el = cardEl(id);
  if (el) {
    const bot = $('.bot', el);
    bot._hush = setTimeout(() => bot.classList.remove('talk', 'warn'), 1600);
    paintStations(el, b);
  }
}

/* ---------- Event dari jendela akun ---------- */
function openAcc(a) { window.api.open(a); }

window.api.onEvent((ev) => {
  const s = st(ev.id);
  const prev = s.status;
  s.status = ev.status;
  const last = s.logs[0];
  if (!last || last.text !== ev.text) {
    s.logs.unshift(ev); s.logs.length = Math.min(s.logs.length, 50);
    pushFeed(ev);
  }
  if (ev.status === 'mati') {
    s.thumb = null;
    s.bot.queue.length = 0;
    s.bot.papered.clear(); s.bot.last = null; s.bot.st = 'buka';
  }
  Office.setStatus(ev.id, ev.status);
  const opening = prev === 'mati' && ev.status === 'memuat';
  const el = cardEl(ev.id);
  if (el) {
    paintCard(el, ev.id);
    if (ev.status === 'mati') placeBot(el, ev.id);
    else if (opening) enqueue(ev.id, { label: 'Membuka akun', kind: 'ok', st: 'buka' });
  }
  if (liveId === ev.id) paintLive();
  if (prev !== ev.status) {
    updateStats(true);
    if (prev === 'mati' || ev.status === 'mati') paintAway();
    const acc = accounts.find((a) => a.id === ev.id);
    if (acc) Team.sendStatus(acc, ev.status);
    // pesan gagal ikut terkirim ke Owner supaya masalah di laptop staf kelihatan tanpa harus datang ke mejanya
    if (acc && ev.status === 'error' && ev.text) Team.sendAction(acc, ev.text).catch?.(() => {});
  }
});
window.api.onThumb(({ id, data }) => {
  const s = st(id);
  s.thumb = 'data:image/jpeg;base64,' + data;
  const el = cardEl(id);
  if (el && s.status !== 'error' && s.status !== 'mati') { const img = $('.screen img', el); img.src = s.thumb; img.classList.add('on'); }
  if (liveId === id) $('#liveImg').src = s.thumb;
});
window.api.onPulse(({ id, label, kind, st: key }) => {
  enqueue(id, { label, kind, st: key });
  Office.pulse(id, { label, kind, st: key === 'kirim' ? 'upload' : key });   // akun platform: kirim/posting = layar upload
  const acc = accounts.find((a) => a.id === id);
  if (acc && kind !== 'warn') Team.sendAction(acc, label, key);
});
window.api.onFocus(({ id }) => {
  grid.querySelectorAll('.card.focused').forEach((c) => c.classList.remove('focused'));
  cardEl(id)?.classList.add('focused');
});

function pushFeed(ev) {
  const a = accounts.find((x) => x.id === ev.id); if (!a) return;
  const li = document.createElement('li');
  li.tabIndex = 0;
  li.innerHTML = `<i class="dot ${ev.status}"></i><div><b>${esc(a.name)}</b><span>${esc(ev.text)}</span><time>${clock(ev.at)}</time></div>`;
  li.onclick = () => openLive(ev.id);
  li.onkeydown = (e) => { if (e.key === 'Enter') openLive(ev.id); };
  feed.prepend(li);
  while (feed.children.length > 120) feed.lastChild.remove();
}

function updateStats(bump) {
  const count = (k) => accounts.filter((a) => st(a.id).status === k).length;
  const set = (sel, v) => {
    const b = $(sel);
    if (b.textContent !== String(v)) { b.textContent = v; if (bump) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); } }
  };
  set('#stTotal', accounts.length);
  set('#stAktif', count('aktif') + count('jeda'));
  set('#stMuat', count('memuat'));
  set('#stErr', count('error'));
}

/* ---------- Form akun ---------- */
const dlg = $('#dlgAkun');
const form = $('#formAkun');
$('#selPlatform').addEventListener('change', (e) => {
  form.url.value = platforms[e.target.value].url;
  form.shortcuts.value = scToText(defShortcuts(e.target.value));
});
function openForm(a, preset) {
  editingId = a?.id || null;
  $('#dlgTitle').textContent = a ? 'Ubah akun' : 'Tambah akun';
  if (!a && preset) a = { ...preset };
  form.name.value = a?.name || '';
  form.platform.value = a?.platform || 'tiktokshop';
  form.url.value = a?.url || platforms[form.platform.value].url;
  form.note.value = a?.note || '';
  form.login.value = a?.login || '';
  form.jenis.value = a?.jenis || 'brand';
  form.shortcuts.value = scToText(a?.shortcuts || defShortcuts(form.platform.value));
  dlg.showModal();
}
$('#btnTambah').onclick = () => openForm();
$('#btnBatal').onclick = () => dlg.close();
const akunErr = (msg) => { $('#akunErr').textContent = msg || ''; $('#akunErr').hidden = !msg; };
form.addEventListener('input', () => akunErr(''));
form.addEventListener('submit', (e) => {
  const data = {
    name: form.name.value.trim(), platform: form.platform.value, url: form.url.value.trim(), note: form.note.value.trim(),
    login: form.login.value.trim().slice(0, 120),
    jenis: form.jenis.value, shortcuts: textToSc(form.shortcuts.value)
  };
  let acc;
  if (editingId) { acc = accounts.find((a) => a.id === editingId); Object.assign(acc, data); }
  else { acc = { id: uid(), ...data, rumah: perangkat, pemilik: Team.connected ? Team.uid : null }; accounts.push(acc); }
  save(); render();
  Team.sendStatus(acc, st(acc.id).status, true);
});
dlg.addEventListener('close', () => akunErr(''));

// Buka semua: berurutan supaya terlihat jalan satu per satu
$('#btnBukaSemua').onclick = async () => {
  const list = accounts.filter((a) => visible(a) && st(a.id).status === 'mati');
  for (const a of list) { openAcc(a); await wait(900); }
};
$('#btnDokumen').onclick = async () => { if (!Team.canDokumen) return; await dokCfgSinkron(); window.api.openDokumen(); };
/* Tombol Keuangan (Owner + staff divisi Keuangan) & Gudang (semua anggota tim): aplikasi Lovable dibuka di jendela Olelaa Akun.
   Alamat diisi Owner sekali lalu dibagikan lewat Mode tim (oa_pengaturan). Login tetap di aplikasinya masing-masing. */
const WEB = {
  keuangan: { lsKey: 'link-keuangan', kunci: 'link_keuangan', nama: 'OlelaaKeuangan', label: 'Keuangan',
    hint: 'Tempel alamat web OlelaaKeuangan (yang biasa dibuka di browser). Setelah disimpan, tombol Keuangan di komputer staff divisi Keuangan ikut memakai alamat ini.' },
  gudang: { lsKey: 'link-gudang', kunci: 'link_gudang', nama: 'OlelaaGudang', label: 'Gudang',
    hint: 'Tempel alamat web OlelaaGudang (yang biasa dibuka di browser). Setelah disimpan, tombol Gudang di komputer staff ikut memakai alamat ini.' }
};
const lsGet = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
/* Gudang/Keuangan versi baru (satu database dengan Mode tim): buka lewat /masuk dengan tiket sekali pakai,
   jadi tidak perlu login lagi dan selalu masuk sebagai orang yang sedang memakai Olelaa Akun.
   Hanya untuk alamat aplikasi sendiri; alamat lain dibuka apa adanya. */
const WEB_ASAL = 'https://olelaa-gudang.vercel.app'; // pindah dari Netlify ke Vercel (Nov 2026)
const WEB_SSO = [WEB_ASAL, 'https://olelaa-gudang.netlify.app'];
// alamat lama Netlify yang masih tersimpan diarahkan ke alamat baru
const webBaru = (u) => String(u || '').replace(/^https:\/\/olelaa-gudang\.(netlify\.app|pages\.dev)/i, WEB_ASAL);
let webCatatSendiri = false;
let ssoAlasan = '';
let tiketAntre = Promise.resolve();
async function masukOtomatis(alamat) {
  alamat = webBaru(alamat);
  let u; try { u = new URL(alamat); } catch { return alamat; }
  ssoAlasan = '';
  if (!Team.connected) { ssoAlasan = 'Mode tim belum tersambung.'; return alamat; }
  if (!WEB_SSO.includes(u.origin)) { ssoAlasan = `alamat ${u.origin} bukan aplikasi baru (olelaa-gudang.vercel.app).`; return alamat; }
  // satu permintaan pada satu waktu: tiket baru membatalkan tiket sebelumnya
  const t = await (tiketAntre = tiketAntre.then(() => Team.tiket(), () => Team.tiket()));
  if (!t) { ssoAlasan = Team.tiketAlasan || 'tiket tidak didapat.'; return alamat; }
  webCatatSendiri = true; // aplikasi web satu database: halaman yang dibuka dicatat oleh web itu sendiri
  const ke = encodeURIComponent((u.pathname || '/') + u.search);
  return t.a ? `${u.origin}/masuk#a=${encodeURIComponent(t.a)}&r=${encodeURIComponent(t.r)}&ke=${ke}`
    : `${u.origin}/masuk#t=${encodeURIComponent(t.t)}&ke=${ke}`;
}
let webJenis = 'keuangan';
function keuDialog(jenis = 'keuangan') {
  webJenis = jenis; const c = WEB[jenis];
  $('#keuJudul').textContent = 'Alamat ' + c.nama;
  $('#keuHint').textContent = c.hint;
  $('#formKeu').url.value = lsGet(c.lsKey);
  $('#keuErr').hidden = true;
  $('#formKeu').url.closest('label').hidden = false; $('#formKeu').querySelector('[type=submit]').hidden = false;
  $('#dlgKeu').showModal();
}
async function webUrl(jenis) {
  const c = WEB[jenis];
  if (Team.connected) {
    try {
      const { data } = await Team.from('oa_pengaturan').select('*').eq('kunci', c.kunci).maybeSingle();
      const u = data && typeof data.nilai === 'string' ? data.nilai : '';
      if (u) { try { localStorage.setItem(c.lsKey, webBaru(u)); } catch {} return webBaru(u); }
    } catch {}
  }
  return webBaru(lsGet(c.lsKey));
}
async function bukaWebTombol(jenis) {
  const u = await webUrl(jenis);
  if (u) {
    // alamat lama yang baru tersimpan di komputer Owner ikut dibagikan ke tim
    if (Team.connected && Team.isOwner) { try { await Team.from('oa_pengaturan').upsert({ kunci: WEB[jenis].kunci, nilai: u, updated_at: new Date().toISOString() }); } catch {} }
    return window.api.openWeb(jenis, await masukOtomatis(u));
  }
  if (Team.isOwner || !Team.connected) return keuDialog(jenis);
  keuDialog(jenis);
  $('#keuJudul').textContent = `Alamat ${WEB[jenis].label} belum diisi`;
  $('#keuHint').textContent = `Minta Owner membuka Olelaa Akun, klik kanan tombol ${WEB[jenis].label}, lalu tempel alamat ${WEB[jenis].nama}. Setelah itu tombol ini langsung bisa dipakai.`;
  $('#formKeu').url.closest('label').hidden = true; $('#formKeu').querySelector('[type=submit]').hidden = true;
}
['keuangan', 'gudang'].forEach((j) => {
  const b = $(j === 'keuangan' ? '#btnKeu' : '#btnGudang');
  b.onclick = () => bukaWebTombol(j);
  b.oncontextmenu = (e) => { e.preventDefault(); if (Team.isOwner || !Team.connected) keuDialog(j); };
});
// Marketing = aplikasi web yang sama dengan Gudang (satu sistem), langsung ke halaman /marketing
$('#btnMarketing').onclick = async () => {
  let asal = WEB_ASAL;
  try { const u = await webUrl('gudang'); if (u) asal = new URL(u).origin; } catch {}
  window.api.openWeb('marketing', await masukOtomatis(asal + '/marketing'), true);
};
// Pusat Kendali (khusus Owner) = aplikasi web yang sama, langsung ke halaman /kendali
$('#btnKendali').onclick = async () => {
  let asal = WEB_ASAL;
  try { const u = await webUrl('gudang'); if (u) asal = new URL(u).origin; } catch {}
  window.api.openWeb('kendali', await masukOtomatis(asal + '/kendali'), true);
};
$('#keuBatal').onclick = () => $('#dlgKeu').close();
$('#formKeu').onsubmit = async (e) => {
  e.preventDefault();
  const u = $('#formKeu').url.value.trim();
  let ok = false; try { ok = new URL(u).protocol === 'https:'; } catch {}
  if (!ok) { $('#keuErr').textContent = 'Alamat harus diawali https://'; $('#keuErr').hidden = false; return; }
  const c = WEB[webJenis];
  try { localStorage.setItem(c.lsKey, u); } catch {}
  if (Team.connected && Team.isOwner) {
    try { await Team.from('oa_pengaturan').upsert({ kunci: c.kunci, nilai: u, updated_at: new Date().toISOString() }); } catch {}
  }
  $('#dlgKeu').close();
  window.api.openWeb(webJenis, await masukOtomatis(u));
};
$('#btnTutupSemua').onclick = () => accounts.forEach((a) => window.api.close(a.id));

/* ---------- Live view besar ---------- */
const dlgLive = $('#dlgLive');
function openLive(id) {
  const a = accounts.find((x) => x.id === id); if (!a) return;
  if (st(id).status === 'mati') openAcc(a);
  liveId = id;
  window.api.thumbWant({ view: document.body.dataset.view, liveId });
  $('#liveName').textContent = a.name;
  paintLive();
  dlgLive.showModal();
}
function paintLive() {
  const s = st(liveId);
  const pill = $('#liveStatus');
  pill.className = 'pill ' + s.status;
  pill.innerHTML = `<i></i><em>${STATUS_LABEL[s.status]}</em>`;
  dlgLive.classList.toggle('memuat', s.status === 'memuat');
  const img = $('#liveImg');
  if (s.thumb) img.src = s.thumb; else img.removeAttribute('src');
  $('#livePh').textContent = s.status === 'error' ? 'Gagal memuat. Cek internet lalu klik Muat ulang di kartu.' : 'Menunggu tampilan pertama…';
  $('#liveLog').innerHTML = s.logs.slice(0, 20).map((l) => `<li><time>${clock(l.at)}</time>${esc(l.text)}</li>`).join('');
}
$('#liveTutup').onclick = () => dlgLive.close();
$('#liveFokus').onclick = () => { const a = accounts.find((x) => x.id === liveId); if (a) openAcc(a); };
dlgLive.addEventListener('close', () => { liveId = null; window.api.thumbWant({ view: document.body.dataset.view, liveId }); });

/* ---------- Kantor: latar sendiri + atur posisi ---------- */
function paintOfficeBar() {
  const l = Office.getLayout();
  $('#btnBgReset').hidden = !l.bg;
  $('#btnEditLayout').textContent = editing ? 'Selesai mengatur' : 'Atur posisi';
  $('#btnEditLayout').setAttribute('aria-pressed', editing);
  $('#btnEditLayout').classList.toggle('primary', editing);
  $('#officeHint').textContent = editing
    ? 'Geser nama akun ke tempat duduknya, dan geser label Pintu, Papan tugas, Pojok reaksi, Printer ke tempatnya. Posisi tersimpan otomatis.'
    : kantor3D ? 'Kantor 3D: satu ruangan untuk tiap akun. Klik ruangan untuk melihat layar akunnya.'
    : l.bg ? 'Memakai gambar kantor sendiri. Klik staff untuk melihat layar akunnya.' : 'Klik staff untuk melihat layar akunnya.';
}
$('#btnEditLayout').onclick = () => { editing = !editing; Office.enableEdit(editing); paintOfficeBar(); };
$('#btnBg').onclick = async () => {
  const bg = await window.api.pickBg();
  if (!bg) return;
  const l = Office.getLayout();
  l.bg = bg;
  Office.setLayout(l); await window.api.saveLayout(l);
  editing = true; render(); Office.enableEdit(true); paintOfficeBar();
};
$('#btnBgReset').onclick = async () => {
  if (!confirm('Kembali ke kantor bawaan? Posisi staff yang sudah digeser juga dikembalikan.')) return;
  const l = { bg: null, seats: {}, stations: {} };
  Office.setLayout(l); await window.api.saveLayout(l);
  editing = false; Office.enableEdit(false); render(); paintOfficeBar();
};

/* ---------- Template balasan: kategori + variasi bergiliran ---------- */
// Teks: baris "# Kategori" lalu variasi satu per baris. Baris tanpa kategori masuk "Umum".
function toTplText(v) {
  if (Array.isArray(v)) return v.length ? '# Umum\n' + v.join('\n') : '';   // format lama: daftar biasa
  return typeof v === 'string' ? v : '';
}
function parseTpl(text) {
  const cats = [];
  let cur = null;
  String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).forEach((l) => {
    if (l.startsWith('#')) { const name = l.replace(/^#+/, '').trim() || 'Umum'; cur = cats.find((c) => c.name === name) || (cats.push({ name, items: [] }), cats[cats.length - 1]); return; }
    if (!cur) { cur = { name: 'Umum', items: [] }; cats.push(cur); }
    cur.items.push(l);
  });
  return cats.filter((c) => c.items.length);
}
const tplFromTeam = () => Team.connected && Team.bank != null;
const tplText = () => (tplFromTeam() ? Team.bank : tplLocal);
function rotation() { try { return JSON.parse(localStorage.getItem('tpl-putar') || '{}'); } catch { return {}; } }
function nextIndex(cat) { return (rotation()[cat.name] || 0) % cat.items.length; }
function advance(cat) {
  const r = rotation();
  r[cat.name] = (nextIndex(cat) + 1) % cat.items.length;
  try { localStorage.setItem('tpl-putar', JSON.stringify(r)); } catch {}
}
function paintTplMenu(tm, a) {
  if (typeof PROMPT_BAWAAN !== 'undefined' && PROMPT_BAWAAN[a.platform]) return paintPromptMenu(tm, a);
  const cats = parseTpl(tplText());
  tm.innerHTML = '';
  if (!cats.length) { tm.innerHTML = '<span class="mt">Belum ada template. Isi lewat tombol "Template balasan" di atas.</span>'; return; }
  const head = document.createElement('span');
  head.className = 'mt';
  head.textContent = 'Pilih jenis pertanyaan. Kalimatnya bergantian otomatis supaya balasan tidak sama terus.';
  tm.appendChild(head);
  cats.forEach((c) => {
    const i = nextIndex(c);
    const b = document.createElement('button');
    b.className = 'tpl-cat';
    b.innerHTML = '<b></b><small></small><span></span>';
    b.querySelector('b').textContent = c.name;
    b.querySelector('small').textContent = c.items.length > 1 ? `variasi ${i + 1} dari ${c.items.length}` : '1 variasi';
    b.querySelector('span').textContent = c.items[i];
    b.onclick = () => { window.api.type(a.id, c.items[i]); advance(c); };
    tm.appendChild(b);
  });
}

const dlgTpl = $('#dlgTpl');
const formTpl = $('#formTpl');
const tplErr = (m) => { $('#tplErr').textContent = m || ''; $('#tplErr').hidden = !m; };
function paintTplDialog() {
  tplErr('');
  const locked = tplFromTeam() && !Team.isManager;   // staff: bank tim hanya dibaca
  formTpl.list.value = tplText();
  formTpl.list.readOnly = locked;
  $('#tplSimpan').hidden = locked;
  $('#tplTimRow').hidden = !(Team.connected && Team.isManager);
  formTpl.tim.checked = Team.connected && Team.isManager;
  $('#tplSumber').textContent = locked
    ? 'Template ini dipakai seluruh tim dan diatur oleh Owner atau Ketua. Minta mereka kalau ada kalimat baru.'
    : tplFromTeam() ? 'Sedang memakai template tim. Perubahan di sini bisa langsung dipakai semua staff.' : '';
  $('#tplSumber').hidden = !$('#tplSumber').textContent;
  paintTplCount();
}
function paintTplCount() {
  const cats = parseTpl(formTpl.list.value);
  const n = cats.reduce((x, c) => x + c.items.length, 0);
  $('#tplCount').textContent = cats.length ? `${cats.length} kategori, ${n} kalimat` : 'Belum ada kalimat';
}
$('#btnTemplate').onclick = () => { paintTplDialog(); dlgTpl.showModal(); };
$('#tplBatal').onclick = () => dlgTpl.close();
formTpl.list.addEventListener('input', () => { tplErr(''); paintTplCount(); });
formTpl.addEventListener('submit', async (e) => {
  e.preventDefault();
  const teks = formTpl.list.value.split('\n').map((x) => x.trimEnd()).join('\n').trim();
  if (teks.length > 20000) { tplErr('Template terlalu panjang. Maksimal 20.000 huruf.'); return; }
  const btn = $('#tplSimpan');
  btn.disabled = true;
  try {
    if (formTpl.tim.checked && Team.connected && Team.isManager) await Team.saveBank(teks);
    tplLocal = teks;
    await window.api.saveTemplates(teks);
    dlgTpl.close();
  } catch (err) {
    tplErr(err.message || Team.friendly(err));
  } finally {
    btn.disabled = false;
  }
});

window.addEventListener('resize', () => accounts.forEach((a) => { const el = cardEl(a.id); if (el) placeBot(el, a.id); }));

const appReady = init();

/* ---------- Surat jalan & invoice: tampil di Kantor ----------
   Jendela Dokumen Penjualan melapor saat dibuka/ditutup dan saat membuat, menyimpan,
   memfinalkan, atau mencetak dokumen. Owner melihatnya di feed dan di Kantor tim. */
const DOK_ACC = { id: 'dokumen-penjualan', name: 'Dokumen Penjualan', platform: 'lainnya', jenis: 'brand' };
let dokOpen = false;
function feedDokumen(text, status) {
  const li = document.createElement('li');
  li.tabIndex = 0;
  li.innerHTML = `<i class="dot ${status}"></i><div><b>Dokumen Penjualan</b><span>${esc(text)}</span><time>${clock(Date.now())}</time></div>`;
  li.onclick = async () => { if (!Team.canDokumen) return; await dokCfgSinkron(); window.api.openDokumen(); };
  feed.prepend(li);
  while (feed.children.length > 120) feed.lastChild.remove();
}
window.api.onDokumen((ev) => {
  if (ev.type === 'status') {
    dokOpen = !!ev.open;
    feedDokumen(ev.open ? 'Membuka surat jalan & invoice' : 'Menutup surat jalan & invoice', ev.open ? 'aktif' : 'mati');
    Team.sendStatus(DOK_ACC, ev.open ? 'aktif' : 'mati');
    if (ev.open) Team.sendAction(DOK_ACC, 'Membuka surat jalan & invoice', 'buka');
    return;
  }
  feedDokumen(ev.label, 'aktif');
  Team.sendAction(DOK_ACC, ev.label, ev.pos);
});

/* ---------- Desain = Canva ----------
   Canva di jendela sendiri (login Canva sekali). Saat dibuka/ditutup ikut tercatat di feed & tampilan Tim Owner.
   Tombol Hapus latar membuka editor offline cadangan. */
const DESAIN_ACC = { id: 'desain', name: 'Canva', platform: 'lainnya', jenis: 'brand' };
$('#btnDesain').onclick = async () => {
  const ok = await window.api.openDesain();
  if (!ok) alert('Canva gagal dibuka. Cek internet lalu coba lagi.');
};
$('#btnHapusLatar').onclick = async () => {
  const ok = window.api.openEditor && await window.api.openEditor();
  if (!ok) alert('Alat hapus latar belum terpasang di versi ini. Tutup lalu buka lagi Olelaa Akun setelah update selesai.');
};
window.api.onDesain((ev) => {
  const li = document.createElement('li');
  li.tabIndex = 0;
  li.innerHTML = `<i class="dot ${ev.open ? 'aktif' : 'mati'}"></i><div><b>Canva</b><span>${ev.open ? 'Membuka Canva' : 'Menutup Canva'}</span><time>${clock(Date.now())}</time></div>`;
  li.onclick = () => $('#btnDesain').click();
  feed.prepend(li);
  while (feed.children.length > 120) feed.lastChild.remove();
  Team.sendStatus(DESAIN_ACC, ev.open ? 'aktif' : 'mati');
  if (ev.open) Team.sendAction(DESAIN_ACC, 'Membuka Canva', 'buka');
});

/* ---------- Gudang & Keuangan: tampil di Kantor ----------
   Jendela Gudang/Keuangan melapor saat dibuka/ditutup dan halaman apa yang dibuka (hanya nama halamannya,
   bukan isi datanya). Di Kantor tim: layar di meja staff menyala, karakter ke rak arsip (Gudang)
   atau mengetik di mejanya (Keuangan). */
const WEB_ACC = {
  gudang: { id: 'olelaa-gudang', name: 'Gudang', platform: 'lainnya', jenis: 'brand' },
  keuangan: { id: 'olelaa-keuangan', name: 'Keuangan', platform: 'lainnya', jenis: 'brand' }
};
const webOpen = { gudang: false, keuangan: false };
const KATA_HALAMAN = { '': 'Dashboard', gudang: 'Dashboard', keuangan: 'Dashboard', dashboard: 'Dashboard', pesanan: 'Pesanan Keluar', scan: 'Scan pesanan',
  batch: 'Isi kode batch', stok: 'Stok', motif: 'Motif', produk: 'Produk', laporan: 'Laporan', harian: 'Laporan harian', bulanan: 'Laporan bulanan',
  transaksi: 'Transaksi', margin: 'Margin', hpp: 'HPP', pengaturan: 'Pengaturan', retur: 'Retur', kirim: 'Kirim', omzet: 'Papan omzet', 'papan-omzet': 'Papan omzet' };
function namaHalaman(jalur) {
  const bag = String(jalur || '').split('/').filter((x) => x && !/^[0-9a-f-]{8,}$/i.test(x) && !/^\d+$/.test(x)).slice(-2);
  if (!bag.length) return 'Dashboard';
  return bag.map((x) => KATA_HALAMAN[x.toLowerCase()] || (x.charAt(0).toUpperCase() + x.slice(1).replace(/[-_]+/g, ' '))).join(' › ');
}
function feedWeb(nama, text, status) {
  const li = document.createElement('li');
  li.innerHTML = `<i class="dot ${status}"></i><div><b>${esc(nama)}</b><span>${esc(text)}</span><time>${clock(Date.now())}</time></div>`;
  feed.prepend(li);
  while (feed.children.length > 120) feed.lastChild.remove();
}
window.api.onWeb((ev) => {
  const acc = WEB_ACC[ev.jenis]; if (!acc) return;
  if (ev.type === 'status') {
    webOpen[ev.jenis] = !!ev.open;
    feedWeb(acc.name, ev.open ? `Membuka ${acc.name}` : `Menutup ${acc.name}`, ev.open ? 'aktif' : 'mati');
    Team.sendStatus(acc, ev.open ? 'aktif' : 'mati');
    if (ev.open) Team.sendAction(acc, `Membuka ${acc.name}`, 'buka');
    return;
  }
  const label = `Buka ${namaHalaman(ev.jalur)}`.slice(0, 60);
  feedWeb(acc.name, namaHalaman(ev.jalur), 'aktif');
  if (!webCatatSendiri) Team.sendAction(acc, label, 'ketik');
});

/* ---------- Kantor 3D / 2D ---------- */
function paint3DButtons() { document.querySelectorAll('.k3d-btn').forEach((b) => { b.textContent = kantor3D ? 'Tampilan 2D' : 'Tampilan 3D'; }); }
document.querySelectorAll('.k3d-btn').forEach((b) => b.addEventListener('click', () => {
  if (editing) { editing = false; Office.enableEdit(false); }
  setKantor3D(!kantor3D); paint3DButtons(); paintOfficeBar();
}));
paint3DButtons();

/* Kode koneksi Dokumen Penjualan dibagikan lewat Mode tim:
   Owner menempelnya sekali di jendela Surat jalan & invoice, lalu tersimpan di Supabase (oa_pengaturan),
   dan komputer staff lain mengisinya otomatis. */
async function dokCfgSinkron() {
  if (!Team.connected) return;
  try {
    const { data } = await Team.from('oa_pengaturan').select('*').eq('kunci', 'dokumen_firebase').maybeSingle();
    let cfg = null; try { cfg = data?.nilai ? JSON.parse(data.nilai) : null; } catch {}
    await window.api.setDokCfg({ cfg, nama: Team.profile?.nama || '', owner: !!Team.isOwner });
  } catch {}
}
window.api.onDokCfg(async (cfg) => {
  if (!Team.connected || !Team.isOwner) return;
  const nilai = JSON.stringify(cfg);
  if (nilai.length > 500) return;
  try { await Team.from('oa_pengaturan').upsert({ kunci: 'dokumen_firebase', nilai, updated_at: new Date().toISOString() }); } catch {}
});
setTimeout(dokCfgSinkron, 3000);
setInterval(dokCfgSinkron, 10 * 60000);
