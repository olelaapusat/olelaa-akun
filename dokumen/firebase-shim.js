/* ============================================================
   firebase-shim.js
   Menyambungkan aplikasi ke Firebase (akun gratis milik Anda sendiri).
   Firestore (firebase v8 compat) API-nya memang sudah sama persis
   dengan App.claudeDb yang dipakai kode lama (collection/doc/add/
   update/delete/onSnapshot/where/orderBy/limit), jadi hampir tidak
   perlu "penerjemah" untuk bagian database.
   Yang perlu dibungkus sendiri: logo (disimpan kecil di Firestore)
   & simpan file PDF (download asli di browser).
   ============================================================ */
(function(){
  const CONFIG_KEY = 'dpo_firebase_config';
  const NAME_KEY = 'dpo_viewer_name';
  const CLIENTID_KEY = 'dpo_client_id';

  function getSavedConfig(){
    try{
      const raw = localStorage.getItem(CONFIG_KEY);
      return raw ? JSON.parse(raw) : null;
    }catch(e){ return null; }
  }
  function saveConfig(cfg){
    localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
  }
  function clearConfig(){
    localStorage.removeItem(CONFIG_KEY);
  }

  function getSavedName(){
    try{ return localStorage.getItem(NAME_KEY) || ''; }catch(e){ return ''; }
  }
  function saveName(name){
    try{ localStorage.setItem(NAME_KEY, name); }catch(e){}
  }

  function getClientId(){
    try{
      let id = localStorage.getItem(CLIENTID_KEY);
      if(!id){
        id = 'c_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
        localStorage.setItem(CLIENTID_KEY, id);
      }
      return id;
    }catch(e){ return 'c_' + Date.now(); }
  }

  function readAsDataUrl(file){
    return new Promise((resolve,reject)=>{ const r=new FileReader(); r.onload=()=>resolve(r.result); r.onerror=reject; r.readAsDataURL(file); });
  }
  // Perkecil gambar ke sisi terpanjang `maxSide` px. PNG dipertahankan (transparan);
  // kalau masih terlalu besar, dikonversi ke JPEG berlatar putih.
  async function shrinkImage(file, maxSide){
    const src = await readAsDataUrl(file);
    const img = await new Promise((resolve,reject)=>{ const i=new Image(); i.onload=()=>resolve(i); i.onerror=()=>reject(new Error('Gambar tidak bisa dibaca.')); i.src=src; });
    const w0 = img.naturalWidth || img.width || maxSide, h0 = img.naturalHeight || img.height || maxSide;
    const scale = Math.min(1, maxSide / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0*scale)), h = Math.max(1, Math.round(h0*scale));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, w, h);
    let out = c.toDataURL('image/png');
    if(out.length > 60000){
      const c2 = document.createElement('canvas'); c2.width = w; c2.height = h;
      const x = c2.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0,0,w,h); x.drawImage(img,0,0,w,h);
      out = c2.toDataURL('image/jpeg', 0.85);
    }
    return out;
  }

  async function initFirebase(cfg){
    if(!window.firebase){ throw new Error('SDK Firebase belum termuat.'); }
    if(!firebase.apps || !firebase.apps.length){
      firebase.initializeApp(cfg);
    }
    const auth = firebase.auth();
    const db = firebase.firestore();

    // Sign in anonymously so Firestore/Storage security rules (request.auth != null) are satisfied.
    await new Promise((resolve, reject)=>{
      let settled = false;
      const unsub = auth.onAuthStateChanged(user=>{
        if(user && !settled){ settled = true; unsub(); resolve(user); }
      });
      auth.signInAnonymously().catch(err=>{
        if(!settled){ settled = true; unsub(); reject(err); }
      });
      setTimeout(()=>{ if(!settled){ settled = true; try{unsub();}catch(e){} reject(new Error('Login anonim timeout.')); } }, 15000);
    });

    // Enable offline cache so the shell still opens (read-only) without internet.
    try{ await db.enablePersistence({synchronizeTabs:true}); }catch(e){ /* ok to ignore (private window / multi-tab) */ }

    const claudeUser = {
      async me(){
        const u = auth.currentUser;
        return { id: (u && u.uid) || getClientId(), name: getSavedName() };
      }
    };

    // Logo disimpan langsung di database (Firestore) sebagai gambar kecil terkompres,
    // jadi TIDAK butuh Firebase Storage (yang sekarang mewajibkan paket berbayar Blaze).
    const claudeAssets = {
      async upload(file, maxSide){
        const dataUrl = await shrinkImage(file, maxSide || 240);
        return { id: 'inline', url: dataUrl };
      }
    };

    const claudeDownloads = {
      async save({filename, data}){
        const blob = (data instanceof Blob) ? data : new Blob([data]);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename || 'dokumen.pdf';
        document.body.appendChild(a);
        a.click();
        setTimeout(()=>{ document.body.removeChild(a); URL.revokeObjectURL(url); }, 2000);
      }
    };

    return { db, auth, claudeUser, claudeAssets, claudeDownloads };
  }

  window.__dpoFirebase = {
    getSavedConfig, saveConfig, clearConfig,
    getSavedName, saveName, getClientId,
    initFirebase,
  };
})();
