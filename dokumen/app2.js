/* Dokumen Penjualan Olelaa — rendering, forms, actions (part 2) */
(function(){
'use strict';
const D = window.__DPO;
const {App, DOC_TYPES, ROLES, UNITS, uid, esc, toNum, rupiah, rupiahPlain, fmtTanggalIndo, todayISO,
  addDaysISO, fmtDateTimeShort, terbilang, ic, nextNumber, buildNomor, actorLabel, historyEntry,
  computeItemJumlah, computeTotals, snapshotPenerbit, snapshotPelanggan, rememberBarang, subscribeDocs} = D;

let root, modalRoot, toastRoot;
let formRowSeq = 0;

/* ============================== BOOT WIRE ============================== */

document.addEventListener('DOMContentLoaded', () => {
  root = document.getElementById('app');
  modalRoot = document.getElementById('modalRoot');
  toastRoot = document.getElementById('toastRoot');
  root.addEventListener('click', onRootClick);
  root.addEventListener('input', onRootInput);
  root.addEventListener('change', onRootChange);
  modalRoot.addEventListener('click', onModalClick);
  modalRoot.addEventListener('change', onModalChange);
  D.boot();
});

function showToast(msg, tone){
  const el = document.createElement('div');
  el.className = 'toast ' + (tone||'');
  el.textContent = msg;
  toastRoot.appendChild(el);
  requestAnimationFrame(()=> el.classList.add('show'));
  setTimeout(()=>{ el.classList.remove('show'); setTimeout(()=> el.remove(), 250); }, 3200);
}

/* ============================== NAV ============================== */

function allowedModules(){ return (ROLES[App.role]||ROLES.owner).modules; }

function goNav(mod){
  if(!allowedModules().includes(mod)) mod = allowedModules()[0];
  App.nav = mod;
  App.sub = {mode:'list', id:null, draft:null};
  App.listFilter = {q:'', status:'semua'};
  if(DOC_TYPES[mod]) subscribeDocs(mod);
  renderAll(true);
}

function goSub(mode, id){
  App.sub = {mode, id, draft:null};
  renderAll(true);
}

/* ============================== RENDER ROOT ============================== */

function renderAll(force){
  if(App.needsSetup){
    App._lastKey = null;
    root.innerHTML = renderSetupScreen();
    return;
  }
  const key = `${App.nav}|${App.sub.mode}|${App.sub.id}`;
  if(App.sub.mode === 'form' && key === App._lastKey && !force) return;
  App._lastKey = key;
  root.innerHTML = renderShell();
  if(window.__DPO.syncDatalists) window.__DPO.syncDatalists();
}

function renderSetupScreen(){
  const err = App.setupError ? `<div class="setup-error">${esc(App.setupError)}</div>` : '';
  const saved = (window.__dpoFirebase && window.__dpoFirebase.getSavedConfig()) || {};
  const savedName = (window.__dpoFirebase && window.__dpoFirebase.getSavedName()) || '';
  const v = k => esc(saved[k] || '');
  return `
    <div class="setup-screen">
      <div class="setup-card">
        <h2>Pengaturan Awal &mdash; Sambungkan ke Firebase</h2>
        <p class="muted-text">Dilakukan sekali saja di komputer ini. Masukkan konfigurasi dari Firebase Console (Project settings &rarr; General &rarr; Your apps &rarr; SDK setup and configuration). Lihat panduan lengkap di file <strong>PANDUAN-SETUP.pdf</strong>.</p>
        ${err}
        <div class="field field-full"><label>Cara cepat: tempel kode koneksi di sini</label><textarea id="su_paste" rows="4" placeholder="Tempel seluruh isi firebaseConfig dari Firebase Console, atau kode koneksi yang dikirim pemilik lewat WhatsApp. Kolom di bawah akan terisi otomatis."></textarea></div>
        <div class="setup-divider"><span>atau isi satu per satu</span></div>
        <div class="field field-full"><label>apiKey</label><input type="text" id="su_apiKey" value="${v('apiKey')}" placeholder="AIza..."></div>
        <div class="field field-full"><label>authDomain</label><input type="text" id="su_authDomain" value="${v('authDomain')}" placeholder="namaproyek.firebaseapp.com"></div>
        <div class="field field-full"><label>projectId</label><input type="text" id="su_projectId" value="${v('projectId')}" placeholder="namaproyek"></div>
        <div class="field field-full"><label>storageBucket</label><input type="text" id="su_storageBucket" value="${v('storageBucket')}" placeholder="(boleh dikosongkan)"></div>
        <div class="field field-full"><label>messagingSenderId</label><input type="text" id="su_messagingSenderId" value="${v('messagingSenderId')}" placeholder="(boleh dikosongkan)"></div>
        <div class="field field-full"><label>appId</label><input type="text" id="su_appId" value="${v('appId')}" placeholder="1:xxxx:web:xxxx"></div>
        <div class="field field-full"><label>Nama Anda (ditampilkan di riwayat dokumen)</label><input type="text" id="su_name" value="${esc(savedName)}" placeholder="Contoh: Irfan"></div>
        <div class="setup-actions">
          <button class="btn btn-primary" data-action="save-setup" type="button">Simpan &amp; Mulai</button>
        </div>
      </div>
    </div>
  `;
}

function renderShell(){
  return `
    <div class="shell">
      ${renderSidebar()}
      <main class="main">
        ${renderTopbar()}
        <div class="mainbody">${renderContent()}</div>
      </main>
    </div>
  `;
}

function renderSidebar(){
  const items = [
    {mod:'penawaran', icon:'quote', label:'Penawaran Harga'},
    {mod:'invoice', icon:'receipt', label:'Invoice'},
    {mod:'suratjalan', icon:'truck', label:'Surat Jalan'},
    {mod:'pelanggan', icon:'users', label:'Pelanggan'},
    {mod:'pembeli', icon:'history', label:'Repeat Order'},
    {mod:'peringkat', icon:'image', label:'Peringkat Reseller'},
    {mod:'penerbit', icon:'building', label:'Profil Penerbit'},
    {mod:'pengaturan', icon:'gear', label:'Pengaturan'},
    {mod:'ujicetak', icon:'ruler', label:'Uji Cetak'},
  ].filter(i => allowedModules().includes(i.mod));
  return `
    <nav class="sidebar">
      <div class="brand">
        <span class="brand-mark">${ic('logo')}</span>
        <div class="brand-text">
          <strong>Dokumen Penjualan</strong>
          <span>Olelaa</span>
        </div>
      </div>
      <div class="navlist">
        ${items.map(i => `
          <button class="navitem ${App.nav===i.mod?'active':''}" data-action="nav" data-mod="${i.mod}">
            ${ic(i.icon)}<span>${esc(i.label)}</span>
          </button>
        `).join('')}
      </div>
      <div class="sidebar-foot">
        <div class="dbstate ${App.dbOn?'on':'off'}">
          <span class="dot"></span>${App.dbOn ? 'Tersimpan otomatis' : 'Database tidak tersedia'}
        </div>
      </div>
    </nav>
  `;
}

function renderTopbar(){
  const titleMap = {
    penawaran:'Penawaran Harga', invoice:'Invoice', suratjalan:'Surat Jalan',
    pelanggan:'Pelanggan', pembeli:'Pembeli & Repeat Order', peringkat:'Peringkat Reseller & Affiliate', penerbit:'Profil Penerbit', pengaturan:'Pengaturan', ujicetak:'Uji Cetak'
  };
  return `
    <header class="topbar">
      <div class="topbar-title">${esc(titleMap[App.nav]||'')}</div>
      <div class="topbar-right">
        <label class="role-switch">
          <span>Peran</span>
          <select data-action="setrole">
            ${Object.keys(ROLES).map(r=>`<option value="${r}" ${App.role===r?'selected':''}>${esc(ROLES[r].label)}</option>`).join('')}
          </select>
        </label>
      </div>
    </header>
  `;
}

function renderContent(){
  if(DOC_TYPES[App.nav]) return renderDocModule(App.nav);
  // Module renderers live in part 3 (app3.js); reach them via the shared namespace.
  if(App.nav==='pelanggan') return D.renderPelangganModule();
  if(App.nav==='pembeli') return D.renderPembeliModule();
  if(App.nav==='peringkat') return D.renderPeringkatModule();
  if(App.nav==='penerbit') return D.renderPenerbitModule();
  if(App.nav==='pengaturan') return D.renderPengaturanModule();
  if(App.nav==='ujicetak') return D.renderUjiCetakModule();
  return '';
}

/* ============================== BADGES ============================== */

function statusBadge(cfg, doc){
  let st = doc.status;
  let label = cfg.statusLabel[st] || st;
  let tone = cfg.statusTone[st] || 'muted';
  if(cfg.key==='penawaran' && st==='terkirim' && doc.masaBerlakuSampai && doc.masaBerlakuSampai < todayISO()){
    label = 'Kedaluwarsa'; tone = 'warning';
  }
  return `<span class="badge tone-${tone}">${esc(label)}</span>`;
}

/* ============================== DOC MODULE: LIST ============================== */

function renderDocModule(typeKey){
  const cfg = DOC_TYPES[typeKey];
  if(App.sub.mode==='form') return renderDocForm(typeKey, App.sub.id);
  if(App.sub.mode==='detail') return renderDocDetail(typeKey, App.sub.id);
  return renderDocList(typeKey);
}

function renderDocList(typeKey){
  const cfg = DOC_TYPES[typeKey];
  const all = App.docsByType[typeKey] || [];
  const q = (App.listFilter.q||'').toLowerCase();
  const statusFilter = App.listFilter.status||'semua';
  const rows = all.filter(d=>{
    if(statusFilter!=='semua' && d.status!==statusFilter) return false;
    if(!q) return true;
    const hay = `${d.nomor||''} ${d.noPO||''} ${d.pelangganSnapshot?.nama||''} ${d.kepada||''} ${d.penerima||''}`.toLowerCase();
    return hay.includes(q);
  });
  const statusOptions = ['semua', ...cfg.statusFlow.filter(s=>s!=='draft'), 'dibatalkan'];

  return `
    <div class="panel">
      <div class="panel-head">
        <div class="searchbox">
          ${ic('search')}
          <input type="text" id="listSearch" placeholder="Cari nomor, No. PO, atau pelanggan..." value="${esc(App.listFilter.q)}">
        </div>
        <select id="listStatusFilter" data-action="filterstatus">
          ${statusOptions.map(s=>`<option value="${s}" ${statusFilter===s?'selected':''}>${s==='semua'?'Semua status':esc(cfg.statusLabel[s]||s)}</option>`).join('')}
        </select>
        <div class="flex-spacer"></div>
        <button class="btn btn-ghost" data-action="open-export" data-type="${typeKey}">${ic('download')} Export Excel</button>
        <button class="btn btn-primary" data-action="new-doc" data-type="${typeKey}">${ic('plus')} Buat Baru</button>
      </div>
      ${buildListResultsHtml(typeKey)}
    </div>
  `;
}

function buildListResultsHtml(typeKey){
  const cfg = DOC_TYPES[typeKey];
  const all = App.docsByType[typeKey] || [];
  const q = (App.listFilter.q||'').toLowerCase();
  const statusFilter = App.listFilter.status||'semua';
  const rows = all.filter(d=>{
    if(statusFilter!=='semua' && d.status!==statusFilter) return false;
    if(!q) return true;
    const hay = `${d.nomor||''} ${d.noPO||''} ${d.pelangganSnapshot?.nama||''} ${d.kepada||''} ${d.penerima||''}`.toLowerCase();
    return hay.includes(q);
  });
  return `
    <div id="listResults">
      ${rows.length===0 ? `
        <div class="empty">
          <div class="empty-icon">${ic(cfg.icon)}</div>
          <p>Belum ada ${esc(cfg.labelSingkat)}${q||statusFilter!=='semua' ? ' yang cocok dengan filter ini' : ''}.</p>
          <button class="btn btn-primary" data-action="new-doc" data-type="${typeKey}">${ic('plus')} Buat ${esc(cfg.labelSingkat)} Baru</button>
        </div>
      ` : `
        <div class="tablewrap">
          <table class="doctable">
            <thead><tr>
              <th>Nomor</th><th>Tanggal</th><th>Pelanggan</th>
              ${cfg.hasPrice ? '<th class="num">Total</th>' : '<th class="num">Qty</th>'}
              <th>Status</th><th></th>
            </tr></thead>
            <tbody>
              ${rows.map(d=>`
                <tr data-action="open-doc" data-type="${typeKey}" data-id="${d.id}">
                  <td class="mono">${esc(d.nomor || 'Draft')}</td>
                  <td>${fmtTanggalIndo(d.tanggal)}</td>
                  <td>${esc(d.pelangganSnapshot?.nama || d.kepada || '-')}</td>
                  ${cfg.hasPrice ? `<td class="num mono">${rupiah(d.finalized ? (d.total||0) : computeTotals(d.items||[], d.diskonTotal||0, d.ongkir||0, App.settings.ppnAktif, App.settings.ppnPersen).total)}</td>` : `<td class="num mono">${(d.items||[]).reduce((s,i)=>s+toNum(i.qty),0)}</td>`}
                  <td>${statusBadge(cfg, d)}</td>
                  <td class="chev">${ic('chevron')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}
    </div>
  `;
}

function refreshDocListResults(typeKey){
  const el = document.getElementById('listResults');
  if(!el) return;
  el.outerHTML = buildListResultsHtml(typeKey);
}

/* ============================== DOC MODULE: FORM ============================== */

function emptyItemRow(hasPrice){
  formRowSeq++;
  return {rid:'row'+formRowSeq+'_'+uid().slice(0,4), nama:'', qty:1, satuan:'', harga:0, diskon:0, keterangan:''};
}

function getDraftDoc(typeKey, id){
  if(!id) return null;
  return (App.docsByType[typeKey]||[]).find(d=>d.id===id) || null;
}

function renderDocForm(typeKey, id){
  const cfg = DOC_TYPES[typeKey];
  const existing = getDraftDoc(typeKey, id);
  if(existing && existing.finalized && App.sub.ubahFinal !== id){
    // locked documents aren't edited directly; bounce to detail
    setTimeout(()=> goSub('detail', id), 0);
    return `<div class="panel"><div class="empty"><p>Dokumen ini sudah difinalkan.</p></div></div>`;
  }
  const d = existing || {
    tanggal: todayISO(), penerbitId: (App.penerbitList.find(p=>p.aktif!==false)||{}).id || '',
    pelangganId:'', kepada:'', perihal:'', noPO:'',
    masaBerlakuHari: App.settings.masaBerlakuHariDefault,
    jatuhTempo: addDaysISO(todayISO(), 14),
    penerima:'', penerimaAlamat:'', penerimaTelepon:'', ekspedisi:'', noResi:'', noKendaraan:'', namaSopir:'',
    kategoriSJ:'faktur', dibayar:0, jatuhTempoSJ:'',
    items:[emptyItemRow(cfg.hasPrice)],
    diskonTotal:0, ongkir:0, catatan:'', sk: App.settings.skDefault,
  };
  formRowSeq = 0;
  const items = (d.items && d.items.length) ? d.items.map(it=>({...it, rid: it.rid || 'row'+(++formRowSeq)+'_'+uid().slice(0,4)})) : [emptyItemRow(cfg.hasPrice)];

  const activePenerbit = App.penerbitList.filter(p=>p.aktif!==false);
  const activePelanggan = App.pelangganList.filter(p=>p.aktif!==false);

  return `
    <div class="panel formpanel" id="docForm" data-type="${typeKey}" data-id="${id||''}" data-kat="${esc(d.kategoriSJ||'faktur')}">
      <div class="panel-head">
        <button class="btn btn-ghost" data-action="back-list" data-type="${typeKey}">${ic('chevron')} Kembali</button>
        <div class="flex-spacer"></div>
        <span class="muted-text">${existing ? 'Mengedit Draft' : 'Dokumen baru'} &middot; ${esc(cfg.label)}</span>
      </div>

      <div class="formgrid">
        <div class="field">
          <label>Tanggal</label>
          <input type="date" id="f_tanggal" value="${esc(d.tanggal)}">
        </div>
        <div class="field">
          <label>Profil Penerbit</label>
          <select id="f_penerbitId">
            <option value="">Pilih profil penerbit...</option>
            ${activePenerbit.map(p=>`<option value="${p.id}" ${d.penerbitId===p.id?'selected':''}>${esc(p.nama)}</option>`).join('')}
          </select>
        </div>
        <div class="field field-wide">
          <label>Pelanggan</label>
          <div class="inline-add">
            <select id="f_pelangganId">
              <option value="">Pilih pelanggan...</option>
              ${activePelanggan.map(p=>`<option value="${p.id}" ${d.pelangganId===p.id?'selected':''}>${esc(p.nama)}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-ghost btn-small" data-action="quick-pelanggan">${ic('plus')} Baru</button>
          </div>
        </div>

        ${typeKey!=='penawaran' ? `<div class="field"><label>No. PO pelanggan <small class="muted-text">(opsional)</small></label><input type="text" id="f_noPO" value="${esc(d.noPO||'')}" placeholder="Nomor Purchase Order dari pelanggan"></div>` : ''}
        ${typeKey==='penawaran' ? `
          <div class="field"><label>Kepada Yth</label><input type="text" id="f_kepada" value="${esc(d.kepada)}" placeholder="Nama penerima penawaran"></div>
          <div class="field"><label>Perihal</label><input type="text" id="f_perihal" value="${esc(d.perihal)}" placeholder="Perihal penawaran"></div>
          <div class="field"><label>Masa Berlaku (hari)</label><input type="number" id="f_masaBerlakuHari" min="1" value="${esc(d.masaBerlakuHari)}"></div>
        ` : ''}
        ${typeKey==='invoice' ? `
          <div class="field"><label>Kepada</label><input type="text" id="f_kepada" value="${esc(d.kepada)}" placeholder="Nama penerima invoice"></div>
          <div class="field"><label>Tanggal Jatuh Tempo</label><input type="date" id="f_jatuhTempo" value="${esc(d.jatuhTempo)}"></div>
        ` : ''}
        ${typeKey==='suratjalan' ? `
          <div class="field field-full sj-kat">
            <label>Kategori surat jalan</label>
            <div class="chiprow" role="radiogroup" aria-label="Kategori surat jalan">
              ${[['faktur','Faktur menyusul','tanpa harga'],['nota','Invoice','dengan harga'],['resmi','Surat jalan','tanpa harga']].map(([k,l,s])=>`<label class="sj-chip"><input type="radio" name="f_kategoriSJ" value="${k}" ${(d.kategoriSJ||'faktur')===k?'checked':''}><span><b>${l}</b><small>${s}</small></span></label>`).join('')}
            </div>
          </div>
          <div class="field"><label>Nama Penerima</label><input type="text" id="f_penerima" value="${esc(d.penerima)}"></div>
          <div class="field"><label>Alamat Penerima</label><input type="text" id="f_penerimaAlamat" value="${esc(d.penerimaAlamat)}"></div>
          <div class="field"><label>Telepon Penerima</label><input type="text" id="f_penerimaTelepon" value="${esc(d.penerimaTelepon)}"></div>
          <div class="field"><label>Ekspedisi</label><input type="text" id="f_ekspedisi" value="${esc(d.ekspedisi)}" placeholder="Opsional"></div>
          <div class="field"><label>No. Kendaraan</label><input type="text" id="f_noKendaraan" value="${esc(d.noKendaraan)}" placeholder="Opsional"></div>
          <div class="field"><label>Nama Sopir</label><input type="text" id="f_namaSopir" value="${esc(d.namaSopir)}" placeholder="Opsional"></div>
          <div class="field sj-nota"><label>Sudah dibayar / DP (Rp)</label><input type="number" id="f_dibayar" min="0" value="${toNum(d.dibayar)}"></div>
          <div class="field sj-nota"><label>Jatuh tempo</label><input type="date" id="f_jatuhTempoSJ" value="${esc(d.jatuhTempoSJ||'')}"></div>
        ` : ''}
      </div>

      <h3 class="section-title">Daftar Barang</h3>
      <div class="tablewrap">
        <table class="itemtable" id="itemTable">
          <thead><tr>
            <th class="col-no">No</th>
            <th>Nama Barang</th>
            <th class="col-qty">Qty</th>
            <th class="col-satuan">Satuan</th>
            ${cfg.hasPrice ? '<th class="col-harga num">Harga Satuan</th><th class="col-diskon num">Diskon</th><th class="col-jumlah num">Jumlah</th>' : (typeKey==='suratjalan' ? '<th class="col-harga num sj-nota">Harga Satuan</th>' : '')+'<th>Keterangan</th>'}
            <th class="col-aksi"></th>
          </tr></thead>
          <tbody id="itemRows">
            ${items.map((it,idx)=> itemRowHtml(cfg, it, idx)).join('')}
          </tbody>
        </table>
      </div>
      <button type="button" class="btn btn-ghost btn-small" data-action="add-row">${ic('plus')} Tambah Baris</button>

      ${cfg.hasPrice ? `
        <div class="totalsbox">
          <div class="totalsrow"><span>Subtotal</span><span class="mono" id="t_subtotal">${rupiah(0)}</span></div>
          <div class="totalsrow">
            <span>Diskon Total</span>
            <input type="number" id="f_diskonTotal" min="0" value="${toNum(d.diskonTotal)}">
          </div>
          <div class="totalsrow">
            <span>Ongkir</span>
            <input type="number" id="f_ongkir" min="0" value="${toNum(d.ongkir)}">
          </div>
          <div class="totalsrow">
            <label class="chk"><input type="checkbox" id="f_ppnAktif" ${App.settings.ppnAktif?'checked':''} disabled> PPN (${App.settings.ppnPersen}% &middot; diatur di Pengaturan)</label>
            <span class="mono" id="t_ppn">${rupiah(0)}</span>
          </div>
          <div class="totalsrow total-final"><span>Total</span><span class="mono" id="t_total">${rupiah(0)}</span></div>
          <div class="terbilang-preview">Terbilang: <em id="t_terbilang">nol rupiah</em></div>
        </div>
      ` : ''}

      ${typeKey==='penawaran' ? `
        <div class="field field-full">
          <label>Syarat &amp; Ketentuan</label>
          <textarea id="f_sk" rows="4">${esc(d.sk)}</textarea>
        </div>
      ` : ''}
      <div class="field field-full">
        <label>Catatan</label>
        <textarea id="f_catatan" rows="2" placeholder="Opsional">${esc(d.catatan)}</textarea>
      </div>

      <div class="formactions">
        ${existing && existing.finalized ? `
        <button class="btn btn-ghost" data-action="back-detail-ubah" data-type="${typeKey}" data-id="${id}">Batal</button>
        <button class="btn btn-primary" data-a4="simpan-ubah" data-type="${typeKey}" data-id="${id}">Simpan perubahan (nomor ${esc(existing.nomor||'')} tetap)</button>` : `
        <button class="btn btn-ghost" data-action="save-draft" data-type="${typeKey}" data-id="${id||''}">Simpan Draft</button>
        <button class="btn btn-primary" data-action="finalize-doc" data-type="${typeKey}" data-id="${id||''}">
          ${typeKey==='invoice' ? 'Finalkan' : 'Finalkan &amp; Kirim'}
        </button>
        ${!existing ? '' : `<button class="btn btn-danger-ghost" data-action="discard-draft" data-type="${typeKey}" data-id="${id}">${ic('trash')} Buang Draft</button>`}`}
      </div>
    </div>
  `;
}

function itemRowHtml(cfg, it, idx){
  const jumlah = computeItemJumlah(it);
  return `
    <tr class="itemrow" data-rid="${it.rid}">
      <td class="col-no">${idx+1}</td>
      <td><input type="text" class="rf" data-f="nama" list="barangList" value="${esc(it.nama)}" placeholder="Nama barang / motif"></td>
      <td class="col-qty"><input type="number" class="rf" data-f="qty" min="0" step="any" value="${toNum(it.qty)}"></td>
      <td class="col-satuan"><input type="text" class="rf" data-f="satuan" list="unitList" value="${esc(it.satuan)}" placeholder="satuan"></td>
      ${cfg.hasPrice ? `
        <td class="num"><input type="number" class="rf" data-f="harga" min="0" value="${toNum(it.harga)}"></td>
        <td class="num"><input type="number" class="rf" data-f="diskon" min="0" value="${toNum(it.diskon)}"></td>
        <td class="num mono rowjumlah">${rupiah(jumlah)}</td>
      ` : `
        ${cfg.key==='suratjalan' ? `<td class="num sj-nota"><input type="number" class="rf" data-f="harga" min="0" value="${toNum(it.harga)}"></td>` : ''}
        <td><input type="text" class="rf" data-f="keterangan" value="${esc(it.keterangan)}" placeholder="opsional"></td>
      `}
      <td class="col-aksi"><button type="button" class="iconbtn" data-action="remove-row" title="Hapus baris">${ic('trash')}</button></td>
    </tr>
  `;
}

function readItemRows(hasPrice){
  const rows = Array.from(document.querySelectorAll('#itemRows .itemrow'));
  return rows.map(tr=>{
    const get = f => tr.querySelector(`[data-f="${f}"]`);
    const item = {
      rid: tr.getAttribute('data-rid'),
      nama: (get('nama')||{}).value || '',
      qty: toNum((get('qty')||{}).value),
      satuan: (get('satuan')||{}).value || '',
    };
    if(hasPrice){
      item.harga = toNum((get('harga')||{}).value);
      item.diskon = toNum((get('diskon')||{}).value);
    } else {
      item.keterangan = (get('keterangan')||{}).value || '';
      if(get('harga')) item.harga = toNum(get('harga').value);
    }
    return item;
  }).filter(it => it.nama.trim() !== '' || it.qty);
}

function recomputeFormTotals(){
  const form = document.getElementById('docForm');
  if(!form) return;
  const typeKey = form.getAttribute('data-type');
  const cfg = DOC_TYPES[typeKey];
  if(!cfg.hasPrice) return;
  Array.from(document.querySelectorAll('#itemRows .itemrow')).forEach(tr=>{
    const get = f => tr.querySelector(`[data-f="${f}"]`);
    const it = {qty:toNum((get('qty')||{}).value), harga:toNum((get('harga')||{}).value), diskon:toNum((get('diskon')||{}).value)};
    const cell = tr.querySelector('.rowjumlah');
    if(cell) cell.textContent = rupiah(computeItemJumlah(it));
  });
  const items = readItemRows(true);
  const diskonTotal = toNum((document.getElementById('f_diskonTotal')||{}).value);
  const ongkir = toNum((document.getElementById('f_ongkir')||{}).value);
  const totals = computeTotals(items, diskonTotal, ongkir, App.settings.ppnAktif, App.settings.ppnPersen);
  const subEl = document.getElementById('t_subtotal'); if(subEl) subEl.textContent = rupiah(totals.subtotal);
  const ppnEl = document.getElementById('t_ppn'); if(ppnEl) ppnEl.textContent = rupiah(totals.ppn);
  const totEl = document.getElementById('t_total'); if(totEl) totEl.textContent = rupiah(totals.total);
  const terEl = document.getElementById('t_terbilang'); if(terEl) terEl.textContent = terbilang(totals.total);
}

function collectForm(typeKey, existingDoc){
  const cfg = DOC_TYPES[typeKey];
  const val = id => { const el = document.getElementById(id); return el ? el.value : ''; };
  const items = readItemRows(cfg.hasPrice);
  const draft = {
    type: typeKey,
    tanggal: val('f_tanggal') || todayISO(),
    penerbitId: val('f_penerbitId'),
    pelangganId: val('f_pelangganId'),
    items,
    catatan: val('f_catatan'),
  };
  if(cfg.hasPrice){
    draft.diskonTotal = toNum(val('f_diskonTotal'));
    draft.ongkir = toNum(val('f_ongkir'));
  }
  if(typeKey!=='penawaran') draft.noPO = (val('f_noPO')||'').trim();
  if(typeKey==='penawaran'){
    draft.kepada = val('f_kepada');
    draft.perihal = val('f_perihal');
    draft.masaBerlakuHari = toNum(val('f_masaBerlakuHari')) || App.settings.masaBerlakuHariDefault;
    draft.sk = val('f_sk');
  }
  if(typeKey==='invoice'){
    draft.kepada = val('f_kepada');
    draft.jatuhTempo = val('f_jatuhTempo');
  }
  if(typeKey==='suratjalan'){
    draft.penerima = val('f_penerima');
    draft.penerimaAlamat = val('f_penerimaAlamat');
    draft.penerimaTelepon = val('f_penerimaTelepon');
    draft.ekspedisi = val('f_ekspedisi');
    draft.noKendaraan = val('f_noKendaraan');
    draft.namaSopir = val('f_namaSopir');
    draft.kategoriSJ = (document.querySelector('input[name="f_kategoriSJ"]:checked')||{}).value || 'faktur';
    draft.dibayar = toNum(val('f_dibayar'));
    draft.jatuhTempoSJ = val('f_jatuhTempoSJ');
  }
  if(existingDoc){
    draft.parentDocId = existingDoc.parentDocId || null;
    draft.revisi = existingDoc.revisi || 0;
    draft.history = existingDoc.history || [];
    draft.createdAt = existingDoc.createdAt;
  } else {
    draft.history = [];
    draft.createdAt = new Date().toISOString();
  }
  return draft;
}

function validateDraft(typeKey, draft){
  const cfg = DOC_TYPES[typeKey];
  const errs = [];
  if(!draft.penerbitId) errs.push('Pilih Profil Penerbit.');
  if(!draft.pelangganId) errs.push('Pilih Pelanggan.');
  if(!draft.items || draft.items.length===0 || !draft.items.some(it=>it.nama && it.nama.trim())) errs.push('Isi minimal satu baris barang.');
  if(typeKey==='invoice' && !draft.jatuhTempo) errs.push('Isi tanggal jatuh tempo.');
  if(typeKey==='suratjalan' && !draft.penerima) errs.push('Isi nama penerima.');
  if(typeKey==='suratjalan' && draft.kategoriSJ==='nota' && !draft.items.some(it=>toNum(it.harga)>0)) errs.push('Invoice: isi harga barang.');
  return errs;
}

async function saveDraft(typeKey, id){
  const existing = getDraftDoc(typeKey, id);
  const draft = collectForm(typeKey, existing);
  draft.status = 'draft';
  draft.finalized = false;
  draft.updatedAt = new Date().toISOString();
  try{
    if(id){
      await App.claudeDb.collection('documents').doc(id).update(draft);
      showToast('Draft disimpan.', 'ok');
      goSub('detail', id);
    } else {
      const ref = await App.claudeDb.collection('documents').add(draft);
      showToast('Draft disimpan.', 'ok');
      goSub('detail', ref.id);
    }
  }catch(e){
    console.error(e);
    showToast('Gagal menyimpan draft: '+(e&&e.message||e), 'err');
  }
}

async function finalizeDoc(typeKey, id){
  const cfg = DOC_TYPES[typeKey];
  const existing = getDraftDoc(typeKey, id);
  const formEl = document.getElementById('docForm');
  const draft = formEl ? collectForm(typeKey, existing) : {...existing};
  const errs = validateDraft(typeKey, draft);
  if(errs.length){ showToast(errs[0], 'err'); return; }
  if(!App.claudeDb){ showToast('Database tidak tersedia.', 'err'); return; }

  const btn = document.querySelector('[data-action="finalize-doc"]');
  if(btn) btn.disabled = true;
  try{
    const penerbit = App.penerbitList.find(p=>p.id===draft.penerbitId);
    const pelanggan = App.pelangganList.find(p=>p.id===draft.pelangganId);
    const seq = await nextNumber(cfg.counterKey);
    const prefix = (App.settings.prefix && App.settings.prefix[typeKey]) || cfg.defaultPrefix;
    const revisi = draft.revisi || 0;
    const nomor = buildNomor(cfg.counterKey, prefix, seq, draft.tanggal, revisi);
    const now = new Date().toISOString();

    const body = {...draft};
    body.nomor = nomor; body.seqNumber = seq;
    body.penerbitSnapshot = snapshotPenerbit(penerbit);
    body.pelangganSnapshot = snapshotPelanggan(pelanggan);
    body.finalized = true; body.finalizedAt = now; body.updatedAt = now;
    body.status = cfg.finalStatus;
    body.history = [...(draft.history||[]), historyEntry(cfg.finalStatus, revisi ? `Revisi ${revisi} difinalkan & diterbitkan` : 'Difinalkan & nomor diterbitkan')];

    if(typeKey==='penawaran'){
      body.masaBerlakuSampai = addDaysISO(draft.tanggal, draft.masaBerlakuHari || App.settings.masaBerlakuHariDefault);
    }
    if(typeKey==='invoice'){
      body.pembayaran = draft.pembayaran || [];
    }
    const totals = computeTotals(draft.items, draft.diskonTotal||0, draft.ongkir||0, App.settings.ppnAktif, App.settings.ppnPersen);
    if(cfg.hasPrice){
      body.subtotal = totals.subtotal; body.ppn = totals.ppn; body.total = totals.total;
      body.terbilang = terbilang(totals.total);
    }

    let finalId = id;
    if(id){
      await App.claudeDb.collection('documents').doc(id).update(body);
    } else {
      const ref = await App.claudeDb.collection('documents').add(body);
      finalId = ref.id;
    }
    await rememberBarang(draft.items);
    showToast(`${cfg.label} ${nomor} diterbitkan.`, 'ok');
    goSub('detail', finalId);
    if(D.lihatSetelah) D.lihatSetelah(typeKey, finalId);
  }catch(e){
    console.error(e);
    showToast('Gagal finalkan: '+(e&&e.message||e), 'err');
  } finally {
    if(btn) btn.disabled = false;
  }
}

async function discardDraft(typeKey, id){
  openConfirmModal('Buang Draft?', 'Draft yang belum difinalkan ini akan dihapus. Belum ada nomor resmi yang terpakai.', async ()=>{
    try{
      await App.claudeDb.collection('documents').doc(id).delete();
      closeModal();
      showToast('Draft dibuang.', 'ok');
      goSub('list', null);
    }catch(e){ showToast('Gagal membuang draft.', 'err'); }
  }, 'Buang', true);
}

/* ============================== DOC MODULE: DETAIL ============================== */

function renderDocDetail(typeKey, id){
  const cfg = DOC_TYPES[typeKey];
  const d = getDraftDoc(typeKey, id);
  if(!d) return `<div class="panel"><div class="empty"><p>Dokumen tidak ditemukan.</p><button class="btn btn-primary" data-action="back-list" data-type="${typeKey}">Kembali</button></div></div>`;

  const penerbit = D.penerbitDok(d);
  const pelanggan = d.pelangganSnapshot || App.pelangganList.find(p=>p.id===d.pelangganId) || {};

  return `
    <div class="panel detailpanel">
      <div class="panel-head">
        <button class="btn btn-ghost" data-action="back-list" data-type="${typeKey}">${ic('chevron')} Kembali</button>
        <div class="flex-spacer"></div>
        ${statusBadge(cfg, d)}
      </div>

      <div class="detailhead">
        <div>
          <div class="doc-nomor mono">${esc(d.nomor || 'Draft belum punya nomor')}</div>
          <div class="muted-text">${esc(cfg.label)} &middot; ${fmtTanggalIndo(d.tanggal)}</div>
        </div>
        <div class="detail-actions">${renderDetailActions(typeKey, d)}</div>
      </div>

      ${D.renderAlur ? D.renderAlur(typeKey, d) : ''}
      <div class="detailgrid">
        <div class="detailcard">
          <h4>Penerbit</h4>
          <p><strong>${esc(penerbit.nama||'-')}</strong><br>${esc(penerbit.alamat||'')}<br>${esc(penerbit.telepon||'')}</p>
        </div>
        <div class="detailcard">
          <h4>Pelanggan</h4>
          <p><strong>${esc(pelanggan.nama||'-')}</strong><br>${esc(pelanggan.alamat||'')}<br>${esc(pelanggan.telepon||'')}</p>
        </div>
        ${d.noPO && typeKey!=='penawaran' ? `<div class="detailcard"><h4>No. PO</h4><p><strong>${esc(d.noPO)}</strong></p></div>` : ''}
        ${typeKey==='invoice' ? `<div class="detailcard"><h4>Jatuh Tempo</h4><p>${fmtTanggalIndo(d.jatuhTempo)}</p></div>` : ''}
        ${typeKey==='penawaran' ? `<div class="detailcard"><h4>Masa Berlaku</h4><p>Sampai ${fmtTanggalIndo(d.masaBerlakuSampai)}</p></div>` : ''}
        ${typeKey==='suratjalan' ? `<div class="detailcard"><h4>Kategori</h4><p><strong>${esc(({faktur:'Faktur menyusul',nota:'Invoice',resmi:'Surat jalan'})[d.kategoriSJ||'faktur'])}</strong>${d.kategoriSJ==='nota' ? `<br>Total ${rupiah((d.items||[]).reduce((n,it)=>n+toNum(it.qty)*toNum(it.harga),0))}` : ''}</p></div>` : ''}
        ${typeKey==='suratjalan' ? `<div class="detailcard"><h4>Penerima</h4><p><strong>${esc(d.penerima||'-')}</strong><br>${esc(d.penerimaAlamat||'')}<br>${esc(d.penerimaTelepon||'')}</p></div>` : ''}
      </div>

      <div class="tablewrap">
        <table class="itemtable readonly">
          <thead><tr>
            <th class="col-no">No</th><th>Nama Barang</th><th class="col-qty">Qty</th><th class="col-satuan">Satuan</th>
            ${cfg.hasPrice ? '<th class="num">Harga Satuan</th><th class="num">Diskon</th><th class="num">Jumlah</th>' : '<th>Keterangan</th>'}
          </tr></thead>
          <tbody>
            ${(d.items||[]).map((it,idx)=>`
              <tr>
                <td class="col-no">${idx+1}</td><td>${esc(it.nama)}</td><td class="col-qty mono">${toNum(it.qty)}</td><td>${esc(it.satuan)}</td>
                ${cfg.hasPrice ? `<td class="num mono">${rupiah(it.harga)}</td><td class="num mono">${rupiah(it.diskon)}</td><td class="num mono">${rupiah(computeItemJumlah(it))}</td>` : `<td>${esc(it.keterangan||'')}</td>`}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      ${cfg.hasPrice ? `
        <div class="totalsbox readonly">
          <div class="totalsrow"><span>Subtotal</span><span class="mono">${rupiah(d.subtotal)}</span></div>
          <div class="totalsrow"><span>Diskon Total</span><span class="mono">${rupiah(d.diskonTotal)}</span></div>
          <div class="totalsrow"><span>Ongkir</span><span class="mono">${rupiah(d.ongkir)}</span></div>
          <div class="totalsrow"><span>PPN</span><span class="mono">${rupiah(d.ppn)}</span></div>
          <div class="totalsrow total-final"><span>Total</span><span class="mono">${rupiah(d.total)}</span></div>
          <div class="terbilang-preview">Terbilang: <em>${esc(d.terbilang||terbilang(d.total))}</em></div>
        </div>
      ` : ''}

      ${typeKey==='invoice' ? renderPembayaranBlock(d) : ''}

      <div class="detailcard" style="margin-top:16px">
        <h4>Catatan</h4><p>${esc(d.catatan)||'<span class="muted-text">Tidak ada catatan.</span>'}</p>
      </div>
      ${typeKey==='penawaran' ? `<div class="detailcard"><h4>Syarat &amp; Ketentuan</h4><p style="white-space:pre-line">${esc(d.sk||'')}</p></div>` : ''}

      ${renderHistoryBlock(d)}
    </div>
  `;
}

function renderPembayaranBlock(d){
  const list = d.pembayaran || [];
  const dibayar = list.reduce((s,p)=>s+toNum(p.nominal),0);
  return `
    <div class="detailcard" style="margin-top:16px">
      <h4>Riwayat Pembayaran</h4>
      ${list.length===0 ? '<p class="muted-text">Belum ada pembayaran tercatat.</p>' : `
        <table class="paytable">
          <tbody>
            ${list.map(p=>`<tr><td>${fmtTanggalIndo(p.tanggal)}</td><td class="mono num">${rupiah(p.nominal)}</td><td>${esc(p.catatan||'')}</td></tr>`).join('')}
          </tbody>
        </table>
      `}
      <div class="paysummary">Sudah dibayar: <strong class="mono">${rupiah(dibayar)}</strong> dari <strong class="mono">${rupiah(d.total)}</strong></div>
    </div>
  `;
}

function renderHistoryBlock(d){
  const list = d.history || [];
  if(!list.length) return '';
  return `
    <details class="historybox">
      <summary>${ic('history')} Riwayat &amp; Audit (${list.length})</summary>
      <ul>
        ${list.slice().reverse().map(h=>`
          <li>
            <span class="mono histtime">${fmtDateTimeShort(h.at)}</span>
            <span class="histwho">${esc(h.by)}</span>
            <span class="histnote">${esc(h.note||'')}</span>
          </li>
        `).join('')}
      </ul>
    </details>
  `;
}

function renderDetailActions(typeKey, d){
  const cfg = DOC_TYPES[typeKey];
  const btns = [];
  if(!d.finalized){
    btns.push(`<button class="btn btn-ghost" data-action="edit-doc" data-type="${typeKey}" data-id="${d.id}">${ic('edit')} Edit</button>`);
    btns.push(`<button class="btn btn-primary" data-action="go-finalize" data-type="${typeKey}" data-id="${d.id}">Finalkan</button>`);
    return btns.join('');
  }
  btns.push(`<button class="btn btn-ghost" data-lihat="1" data-type="${typeKey}" data-id="${d.id}">${ic('eye')} Lihat</button>`);
  btns.push(`<button class="btn btn-primary" data-cetak="1" data-type="${typeKey}" data-id="${d.id}">${ic('pdf')} Cetak</button>`);
  btns.push(`<button class="btn btn-ghost" data-action="download-pdf" data-type="${typeKey}" data-id="${d.id}">${ic('download')} Unduh PDF</button>`);
  let dm = false; try{ dm = localStorage.getItem('dpo_dotmatrix') === '1'; }catch(e){}
  btns.push(`<label class="chk dm-chk" title="Centang kalau mencetak di printer dot matrix (Epson LX-310 dll). Hitam pekat tanpa arsiran abu-abu & garis lebih tebal supaya tidak buram. Tersimpan di komputer ini."><input type="checkbox" data-dotmatrix ${dm?'checked':''}> Printer dot matrix</label>`);
  if(window.olelaaCetak){
    let pr = ''; try{ pr = localStorage.getItem('dpo_printer') || ''; }catch(e){}
    btns.push(`<select class="dm-printer" data-printer-pilih title="Cara tombol Cetak bekerja. Paling tajam: lewat aplikasi PDF. Tersimpan di komputer ini.">${window.olelaaCetak&&window.olelaaCetak.bukaPdf?`<option value="__pdf__"${pr==='__pdf__'?' selected':''}>Cetak lewat aplikasi PDF (paling tajam, disarankan)</option>`:''}<option value=""${pr===''?' selected':''}>Cetak dengan jendela print aplikasi</option>${pr&&pr!=='__pdf__'?`<option value="${esc(pr)}" selected>Cetak langsung ke: ${esc(pr)}</option>`:''}</select>`);
  }
  if(d.status!=='dibatalkan' && D.alurTombol) btns.push(D.alurTombol(typeKey, d));

  if(typeKey==='penawaran'){
    if(d.status==='terkirim'){
      btns.push(`<button class="btn btn-ok" data-action="set-status" data-type="${typeKey}" data-id="${d.id}" data-status="disetujui">${ic('check')} Disetujui</button>`);
      btns.push(`<button class="btn btn-ghost" data-action="set-status" data-type="${typeKey}" data-id="${d.id}" data-status="ditolak">${ic('x')} Ditolak</button>`);
    }
    if(d.status!=='dibatalkan'){
      btns.push(`<button class="btn btn-ghost" data-action="revise-doc" data-type="${typeKey}" data-id="${d.id}">${ic('copy')} Buat Revisi</button>`);
    }
  }
  if(typeKey==='invoice' && d.status!=='lunas' && d.status!=='dibatalkan'){
    btns.push(`<button class="btn btn-ok" data-action="open-payment" data-type="${typeKey}" data-id="${d.id}">Catat Pembayaran</button>`);
  }
  if(typeKey==='suratjalan' && d.status==='dikirim'){
    btns.push(`<button class="btn btn-ok" data-action="set-status" data-type="${typeKey}" data-id="${d.id}" data-status="diterima">${ic('check')} Tandai Diterima</button>`);
  }
  if(d.status!=='dibatalkan'){
    const canCancel = !(typeKey==='penawaran' && (d.status==='disetujui')) || true;
    btns.push(`<button class="btn btn-danger-ghost" data-action="open-cancel" data-type="${typeKey}" data-id="${d.id}">${ic('ban')} Batalkan</button>`);
  }
  btns.push(`<div class="copy-dropdown-wrap">
    <button class="btn btn-ghost" data-action="toggle-copy" data-id="${d.id}">${ic('copy')} Salin ke...</button>
    <div class="copy-dropdown hidden" id="copydd_${d.id}">
      ${Object.keys(DOC_TYPES).filter(k=>k!==typeKey).map(k=>`<button data-action="copy-to" data-type="${typeKey}" data-id="${d.id}" data-target="${k}">${esc(DOC_TYPES[k].label)}</button>`).join('')}
    </div>
  </div>`);
  return btns.join('');
}

async function setStatus(typeKey, id, status){
  const cfg = DOC_TYPES[typeKey];
  const d = getDraftDoc(typeKey, id);
  if(!d) return;
  try{
    await App.claudeDb.collection('documents').doc(id).update({
      status, updatedAt: new Date().toISOString(),
      history: [...(d.history||[]), historyEntry(status, `Status diubah menjadi ${cfg.statusLabel[status]||status}`)],
    });
    showToast('Status diperbarui.', 'ok');
  }catch(e){ showToast('Gagal mengubah status.', 'err'); }
}

function openCancelModal(typeKey, id){
  const cfg = DOC_TYPES[typeKey];
  openModal(`
    <h3>Batalkan ${esc(cfg.label)}</h3>
    <p class="muted-text">Dokumen tidak akan terhapus. Alasan pembatalan wajib diisi dan tercatat di jejak audit.</p>
    <div class="field field-full"><label>Alasan Pembatalan</label><textarea id="m_cancelReason" rows="3" placeholder="Contoh: pesanan dibatalkan pelanggan"></textarea></div>
    <div class="modal-actions">
      <button class="btn btn-ghost" data-action="close-modal">Batal</button>
      <button class="btn btn-danger" data-action="confirm-cancel" data-type="${typeKey}" data-id="${id}">Ya, Batalkan</button>
    </div>
  `);
}

async function confirmCancel(typeKey, id){
  const reason = (document.getElementById('m_cancelReason')||{}).value || '';
  if(!reason.trim()){ showToast('Alasan pembatalan wajib diisi.', 'err'); return; }
  const d = getDraftDoc(typeKey, id);
  try{
    await App.claudeDb.collection('documents').doc(id).update({
      status:'dibatalkan', cancelReason: reason, cancelledAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      history: [...(d.history||[]), historyEntry('dibatalkan', 'Dibatalkan: '+reason)],
    });
    closeModal();
    showToast('Dokumen dibatalkan.', 'ok');
  }catch(e){ showToast('Gagal membatalkan dokumen.', 'err'); }
}

function openPaymentModal(typeKey, id){
  openModal(`
    <h3>Catat Pembayaran</h3>
    <div class="field"><label>Tanggal</label><input type="date" id="m_payTanggal" value="${todayISO()}"></div>
    <div class="field"><label>Nominal</label><input type="number" id="m_payNominal" min="0" placeholder="0"></div>
    <div class="field field-full"><label>Catatan</label><input type="text" id="m_payCatatan" placeholder="Opsional"></div>
    <div class="modal-actions">
      <button class="btn btn-ghost" data-action="close-modal">Batal</button>
      <button class="btn btn-primary" data-action="confirm-payment" data-type="${typeKey}" data-id="${id}">Simpan</button>
    </div>
  `);
}

async function confirmPayment(typeKey, id){
  const d = getDraftDoc(typeKey, id);
  if(!d) return;
  const nominal = toNum((document.getElementById('m_payNominal')||{}).value);
  const tanggal = (document.getElementById('m_payTanggal')||{}).value || todayISO();
  const catatan = (document.getElementById('m_payCatatan')||{}).value || '';
  if(nominal<=0){ showToast('Nominal pembayaran harus lebih dari 0.', 'err'); return; }
  const list = [...(d.pembayaran||[]), {tanggal, nominal, catatan, at:new Date().toISOString(), by:actorLabel()}];
  const sudahDibayar = list.reduce((s,p)=>s+toNum(p.nominal),0);
  const status = sudahDibayar >= toNum(d.total) ? 'lunas' : 'sebagian';
  try{
    await App.claudeDb.collection('documents').doc(id).update({
      pembayaran: list, status, updatedAt: new Date().toISOString(),
      history: [...(d.history||[]), historyEntry(status, `Pembayaran ${rupiah(nominal)} dicatat`)],
    });
    closeModal();
    showToast('Pembayaran dicatat.', 'ok');
  }catch(e){ showToast('Gagal mencatat pembayaran.', 'err'); }
}

async function reviseDoc(typeKey, id){
  const d = getDraftDoc(typeKey, id);
  if(!d) return;
  const newRevisi = (d.revisi||0) + 1;
  const draftBody = {
    type: typeKey, tanggal: todayISO(), penerbitId: d.penerbitId, pelangganId: d.pelangganId,
    items: (d.items||[]).map(it=>({...it})), diskonTotal: d.diskonTotal||0, ongkir: d.ongkir||0, catatan: d.catatan||'',
    kepada: d.kepada||'', perihal: d.perihal||'', noPO: d.noPO||'', masaBerlakuHari: d.masaBerlakuHari||App.settings.masaBerlakuHariDefault, sk: d.sk||App.settings.skDefault,
    status:'draft', finalized:false, revisi:newRevisi, parentDocId: d.parentDocId || d.id,
    history: [historyEntry('draft', `Dibuat sebagai revisi dari ${d.nomor}`)],
    createdAt: new Date().toISOString(),
  };
  try{
    await App.claudeDb.collection('documents').doc(id).update({
      history:[...(d.history||[]), historyEntry(d.status, `Direvisi menjadi Rev.${newRevisi}`)],
    });
    const ref = await App.claudeDb.collection('documents').add(draftBody);
    showToast('Draft revisi dibuat.', 'ok');
    App.nav = typeKey;
    goSub('form', ref.id);
  }catch(e){ showToast('Gagal membuat revisi.', 'err'); }
}

async function copyToOtherType(sourceType, id, targetType){
  const d = getDraftDoc(sourceType, id);
  if(!d) return;
  const targetCfg = DOC_TYPES[targetType];
  // Firestore menolak nilai "undefined", jadi kolom yang tidak dipakai tidak ditulis sama sekali
  const items = (d.items||[]).map(it=>{
    const r = { nama: it.nama || '', qty: it.qty ?? 0, satuan: it.satuan || '' };
    if(targetCfg.hasPrice || targetType==='suratjalan'){ r.harga = toNum(it.harga); r.diskon = toNum(it.diskon); }
    if(!targetCfg.hasPrice) r.keterangan = it.keterangan || '';
    return r;
  });
  const draftBody = {
    type: targetType, tanggal: todayISO(), penerbitId: d.penerbitId, pelangganId: d.pelangganId,
    items, diskonTotal:0, ongkir:0, catatan:'Disalin dari '+(d.nomor||targetCfg.label), noPO: d.noPO||'',
    status:'draft', finalized:false, copiedFromId: d.id, copiedFromType: sourceType, copiedFromNomor: d.nomor || '',
    history:[historyEntry('draft', `Disalin dari ${d.nomor||'-'}`)],
    createdAt: new Date().toISOString(),
  };
  if(targetType==='penawaran'){ draftBody.kepada = d.pelangganSnapshot?.nama||''; draftBody.perihal=''; draftBody.masaBerlakuHari = App.settings.masaBerlakuHariDefault; draftBody.sk = App.settings.skDefault; }
  if(targetType==='invoice'){ draftBody.kepada = d.pelangganSnapshot?.nama||''; draftBody.jatuhTempo = addDaysISO(todayISO(),14); }
  if(targetType==='suratjalan'){ draftBody.penerima = d.pelangganSnapshot?.nama||''; draftBody.penerimaAlamat = d.pelangganSnapshot?.alamat||''; draftBody.penerimaTelepon = d.pelangganSnapshot?.telepon||''; }
  if(targetType==='suratjalan' && sourceType==='invoice'){ draftBody.kategoriSJ = 'resmi'; draftBody.catatan = 'Untuk invoice '+(d.nomor||''); }
  if(targetType==='invoice' && sourceType!=='penawaran'){ draftBody.catatan = 'Tagihan untuk '+(DOC_TYPES[sourceType].label)+' '+(d.nomor||''); }
  try{
    Object.keys(draftBody).forEach(k => { if(draftBody[k] === undefined) delete draftBody[k]; });
    const ref = await App.claudeDb.collection('documents').add(draftBody);
    // penawaran yang dilanjutkan ke invoice otomatis dianggap disetujui
    if(sourceType==='penawaran' && targetType==='invoice' && d.status==='terkirim'){
      try{ await App.claudeDb.collection('documents').doc(d.id).update({ status:'disetujui', updatedAt:new Date().toISOString(), history:[...(d.history||[]), historyEntry('disetujui', 'Disetujui, dilanjutkan ke invoice')] }); }catch(e){}
    }
    showToast(`Draft ${targetCfg.label} dibuat dari ${d.nomor||'dokumen'}. Silakan cek dan ubah bila perlu, lalu finalkan.`, 'ok');
    App.nav = targetType;
    subscribeDocs(targetType);
    goSub('form', ref.id);
  }catch(e){ console.error(e); showToast('Gagal menyalin dokumen: '+((e&&e.message)||e), 'err'); }
}

/* exported so part3 (pdf/master data/modal/events) can call into these */
Object.assign(window.__DPO, {
  renderAll, goNav, goSub, showToast, statusBadge, getDraftDoc,
  itemRowHtml, recomputeFormTotals, readItemRows, collectForm, validateDraft,
  saveDraft, finalizeDoc, discardDraft, setStatus, openCancelModal, confirmCancel,
  openPaymentModal, confirmPayment, reviseDoc, copyToOtherType, allowedModules,
  openModal: function(){}, closeModal: function(){}, openConfirmModal: function(){}, // placeholders, defined in part3
  onRootClick: null, onRootInput: null, onRootChange: null, onModalClick: null,
});

/* local refs used by functions above, filled by part3 once modal module loads */
function openModal(){ return window.__DPO.openModal.apply(null, arguments); }
function closeModal(){ return window.__DPO.closeModal.apply(null, arguments); }
function openConfirmModal(){ return window.__DPO.openConfirmModal.apply(null, arguments); }

/* event handlers defined here, registered on DOMContentLoaded above, delegate to part3-provided openModal etc via window.__DPO */
function onRootClick(e){ return window.__DPO.handleRootClick(e); }
function onRootInput(e){ return window.__DPO.handleRootInput(e); }
function onRootChange(e){ return window.__DPO.handleRootChange(e); }
function onModalClick(e){ return window.__DPO.handleModalClick(e); }
function onModalChange(e){ return window.__DPO.handleModalChange(e); }

Object.assign(window.__DPO, {
  emptyItemRow, renderDocModule, renderDocList, renderDocForm, renderDocDetail,
  refreshDocListResults, buildListResultsHtml,
  setFormRowSeqReset: ()=>{ formRowSeq = 0; },
});

})();
