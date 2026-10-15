/* ============================== PEMBELI & PERINGKAT ==============================
   Bagian 4 Dokumen Penjualan:
   - Pembeli & Repeat Order: riwayat belanja per pelanggan dari Invoice + Surat Jalan,
     siapa yang waktunya ditawari lagi, tombol buka WhatsApp dengan pesan siap kirim
     (staff tetap menekan Kirim sendiri di WhatsApp).
   - Peringkat Reseller & Affiliate: papan peringkat bulanan untuk dibagikan ke grup WhatsApp,
     reseller dari Invoice/Surat Jalan, affiliate dari file laporan TikTok yang diimpor.
*/
(function(){
const D = window.__DPO;
const {App, DOC_TYPES, esc, toNum, rupiah, rupiahPlain, fmtTanggalIndo, todayISO, ic, subscribeDocs} = D;
const emptyBlock = (icon, text) => `<div class="empty"><div class="empty-icon">${ic(icon)}</div><p>${esc(text)}</p></div>`;
const P4 = { filter:'tawari', q:'', followup:{}, fuSub:false, bulan:'', tab:'reseller', tampilNilai:false, aff:{}, affSub:{}, tplKey:'dpo_wa_tpl' };
const TIPE = ['Umum','Reseller','Kontraktor','Desainer interior','Toko'];
const TPL_DEF = 'Halo Kak {nama}, terima kasih sudah pernah belanja {barang} di Olelaa. Sekarang ada motif baru dan promo khusus pelanggan lama. Boleh kami kirimkan katalog terbarunya, Kak?';
const hariAntara = (a, b) => Math.round((new Date(b+'T00:00') - new Date(a+'T00:00')) / 86400000);
const bulanIni = () => todayISO().slice(0,7);
const namaBulan = (ym) => { const [y,m] = ym.split('-').map(Number); return new Date(y, m-1, 1).toLocaleDateString('id-ID', {month:'long', year:'numeric'}); };
const normNama = (s) => String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
const keyAman = (s) => normNama(s).replace(/[^a-z0-9]+/g,'-').slice(0,120) || 'tanpa-nama';

function waNomor(t){
  let n = String(t||'').replace(/[^0-9+]/g,'');
  if(n.startsWith('+')) n = n.slice(1);
  if(n.startsWith('0')) n = '62' + n.slice(1);
  if(n.startsWith('8')) n = '62' + n;
  return /^62\d{8,13}$/.test(n) ? n : '';
}
function bukaLink(url){
  try{ if(window.Neutralino && Neutralino.os){ Neutralino.os.open(url); return; } }catch(e){}
  window.open(url, '_blank', 'noopener');
}
function subsDocs(){ ['invoice','suratjalan'].forEach(t => { if(typeof subscribeDocs==='function') subscribeDocs(t); }); }
function subsFollowup(){
  if(P4.fuSub || !App.claudeDb) return; P4.fuSub = true;
  try{
    App.claudeDb.collection('followup').onSnapshot(s => { P4.followup = {}; s.docs.forEach(d => { P4.followup[d.id] = d.data(); }); D.renderAll(true); },
      err => { console.error('followup', err); P4.fuErr = /permission/i.test(String(err && (err.code||err.message))) ; });
  }catch(e){ console.error(e); }
}

/* ---------- Kumpulkan pembelian ---------- */
function totalDok(d){
  if(d.type==='invoice') return toNum(d.total);
  if(d.type==='suratjalan' && d.kategoriSJ==='nota') return (d.items||[]).reduce((n,it)=> n + toNum(it.qty)*toNum(it.harga), 0);
  return null;
}
function sahDok(d){
  if(d.type==='invoice') return !['draft','dibatalkan'].includes(d.status);
  if(d.type==='suratjalan') return ['dikirim','diterima'].includes(d.status);
  return false;
}
function pembeliList(){
  const master = new Map(App.pelangganList.map(p => [p.id, p]));
  const byNama = new Map(App.pelangganList.map(p => [normNama(p.nama), p]));
  const map = new Map();
  [...(App.docsByType.invoice||[]), ...(App.docsByType.suratjalan||[])].filter(sahDok).forEach(d => {
    const snap = d.pelangganSnapshot || {};
    const nama = snap.nama || d.penerima || d.kepada || '';
    if(!nama.trim()) return;
    const m = (d.pelangganId && master.get(d.pelangganId)) || byNama.get(normNama(nama)) || null;
    const key = m ? 'p:' + m.id : 'n:' + keyAman(nama);
    if(!map.has(key)) map.set(key, { key, fuKey: keyAman(m ? m.id : nama), nama: m?.nama || nama, telepon: m?.telepon || snap.telepon || d.penerimaTelepon || '', alamat: m?.alamat || snap.alamat || d.penerimaAlamat || '', tipe: m?.tipe || 'Umum', master: m, tgl: new Map(), barang: new Map() });
    const p = map.get(key);
    if(!p.telepon) p.telepon = snap.telepon || d.penerimaTelepon || '';
    const tg = String(d.tanggal || d.createdAt || '').slice(0,10); if(!tg) return;
    const t = totalDok(d);
    const cur = p.tgl.get(tg) || { total: 0, adaHarga: false, qty: 0 };
    if(t != null){ cur.total += t; cur.adaHarga = true; }
    // qty dari surat jalan saja (barang benar-benar keluar), atau invoice kalau tidak ada surat jalan di tanggal itu
    if(d.type==='suratjalan' || !cur.qtySJ){ const q = (d.items||[]).reduce((n,it)=> n + toNum(it.qty), 0); if(d.type==='suratjalan'){ if(!cur.qtySJ) cur.qty = 0; cur.qtySJ = true; } cur.qty += q; }
    p.tgl.set(tg, cur);
    (d.items||[]).forEach(it => { const n = String(it.nama||'').trim(); if(n) p.barang.set(n, (p.barang.get(n)||0) + toNum(it.qty || 1)); });
  });
  const today = todayISO();
  return [...map.values()].map(p => {
    const dates = [...p.tgl.keys()].sort();
    const terakhir = dates[dates.length-1];
    const jarak = dates.slice(1).map((d,i) => hariAntara(dates[i], d)).filter(x => x > 0);
    const rata = jarak.length ? Math.round(jarak.reduce((a,b)=>a+b,0) / jarak.length) : null;
    const sejak = hariAntara(terakhir, today);
    const fu = P4.followup[p.fuKey];
    const fuHari = fu && fu.at ? hariAntara(String(fu.at).slice(0,10), today) : null;
    const ambang = Math.max(30, rata ? Math.round(rata * 1.1) : 60);
    const tawari = sejak >= ambang && (fuHari == null || fuHari >= 14) && sejak <= 400;
    return { ...p, dates, terakhir, kali: dates.length, total: [...p.tgl.values()].reduce((n,x)=> n + x.total, 0), adaHarga: [...p.tgl.values()].some(x=>x.adaHarga),
      rata, sejak, ambang, tawari, fu, fuHari,
      favorit: [...p.barang.entries()].sort((a,b)=> b[1]-a[1]).slice(0,3).map(x=>x[0]) };
  });
}

/* ---------- Modul: Pembeli & Repeat Order ---------- */
function renderPembeliModule(){
  subsDocs(); subsFollowup();
  if(!App.docsLoaded.invoice || !App.docsLoaded.suratjalan) return `<div class="panel">${emptyBlock('users','Memuat riwayat invoice dan surat jalan...')}</div>`;
  const all = pembeliList();
  const setia = all.filter(p => p.kali >= 3), tawari = all.filter(p => p.tawari), reseller = all.filter(p => p.tipe === 'Reseller');
  const lama = all.filter(p => p.sejak > 180);
  let list = P4.filter==='tawari' ? tawari : P4.filter==='setia' ? setia : P4.filter==='reseller' ? reseller : P4.filter==='lama' ? lama : all;
  const q = P4.q.trim().toLowerCase();
  if(q) list = list.filter(p => `${p.nama} ${p.telepon} ${p.alamat} ${p.favorit.join(' ')}`.toLowerCase().includes(q));
  list = list.slice().sort((a,b) => P4.filter==='tawari' ? (b.sejak - b.ambang) - (a.sejak - a.ambang) : P4.filter==='setia' ? b.kali - a.kali : a.sejak - b.sejak);
  const chip = (k, l, n) => `<button class="btn ${P4.filter===k?'btn-primary':'btn-ghost'}" data-a4="filter" data-k="${k}">${esc(l)} <span class="p4-n">${n}</span></button>`;
  let tpl = TPL_DEF; try{ tpl = localStorage.getItem(P4.tplKey) || TPL_DEF; }catch(e){}
  return `
    <div class="p4-cards">
      <div class="p4-card"><b>${all.length}</b><span>Pembeli tercatat</span></div>
      <div class="p4-card warn"><b>${tawari.length}</b><span>Waktunya ditawari lagi</span></div>
      <div class="p4-card"><b>${setia.length}</b><span>Pelanggan setia (3x atau lebih)</span></div>
      <div class="p4-card"><b>${reseller.length}</b><span>Reseller</span></div>
    </div>
    <div class="panel">
      <div class="panel-head">
        <div class="chiprow">${chip('tawari','Waktunya ditawari', tawari.length)}${chip('setia','Setia', setia.length)}${chip('reseller','Reseller', reseller.length)}${chip('lama','Lebih dari 6 bulan', lama.length)}${chip('semua','Semua', all.length)}</div>
        <div class="flex-spacer"></div>
        <label class="searchbox">${ic('search')}<input type="search" data-a4in="q" value="${esc(P4.q)}" placeholder="Cari nama, telepon, barang"></label>
      </div>
      <p class="muted-text small">Dari Invoice dan Surat Jalan yang sudah terkirim. "Waktunya ditawari" = sudah lewat dari kebiasaan belinya (minimal 30 hari, atau 60 hari kalau baru sekali beli) dan belum ditawari 14 hari terakhir. Pembeli marketplace tidak masuk di sini karena datanya milik Shopee/TikTok.</p>
      ${P4.fuErr ? `<div class="setup-error">Catatan "sudah ditawari" belum bisa disimpan karena aturan Firestore. Di Firebase Console &rarr; Firestore &rarr; Rules, pastikan ada aturan yang mengizinkan koleksi <b>followup</b> dan <b>affiliate</b> untuk pengguna yang login.</div>` : ''}
      ${list.length===0 ? emptyBlock('users', P4.filter==='tawari' ? 'Belum ada pembeli yang waktunya ditawari. Bagus, atau datanya belum banyak.' : 'Tidak ada pembeli di saringan ini.') : `
      <div class="tablewrap"><table class="doctable p4-table">
        <thead><tr><th>Pembeli</th><th>Beli</th><th>Total belanja</th><th>Terakhir beli</th><th>Biasanya beli</th><th></th></tr></thead>
        <tbody>${list.slice(0,300).map(p => `
          <tr>
            <td><strong>${esc(p.nama)}</strong> ${p.tipe!=='Umum'?`<span class="badge tone-info">${esc(p.tipe)}</span>`:''}<div class="muted-text small">${esc(p.telepon || 'Tanpa nomor telepon')}${p.alamat?' &middot; '+esc(p.alamat.slice(0,50)):''}</div></td>
            <td class="mono">${p.kali}x${p.rata?`<div class="muted-text small">tiap &plusmn;${p.rata} hari</div>`:''}</td>
            <td class="mono">${p.adaHarga ? rupiah(p.total) : '<span class="muted-text">-</span>'}</td>
            <td>${fmtTanggalIndo(p.terakhir)}<div class="small ${p.tawari?'p4-merah':'muted-text'}">${p.sejak} hari lalu</div></td>
            <td class="small">${esc(p.favorit.join(', ') || '-')}</td>
            <td class="rowactions p4-acts">
              ${waNomor(p.telepon) ? `<button class="btn ${p.tawari?'btn-primary':'btn-ghost'} btn-sm" data-a4="wa" data-key="${esc(p.key)}">Tawari via WA</button>` : ''}
              <button class="btn btn-ghost btn-sm" data-a4="fu" data-key="${esc(p.key)}" title="Catat sudah ditawari supaya tidak dobel">${p.fuHari!=null && p.fuHari<14 ? 'Ditawari '+(p.fuHari===0?'hari ini':p.fuHari+' hr lalu') : 'Tandai sudah ditawari'}</button>
            </td>
          </tr>`).join('')}
        </tbody>
      </table></div>`}
    </div>
    <div class="panel">
      <h4 class="p4-h">Pesan WhatsApp untuk menawari</h4>
      <p class="muted-text small">{nama} diganti nama pembeli, {barang} diganti barang yang paling sering dia beli. WhatsApp terbuka dengan pesan ini, lalu staff menekan Kirim sendiri.</p>
      <textarea class="p4-tpl" data-a4in="tpl" rows="3">${esc(tpl)}</textarea>
    </div>`;
}

/* ---------- Modul: Peringkat Reseller & Affiliate ---------- */
function subsAffiliate(ym){
  if(P4.affSub[ym] || !App.claudeDb) return; P4.affSub[ym] = true;
  try{
    App.claudeDb.collection('affiliate').doc(ym).onSnapshot(d => { P4.aff[ym] = d.exists ? (d.data().rows || []) : []; D.renderAll(true); },
      err => { console.error('affiliate', err); P4.fuErr = true; P4.aff[ym] = []; D.renderAll(true); });
  }catch(e){ console.error(e); }
}
function peringkatReseller(ym){
  const map = new Map();
  const tipeOf = new Map(App.pelangganList.map(p => [p.id, p]));
  const byNama = new Map(App.pelangganList.map(p => [normNama(p.nama), p]));
  [...(App.docsByType.invoice||[]), ...(App.docsByType.suratjalan||[])].filter(sahDok).forEach(d => {
    const tg = String(d.tanggal || d.createdAt || '').slice(0,10); if(tg.slice(0,7) !== ym) return;
    const nama = d.pelangganSnapshot?.nama || d.penerima || d.kepada || '';
    const m = (d.pelangganId && tipeOf.get(d.pelangganId)) || byNama.get(normNama(nama));
    if(!m || m.tipe !== 'Reseller') return;
    const r = map.get(m.id) || { nama: m.nama, total: 0, qty: 0, tgl: new Set() };
    const t = totalDok(d); if(t != null) r.total += t;
    if(d.type==='suratjalan' || !(App.docsByType.suratjalan||[]).some(s => sahDok(s) && s.pelangganId === m.id && String(s.tanggal).slice(0,10) === tg))
      r.qty += (d.items||[]).reduce((n,it)=> n + toNum(it.qty), 0);
    r.tgl.add(tg);
    map.set(m.id, r);
  });
  return [...map.values()].map(r => ({ nama: r.nama, nilai: r.total, qty: r.qty, transaksi: r.tgl.size }))
    .sort((a,b) => (b.nilai - a.nilai) || (b.qty - a.qty));
}
function renderPeringkatModule(){
  subsDocs();
  if(!P4.bulan) P4.bulan = bulanIni();
  subsAffiliate(P4.bulan);
  const opsiBulan = [...Array(12)].map((_,i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth()-i); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); });
  const res = P4.tab==='reseller';
  const rows = res ? peringkatReseller(P4.bulan) : (P4.aff[P4.bulan] || []).slice().sort((a,b)=> (toNum(b.nilai)-toNum(a.nilai)) || (toNum(b.pesanan)-toNum(a.pesanan)));
  return `
    <div class="panel">
      <div class="panel-head">
        <div class="chiprow">
          <button class="btn ${res?'btn-primary':'btn-ghost'}" data-a4="tab" data-k="reseller">Reseller</button>
          <button class="btn ${!res?'btn-primary':'btn-ghost'}" data-a4="tab" data-k="affiliate">Affiliate TikTok</button>
        </div>
        <select data-a4in="bulan">${opsiBulan.map(b => `<option value="${b}" ${b===P4.bulan?'selected':''}>${esc(namaBulan(b))}</option>`).join('')}</select>
        <div class="flex-spacer"></div>
        <label class="p4-chk"><input type="checkbox" data-a4in="nilai" ${P4.tampilNilai?'checked':''}> Tampilkan nilai Rupiah di gambar</label>
        <button class="btn btn-ghost" data-a4="teks" ${rows.length?'':'disabled'}>${ic('copy')} Salin teks grup WA</button>
        <button class="btn btn-primary" data-a4="gambar" ${rows.length?'':'disabled'}>${ic('image')} Unduh gambar peringkat</button>
      </div>
      ${res ? `<p class="muted-text small">Dihitung dari Invoice dan Surat Jalan bulan ini untuk pelanggan bertipe <b>Reseller</b>. Atur tipenya di menu Pelanggan (Edit &rarr; Tipe).</p>`
            : `<p class="muted-text small">Impor laporan performa kreator dari TikTok Shop Seller Center (Affiliate &rarr; Data/Analitik kreator &rarr; Ekspor) berformat Excel atau CSV. Kolom nama kreator, GMV/penjualan, dan jumlah pesanan dikenali otomatis.</p>
               <div class="p4-imp"><label class="btn btn-ghost">${ic('download')} Pilih file laporan<input type="file" accept=".csv,.xlsx,.xls" data-a4in="impor" hidden></label>
               <span class="muted-text small">${(P4.aff[P4.bulan]||[]).length ? (P4.aff[P4.bulan]||[]).length+' kreator tersimpan untuk '+esc(namaBulan(P4.bulan))+'. Impor ulang untuk mengganti.' : 'Belum ada data untuk bulan ini.'}</span></div>`}
      ${P4.fuErr && !res ? `<div class="setup-error">Data affiliate belum bisa disimpan karena aturan Firestore. Izinkan koleksi <b>affiliate</b> untuk pengguna yang login.</div>` : ''}
      ${rows.length===0 ? emptyBlock('users', res ? 'Belum ada pembelian reseller di bulan ini. Pastikan pelanggan reseller sudah ditandai Tipe: Reseller.' : 'Impor laporan affiliate untuk bulan ini.') : `
      <div class="tablewrap"><table class="doctable p4-table">
        <thead><tr><th>#</th><th>${res?'Reseller':'Kreator'}</th><th>${res?'Total belanja':'Penjualan (GMV)'}</th><th>${res?'Jumlah barang':'Pesanan'}</th>${res?'<th>Transaksi</th>':''}</tr></thead>
        <tbody>${rows.slice(0,100).map((r,i) => `<tr><td class="mono"><b>${i+1}</b></td><td><strong>${esc(r.nama)}</strong></td><td class="mono">${toNum(r.nilai) ? rupiah(r.nilai) : '-'}</td><td class="mono">${res ? rupiahPlain(r.qty) : rupiahPlain(r.pesanan||0)}</td>${res?`<td class="mono">${r.transaksi}x</td>`:''}</tr>`).join('')}</tbody>
      </table></div>`}
    </div>`;
}

/* ---------- Impor laporan affiliate ---------- */
async function imporAffiliate(file){
  if(!file) return;
  try{
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, {type:'array'});
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const aoa = XLSX.utils.sheet_to_json(sheet, {header:1, defval:''});
    // cari baris judul: baris pertama yang punya kolom nama kreator
    const isNama = (h) => /(creator|kreator|username|nama\s*(kreator|affiliate|akun)?|affiliate|nickname)/i.test(h) && !/(id$|\bid\b)/i.test(h);
    const isNilai = (h) => /(gmv|omzet|penjualan|revenue|sales|nilai)/i.test(h) && !/(rate|%|per)/i.test(h);
    const hi = aoa.findIndex(r => r.some(c => isNama(String(c))) && r.some(c => isNilai(String(c))));
    if(hi < 0) throw new Error('Kolom nama kreator dan GMV/penjualan tidak ditemukan di file ini.');
    const head = aoa[hi].map(c => String(c).trim());
    const iN = head.findIndex(isNama);
    const iV = head.findIndex(isNilai);
    const iO = head.findIndex(h => /(pesanan|orders?|order count|jumlah order)/i.test(h) && !/(rate|%|nilai|value|gmv)/i.test(h));
    const angka = (v) => { if(typeof v === 'number') return v; let s = String(v).replace(/rp|idr|\s/ig,''); if(/,\d{1,2}$/.test(s)) s = s.replace(/\./g,'').replace(',','.'); else s = s.replace(/[.,](?=\d{3}\b)/g,''); const n = parseFloat(s.replace(/[^0-9.-]/g,'')); return isNaN(n) ? 0 : n; };
    const gab = new Map();
    aoa.slice(hi+1).forEach(r => {
      const nama = String(r[iN]||'').trim(); if(!nama || /^(total|jumlah)$/i.test(nama)) return;
      const g = gab.get(nama) || { nama, nilai: 0, pesanan: 0 };
      if(iV >= 0) g.nilai += angka(r[iV]);
      if(iO >= 0) g.pesanan += angka(r[iO]);
      gab.set(nama, g);
    });
    const rows = [...gab.values()].filter(r => r.nilai > 0 || r.pesanan > 0).slice(0, 2000);
    if(!rows.length) throw new Error('Tidak ada baris kreator dengan penjualan di file ini.');
    await App.claudeDb.collection('affiliate').doc(P4.bulan).set({ rows, file: file.name.slice(0,120), importedAt: new Date().toISOString(), oleh: App.viewerName || '' });
    P4.aff[P4.bulan] = rows;
    D.showToast(`${rows.length} kreator diimpor untuk ${namaBulan(P4.bulan)}.`, 'ok');
    D.renderAll(true);
  }catch(e){
    console.error(e);
    D.showToast(/permission/i.test(String(e && (e.code||e.message))) ? 'Tidak diizinkan menyimpan. Periksa aturan Firestore untuk koleksi affiliate.' : (e.message || 'File tidak bisa dibaca.'), 'err');
  }
}

/* ---------- Gambar & teks peringkat ---------- */
function rowsSekarang(){
  return P4.tab==='reseller' ? peringkatReseller(P4.bulan) : (P4.aff[P4.bulan] || []).slice().sort((a,b)=> (toNum(b.nilai)-toNum(a.nilai)) || (toNum(b.pesanan)-toNum(a.pesanan)));
}
function teksPeringkat(){
  const rows = rowsSekarang().slice(0,10), res = P4.tab==='reseller';
  const medal = ['🥇','🥈','🥉'];
  const lines = [`*TOP ${res?'RESELLER':'AFFILIATE'} OLELAA*`, `_${namaBulan(P4.bulan)}_`, ''];
  rows.forEach((r,i) => lines.push(`${medal[i] || (i+1)+'.'} ${r.nama}${P4.tampilNilai && toNum(r.nilai) ? ' - '+rupiah(r.nilai) : res ? ` - ${r.transaksi}x order` : r.pesanan ? ` - ${rupiahPlain(r.pesanan)} pesanan` : ''}`));
  lines.push('', res ? 'Terima kasih untuk semua reseller. Ayo kejar posisi teratas bulan ini!' : 'Terima kasih untuk semua kreator. Terus semangat bikin konten, peringkat diperbarui tiap bulan!');
  return lines.join('\n');
}
async function gambarPeringkat(){
  const rows = rowsSekarang().slice(0,10), res = P4.tab==='reseller';
  const W = 1080, H = Math.max(820, 320 + rows.length * 92 + 190), c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0,0,0,H); grad.addColorStop(0,'#14213d'); grad.addColorStop(1,'#1f3a68');
  g.fillStyle = grad; g.fillRect(0,0,W,H);
  g.fillStyle = '#f5c542'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center';
  g.fillText('OLELAA', W/2, 110);
  g.fillStyle = '#ffffff'; g.font = 'bold 76px sans-serif';
  g.fillText(res ? 'TOP RESELLER' : 'TOP AFFILIATE', W/2, 205);
  g.font = '36px sans-serif'; g.fillStyle = '#c9d6ef';
  g.fillText(namaBulan(P4.bulan), W/2, 260);
  const warna = ['#f5c542','#d9dde4','#e3a15b'];
  const y0 = 320, rh = 92;
  rows.forEach((r,i) => {
    const y = y0 + i*rh;
    g.fillStyle = i < 3 ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.06)';
    const x = 70, w = W-140, h = rh-14, rad = 18;
    g.beginPath(); g.moveTo(x+rad,y); g.arcTo(x+w,y,x+w,y+h,rad); g.arcTo(x+w,y+h,x,y+h,rad); g.arcTo(x,y+h,x,y,rad); g.arcTo(x,y,x+w,y,rad); g.fill();
    g.fillStyle = warna[i] || '#8fa3c7'; g.beginPath(); g.arc(x+50, y+h/2, 30, 0, Math.PI*2); g.fill();
    g.fillStyle = i < 3 ? '#14213d' : '#14213d'; g.font = 'bold 32px sans-serif'; g.textAlign = 'center'; g.fillText(String(i+1), x+50, y+h/2+11);
    g.textAlign = 'left'; g.fillStyle = '#ffffff'; g.font = `bold ${i<3?40:36}px sans-serif`;
    let nama = r.nama; while(g.measureText(nama).width > w-420 && nama.length > 4) nama = nama.slice(0,-2);
    if(nama !== r.nama) nama += '…';
    g.fillText(nama, x+105, y+h/2+13);
    g.textAlign = 'right'; g.fillStyle = '#c9d6ef'; g.font = '30px sans-serif';
    const kanan = P4.tampilNilai && toNum(r.nilai) ? rupiah(r.nilai) : res ? `${r.transaksi}x order` : r.pesanan ? `${rupiahPlain(r.pesanan)} pesanan` : '';
    g.fillText(kanan, x+w-30, y+h/2+11);
  });
  g.textAlign = 'center'; g.fillStyle = '#f5c542'; g.font = 'bold 34px sans-serif';
  g.fillText(res ? 'Terima kasih, reseller hebat!' : 'Terima kasih, kreator hebat!', W/2, H-90);
  g.fillStyle = '#c9d6ef'; g.font = '26px sans-serif';
  g.fillText('Peringkat diperbarui setiap bulan', W/2, H-48);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const nama = `peringkat-${P4.tab}-${P4.bulan}.png`;
  if(App.claudeDownloads){ try{ await App.claudeDownloads.save({ filename: nama, data: blob }); D.showToast('Gambar peringkat siap.', 'ok'); return; }catch(e){ if(e && e.code==='declined') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href), 5000);
}
async function salin(teks){
  try{ await navigator.clipboard.writeText(teks); D.showToast('Teks disalin. Tempel di grup WhatsApp.', 'ok'); }
  catch(e){ const t = document.createElement('textarea'); t.value = teks; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); D.showToast('Teks disalin.', 'ok'); }
}

/* ---------- Event ---------- */
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-a4]'); if(!el || el.disabled) return;
  const a = el.getAttribute('data-a4');
  if(a==='filter'){ P4.filter = el.getAttribute('data-k'); D.renderAll(true); return; }
  if(a==='tab'){ P4.tab = el.getAttribute('data-k'); D.renderAll(true); return; }
  if(a==='teks'){ salin(teksPeringkat()); return; }
  if(a==='gambar'){ gambarPeringkat(); return; }
  const p = pembeliList().find(x => x.key === el.getAttribute('data-key')); if(!p) return;
  if(a==='wa'){
    let tpl = TPL_DEF; try{ tpl = localStorage.getItem(P4.tplKey) || TPL_DEF; }catch(err){}
    const teks = tpl.replace(/\{nama\}/g, p.nama).replace(/\{barang\}/g, p.favorit[0] || 'produk kami');
    bukaLink(`https://wa.me/${waNomor(p.telepon)}?text=${encodeURIComponent(teks)}`);
    simpanFu(p, true);
    return;
  }
  if(a==='fu'){ simpanFu(p, false); }
});
async function simpanFu(p, lewatWa){
  if(!App.claudeDb) return;
  try{
    await App.claudeDb.collection('followup').doc(p.fuKey).set({ nama: p.nama, at: new Date().toISOString(), oleh: App.viewerName || '', lewat: lewatWa ? 'wa' : 'manual', jumlah: ((P4.followup[p.fuKey]||{}).jumlah || 0) + 1 }, { merge: true });
    if(!lewatWa) D.showToast(`${p.nama} dicatat sudah ditawari.`, 'ok');
  }catch(e){ console.error(e); P4.fuErr = true; D.renderAll(true); }
}
document.addEventListener('input', (e) => {
  const k = e.target.getAttribute && e.target.getAttribute('data-a4in'); if(!k) return;
  if(k==='q'){ P4.q = e.target.value; clearTimeout(P4.t); P4.t = setTimeout(() => { D.renderAll(true); const s = document.querySelector('[data-a4in="q"]'); if(s){ s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 250); }
  if(k==='tpl'){ try{ localStorage.setItem(P4.tplKey, e.target.value || TPL_DEF); }catch(err){} }
});
document.addEventListener('change', (e) => {
  const k = e.target.getAttribute && e.target.getAttribute('data-a4in'); if(!k) return;
  if(k==='bulan'){ P4.bulan = e.target.value; D.renderAll(true); }
  if(k==='nilai'){ P4.tampilNilai = e.target.checked; }
  if(k==='impor'){ imporAffiliate(e.target.files[0]); e.target.value = ''; }
});

/* ---------- Alur dokumen: Penawaran -> Invoice -> Surat Jalan (tetap bisa diubah) ---------- */
const JENIS_LABEL = { penawaran:'Penawaran', invoice:'Invoice', suratjalan:'Surat Jalan' };
function semuaDok(){ return ['penawaran','invoice','suratjalan'].flatMap(t => App.docsByType[t] || []); }
function alurTombol(typeKey, d){
  ['penawaran','invoice','suratjalan'].forEach(t => subscribeDocs(t));
  const anak = semuaDok().filter(x => x.copiedFromId === d.id && x.status !== 'dibatalkan');
  const ada = (t) => anak.some(x => x.type === t);
  const b = (t, label, utama) => `<button class="btn ${utama?'btn-primary':'btn-ghost'}" data-action="copy-to" data-type="${typeKey}" data-id="${d.id}" data-target="${t}">${esc(ada(t) ? label + ' lagi' : label)}</button>`;
  const out = [];
  if(typeKey==='penawaran' && d.status!=='ditolak') { out.push(b('invoice', 'Lanjut ke Invoice', !ada('invoice'))); out.push(b('suratjalan', 'Buat Surat Jalan', false)); }
  if(typeKey==='invoice') out.push(b('suratjalan', 'Buat Surat Jalan', !ada('suratjalan')));
  if(typeKey==='suratjalan' && (d.kategoriSJ||'faktur')==='faktur') out.push(b('invoice', 'Buat Invoice (tagihan)', !ada('invoice')));
  out.push(`<button class="btn btn-ghost" data-a4="ubah" data-type="${typeKey}" data-id="${d.id}">${ic('edit')} Ubah</button>`);
  return out.join('');
}
function renderAlur(typeKey, d){
  ['penawaran','invoice','suratjalan'].forEach(t => subscribeDocs(t));
  const all = semuaDok(), byId = new Map(all.map(x => [x.id, x]));
  let root = d, guard = 0;
  while(root.copiedFromId && byId.has(root.copiedFromId) && guard++ < 10) root = byId.get(root.copiedFromId);
  const urut = [], lihat = new Set();
  const jalan = (x, lvl) => { if(lihat.has(x.id) || lvl > 6) return; lihat.add(x.id); urut.push(x); all.filter(c => c.copiedFromId === x.id).sort((a,b)=> String(a.createdAt).localeCompare(String(b.createdAt))).forEach(c => jalan(c, lvl+1)); };
  jalan(root, 0);
  if(urut.length < 2) return d.copiedFromId && !byId.has(d.copiedFromId) ? `<div class="alur"><b>Alur dokumen</b><span class="muted-text small">Dibuat dari ${esc(JENIS_LABEL[d.copiedFromType]||'dokumen')} ${esc(d.copiedFromNomor||'')}</span></div>` : '';
  return `<div class="alur"><b>Alur dokumen</b><div class="alur-list">${urut.map((x,i) => {
    const cfg = DOC_TYPES[x.type] || {};
    const st = (cfg.statusLabel||{})[x.status] || x.status || '';
    return `${i ? '<span class="alur-panah">&rarr;</span>' : ''}<button class="alur-item ${x.id===d.id?'aktif':''} ${x.status==='dibatalkan'?'batal':''}" data-a4="buka" data-type="${x.type}" data-id="${x.id}" ${x.id===d.id?'disabled':''}><small>${esc(JENIS_LABEL[x.type]||x.type)}</small><span class="mono">${esc(x.nomor || 'Draft')}</span><em>${esc(st)}</em></button>`;
  }).join('')}</div></div>`;
}
async function simpanUbah(typeKey, id){
  const existing = D.getDraftDoc(typeKey, id); if(!existing) return;
  const cfg = DOC_TYPES[typeKey];
  const draft = D.collectForm(typeKey, existing);
  const errs = D.validateDraft(typeKey, draft);
  if(errs.length){ D.showToast(errs[0], 'err'); return; }
  const now = new Date().toISOString();
  const body = { ...draft };
  ['nomor','seqNumber','finalized','finalizedAt','status','pembayaran','copiedFromId','copiedFromType','copiedFromNomor','revisi','parentDocId'].forEach(k => { if(existing[k] !== undefined) body[k] = existing[k]; });
  body.penerbitSnapshot = D.snapshotPenerbit(App.penerbitList.find(p => p.id === draft.penerbitId)) || existing.penerbitSnapshot || null;
  body.pelangganSnapshot = D.snapshotPelanggan(App.pelangganList.find(p => p.id === draft.pelangganId)) || existing.pelangganSnapshot || null;
  if(typeKey==='penawaran') body.masaBerlakuSampai = D.addDaysISO(draft.tanggal, draft.masaBerlakuHari || App.settings.masaBerlakuHariDefault);
  if(cfg.hasPrice){
    const t = D.computeTotals(draft.items, draft.diskonTotal||0, draft.ongkir||0, App.settings.ppnAktif, App.settings.ppnPersen);
    body.subtotal = t.subtotal; body.ppn = t.ppn; body.total = t.total; body.terbilang = D.terbilang(t.total);
  }
  body.updatedAt = now;
  body.history = [...(existing.history||[]), D.historyEntry(existing.status, 'Diubah setelah final (nomor tetap)')];
  Object.keys(body).forEach(k => { if(body[k] === undefined) delete body[k]; });
  try{
    await App.claudeDb.collection('documents').doc(id).update(body);
    App.sub.ubahFinal = null;
    D.showToast(`${cfg.label} ${existing.nomor||''} diperbarui.`, 'ok');
    D.goSub('detail', id);
    if(D.lihatSetelah) D.lihatSetelah(typeKey, id);
  }catch(e){ console.error(e); D.showToast('Gagal menyimpan perubahan.', 'err'); }
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a4]'); if(!el || el.disabled) return;
  const a = el.getAttribute('data-a4'), t = el.getAttribute('data-type'), id = el.getAttribute('data-id');
  if(a==='ubah'){ App.nav = t; App.sub = { mode:'form', id, draft:null, ubahFinal:id }; D.renderAll(true); }
  if(a==='simpan-ubah'){ simpanUbah(t, id); }
  if(a==='buka'){ if(App.nav !== t){ App.nav = t; subscribeDocs(t); } App.sub = { mode:'detail', id, draft:null }; D.renderAll(true); }
});

Object.assign(window.__DPO, { alurTombol, renderAlur, renderPembeliModule, renderPeringkatModule, TIPE_PELANGGAN: TIPE, _p4: P4, _pembeliList: pembeliList });
})();
