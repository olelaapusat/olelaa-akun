/* Dokumen Penjualan Olelaa — export Excel (part 4)
   - Per menu (Penawaran / Invoice / Surat Jalan): pilih rentang tanggal + status, unduh .xlsx
   - Pengaturan: "Export Semua Data" untuk backup lengkap
   Hanya MENULIS file (SheetJS), tidak pernah membaca file dari luar. */
(function(){
'use strict';
const D = window.__DPO;
const {App, DOC_TYPES, ROLES, esc, toNum, todayISO, terbilang} = D;

const RP = '"Rp"#,##0;[Red]-"Rp"#,##0';
const DATE = 'dd/mm/yyyy';
const DATETIME = 'dd/mm/yyyy hh:mm';

/* ---------------- helpers ---------------- */

function isoToDate(iso){
  if(!iso) return null;
  const s = String(iso);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s+'T00:00:00') : new Date(s);
  return isNaN(d.getTime()) ? null : d;
}
// Tanggal → nomor seri Excel dari komponen lokal (tanpa geser zona waktu).
function excelSerial(v){
  const d = v instanceof Date ? v : isoToDate(v);
  if(!d) return null;
  const days = (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 86400000;
  return days + (d.getHours()*3600 + d.getMinutes()*60 + d.getSeconds()) / 86400;
}
function ymd(d){ return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function monthRange(offset){
  const n = new Date(); const a = new Date(n.getFullYear(), n.getMonth()+offset, 1); const b = new Date(n.getFullYear(), n.getMonth()+offset+1, 0);
  return [ymd(a), ymd(b)];
}

function statusText(cfg, d){
  if(cfg.key==='penawaran' && d.status==='terkirim' && d.masaBerlakuSampai && d.masaBerlakuSampai < todayISO()) return 'Kedaluwarsa';
  return cfg.statusLabel[d.status] || d.status || '';
}
function pelangganOf(d){
  if(d.pelangganSnapshot) return d.pelangganSnapshot;
  const p = App.pelangganList.find(x=>x.id===d.pelangganId);
  return p || {};
}
function penerbitOf(d){
  if(d.penerbitSnapshot) return d.penerbitSnapshot;
  const p = App.penerbitList.find(x=>x.id===d.penerbitId);
  return p || {};
}
function itemJumlah(it){ return Math.max(0, toNum(it.qty)*toNum(it.harga) - toNum(it.diskon)); }
function totalsOf(d){
  // Draft belum punya total tersimpan: hitung dari item dengan pengaturan saat ini.
  if(d.finalized) return {subtotal:toNum(d.subtotal), ppn:toNum(d.ppn), total:toNum(d.total)};
  return D.computeTotals(d.items||[], d.diskonTotal||0, d.ongkir||0, App.settings.ppnAktif, App.settings.ppnPersen);
}
function paidOf(d){ return (d.pembayaran||[]).reduce((s,p)=>s+toNum(p.nominal),0); }
function sortDocs(list){
  return list.slice().sort((a,b)=> String(a.tanggal||'').localeCompare(String(b.tanggal||'')) || String(a.nomor||'').localeCompare(String(b.nomor||'')));
}

/* Bangun sheet dari header + baris; kolom bertipe 'rp' | 'date' | 'datetime' | 'num' diberi format. */
function makeSheet(columns, rows){
  const XLSX = window.XLSX;
  const aoa = [columns.map(c=>c.h), ...rows.map(r=>columns.map(c=>{
    const v = r[c.k];
    if(v===undefined || v===null || v==='') return null;
    if(c.t==='date' || c.t==='datetime') return excelSerial(v);
    if(c.t==='rp' || c.t==='num') return toNum(v);
    return String(v);
  }))];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  columns.forEach((c, ci)=>{
    const fmt = c.t==='rp' ? RP : c.t==='date' ? DATE : c.t==='datetime' ? DATETIME : null;
    if(!fmt) return;
    for(let ri=1; ri<aoa.length; ri++){
      const ref = XLSX.utils.encode_cell({r:ri, c:ci});
      if(ws[ref]) ws[ref].z = fmt;
    }
  });
  ws['!cols'] = columns.map((c, ci)=>{
    let w = String(c.h).length;
    for(let ri=1; ri<aoa.length && ri<400; ri++){
      const v = aoa[ri][ci];
      const len = (c.t==='date' ? 10 : c.t==='datetime' ? 16 : null) || (typeof v==='number' ? (c.t==='rp' ? String(Math.round(v)).length+5 : String(v).length) : String(v||'').length);
      if(len>w) w = len;
    }
    return {wch: Math.min(Math.max(w+2, 8), c.max || 45)};
  });
  if(aoa.length>1) ws['!autofilter'] = {ref: XLSX.utils.encode_range({s:{r:0,c:0}, e:{r:aoa.length-1, c:columns.length-1}})};
  return ws;
}
function infoSheet(pairs){
  const XLSX = window.XLSX;
  const ws = XLSX.utils.aoa_to_sheet(pairs.map(p=>[p[0], p[1] instanceof Date ? excelSerial(p[1]) : p[1]]));
  pairs.forEach((p, ri)=>{
    const ref = XLSX.utils.encode_cell({r:ri, c:1});
    if(ws[ref] && typeof p[2]==='string') ws[ref].z = p[2];
  });
  ws['!cols'] = [{wch:28},{wch:48}];
  return ws;
}

/* ---------------- kolom per jenis dokumen ---------------- */

function summaryColumns(typeKey){
  const base = [
    {k:'nomor', h:'Nomor', max:28}, {k:'tanggal', h:'Tanggal', t:'date'}, {k:'status', h:'Status'},
    {k:'pelanggan', h:'Pelanggan'}, {k:'pelAlamat', h:'Alamat Pelanggan', max:50}, {k:'pelTelepon', h:'Telepon Pelanggan'}, {k:'pelNpwp', h:'NPWP'},
    {k:'penerbit', h:'Penerbit'},
  ];
  let extra = [];
  if(typeKey==='penawaran') extra = [{k:'kepada', h:'Kepada Yth'}, {k:'perihal', h:'Perihal'}, {k:'berlaku', h:'Berlaku s.d.', t:'date'}];
  if(typeKey==='invoice') extra = [{k:'kepada', h:'Kepada Yth'}, {k:'jatuhTempo', h:'Jatuh Tempo', t:'date'}];
  if(typeKey==='suratjalan') extra = [
    {k:'penerima', h:'Penerima'}, {k:'penerimaAlamat', h:'Alamat Penerima', max:50}, {k:'penerimaTelepon', h:'Telepon Penerima'},
    {k:'ekspedisi', h:'Ekspedisi'}, {k:'noResi', h:'No. Resi'}, {k:'noKendaraan', h:'No. Kendaraan'}, {k:'namaSopir', h:'Nama Sopir'},
  ];
  let money = [];
  if(DOC_TYPES[typeKey].hasPrice){
    money = [{k:'jmlItem', h:'Jumlah Baris', t:'num'}, {k:'totalQty', h:'Total Qty', t:'num'},
      {k:'subtotal', h:'Subtotal', t:'rp'}, {k:'diskonTotal', h:'Diskon Total', t:'rp'}, {k:'ongkir', h:'Ongkir', t:'rp'}, {k:'ppn', h:'PPN', t:'rp'}, {k:'total', h:'Total', t:'rp'}];
    if(typeKey==='invoice') money.push({k:'dibayar', h:'Sudah Dibayar', t:'rp'}, {k:'sisa', h:'Sisa Tagihan', t:'rp'});
    money.push({k:'terbilang', h:'Terbilang', max:60});
  } else {
    money = [{k:'jmlItem', h:'Jumlah Baris', t:'num'}, {k:'totalQty', h:'Total Qty', t:'num'}];
  }
  const tail = [{k:'catatan', h:'Catatan', max:50}, {k:'alasanBatal', h:'Alasan Batal', max:50}, {k:'revisi', h:'Revisi', t:'num'},
    {k:'dibuat', h:'Dibuat', t:'datetime'}, {k:'difinalkan', h:'Difinalkan', t:'datetime'}, {k:'diubah', h:'Terakhir Diubah', t:'datetime'}];
  return [...base, ...extra, ...money, ...tail];
}
function summaryRow(typeKey, d){
  const cfg = DOC_TYPES[typeKey];
  const pel = pelangganOf(d), pen = penerbitOf(d);
  const items = d.items||[];
  const r = {
    nomor: d.nomor || 'Draft', tanggal: d.tanggal, status: statusText(cfg, d),
    pelanggan: pel.nama || '', pelAlamat: pel.alamat || '', pelTelepon: pel.telepon || '', pelNpwp: pel.npwp || '',
    penerbit: pen.nama || '',
    kepada: d.kepada, perihal: d.perihal, berlaku: d.masaBerlakuSampai, jatuhTempo: d.jatuhTempo,
    penerima: d.penerima, penerimaAlamat: d.penerimaAlamat, penerimaTelepon: d.penerimaTelepon,
    ekspedisi: d.ekspedisi, noResi: d.noResi, noKendaraan: d.noKendaraan, namaSopir: d.namaSopir,
    jmlItem: items.length, totalQty: items.reduce((s,i)=>s+toNum(i.qty),0),
    catatan: d.catatan, alasanBatal: d.cancelReason, revisi: d.revisi || 0,
    dibuat: d.createdAt, difinalkan: d.finalizedAt, diubah: d.updatedAt,
  };
  if(cfg.hasPrice){
    const t = totalsOf(d);
    Object.assign(r, {subtotal:t.subtotal, diskonTotal:toNum(d.diskonTotal), ongkir:toNum(d.ongkir), ppn:t.ppn, total:t.total, terbilang: d.terbilang || terbilang(t.total)});
    if(typeKey==='invoice'){ const paid = paidOf(d); r.dibayar = paid; r.sisa = d.status==='dibatalkan' ? 0 : Math.max(0, t.total - paid); }
  }
  return r;
}
function itemColumns(typeKey, withJenis){
  const cols = [];
  if(withJenis) cols.push({k:'jenis', h:'Jenis Dokumen'});
  cols.push({k:'nomor', h:'Nomor Dokumen', max:28}, {k:'tanggal', h:'Tanggal', t:'date'}, {k:'status', h:'Status'}, {k:'pelanggan', h:'Pelanggan'},
    {k:'no', h:'No', t:'num'}, {k:'nama', h:'Nama Barang', max:50}, {k:'qty', h:'Qty', t:'num'}, {k:'satuan', h:'Satuan'});
  if(withJenis || DOC_TYPES[typeKey].hasPrice) cols.push({k:'harga', h:'Harga Satuan', t:'rp'}, {k:'diskon', h:'Diskon', t:'rp'}, {k:'jumlah', h:'Jumlah', t:'rp'});
  cols.push({k:'keterangan', h:'Keterangan', max:50});
  return cols;
}
function itemRows(typeKey, d){
  const cfg = DOC_TYPES[typeKey];
  const pel = pelangganOf(d);
  return (d.items||[]).map((it, i)=>{
    const r = {jenis: cfg.label, nomor: d.nomor || 'Draft', tanggal: d.tanggal, status: statusText(cfg, d), pelanggan: pel.nama || '',
      no: i+1, nama: it.nama, qty: toNum(it.qty), satuan: it.satuan, keterangan: it.keterangan};
    if(cfg.hasPrice) Object.assign(r, {harga: toNum(it.harga), diskon: toNum(it.diskon), jumlah: itemJumlah(it)});
    return r;
  });
}
const PAY_COLS = [{k:'nomor', h:'Nomor Invoice', max:28}, {k:'pelanggan', h:'Pelanggan'}, {k:'totalInv', h:'Total Invoice', t:'rp'},
  {k:'tanggal', h:'Tanggal Bayar', t:'date'}, {k:'nominal', h:'Nominal', t:'rp'}, {k:'catatan', h:'Catatan', max:50},
  {k:'oleh', h:'Dicatat Oleh'}, {k:'pada', h:'Dicatat Pada', t:'datetime'}];
function payRows(d){
  const pel = pelangganOf(d);
  return (d.pembayaran||[]).map(p=>({nomor:d.nomor||'Draft', pelanggan:pel.nama||'', totalInv: totalsOf(d).total,
    tanggal:p.tanggal, nominal:toNum(p.nominal), catatan:p.catatan, oleh:p.by, pada:p.at}));
}
function histColumns(withJenis){
  const c = [];
  if(withJenis) c.push({k:'jenis', h:'Jenis Dokumen'});
  c.push({k:'nomor', h:'Nomor Dokumen', max:28}, {k:'waktu', h:'Waktu', t:'datetime'}, {k:'status', h:'Status'}, {k:'oleh', h:'Oleh'}, {k:'catatan', h:'Catatan', max:60});
  return c;
}
function histRows(typeKey, d){
  const cfg = DOC_TYPES[typeKey];
  return (d.history||[]).map(h=>({jenis: cfg.label, nomor: d.nomor||'Draft', waktu: h.at, status: cfg.statusLabel[h.status] || h.status, oleh: h.by, catatan: h.note}));
}

/* ---------------- penyaringan ---------------- */

function filterDocs(list, opt){
  return list.filter(d=>{
    if(!opt.includeDraft && !d.finalized) return false;
    if(opt.status && opt.status!=='semua' && d.status!==opt.status) return false;
    if(opt.from && String(d.tanggal||'') < opt.from) return false;
    if(opt.to && String(d.tanggal||'') > opt.to) return false;
    return true;
  });
}

/* ---------------- unduh ---------------- */

async function saveWorkbook(wb, filename){
  const XLSX = window.XLSX;
  const out = XLSX.write(wb, {bookType:'xlsx', type:'array', compression:true});
  const blob = new Blob([out], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  if(!App.claudeDownloads){ D.showToast('Fitur unduh tidak tersedia.', 'err'); return; }
  await App.claudeDownloads.save({filename, data: blob});
  D.showToast(`File ${filename} diunduh.`, 'ok');
}
function libReady(){
  if(!window.XLSX){ D.showToast('Modul Excel belum termuat, coba muat ulang aplikasi.', 'err'); return false; }
  return true;
}
function exporterLabel(){ return D.actorLabel ? D.actorLabel() : ''; }

/* ---------------- export per menu ---------------- */

function openExportModal(typeKey){
  const cfg = DOC_TYPES[typeKey];
  const [m0a, m0b] = monthRange(0);
  const statusNow = App.listFilter.status || 'semua';
  const statusOptions = ['semua', ...cfg.statusFlow.filter(s=>s!=='draft'), 'dibatalkan'];
  D.openModal(`
    <h3>Export ${esc(cfg.label)} ke Excel</h3>
    <p class="muted-text">File berisi sheet <strong>Ringkasan</strong> (1 baris per dokumen), <strong>Rincian Barang</strong> (1 baris per barang)${typeKey==='invoice' ? ', <strong>Pembayaran</strong>' : ''} dan <strong>Riwayat Status</strong>.</p>
    <div class="field field-full"><label>Periode cepat</label>
      <div class="chiprow">
        <button type="button" class="btn btn-ghost btn-small" data-action="exp-range" data-range="m0">Bulan ini</button>
        <button type="button" class="btn btn-ghost btn-small" data-action="exp-range" data-range="m-1">Bulan lalu</button>
        <button type="button" class="btn btn-ghost btn-small" data-action="exp-range" data-range="y0">Tahun ini</button>
        <button type="button" class="btn btn-ghost btn-small" data-action="exp-range" data-range="all">Semua</button>
      </div>
    </div>
    <div class="field"><label>Dari tanggal</label><input type="date" id="exp_from" value="${m0a}"></div>
    <div class="field"><label>Sampai tanggal</label><input type="date" id="exp_to" value="${m0b}"></div>
    <div class="field field-full"><label>Status</label>
      <select id="exp_status">${statusOptions.map(s=>`<option value="${s}" ${statusNow===s?'selected':''}>${s==='semua'?'Semua status':esc(cfg.statusLabel[s]||s)}</option>`).join('')}</select>
    </div>
    <label class="chk"><input type="checkbox" id="exp_draft"> Sertakan draft (belum bernomor)</label>
    <div class="modal-actions">
      <button class="btn btn-ghost" data-action="close-modal" type="button">Batal</button>
      <button class="btn btn-primary" data-action="do-export" data-type="${typeKey}" type="button">Unduh Excel</button>
    </div>
  `);
}
function applyRange(code){
  const f = document.getElementById('exp_from'), t = document.getElementById('exp_to');
  if(!f || !t) return;
  if(code==='m0'){ [f.value, t.value] = monthRange(0); }
  else if(code==='m-1'){ [f.value, t.value] = monthRange(-1); }
  else if(code==='y0'){ const y = new Date().getFullYear(); f.value = `${y}-01-01`; t.value = `${y}-12-31`; }
  else { f.value = ''; t.value = ''; }
}

async function doExport(typeKey){
  if(!libReady()) return;
  const cfg = DOC_TYPES[typeKey];
  const v = id => (document.getElementById(id)||{}).value || '';
  const opt = {from: v('exp_from'), to: v('exp_to'), status: v('exp_status') || 'semua', includeDraft: !!(document.getElementById('exp_draft')||{}).checked};
  if(opt.from && opt.to && opt.from > opt.to){ D.showToast('Tanggal "dari" tidak boleh setelah tanggal "sampai".', 'err'); return; }
  const docs = sortDocs(filterDocs(App.docsByType[typeKey] || [], opt));
  if(docs.length===0){ D.showToast('Tidak ada dokumen pada periode/status ini.', 'err'); return; }
  try{
    const XLSX = window.XLSX;
    const wb = XLSX.utils.book_new();
    const sumRows = docs.map(d=>summaryRow(typeKey, d));
    const active = sumRows.filter((r, i)=>docs[i].status!=='dibatalkan' && docs[i].finalized);
    const info = [
      ['Laporan', `Export ${cfg.label}`],
      ['Periode', opt.from || opt.to ? `${opt.from||'awal'} s.d. ${opt.to||'sekarang'}` : 'Semua tanggal'],
      ['Status', opt.status==='semua' ? 'Semua status' : (cfg.statusLabel[opt.status]||opt.status)],
      ['Termasuk draft', opt.includeDraft ? 'Ya' : 'Tidak'],
      ['Jumlah dokumen', docs.length],
      ['Dokumen aktif (bukan draft/batal)', active.length],
    ];
    if(cfg.hasPrice){
      info.push(['Total nilai dokumen aktif', active.reduce((s,r)=>s+toNum(r.total),0), RP]);
      if(typeKey==='invoice'){
        info.push(['Total sudah dibayar', active.reduce((s,r)=>s+toNum(r.dibayar),0), RP]);
        info.push(['Total sisa tagihan', active.reduce((s,r)=>s+toNum(r.sisa),0), RP]);
      }
    } else {
      info.push(['Total qty dokumen aktif', active.reduce((s,r)=>s+toNum(r.totalQty),0)]);
    }
    info.push(['Diekspor oleh', exporterLabel()], ['Diekspor pada', new Date(), DATETIME]);

    XLSX.utils.book_append_sheet(wb, makeSheet(summaryColumns(typeKey), sumRows), 'Ringkasan');
    XLSX.utils.book_append_sheet(wb, makeSheet(itemColumns(typeKey, false), docs.flatMap(d=>itemRows(typeKey, d))), 'Rincian Barang');
    if(typeKey==='invoice') XLSX.utils.book_append_sheet(wb, makeSheet(PAY_COLS, docs.flatMap(payRows)), 'Pembayaran');
    XLSX.utils.book_append_sheet(wb, makeSheet(histColumns(false), docs.flatMap(d=>histRows(typeKey, d))), 'Riwayat Status');
    XLSX.utils.book_append_sheet(wb, infoSheet(info), 'Info');

    const range = opt.from || opt.to ? `${opt.from||'awal'}_sd_${opt.to||todayISO()}` : 'semua';
    const name = `${cfg.label.replace(/\s+/g,'')}_${range}.xlsx`;
    D.closeModal();
    await saveWorkbook(wb, name);
  }catch(e){ console.error(e); D.showToast('Gagal membuat file Excel.', 'err'); }
}

/* ---------------- export semua (backup) ---------------- */

async function exportAll(){
  if(!libReady()) return;
  if(!App.claudeDb){ D.showToast('Database belum tersambung.', 'err'); return; }
  D.showToast('Menyiapkan file backup...', 'ok');
  try{
    const snap = await App.claudeDb.collection('documents').get();
    const all = snap.docs.map(x=>({id:x.id, ...x.data()}));
    const XLSX = window.XLSX;
    const wb = XLSX.utils.book_new();
    const info = [['Laporan', 'Backup semua data Dokumen Penjualan']];
    const types = ['penawaran','invoice','suratjalan'];
    for(const t of types){
      const docs = sortDocs(all.filter(d=>d.type===t));
      info.push([`Jumlah ${DOC_TYPES[t].label}`, docs.length]);
      XLSX.utils.book_append_sheet(wb, makeSheet(summaryColumns(t), docs.map(d=>summaryRow(t, d))), DOC_TYPES[t].label);
    }
    const byType = d => DOC_TYPES[d.type] ? d.type : null;
    const sorted = sortDocs(all.filter(byType));
    XLSX.utils.book_append_sheet(wb, makeSheet(itemColumns(null, true), sorted.flatMap(d=>itemRows(d.type, d))), 'Rincian Barang');
    XLSX.utils.book_append_sheet(wb, makeSheet(PAY_COLS, sorted.filter(d=>d.type==='invoice').flatMap(payRows)), 'Pembayaran Invoice');
    XLSX.utils.book_append_sheet(wb, makeSheet(histColumns(true), sorted.flatMap(d=>histRows(d.type, d))), 'Riwayat Status');
    XLSX.utils.book_append_sheet(wb, makeSheet(
      [{k:'nama', h:'Nama'}, {k:'alamat', h:'Alamat', max:50}, {k:'telepon', h:'Telepon'}, {k:'npwp', h:'NPWP'}, {k:'catatan', h:'Catatan', max:50}, {k:'aktif', h:'Status'}],
      App.pelangganList.map(p=>({...p, aktif: p.aktif===false ? 'Nonaktif' : 'Aktif'}))), 'Pelanggan');
    XLSX.utils.book_append_sheet(wb, makeSheet(
      [{k:'nama', h:'Nama Usaha'}, {k:'alamat', h:'Alamat', max:50}, {k:'telepon', h:'Telepon'}, {k:'rekening', h:'Rekening', max:50}, {k:'footer', h:'Footer Cetak', max:50}, {k:'logo', h:'Logo'}, {k:'aktif', h:'Status'}],
      App.penerbitList.map(p=>({...p, logo: p.logoUrl ? 'Ada' : '-', aktif: p.aktif===false ? 'Nonaktif' : 'Aktif'}))), 'Profil Penerbit');
    info.push(['Jumlah pelanggan', App.pelangganList.length], ['Jumlah profil penerbit', App.penerbitList.length],
      ['Diekspor oleh', exporterLabel()], ['Diekspor pada', new Date(), DATETIME]);
    XLSX.utils.book_append_sheet(wb, infoSheet(info), 'Info');
    await saveWorkbook(wb, `Backup_DokumenPenjualan_${todayISO()}.xlsx`);
  }catch(e){ console.error(e); D.showToast('Gagal membuat file backup.', 'err'); }
}

/* ---------------- dispatch ---------------- */

function handleExportAction(action, el){
  const type = el.getAttribute('data-type');
  switch(action){
    case 'open-export': openExportModal(type); break;
    case 'exp-range': applyRange(el.getAttribute('data-range')); break;
    case 'do-export': doExport(type); break;
    case 'export-all': exportAll(); break;
    default: break;
  }
}

Object.assign(window.__DPO, {handleExportAction, exportAll, openExportModal,
  __exportInternals: {summaryRow, itemRows, payRows, histRows, filterDocs, makeSheet}});
})();
