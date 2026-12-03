/* Dokumen Penjualan Olelaa — app logic */
(function(){
'use strict';

/* ============================== UTIL ============================== */

function uid(){
  if(window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'id-'+Math.random().toString(36).slice(2)+Date.now().toString(36);
}
function esc(s){
  s = (s===null||s===undefined) ? '' : String(s);
  return s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function clamp(n,min,max){ return Math.max(min, Math.min(max, n)); }
function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }
function toNum(v){ const n = parseFloat(String(v).replace(/[^0-9.-]/g,'')); return isNaN(n) ? 0 : n; }

function rupiah(n){
  n = Math.round(toNum(n));
  const neg = n < 0; n = Math.abs(n);
  const s = n.toLocaleString('id-ID', {maximumFractionDigits:0});
  return (neg?'-':'') + 'Rp' + s;
}
function rupiahPlain(n){
  n = Math.round(toNum(n));
  return n.toLocaleString('id-ID', {maximumFractionDigits:0});
}

const BULAN_ID = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
function fmtTanggalIndo(iso){
  if(!iso) return '-';
  const d = new Date(iso+'T00:00:00');
  if(isNaN(d.getTime())) return '-';
  return `${d.getDate()} ${BULAN_ID[d.getMonth()]} ${d.getFullYear()}`;
}
function todayISO(){
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function addDaysISO(iso, days){
  const d = new Date(iso+'T00:00:00');
  d.setDate(d.getDate()+Number(days||0));
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function fmtDateTimeShort(iso){
  if(!iso) return '-';
  const d = new Date(iso);
  if(isNaN(d.getTime())) return '-';
  return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}

/* Terbilang — Indonesian number to words, for Rupiah totals */
const SATUAN = ['','satu','dua','tiga','empat','lima','enam','tujuh','delapan','sembilan','sepuluh',
  'sebelas','dua belas','tiga belas','empat belas','lima belas','enam belas','tujuh belas','delapan belas','sembilan belas'];
function terbilangInt(n){
  n = Math.floor(n);
  if(n < 0) return 'minus ' + terbilangInt(-n);
  if(n < 20) return SATUAN[n];
  if(n < 100){
    const sisa = n % 10;
    return (SATUAN[Math.floor(n/10)] + ' puluh' + (sisa ? ' ' + SATUAN[sisa] : '')).trim();
  }
  if(n < 200) return ('seratus' + (n % 100 ? ' ' + terbilangInt(n % 100) : '')).trim();
  if(n < 1000){
    const sisa = n % 100;
    return (SATUAN[Math.floor(n/100)] + ' ratus' + (sisa ? ' ' + terbilangInt(sisa) : '')).trim();
  }
  if(n < 2000) return ('seribu' + (n % 1000 ? ' ' + terbilangInt(n % 1000) : '')).trim();
  if(n < 1000000){
    const sisa = n % 1000;
    return (terbilangInt(Math.floor(n/1000)) + ' ribu' + (sisa ? ' ' + terbilangInt(sisa) : '')).trim();
  }
  if(n < 1000000000){
    const sisa = n % 1000000;
    return (terbilangInt(Math.floor(n/1000000)) + ' juta' + (sisa ? ' ' + terbilangInt(sisa) : '')).trim();
  }
  if(n < 1000000000000){
    const sisa = n % 1000000000;
    return (terbilangInt(Math.floor(n/1000000000)) + ' miliar' + (sisa ? ' ' + terbilangInt(sisa) : '')).trim();
  }
  const sisa = n % 1000000000000;
  return (terbilangInt(Math.floor(n/1000000000000)) + ' triliun' + (sisa ? ' ' + terbilangInt(sisa) : '')).trim();
}
function terbilang(n){
  n = Math.round(toNum(n));
  if(n === 0) return 'nol rupiah';
  const words = terbilangInt(n).replace(/\s+/g,' ').trim();
  const cap = words.charAt(0).toUpperCase() + words.slice(1);
  return cap + ' rupiah';
}

/* tiny inline icon set — plain line icons, currentColor */
function ic(name, cls){
  const P = {
    eye:    '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/>',
    quote:  '<path d="M7 7h4v4H8.2C8.2 13 9 14 10.4 14H11v2H9.6C7.4 16 6 14.3 6 12.1V9c0-1.1.9-2 1-2zm9 0h4v4h-2.8c0 2 .8 3 2.2 3H20v2h-1.4c-2.2 0-3.6-1.7-3.6-3.9V9c0-1.1.9-2 1-2z" fill="currentColor"/>',
    truck:  '<path d="M3 7h10v8H3zM13 10h3l3 3v2h-6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="7" cy="18" r="1.6" fill="currentColor"/><circle cx="17" cy="18" r="1.6" fill="currentColor"/>',
    receipt:'<path d="M6 3h12v18l-2-1.3L14 21l-2-1.3L10 21l-2-1.3L6 21z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 8h6M9 11.5h6M9 15h4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
    users:  '<circle cx="9" cy="8" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="17" cy="9" r="2.3" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M15.5 19c.2-2.2 1.8-3.8 3.8-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
    building:'<path d="M5 21V5l7-2 7 2v16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 9h2M13 9h2M9 13h2M13 13h2M9 17h2M13 17h2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
    gear:   '<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 3.5v2.3M12 18.2v2.3M4.6 7l2 1.1M17.4 16l2 1.1M4.6 17l2-1.1M17.4 8l2-1.1M3.5 12h2.3M18.2 12h2.3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
    ruler:  '<path d="M4 15.5 15.5 4l4.5 4.5L8.5 20z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 12l1.5 1.5M10.5 9.5 12 11M13 7l1.5 1.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
    plus:   '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    check:  '<path d="M4 12.5l5 5L20 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    x:      '<path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    pdf:    '<path d="M7 3h7l4 4v14H7z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 3v4h4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 14.5h1.4a1.3 1.3 0 100-2.6H9zM13 11.9v4.7M13 14h1.4M17 11.9v4.7M17 14h1.2" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
    copy:   '<rect x="8" y="8" width="11" height="12" rx="1.3" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6 15.5H5A1.5 1.5 0 013.5 14V5A1.5 1.5 0 015 3.5h9A1.5 1.5 0 0115.5 5v1" fill="none" stroke="currentColor" stroke-width="1.5"/>',
    history:'<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M12 7.5V12l3.2 2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
    ban:    '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M6.5 6.5l11 11" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    chevron:'<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M15.5 15.5 20 20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    logo:   '<rect x="3" y="3" width="8" height="8" rx="1.6" fill="currentColor"/><rect x="13" y="3" width="8" height="8" rx="1.6" fill="currentColor" opacity=".55"/><rect x="3" y="13" width="8" height="8" rx="1.6" fill="currentColor" opacity=".55"/><rect x="13" y="13" width="8" height="8" rx="1.6" fill="currentColor"/>',
    download:'<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 19h14" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    trash:  '<path d="M5 7h14M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
    edit:   '<path d="M4 20l1-4 11-11 3 3-11 11-4 1z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
    image:  '<rect x="3.5" y="4.5" width="17" height="15" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="9" cy="10" r="1.6" fill="currentColor"/><path d="M4 17l5-5 3 3 4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>',
  };
  return `<svg class="ic ${cls||''}" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">${P[name]||''}</svg>`;
}

/* ============================== DOC TYPE CONFIG ============================== */

const DOC_TYPES = {
  penawaran: {
    key:'penawaran', label:'Penawaran Harga', labelSingkat:'Penawaran', icon:'quote',
    counterKey:'PH', defaultPrefix:'PH', hasPrice:true,
    statusFlow:['draft','terkirim','disetujui','ditolak'],
    finalStatus:'terkirim',
    statusLabel:{draft:'Draft', terkirim:'Terkirim', disetujui:'Disetujui', ditolak:'Ditolak', dibatalkan:'Dibatalkan', kedaluwarsa:'Kedaluwarsa'},
    statusTone:{draft:'muted', terkirim:'info', disetujui:'success', ditolak:'danger', dibatalkan:'muted', kedaluwarsa:'warning'},
  },
  invoice: {
    key:'invoice', label:'Invoice', labelSingkat:'Invoice', icon:'receipt',
    counterKey:'INV', defaultPrefix:'INV', hasPrice:true,
    statusFlow:['draft','belum_dibayar','sebagian','lunas'],
    finalStatus:'belum_dibayar',
    statusLabel:{draft:'Draft', belum_dibayar:'Belum Dibayar', sebagian:'Dibayar Sebagian', lunas:'Lunas', dibatalkan:'Dibatalkan'},
    statusTone:{draft:'muted', belum_dibayar:'warning', sebagian:'info', lunas:'success', dibatalkan:'muted'},
  },
  suratjalan: {
    key:'suratjalan', label:'Surat Jalan', labelSingkat:'Surat Jalan', icon:'truck',
    counterKey:'SJ', defaultPrefix:'SJ', hasPrice:false,
    statusFlow:['draft','dikirim','diterima'],
    finalStatus:'dikirim',
    statusLabel:{draft:'Draft', dikirim:'Dikirim', diterima:'Diterima', dibatalkan:'Dibatalkan'},
    statusTone:{draft:'muted', dikirim:'info', diterima:'success', dibatalkan:'muted'},
  }
};

const ROLES = {
  owner:          {label:'Owner', modules:['penawaran','invoice','suratjalan','pelanggan','pembeli','peringkat','penerbit','pengaturan','ujicetak']},
  admin_keuangan: {label:'Admin Keuangan', modules:['penawaran','invoice','pelanggan','pembeli','peringkat','penerbit','pengaturan','ujicetak']},
  petugas_gudang: {label:'Petugas Gudang', modules:['suratjalan','ujicetak']},
};

const UNITS = ['Roll','Meter','Pcs','Lembar','Set','Box','Unit','Kaleng','Dus'];

/* ============================== STATE ============================== */

const App = {
  claudeDb:null, claudeUser:null, claudeAssets:null, claudeDownloads:null,
  dbOn:false, needsSetup:false, setupError:null,
  viewerId:null, viewerName:'',
  role: 'owner',
  clientId: uid(),
  penerbitList: [],
  pelangganList: [],
  barangList: [],
  settings: defaultSettings(),
  settingsLoaded:false,
  docsByType: {penawaran:[], invoice:[], suratjalan:[]},
  docsLoaded: {penawaran:false, invoice:false, suratjalan:false},
  unsubDocs: {penawaran:null, invoice:null, suratjalan:null},
  nav: 'penawaran', // current module
  sub: {mode:'list', id:null, draft:null}, // mode: list | form | detail
  listFilter: {q:'', status:'semua'},
  toast: null,
};

function defaultSettings(){
  return {
    ppnAktif:false, ppnPersen:11,
    prefix:{penawaran:'PH', invoice:'INV', suratjalan:'SJ'},
    masaBerlakuHariDefault:7,
    skDefault:'1. Harga sudah termasuk PPN bila dicantumkan pada dokumen.\n2. Pembayaran dilakukan sesuai kesepakatan setelah penawaran disetujui.\n3. Barang dikirim setelah pembayaran/kesepakatan dikonfirmasi.\n4. Penawaran ini berlaku sesuai masa berlaku yang tercantum di atas.',
    margin:{
      penawaran:{top:15,right:15,bottom:15,left:15,ukuran:'a4'},
      invoice:{top:15,right:15,bottom:15,left:15,ukuran:'a4'},
      suratjalan:{top:15,right:15,bottom:15,left:15,ukuran:'a4'},
    },
    tampilkanLogo:true,
    tampilkanTtd:true,
    ttdPer:{penawaran:true, invoice:true, suratjalan:true},
  };
}

/* ============================== DB BOOTSTRAP ============================== */

// renderAll lives in part 2 (app2.js); delegate through the shared namespace.
function renderAll(force){ if(window.__DPO && window.__DPO.renderAll) window.__DPO.renderAll(force); }


async function boot(){
  renderAll(); // paint an immediate shell / empty state before capabilities resolve

  const cfg = window.__dpoFirebase ? window.__dpoFirebase.getSavedConfig() : null;
  if(!cfg){
    App.needsSetup = true;
    renderAll();
    return; // tunggu user isi konfigurasi Firebase di layar setup
  }

  try{
    const fb = await window.__dpoFirebase.initFirebase(cfg);
    App.claudeDb = fb.db;
    App.claudeUser = fb.claudeUser;
    App.claudeAssets = fb.claudeAssets;
    App.claudeDownloads = fb.claudeDownloads;
  }catch(e){
    console.error('Firebase init error', e);
    const code = (e && e.code) || '';
    const msg = (e && e.message) || '';
    if(code==='auth/network-request-failed') App.setupError = 'Tidak bisa terhubung ke Firebase. Periksa koneksi internet lalu klik Simpan & Mulai lagi.';
    else if(code==='auth/operation-not-allowed' || code==='auth/admin-restricted-operation') App.setupError = 'Login "Anonymous" belum diaktifkan di Firebase (Authentication \u2192 Sign-in method \u2192 Anonymous \u2192 Enable).';
    else if(code.indexOf('api-key')>=0 || /api.?key/i.test(msg)) App.setupError = 'apiKey tidak valid. Salin ulang dari Firebase Console.';
    else App.setupError = 'Gagal menyambung ke Firebase: ' + (msg || code || 'tidak diketahui');
    App.needsSetup = true;
    renderAll();
    return;
  }

  try{
    const savedRole = localStorage.getItem('dpo_role');
    if(savedRole && ROLES[savedRole]) App.role = savedRole;
  }catch(e){}

  if(App.claudeUser){
    try{
      const me = await App.claudeUser.me();
      App.viewerId = me.id; App.viewerName = me.name || '';
    }catch(e){}
  }

  if(App.claudeDb){
    App.dbOn = true;
    subscribeCollection('penerbit', list => { App.penerbitList = list; renderAll(); });
    subscribeCollection('pelanggan', list => { App.pelangganList = list; renderAll(); });
    subscribeCollection('barang', list => { App.barangList = list; renderAll(); });
    subscribeSettings();
    subscribeDocs(App.nav);
  } else {
    App.settingsLoaded = true;
  }
  renderAll();
}

function subscribeCollection(path, cb){
  try{
    App.claudeDb.collection(path).onSnapshot(snap=>{
      const list = snap.docs.map(d=>({id:d.id, ...d.data()}));
      cb(list);
    }, err=>{ console.error('onSnapshot', path, err); reportDbError(err); });
  }catch(e){ console.error(e); }
}

let _dbErrShown = false;
function reportDbError(err){
  if(_dbErrShown || !window.__DPO || !window.__DPO.showToast) return;
  const code = (err && err.code) || '';
  let msg = '';
  if(code==='permission-denied') msg = 'Akses database ditolak. Pastikan Rules Firestore sudah diisi sesuai panduan (Bagian A langkah 5).';
  else if(code==='not-found' || code==='failed-precondition') msg = 'Firestore Database belum dibuat di project Firebase ini (Bagian A langkah 3).';
  if(msg){ _dbErrShown = true; window.__DPO.showToast(msg, 'err'); }
}

function subscribeSettings(){
  try{
    App.claudeDb.doc('settings/general').onSnapshot(snap=>{
      if(snap.exists){
        App.settings = deepMerge(defaultSettings(), snap.data());
      }
      App.settingsLoaded = true;
      renderAll();
    }, err=>{ console.error('settings snapshot', err); reportDbError(err); App.settingsLoaded = true; renderAll(); });
  }catch(e){ App.settingsLoaded = true; }
}

function deepMerge(base, extra){
  const out = Array.isArray(base) ? base.slice() : {...base};
  if(!extra || typeof extra !== 'object') return out;
  for(const k of Object.keys(extra)){
    if(extra[k] && typeof extra[k]==='object' && !Array.isArray(extra[k]) && base[k] && typeof base[k]==='object'){
      out[k] = deepMerge(base[k], extra[k]);
    } else {
      out[k] = extra[k];
    }
  }
  return out;
}

function subscribeDocs(type){
  if(App.unsubDocs[type]) return; // already subscribed
  if(!App.claudeDb) return;
  try{
    const unsub = App.claudeDb.collection('documents')
      .where('type','==',type)
      .onSnapshot(snap=>{
        // Diurutkan di sisi aplikasi supaya tidak perlu membuat composite index di Firestore.
        App.docsByType[type] = snap.docs.map(d=>({id:d.id, ...d.data()}))
          .sort((a,b)=> String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
        App.docsLoaded[type] = true;
        renderAll();
      }, err=>{ console.error('docs snapshot', type, err); reportDbError(err); App.docsLoaded[type]=true; renderAll(); });
    App.unsubDocs[type] = unsub;
  }catch(e){ console.error(e); }
}

/* ============================== NUMBERING ============================== */

async function nextNumber(typeKey){
  if(!App.claudeDb) throw new Error('Database belum tersedia.');
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  const ref = App.claudeDb.doc(`counters/${typeKey}-${ym}`);
  // Firestore transaction: read + increment dalam satu operasi atomik,
  // jadi aman walau beberapa staff menyimpan dokumen di waktu yang sama.
  for(let attempt=0; attempt<5; attempt++){
    try{
      const cur = await App.claudeDb.runTransaction(async (tx)=>{
        const snap = await tx.get(ref);
        const n = (snap.exists && snap.data() && snap.data().next) || 1;
        tx.set(ref, {next: n+1, ym});
        return n;
      });
      return cur;
    }catch(e){
      console.error('nextNumber transaction', e);
      await sleep(300 + Math.random()*400);
    }
  }
  throw new Error('Nomor sedang dibuat pengguna lain, coba simpan sekali lagi.');
}

function buildNomor(typeKey, prefix, seq, tanggalISO, revisi){
  const d = new Date((tanggalISO||todayISO())+'T00:00:00');
  const base = `${prefix}/${d.getFullYear()}/${String(d.getMonth()+1).padStart(2,'0')}/${String(seq).padStart(4,'0')}`;
  return revisi ? `${base} Rev.${revisi}` : base;
}

/* ============================== ACTOR / AUDIT ============================== */

function actorLabel(){
  const roleLabel = (ROLES[App.role]||{}).label || App.role;
  return App.viewerName ? `${App.viewerName} (${roleLabel})` : roleLabel;
}
function historyEntry(status, note){
  return {at: new Date().toISOString(), status, by: actorLabel(), note: note||''};
}

/* ============================== TOTALS ============================== */

function computeItemJumlah(it){
  return Math.max(0, toNum(it.qty) * toNum(it.harga) - toNum(it.diskon));
}
function computeTotals(items, diskonTotal, ongkir, ppnAktif, ppnPersen){
  const subtotal = (items||[]).reduce((s,it)=> s + computeItemJumlah(it), 0);
  const afterDiskon = Math.max(0, subtotal - toNum(diskonTotal));
  const afterOngkir = afterDiskon + toNum(ongkir);
  const ppn = ppnAktif ? Math.round(afterOngkir * (toNum(ppnPersen)/100)) : 0;
  const total = Math.round(afterOngkir + ppn);
  return {subtotal: Math.round(subtotal), ppn, total};
}

/* ============================== SNAPSHOTS ============================== */

function snapshotPenerbit(p){
  if(!p) return null;
  return {id:p.id, nama:p.nama||'', alamat:p.alamat||'', telepon:p.telepon||'', rekening:p.rekening||'', footer:p.footer||'', tagline:p.tagline||'', email:p.email||'', kota:p.kota||'', penandatangan:p.penandatangan||'', ttdUrl:p.ttdUrl||null, logoAssetId: App.settings.tampilkanLogo ? (p.logoAssetId||null) : null, logoUrl: App.settings.tampilkanLogo ? (p.logoUrl||null) : null};
}
// Profil penerbit untuk dicetak/ditampilkan: selalu memakai isi Profil Penerbit TERBARU,
// jadi perubahan di Profil Penerbit langsung berlaku di Penawaran, Invoice, dan Surat Jalan (lama maupun baru).
// Kalau profilnya sudah tidak ada, pakai salinan yang tersimpan di dokumen.
function penerbitDok(d){
  if(!d) return {};
  const snap = d.penerbitSnapshot || {};
  const id = d.penerbitId || snap.id;
  const live = id ? (App.penerbitList || []).find(x => x.id === id) : null;
  return live ? (snapshotPenerbit(live) || snap) : snap;
}
function snapshotPelanggan(p){
  if(!p) return null;
  return {id:p.id, nama:p.nama||'', alamat:p.alamat||'', telepon:p.telepon||'', npwp:p.npwp||''};
}

/* ============================== BARANG (item memory) ============================== */

async function rememberBarang(items){
  if(!App.claudeDb) return;
  for(const it of (items||[])){
    const nama = (it.nama||'').trim();
    if(!nama) continue;
    const id = nama.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,60) || uid();
    try{
      await App.claudeDb.collection('barang').doc(id).set({
        nama, satuanTerakhir: it.satuan||'', hargaTerakhir: toNum(it.harga), updatedAt: new Date().toISOString(),
      });
    }catch(e){ /* best effort */ }
  }
}

/* ============================== EXPORTED (continued in part 2) ============================== */
window.__DPO = window.__DPO || {};
Object.assign(window.__DPO, {
  App, DOC_TYPES, ROLES, UNITS,
  uid, esc, clamp, sleep, toNum, rupiah, rupiahPlain, fmtTanggalIndo, todayISO, addDaysISO, fmtDateTimeShort,
  terbilang, ic, boot, nextNumber, buildNomor, actorLabel, historyEntry,
  computeItemJumlah, computeTotals, snapshotPenerbit, penerbitDok, snapshotPelanggan, rememberBarang,
  subscribeDocs, deepMerge,
});
})();
