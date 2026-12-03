/* Dokumen Penjualan Olelaa — modal, master data, settings, pdf, event dispatch (part 3) */
(function(){
'use strict';
const D = window.__DPO;
const {App, DOC_TYPES, ROLES, uid, esc, toNum, rupiah, rupiahPlain, fmtTanggalIndo, todayISO,
  terbilang, ic, actorLabel, computeItemJumlah, allowedModules} = D;

let modalRoot, toastRootRef;

/* ============================== MODAL ============================== */

function openModal(html){
  modalRoot = modalRoot || document.getElementById('modalRoot');
  modalRoot.innerHTML = `<div class="modal-overlay" data-action="overlay-close"><div class="modal-card" role="dialog" aria-modal="true">${html}</div></div>`;
  modalRoot.classList.add('open');
}
function closeModal(){
  modalRoot = modalRoot || document.getElementById('modalRoot');
  modalRoot.classList.remove('open');
  modalRoot.innerHTML = '';
}
function openConfirmModal(title, body, onConfirm, confirmLabel, danger){
  openModal(`
    <h3>${esc(title)}</h3>
    <p class="muted-text">${esc(body)}</p>
    <div class="modal-actions">
      <button class="btn btn-ghost" data-action="close-modal">Batal</button>
      <button class="btn ${danger?'btn-danger':'btn-primary'}" id="modalConfirmBtn" type="button">${esc(confirmLabel||'Ya')}</button>
    </div>
  `);
  document.getElementById('modalConfirmBtn').addEventListener('click', onConfirm);
}

function emptyBlock(iconName, text){
  return `<div class="empty"><div class="empty-icon">${ic(iconName)}</div><p>${esc(text)}</p></div>`;
}

/* ============================== PELANGGAN MODULE ============================== */

function renderPelangganModule(){
  const list = App.pelangganList.slice().sort((a,b)=> (a.nama||'').localeCompare(b.nama||'', 'id'));
  return `
    <div class="panel">
      <div class="panel-head"><div class="flex-spacer"></div>
        <button class="btn btn-primary" data-action="new-pelanggan">${ic('plus')} Tambah Pelanggan</button>
      </div>
      ${list.length===0 ? emptyBlock('users','Belum ada data pelanggan. Tambahkan dari sini, atau langsung dari form dokumen.') : `
      <div class="tablewrap"><table class="doctable">
        <thead><tr><th>Nama</th><th>Tipe</th><th>Alamat</th><th>Telepon</th><th>Status</th><th></th></tr></thead>
        <tbody>${list.map(p=>`
          <tr>
            <td><strong>${esc(p.nama)}</strong>${p.npwp?`<div class="muted-text small">NPWP: ${esc(p.npwp)}</div>`:''}</td>
            <td>${p.tipe && p.tipe!=='Umum' ? `<span class="badge tone-info">${esc(p.tipe)}</span>` : '<span class="muted-text">Umum</span>'}</td>
            <td>${esc(p.alamat||'-')}</td>
            <td>${esc(p.telepon||'-')}</td>
            <td>${p.aktif!==false ? '<span class="badge tone-success">Aktif</span>' : '<span class="badge tone-muted">Nonaktif</span>'}</td>
            <td class="rowactions">
              <button class="iconbtn" data-action="edit-pelanggan" data-id="${p.id}" title="Edit">${ic('edit')}</button>
              <button class="iconbtn" data-action="toggle-pelanggan" data-id="${p.id}" data-cur="${p.aktif!==false?'1':'0'}" title="${p.aktif!==false?'Nonaktifkan':'Aktifkan kembali'}">${p.aktif!==false?ic('ban'):ic('check')}</button>
            </td>
          </tr>`).join('')}
        </tbody>
      </table></div>`}
    </div>
  `;
}

function openPelangganModal(existingId){
  const existing = existingId ? App.pelangganList.find(p=>p.id===existingId) : null;
  openModal(`
    <h3>${existing ? 'Edit Pelanggan' : 'Pelanggan Baru'}</h3>
    <div class="field field-full"><label>Nama</label><input type="text" id="m_p_nama" value="${esc(existing?.nama||'')}" placeholder="Nama pelanggan / perusahaan"></div>
    <div class="field field-full"><label>Alamat</label><input type="text" id="m_p_alamat" value="${esc(existing?.alamat||'')}"></div>
    <div class="field"><label>Telepon</label><input type="text" id="m_p_telepon" value="${esc(existing?.telepon||'')}"></div>
    <div class="field"><label>NPWP (opsional)</label><input type="text" id="m_p_npwp" value="${esc(existing?.npwp||'')}"></div>
    <div class="field"><label>Tipe pelanggan</label><select id="m_p_tipe">${(D.TIPE_PELANGGAN||['Umum']).map(t=>`<option ${((existing&&existing.tipe)||'Umum')===t?'selected':''}>${esc(t)}</option>`).join('')}</select></div>
    <div class="field field-full"><label>Catatan</label><textarea id="m_p_catatan" rows="2">${esc(existing?.catatan||'')}</textarea></div>
    <div class="modal-actions">
      <button class="btn btn-ghost" data-action="close-modal">Batal</button>
      <button class="btn btn-primary" data-action="save-pelanggan" data-id="${existing?existing.id:''}" type="button">Simpan</button>
    </div>
  `);
}

function openQuickPelangganModal(){
  openModal(`
    <h3>Pelanggan Baru</h3>
    <div class="field field-full"><label>Nama</label><input type="text" id="m_p_nama" placeholder="Nama pelanggan / perusahaan"></div>
    <div class="field field-full"><label>Alamat</label><input type="text" id="m_p_alamat"></div>
    <div class="field"><label>Telepon</label><input type="text" id="m_p_telepon"></div>
    <div class="field"><label>NPWP (opsional)</label><input type="text" id="m_p_npwp"></div>
    <div class="field"><label>Tipe pelanggan</label><select id="m_p_tipe">${(D.TIPE_PELANGGAN||['Umum']).map(t=>`<option>${esc(t)}</option>`).join('')}</select></div>
    <div class="modal-actions">
      <button class="btn btn-ghost" data-action="close-modal">Batal</button>
      <button class="btn btn-primary" data-action="save-pelanggan" data-id="" data-quick="1" type="button">Simpan &amp; Pilih</button>
    </div>
  `);
}

async function savePelanggan(id, quick){
  const val = elId => (document.getElementById(elId)||{}).value || '';
  const nama = val('m_p_nama').trim();
  if(!nama){ D.showToast('Nama pelanggan wajib diisi.', 'err'); return; }
  const body = {nama, alamat:val('m_p_alamat'), telepon:val('m_p_telepon'), npwp:val('m_p_npwp'), catatan:val('m_p_catatan'), tipe:val('m_p_tipe') || 'Umum', aktif:true};
  try{
    let refId = id;
    if(id){
      await App.claudeDb.collection('pelanggan').doc(id).update(body);
    } else {
      body.createdAt = new Date().toISOString();
      const ref = await App.claudeDb.collection('pelanggan').add(body);
      refId = ref.id;
    }
    closeModal();
    D.showToast('Pelanggan disimpan.', 'ok');
    if(quick){
      const sel = document.getElementById('f_pelangganId');
      if(sel){
        if(!sel.querySelector(`option[value="${refId}"]`)){
          const opt = document.createElement('option'); opt.value = refId; opt.textContent = nama; sel.appendChild(opt);
        }
        sel.value = refId;
      }
    } else {
      D.renderAll(true);
    }
  }catch(e){ console.error(e); D.showToast('Gagal menyimpan pelanggan.', 'err'); }
}

async function togglePelangganAktif(id, curActive){
  try{
    await App.claudeDb.collection('pelanggan').doc(id).update({aktif: !curActive});
    D.showToast(curActive ? 'Pelanggan dinonaktifkan.' : 'Pelanggan diaktifkan kembali.', 'ok');
  }catch(e){ D.showToast('Gagal mengubah status pelanggan.', 'err'); }
}

/* ============================== PENERBIT MODULE ============================== */

function renderPenerbitModule(){
  const list = App.penerbitList.slice().sort((a,b)=> (a.nama||'').localeCompare(b.nama||'', 'id'));
  return `
    <div class="panel">
      <div class="panel-head"><div class="flex-spacer"></div>
        <button class="btn btn-primary" data-action="new-penerbit">${ic('plus')} Tambah Profil</button>
      </div>
      ${list.length===0 ? emptyBlock('building','Belum ada Profil Penerbit. Tambahkan minimal satu agar dokumen bisa dibuat.') : `
      <div class="tablewrap"><table class="doctable">
        <thead><tr><th></th><th>Nama Usaha</th><th>Alamat</th><th>Telepon</th><th>Status</th><th></th></tr></thead>
        <tbody>${list.map(p=>`
          <tr>
            <td class="logocell">${p.logoUrl ? `<img src="${p.logoUrl}" alt="">` : ic('building')}</td>
            <td><strong>${esc(p.nama)}</strong>${p.rekening?`<div class="muted-text small">${esc(p.rekening)}</div>`:''}</td>
            <td>${esc(p.alamat||'-')}</td>
            <td>${esc(p.telepon||'-')}</td>
            <td>${p.aktif!==false ? '<span class="badge tone-success">Aktif</span>' : '<span class="badge tone-muted">Nonaktif</span>'}</td>
            <td class="rowactions">
              <button class="iconbtn" data-action="edit-penerbit" data-id="${p.id}" title="Edit">${ic('edit')}</button>
              <button class="iconbtn" data-action="toggle-penerbit" data-id="${p.id}" data-cur="${p.aktif!==false?'1':'0'}" title="${p.aktif!==false?'Nonaktifkan':'Aktifkan kembali'}">${p.aktif!==false?ic('ban'):ic('check')}</button>
            </td>
          </tr>`).join('')}
        </tbody>
      </table></div>`}
    </div>
  `;
}

function openPenerbitModal(existingId){
  const existing = existingId ? App.penerbitList.find(p=>p.id===existingId) : null;
  openModal(`
    <h3>${existing ? 'Edit Profil Penerbit' : 'Profil Penerbit Baru'}</h3>
    <div class="field field-full"><label>Nama Usaha</label><input type="text" id="m_pen_nama" value="${esc(existing?.nama||'')}" placeholder="Contoh: Olelaa Wallsticker"></div>
    <div class="field field-full"><label>Alamat</label><input type="text" id="m_pen_alamat" value="${esc(existing?.alamat||'')}"></div>
    <div class="field"><label>Telepon</label><input type="text" id="m_pen_telepon" value="${esc(existing?.telepon||'')}"></div>
    <div class="field"><label>Rekening Bank</label><input type="text" id="m_pen_rekening" value="${esc(existing?.rekening||'')}" placeholder="Bank, no. rekening, a.n."></div>
    <div class="field field-full"><label>Keterangan usaha (di bawah nama, kop surat)</label><input type="text" id="m_pen_tagline" value="${esc(existing?.tagline||'')}" placeholder="Contoh: Pusat Dekorasi Rumah"></div>
    <div class="field"><label>Email</label><input type="text" id="m_pen_email" value="${esc(existing?.email||'')}" placeholder="Opsional"></div>
    <div class="field"><label>Kota (untuk tanggal surat)</label><input type="text" id="m_pen_kota" value="${esc(existing?.kota||'')}" placeholder="Contoh: Pasuruan"></div>
    <div class="field field-full"><label>Nama penanda tangan (di bawah &quot;Hormat kami&quot;, untuk Penawaran, Invoice &amp; Surat Jalan)</label><input type="text" id="m_pen_ttd" value="${esc(existing?.penandatangan||'')}" placeholder="Contoh: Irfan Hidayatulloh"></div>
    <div class="field field-full">
      <label>Gambar tanda tangan / stempel (opsional)</label>
      <input type="hidden" id="m_pen_ttdUrl" value="${esc(existing?.ttdUrl||'')}">
      <div id="m_pen_ttdPreview" class="logo-preview ttd-preview">${existing?.ttdUrl ? `<img src="${existing.ttdUrl}" alt="Tanda tangan">` : '<span class="muted-text small">Belum ada gambar tanda tangan</span>'}</div>
      <input type="file" id="m_pen_ttdFile" accept="image/png,image/jpeg,image/webp">
      <p class="muted-text small">Foto/scan tanda tangan di kertas putih (paling bagus PNG latar transparan). Ditempel di atas nama pada kolom &quot;Hormat kami&quot; di semua cetak.${existing?.ttdUrl ? ' <button class="btn btn-ghost btn-sm" data-action="hapus-ttd" type="button">Hapus gambar</button>' : ''}</p>
    </div>
    <div class="field field-full"><label>Teks Footer Cetak (opsional)</label><input type="text" id="m_pen_footer" value="${esc(existing?.footer||'')}"></div>
    <div class="field field-full">
      <label>Logo (opsional)</label>
      <input type="hidden" id="m_pen_logoAssetId" value="${esc(existing?.logoAssetId||'')}">
      <input type="hidden" id="m_pen_logoUrl" value="${esc(existing?.logoUrl||'')}">
      <div id="m_pen_logoPreview" class="logo-preview">${existing?.logoUrl ? `<img src="${existing.logoUrl}" alt="">` : '<span class="muted-text small">Belum ada logo</span>'}</div>
      <input type="file" id="m_pen_logoFile" accept="image/png,image/jpeg,image/webp,image/svg+xml">
    </div>
    <div class="modal-actions">
      <button class="btn btn-ghost" data-action="close-modal">Batal</button>
      <button class="btn btn-primary" data-action="save-penerbit" data-id="${existing?existing.id:''}" type="button">Simpan</button>
    </div>
  `);
}

async function handleTtdFileChange(fileInput){
  if(!App.claudeAssets){ D.showToast('Upload tanda tangan tidak tersedia di tampilan ini.', 'err'); return; }
  const file = fileInput.files && fileInput.files[0];
  if(!file) return;
  const preview = document.getElementById('m_pen_ttdPreview');
  if(preview) preview.innerHTML = '<span class="muted-text small">Mengunggah...</span>';
  try{
    const res = await App.claudeAssets.upload(file, 420);
    const hiddenUrl = document.getElementById('m_pen_ttdUrl');
    if(hiddenUrl) hiddenUrl.value = res.url;
    if(preview) preview.innerHTML = `<img src="${res.url}" alt="Tanda tangan">`;
  }catch(e){
    console.error(e);
    if(preview) preview.innerHTML = '<span class="muted-text small">Gagal mengunggah tanda tangan.</span>';
    D.showToast('Gagal mengunggah tanda tangan.', 'err');
  }
}

function hapusTtdDiModal(){
  const hiddenUrl = document.getElementById('m_pen_ttdUrl');
  if(hiddenUrl) hiddenUrl.value = '';
  const preview = document.getElementById('m_pen_ttdPreview');
  if(preview) preview.innerHTML = '<span class="muted-text small">Gambar dihapus (klik Simpan).</span>';
}

/* Gambar tanda tangan untuk cetak: dari snapshot dokumen, atau profil penerbit terbaru (dokumen lama). */
async function muatTtd(p, jenis){
  if(App.settings.tampilkanTtd === false) return null;
  if(jenis && (App.settings.ttdPer||{})[jenis] === false) return null;
  const kini = (App.penerbitList||[]).find(x => x.id === (p && p.id)) || {};
  const url = (p && p.ttdUrl) || kini.ttdUrl || null;
  if(!url) return null;
  try{ return await assetUrlToDataUrl(url); }catch(e){ return null; }
}

/* Tempel gambar tanda tangan berdiri di atas garis (bottomY), kotak maks maxW x maxH mm, rasio asli. */
function gambarTtd(pdf, data, cx, bottomY, maxW, maxH){
  if(!data) return;
  let w = maxW, h = maxH;
  try{ const pr = pdf.getImageProperties(data); const r = pr.width / pr.height; h = maxH; w = h*r; if(w > maxW){ w = maxW; h = w / r; } }catch(e){}
  try{ pdf.addImage(data, cx - w/2, bottomY - h, w, h); }catch(e){ /* gambar tidak bisa dipakai, lewati */ }
}

async function handleLogoFileChange(fileInput){
  if(!App.claudeAssets){ D.showToast('Upload logo tidak tersedia di tampilan ini.', 'err'); return; }
  const file = fileInput.files && fileInput.files[0];
  if(!file) return;
  const preview = document.getElementById('m_pen_logoPreview');
  if(preview) preview.innerHTML = '<span class="muted-text small">Mengunggah...</span>';
  try{
    const res = await App.claudeAssets.upload(file);
    const hidden = document.getElementById('m_pen_logoAssetId');
    if(hidden) hidden.value = res.id;
    const hiddenUrl = document.getElementById('m_pen_logoUrl');
    if(hiddenUrl) hiddenUrl.value = res.url;
    if(preview) preview.innerHTML = `<img src="${res.url}" alt="">`;
  }catch(e){
    console.error(e);
    if(preview) preview.innerHTML = '<span class="muted-text small">Gagal mengunggah logo.</span>';
    D.showToast('Gagal mengunggah logo.', 'err');
  }
}

async function savePenerbit(id){
  const val = elId => (document.getElementById(elId)||{}).value || '';
  const nama = val('m_pen_nama').trim();
  if(!nama){ D.showToast('Nama usaha wajib diisi.', 'err'); return; }
  const body = {
    nama, alamat:val('m_pen_alamat'), telepon:val('m_pen_telepon'), rekening:val('m_pen_rekening'),
    footer:val('m_pen_footer'), tagline:val('m_pen_tagline').trim(), email:val('m_pen_email').trim(), kota:val('m_pen_kota').trim(), penandatangan:val('m_pen_ttd').trim(), ttdUrl: val('m_pen_ttdUrl') || null, logoAssetId: val('m_pen_logoAssetId') || null, logoUrl: val('m_pen_logoUrl') || null, aktif:true,
  };
  try{
    if(id){ await App.claudeDb.collection('penerbit').doc(id).update(body); }
    else { body.createdAt = new Date().toISOString(); await App.claudeDb.collection('penerbit').add(body); }
    closeModal();
    D.showToast('Profil penerbit disimpan.', 'ok');
    D.renderAll(true);
  }catch(e){ console.error(e); D.showToast('Gagal menyimpan profil penerbit.', 'err'); }
}

async function togglePenerbitAktif(id, curActive){
  try{
    await App.claudeDb.collection('penerbit').doc(id).update({aktif: !curActive});
    D.showToast(curActive ? 'Profil dinonaktifkan.' : 'Profil diaktifkan kembali.', 'ok');
  }catch(e){ D.showToast('Gagal mengubah status profil.', 'err'); }
}

/* ============================== PENGATURAN MODULE ============================== */

function marginBlock(typeKey, label){
  const m = (App.settings.margin||{})[typeKey] || {top:15,right:15,bottom:15,left:15,ukuran:'a4'};
  return `
    <div class="margin-block">
      <h5>${esc(label)}</h5>
      <div class="margin-grid">
        <label>Atas (mm)<input type="number" id="s_margin_${typeKey}_top" min="5" max="40" value="${m.top}"></label>
        <label>Bawah (mm)<input type="number" id="s_margin_${typeKey}_bottom" min="5" max="40" value="${m.bottom}"></label>
        <label>Kiri (mm)<input type="number" id="s_margin_${typeKey}_left" min="5" max="40" value="${m.left}"></label>
        <label>Kanan (mm)<input type="number" id="s_margin_${typeKey}_right" min="5" max="40" value="${m.right}"></label>
        <label>Ukuran Kertas
          <select id="s_margin_${typeKey}_ukuran">
            <option value="a4" ${m.ukuran==='a4'?'selected':''}>A4 (default)</option>
            <option value="a5" ${m.ukuran==='a5'?'selected':''}>A5</option>
            <option value="cf" ${m.ukuran==='cf'?'selected':''}>Kertas sambung 9,5 x 11 inci (dot matrix)</option>
          </select>
        </label>
      </div>
    </div>
  `;
}

function renderPengaturanModule(){
  const s = App.settings;
  return `
    <div class="panel settingspanel">
      <h3 class="section-title">Pajak</h3>
      <div class="formgrid">
        <label class="chk field-full"><input type="checkbox" id="s_ppnAktif" ${s.ppnAktif?'checked':''}> Aktifkan PPN pada dokumen</label>
        <div class="field"><label>Tarif PPN (%)</label><input type="number" id="s_ppnPersen" min="0" max="100" value="${s.ppnPersen}"></div>
      </div>

      <h3 class="section-title">Format Nomor Dokumen</h3>
      <div class="formgrid">
        <div class="field"><label>Prefiks Penawaran Harga</label><input type="text" id="s_prefix_penawaran" value="${esc(s.prefix.penawaran)}"></div>
        <div class="field"><label>Prefiks Invoice</label><input type="text" id="s_prefix_invoice" value="${esc(s.prefix.invoice)}"></div>
        <div class="field"><label>Prefiks Surat Jalan</label><input type="text" id="s_prefix_suratjalan" value="${esc(s.prefix.suratjalan)}"></div>
        <div class="field"><label>Masa Berlaku Default Penawaran (hari)</label><input type="number" id="s_masaBerlakuHariDefault" min="1" value="${s.masaBerlakuHariDefault}"></div>
      </div>
      <p class="muted-text small">Contoh hasil: ${esc(s.prefix.penawaran)}/2026/10/0001 &middot; ${esc(s.prefix.invoice)}/2026/10/0001 &middot; ${esc(s.prefix.suratjalan)}/2026/10/0001</p>

      <h3 class="section-title">Margin Cetak (per jenis dokumen)</h3>
      <div class="margin-blocks">
        ${marginBlock('penawaran','Penawaran Harga')}
        ${marginBlock('invoice','Invoice')}
        ${marginBlock('suratjalan','Surat Jalan')}
      </div>
      <label class="chk"><input type="checkbox" id="s_tampilkanLogo" ${s.tampilkanLogo?'checked':''}> Tampilkan logo penerbit pada cetak/PDF</label>
      <div class="field field-full"><label>Gambar tanda tangan / stempel pada cetak (gambar diatur di Profil Penerbit)</label>
        <div style="display:flex;flex-wrap:wrap;gap:6px 18px">
          <label class="chk"><input type="checkbox" id="s_ttd_penawaran" ${s.tampilkanTtd!==false && (s.ttdPer||{}).penawaran!==false?'checked':''}> Penawaran Harga</label>
          <label class="chk"><input type="checkbox" id="s_ttd_invoice" ${s.tampilkanTtd!==false && (s.ttdPer||{}).invoice!==false?'checked':''}> Invoice</label>
          <label class="chk"><input type="checkbox" id="s_ttd_suratjalan" ${s.tampilkanTtd!==false && (s.ttdPer||{}).suratjalan!==false?'checked':''}> Surat Jalan</label>
        </div>
      </div>

      <h3 class="section-title">Syarat &amp; Ketentuan Default (Penawaran Harga)</h3>
      <div class="field field-full"><textarea id="s_sk" rows="5">${esc(s.skDefault)}</textarea></div>

      <h3 class="section-title">Backup Data</h3>
      <p class="muted-text">Unduh semua data (Penawaran, Invoice, Surat Jalan, rincian barang, pembayaran, riwayat, pelanggan, profil penerbit) dalam satu file Excel. Disarankan dilakukan rutin, misalnya tiap akhir bulan.</p>
      <div class="formactions" style="justify-content:flex-start">
        <button class="btn btn-ghost" data-action="export-all" type="button">${ic('download')} Export Semua Data (Excel)</button>
      </div>

      <div class="formactions">
        <button class="btn btn-ghost" data-action="copy-connection" type="button">Salin Kode Koneksi (untuk staf)</button>
        <button class="btn btn-ghost" data-action="reset-connection" type="button">Ganti Koneksi Firebase</button>
        <button class="btn btn-primary" data-action="save-settings" type="button">Simpan Pengaturan</button>
      </div>
    </div>
  `;
}

async function saveSettings(){
  const val = id => { const el = document.getElementById(id); return el ? el.value : ''; };
  const chk = id => { const el = document.getElementById(id); return el ? el.checked : false; };
  const next = D.deepMerge(App.settings, {
    ppnAktif: chk('s_ppnAktif'),
    ppnPersen: toNum(val('s_ppnPersen')),
    prefix: {
      penawaran: val('s_prefix_penawaran') || 'PH',
      invoice: val('s_prefix_invoice') || 'INV',
      suratjalan: val('s_prefix_suratjalan') || 'SJ',
    },
    masaBerlakuHariDefault: toNum(val('s_masaBerlakuHariDefault')) || 7,
    tampilkanLogo: chk('s_tampilkanLogo'),
    tampilkanTtd: true,
    ttdPer: { penawaran: chk('s_ttd_penawaran'), invoice: chk('s_ttd_invoice'), suratjalan: chk('s_ttd_suratjalan') },
    skDefault: val('s_sk'),
    margin: {
      penawaran: {top:toNum(val('s_margin_penawaran_top'))||15, bottom:toNum(val('s_margin_penawaran_bottom'))||15, left:toNum(val('s_margin_penawaran_left'))||15, right:toNum(val('s_margin_penawaran_right'))||15, ukuran: val('s_margin_penawaran_ukuran')||'a4'},
      invoice: {top:toNum(val('s_margin_invoice_top'))||15, bottom:toNum(val('s_margin_invoice_bottom'))||15, left:toNum(val('s_margin_invoice_left'))||15, right:toNum(val('s_margin_invoice_right'))||15, ukuran: val('s_margin_invoice_ukuran')||'a4'},
      suratjalan: {top:toNum(val('s_margin_suratjalan_top'))||15, bottom:toNum(val('s_margin_suratjalan_bottom'))||15, left:toNum(val('s_margin_suratjalan_left'))||15, right:toNum(val('s_margin_suratjalan_right'))||15, ukuran: val('s_margin_suratjalan_ukuran')||'a4'},
    },
  });
  try{
    await App.claudeDb.doc('settings/general').set(next);
    D.showToast('Pengaturan disimpan.', 'ok');
  }catch(e){ console.error(e); D.showToast('Gagal menyimpan pengaturan.', 'err'); }
}

/* ============================== UJI CETAK MODULE ============================== */

function renderUjiCetakModule(){
  const type = App._ujiCetakType && DOC_TYPES[App._ujiCetakType] ? App._ujiCetakType : 'penawaran';
  App._ujiCetakType = type;
  const m = (App.settings.margin||{})[type] || {top:15,right:15,bottom:15,left:15,ukuran:'a4'};
  const dims = m.ukuran==='a5' ? {w:148,h:210} : m.ukuran==='cf' ? {w:241.3,h:279.4} : {w:210,h:297};
  const scale = 1.15;
  return `
    <div class="panel">
      <div class="panel-head">
        <label class="field" style="max-width:240px;margin:0"><span>Margin untuk jenis dokumen</span>
          <select id="ujiCetakType" data-action="uji-type">
            ${Object.keys(DOC_TYPES).map(k=>`<option value="${k}" ${type===k?'selected':''}>${esc(DOC_TYPES[k].label)}</option>`).join('')}
          </select>
        </label>
        <div class="flex-spacer"></div>
        <button class="btn btn-primary" data-action="download-ujicetak-pdf" data-type="${type}">${ic('pdf')} Unduh PDF Uji Cetak</button>
      </div>
      <p class="muted-text">Cetak PDF ini di printer Epson LX-310 dengan kertas A4 lembar potong. Ukur jarak kotak tebal ke tepi kertas asli — kalau bergeser, sesuaikan margin di halaman Pengaturan untuk jenis dokumen ini, lalu uji cetak ulang.</p>
      <div class="ujicetak-preview-wrap">
        <div class="ujicetak-sheet" style="width:${dims.w*scale}px;height:${dims.h*scale}px;background-size:${10*scale}px ${10*scale}px">
          <div class="ujicetak-marginbox" style="top:${m.top*scale}px;left:${m.left*scale}px;right:${m.right*scale}px;bottom:${m.bottom*scale}px"></div>
          <div class="ujicetak-caption">${dims.w}&times;${dims.h} mm &middot; margin ${m.top}/${m.right}/${m.bottom}/${m.left} mm (atas/kanan/bawah/kiri)</div>
        </div>
      </div>
      <div class="printnote">
        <h4>Soal cetak langsung ke Epson LX-310</h4>
        <p>Aplikasi ini berdiri sendiri (tidak tersambung ke OlelaaKeuangan/OlelaaGudang), jadi jalur cetak yang tersedia adalah <strong>Unduh PDF</strong> lalu dicetak lewat dialog cetak Windows biasa memakai driver LX-310. Hasilnya dicetak sebagai gambar, sedikit lebih lambat dan kurang tajam di dot matrix dibanding mode teks ESC/P asli. Mode teks langsung (ESC/P) butuh aplikasi yang punya akses langsung ke port printer di Windows &mdash; ini bisa ditambahkan belakangan sebagai pengembangan lanjutan khusus untuk versi desktop.</p>
      </div>
    </div>
  `;
}

/* ============================== SETUP SCREEN ============================== */

async function saveSetupScreen(){
  const val = elId => (document.getElementById(elId)||{}).value?.trim() || '';
  const cfg = {
    apiKey: val('su_apiKey'),
    authDomain: val('su_authDomain'),
    projectId: val('su_projectId'),
    storageBucket: val('su_storageBucket'),
    messagingSenderId: val('su_messagingSenderId'),
    appId: val('su_appId'),
  };
  const name = val('su_name');
  if(!cfg.apiKey || !cfg.authDomain || !cfg.projectId || !cfg.appId){
    D.showToast('Isi minimal apiKey, authDomain, projectId, dan appId.', 'err');
    return;
  }
  if(!window.__dpoFirebase){
    D.showToast('Modul Firebase belum termuat, coba muat ulang halaman.', 'err');
    return;
  }
  window.__dpoFirebase.saveConfig(cfg);
  if(name) window.__dpoFirebase.saveName(name);
  App.setupError = null;
  D.showToast('Konfigurasi disimpan, menyambungkan...', 'ok');
  location.reload();
}

/* ============================== PDF GENERATION ============================== */

async function assetUrlToDataUrl(url){
  const res = await fetch(url);
  if(!res.ok) throw new Error('asset fetch failed');
  const blob = await res.blob();
  return await new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = ()=>resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  }).then(u => modeDotMatrix() ? logoHitamPutih(u) : u);
}
/* Mode dot matrix: logo diubah jadi hitam-putih murni (tanpa abu-abu/warna), ukurannya pas untuk printer jarum.
   Abu-abu & warna pada logo dicetak printer dot matrix sebagai titik-titik acak, jadi kelihatan buram. */
async function logoHitamPutih(dataUrl){
  try{
    const im = new Image(); im.src = dataUrl; await im.decode();
    const skala = Math.min(1, 360 / Math.max(im.naturalWidth, im.naturalHeight));
    const w = Math.max(1, Math.round(im.naturalWidth * skala)), h = Math.max(1, Math.round(im.naturalHeight * skala));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h);
    cx.imageSmoothingQuality = 'high'; cx.drawImage(im, 0, 0, w, h);
    const d = cx.getImageData(0, 0, w, h), a = d.data, n = w * h, lum = new Uint8Array(n), hist = new Array(256).fill(0);
    for(let i = 0; i < n; i++){ const v = Math.round(a[i*4]*0.299 + a[i*4+1]*0.587 + a[i*4+2]*0.114); lum[i] = v; hist[v]++; }
    // batas hitam/putih dipilih otomatis (metode Otsu), supaya logo berwarna terang pun tetap tercetak
    let total = 0; for(let t = 0; t < 256; t++) total += t * hist[t];
    let wB = 0, sumB = 0, best = 0, batas = 128;
    for(let t = 0; t < 256; t++){
      wB += hist[t]; if(!wB) continue; const wF = n - wB; if(!wF) break;
      sumB += t * hist[t]; const mB = sumB / wB, mF = (total - sumB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
      if(v > best){ best = v; batas = t; }
    }
    if(batas > 235) batas = 200;   // logo hampir putih semua: jangan sampai hilang
    for(let i = 0; i < n; i++){ const v = lum[i] <= batas ? 0 : 255; a[i*4] = a[i*4+1] = a[i*4+2] = v; a[i*4+3] = 255; }
    cx.putImageData(d, 0, 0);
    return c.toDataURL('image/png');
  }catch(e){ return dataUrl; }
}

// ukuran kertas: A4, A5, atau kertas sambung dot matrix 9,5 x 11 inci (241,3 x 279,4 mm)
function formatKertas(u){ return u==='a5' ? 'a5' : u==='cf' ? [241.3, 279.4] : 'a4'; }
function pdfLibsReady(){ return !!(window.jspdf && window.jspdf.jsPDF); }

/* Mode printer dot matrix (mis. Epson LX-310), disimpan per komputer.
   Huruf hitam pekat & tegak (tanpa miring), tanpa arsiran abu-abu, garis lebih tebal, huruf minimal 8pt.
   Dot matrix mencetak dengan jarum, huruf tipis & abu-abu jadi putus-putus/buram. */
function modeDotMatrix(){ try{ return localStorage.getItem('dpo_dotmatrix') === '1'; }catch(e){ return false; } }
function dmPdf(pdf){
  if(!modeDotMatrix()) return pdf;
  const asli = { setFont: pdf.setFont, setFontSize: pdf.setFontSize, setLineWidth: pdf.setLineWidth, setFillColor: pdf.setFillColor, setTextColor: pdf.setTextColor, setDrawColor: pdf.setDrawColor };
  // huruf miring susah dibaca di dot matrix, jadi dibuat tegak; tebal/normal tetap seperti aslinya
  pdf.setFont = function(nama, gaya, ...r){ const g = /bold/i.test(gaya || '') ? 'bold' : 'normal'; return asli.setFont.call(this, nama, g, ...r); };
  pdf.setFontSize = function(n, ...r){ return asli.setFontSize.call(this, Math.max(Number(n) || 0, 8), ...r); };
  pdf.setLineWidth = function(w){ return asli.setLineWidth.call(this, Math.max(Number(w) || 0, 0.35)); };
  pdf.setFillColor = function(){ return asli.setFillColor.call(this, 255); };
  pdf.setTextColor = function(){ return asli.setTextColor.call(this, 0); };
  pdf.setDrawColor = function(){ return asli.setDrawColor.call(this, 0); };
  pdf.setLineWidth(0.35);
  return pdf;
}

async function downloadBlob(filename, blob){
  if(App._cetak && D.cetakBlob){ App._cetak = false; return D.cetakBlob(blob, filename); }
  if(App._lihat && D.lihatBlob){ App._lihat = false; return D.lihatBlob(blob, filename); }
  if(!App.claudeDownloads){ D.showToast('Fitur unduh tidak tersedia di tampilan ini.', 'err'); return; }
  try{
    await App.claudeDownloads.save({filename, data: blob});
    D.showToast('PDF siap diunduh.', 'ok');
  }catch(e){
    if(!(e && e.code==='declined')){ console.error(e); D.showToast('Gagal mengunduh PDF.', 'err'); }
  }
}

async function generateDocPdf(typeKey, id){
  const d = D.getDraftDoc(typeKey, id);
  if(!d){ D.showToast('Dokumen tidak ditemukan.', 'err'); return; }
  if(!pdfLibsReady()){ D.showToast('Pustaka PDF belum siap, coba lagi sebentar.', 'err'); return; }
  if(typeKey==='suratjalan'){
    const k = d.kategoriSJ || 'faktur';
    return k==='nota' ? generateNotaJualPdf(d) : generateFakturMenyusulPdf(d, k!=='resmi');
  }
  if(typeKey==='invoice' || typeKey==='penawaran') return generateKotakPdf(typeKey, d);
  const cfg = DOC_TYPES[typeKey];
  const marginSet = (App.settings.margin||{})[typeKey] || {top:15,right:15,bottom:15,left:15,ukuran:'a4'};
  const format = formatKertas(marginSet.ukuran);
  const { jsPDF } = window.jspdf;
  const pdf = dmPdf(new jsPDF({unit:'mm', format, orientation:'portrait'}));
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const left = marginSet.left, right = marginSet.right, top = marginSet.top, bottom = marginSet.bottom;
  const contentW = pageW - left - right;
  pdf.setTextColor(0); pdf.setDrawColor(0);

  const penerbit = D.penerbitDok(d);
  const pelanggan = d.pelangganSnapshot || {};
  let y = top;
  let textX = left;

  if(App.settings.tampilkanLogo && penerbit.logoUrl){
    try{
      const dataUrl = await assetUrlToDataUrl(penerbit.logoUrl);
      // Pertahankan rasio asli logo, muat di kotak maks 28 x 16 mm.
      let lw = 16, lh = 16;
      try{ const pr = pdf.getImageProperties(dataUrl); const r = pr.width / pr.height; if(r >= 1){ lw = Math.min(28, 16*r); lh = lw / r; } else { lh = 16; lw = 16*r; } }catch(e){}
      pdf.addImage(dataUrl, left, y-2, lw, lh);
      textX = left + lw + 4;
    }catch(e){ /* skip logo silently */ }
  }

  pdf.setFont('helvetica','bold'); pdf.setFontSize(13);
  pdf.text(penerbit.nama || '(Profil penerbit belum diisi)', textX, y+4);
  let afterKopY = y + 9;
  if(penerbit.tagline){ pdf.setFont('helvetica','bold'); pdf.setFontSize(9); pdf.text(penerbit.tagline, textX, afterKopY); afterKopY += 4.5; }
  pdf.setFont('helvetica','normal'); pdf.setFontSize(9);
  const alamatLines = penerbit.alamat ? pdf.splitTextToSize(penerbit.alamat, contentW*0.55) : [];
  if(alamatLines.length){ pdf.text(alamatLines, textX, afterKopY); afterKopY += alamatLines.length*4; }
  const kontak = [penerbit.telepon && 'Telp: '+penerbit.telepon, penerbit.email && 'Email: '+penerbit.email].filter(Boolean).join('   ');
  if(kontak){ pdf.text(kontak, textX, afterKopY); afterKopY += 4.5; }
  if(typeKey==='invoice' && penerbit.rekening){ pdf.text('Rek: '+penerbit.rekening, textX, afterKopY); afterKopY += 4.5; }

  pdf.setFont('helvetica','bold'); pdf.setFontSize(13);
  pdf.text(cfg.label.toUpperCase(), left+contentW, y+4, {align:'right'});
  pdf.setFont('helvetica','normal'); pdf.setFontSize(9);
  pdf.text(d.nomor || '-', left+contentW, y+9, {align:'right'});
  pdf.text('Tanggal: '+fmtTanggalIndo(d.tanggal), left+contentW, y+13.5, {align:'right'});
  if(typeKey==='invoice') pdf.text('Jatuh Tempo: '+fmtTanggalIndo(d.jatuhTempo), left+contentW, y+18, {align:'right'});
  if(typeKey==='penawaran') pdf.text('Berlaku s.d.: '+fmtTanggalIndo(d.masaBerlakuSampai), left+contentW, y+18, {align:'right'});
  if(d.noPO){ const poY = (typeKey==='invoice'||typeKey==='penawaran') ? y+22.5 : y+18; pdf.setFont('helvetica','bold'); pdf.text('No. PO: '+d.noPO, left+contentW, poY, {align:'right'}); pdf.setFont('helvetica','normal'); afterKopY = Math.max(afterKopY, poY - 18 + 22); }

  y = Math.max(afterKopY, y+22) + 3;
  pdf.setLineWidth(0.4); pdf.line(left, y, left+contentW, y); y += 6;

  pdf.setFont('helvetica','bold'); pdf.setFontSize(9.5);
  const pihakLabel = typeKey==='suratjalan' ? 'Dikirim kepada' : (typeKey==='penawaran' ? 'Kepada Yth' : 'Ditagihkan kepada');
  pdf.text(pihakLabel+':', left, y);
  pdf.setFont('helvetica','normal'); pdf.setFontSize(9.5);
  const namaPihak = typeKey==='suratjalan' ? (d.penerima || pelanggan.nama || '-') : (d.kepada || pelanggan.nama || '-');
  pdf.text(namaPihak, left, y+5);
  const alamatPihakRaw = typeKey==='suratjalan' ? (d.penerimaAlamat || pelanggan.alamat || '') : (pelanggan.alamat || '');
  const alamatPihakLines = alamatPihakRaw ? pdf.splitTextToSize(alamatPihakRaw, contentW*0.55) : [];
  if(alamatPihakLines.length) pdf.text(alamatPihakLines, left, y+10);
  if(typeKey==='penawaran' && d.perihal){
    pdf.setFont('helvetica','bold'); pdf.text('Perihal:', left+contentW*0.6, y);
    pdf.setFont('helvetica','normal'); pdf.text(d.perihal, left+contentW*0.6+14, y);
  }
  if(typeKey==='suratjalan' && (d.ekspedisi||d.noResi||d.noKendaraan||d.namaSopir)){
    let infoY = y;
    const infoX = left+contentW*0.58;
    pdf.setFontSize(8.5);
    if(d.ekspedisi){ pdf.text('Ekspedisi: '+d.ekspedisi, infoX, infoY); infoY+=4; }
    if(d.noResi){ pdf.text('No. Resi: '+d.noResi, infoX, infoY); infoY+=4; }
    if(d.noKendaraan){ pdf.text('No. Kendaraan: '+d.noKendaraan, infoX, infoY); infoY+=4; }
    if(d.namaSopir){ pdf.text('Sopir: '+d.namaSopir, infoX, infoY); infoY+=4; }
  }
  y += 10 + alamatPihakLines.length*4 + 5;

  let head, body, columnStyles;
  if(typeKey==='suratjalan'){
    head = [['No','Nama Barang','Qty','Satuan','Keterangan']];
    body = (d.items||[]).map((it,idx)=>[String(idx+1), it.nama||'', rupiahPlain(it.qty), it.satuan||'', it.keterangan||'']);
    columnStyles = {0:{cellWidth:9},2:{cellWidth:18,halign:'right'},3:{cellWidth:20}};
  } else {
    head = [['No','Nama Barang','Qty','Satuan','Harga Satuan','Diskon','Jumlah']];
    body = (d.items||[]).map((it,idx)=>[String(idx+1), it.nama||'', rupiahPlain(it.qty), it.satuan||'', rupiahPlain(it.harga), rupiahPlain(it.diskon), rupiahPlain(computeItemJumlah(it))]);
    columnStyles = {0:{cellWidth:9},2:{cellWidth:14,halign:'right'},3:{cellWidth:16},4:{cellWidth:25,halign:'right'},5:{cellWidth:20,halign:'right'},6:{cellWidth:25,halign:'right'}};
  }
  pdf.autoTable({
    startY:y, head, body, margin:{left,right,bottom:bottom+14}, theme:'grid',
    styles:{fontSize:9, textColor:20, lineColor:0, lineWidth:0.25, cellPadding:1.8},
    headStyles:{fillColor:255, textColor:0, fontStyle:'bold', lineColor:0, lineWidth:0.35},
    columnStyles,
  });
  let afterTableY = pdf.lastAutoTable.finalY + 6;

  if(cfg.hasPrice){
    if(afterTableY > pageH - bottom - 50){ pdf.addPage(); afterTableY = top; }
    const totX = left+contentW-58;
    let ty = afterTableY;
    pdf.setFontSize(9);
    [['Subtotal', rupiah(d.subtotal)], ['Diskon Total', rupiah(d.diskonTotal)], ['Ongkir', rupiah(d.ongkir)], ['PPN', rupiah(d.ppn)]].forEach(([lab,v])=>{
      pdf.setFont('helvetica','normal'); pdf.text(lab, totX, ty); pdf.text(v, left+contentW, ty, {align:'right'}); ty += 5;
    });
    pdf.setLineWidth(0.3); pdf.line(totX, ty-2, left+contentW, ty-2);
    pdf.setFont('helvetica','bold'); pdf.setFontSize(11);
    pdf.text('TOTAL', totX, ty+2.5); pdf.text(rupiah(d.total), left+contentW, ty+2.5, {align:'right'});
    ty += 9;
    pdf.setFont('helvetica','normal'); pdf.setFontSize(8.5);
    const terLines = pdf.splitTextToSize('Terbilang: '+(d.terbilang||terbilang(d.total)), contentW);
    pdf.text(terLines, left, ty);
    afterTableY = ty + terLines.length*4 + 4;
  }

  let noteY = afterTableY;
  if(noteY > pageH - bottom - 55){ pdf.addPage(); noteY = top; }
  if(d.catatan){
    pdf.setFont('helvetica','bold'); pdf.setFontSize(8.5); pdf.text('Catatan:', left, noteY);
    pdf.setFont('helvetica','normal');
    const cLines = pdf.splitTextToSize(d.catatan, contentW);
    pdf.text(cLines, left, noteY+4);
    noteY += 4 + cLines.length*4 + 3;
  }
  if(typeKey==='penawaran' && d.sk){
    pdf.setFont('helvetica','bold'); pdf.setFontSize(8.5); pdf.text('Syarat & Ketentuan:', left, noteY);
    pdf.setFont('helvetica','normal');
    const sLines = pdf.splitTextToSize(d.sk, contentW);
    pdf.text(sLines, left, noteY+4);
    noteY += 4 + sLines.length*4 + 3;
  }

  const ttdData = typeKey==='suratjalan' ? null : await muatTtd(penerbit, typeKey);
  const ex = ttdData ? 7 : 0; // ruang tambahan untuk gambar tanda tangan yang besar
  let sigY = noteY + 14;
  if(sigY + 26 + ex > pageH - bottom){ pdf.addPage(); sigY = top + 12; }
  pdf.setFontSize(9); pdf.setFont('helvetica','normal');
  const sigCols = typeKey==='suratjalan' ? ['Pengirim','Pembawa / Sopir','Penerima'] : ['Hormat kami,', (typeKey==='penawaran'?'Menyetujui,':'Pelanggan,')];
  const colW = contentW / sigCols.length;
  sigCols.forEach((lab,i)=>{
    const cx = left + colW*i + colW/2;
    pdf.text(lab, cx, sigY, {align:'center'});
    if(i===0 && penerbit.nama && typeKey!=='suratjalan') pdf.text(penerbit.nama, cx, sigY+4.5, {align:'center'});
    if(i===0) gambarTtd(pdf, ttdData, cx, sigY+17.5+ex, 62, 19);
    pdf.line(cx-20, sigY+18+ex, cx+20, sigY+18+ex);
    const nm = (i===0 && typeKey!=='suratjalan') ? penerbit.penandatangan : '';
    if(nm){ pdf.setFont('helvetica','bold'); pdf.text(nm, cx, sigY+22+ex, {align:'center'}); pdf.setFont('helvetica','normal'); }
    else pdf.text('( ........................ )', cx, sigY+22+ex, {align:'center'});
  });

  const totalPages = pdf.internal.getNumberOfPages();
  for(let i=1;i<=totalPages;i++){
    pdf.setPage(i);
    pdf.setFontSize(8); pdf.setFont('helvetica','normal'); pdf.setTextColor(0);
    pdf.text(`Hal. ${i}/${totalPages}`, left+contentW, pageH - bottom + 8, {align:'right'});
    if(penerbit.footer) pdf.text(penerbit.footer, left, pageH - bottom + 8);
  }

  const blob = pdf.output('blob');
  const filename = (d.nomor || cfg.label).replace(/[\/\\?%*:|"<>\s]+/g,'_') + '.pdf';
  await downloadBlob(filename, blob);
}

/* Surat jalan bergaya surat resmi: kop di tengah, garis ganda, judul bergaris bawah,
   paragraf pembuka, tabel barang, lalu tanda tangan Supir (kiri) dan Hormat kami (kanan). */
async function generateSuratJalanPdf(d){
  const marginSet = (App.settings.margin||{}).suratjalan || {top:15,right:15,bottom:15,left:15,ukuran:'a4'};
  const format = formatKertas(marginSet.ukuran);
  const small = format==='a5';
  const { jsPDF } = window.jspdf;
  const pdf = dmPdf(new jsPDF({unit:'mm', format, orientation:'portrait'}));
  const pageW = pdf.internal.pageSize.getWidth(), pageH = pdf.internal.pageSize.getHeight();
  const left = marginSet.left, right = marginSet.right, top = marginSet.top, bottom = marginSet.bottom;
  const contentW = pageW - left - right, cx = left + contentW/2;
  const F = 'times', fs = (n) => small ? n*0.85 : n;
  pdf.setTextColor(0); pdf.setDrawColor(0);
  const p = D.penerbitDok(d);
  const pel = d.pelangganSnapshot || {};
  let y = top;

  // --- Kop surat ---
  let logoW = 0, logoH = 0, logo = null;
  if(App.settings.tampilkanLogo && p.logoUrl){
    try{
      logo = await assetUrlToDataUrl(p.logoUrl);
      logoH = small ? 18 : 24; logoW = logoH;
      try{ const pr = pdf.getImageProperties(logo); const r = pr.width/pr.height; if(r >= 1){ logoW = Math.min(logoH*1.6, logoH*r); logoH = logoW/r; } else { logoW = logoH*r; } }catch(e){}
    }catch(e){ logo = null; }
  }
  const kop = [];
  kop.push({t:p.nama || '(Profil penerbit belum diisi)', size:fs(20), bold:true});
  if(p.tagline) kop.push({t:p.tagline, size:fs(11), bold:true});
  if(p.alamat) pdf.setFontSize(fs(10)), pdf.splitTextToSize(p.alamat, contentW*0.62).forEach(t=>kop.push({t, size:fs(10), bold:true}));
  if(p.telepon) kop.push({t:'HP. '+p.telepon, size:fs(10), bold:true});
  if(p.email) kop.push({t:'email : '+p.email, size:fs(10), bold:true});
  const lineH = (s)=> s*0.42;
  const kopH = kop.reduce((n,k)=>n+lineH(k.size)+0.6, 0);
  const blockH = Math.max(kopH, logoH);
  if(logo) pdf.addImage(logo, left+2, y + (blockH-logoH)/2, logoW, logoH);
  const tx = logo ? cx + (logoW+4)/2 : cx;   // teks di tengah area sisa supaya tidak menabrak logo
  let ky = y + (blockH-kopH)/2;
  kop.forEach(k=>{ ky += lineH(k.size); pdf.setFont(F, k.bold?'bold':'normal'); pdf.setFontSize(k.size); pdf.text(k.t, tx, ky, {align:'center'}); ky += 0.6; });
  y += blockH + 3;
  pdf.setLineWidth(1.1); pdf.line(left, y, left+contentW, y);
  pdf.setLineWidth(0.3); pdf.line(left, y+1.4, left+contentW, y+1.4);
  y += 9;

  // --- Judul & nomor ---
  pdf.setFont(F,'bold'); pdf.setFontSize(fs(12));
  const judul = 'SURAT JALAN PENGIRIMAN BARANG';
  pdf.text(judul, cx, y, {align:'center'});
  const jw = pdf.getTextWidth(judul);
  pdf.setLineWidth(0.3); pdf.line(cx-jw/2, y+0.9, cx+jw/2, y+0.9);
  y += 5;
  pdf.setFont(F,'normal'); pdf.setFontSize(fs(11));
  pdf.text('Nomor : '+(d.nomor||'-'), cx, y, {align:'center'});
  if(d.noPO){ y += 5; pdf.text('No. PO : '+d.noPO, cx, y, {align:'center'}); }
  y += 9;
  pdf.text(((p.kota ? p.kota+', ' : '') + fmtTanggalIndo(d.tanggal)), left+contentW, y, {align:'right'});
  y += 9;

  // --- Penerima ---
  const nama = d.penerima || pel.nama || '-';
  const alamat = d.penerimaAlamat || pel.alamat || '';
  const telp = d.penerimaTelepon || pel.telepon || '';
  pdf.text('Kepada Yth.', left, y); y += 5;
  pdf.text(nama, left, y); y += 5;
  if(alamat){ const al = pdf.splitTextToSize('Di '+alamat, contentW*0.65); pdf.text(al, left, y); y += al.length*5; }
  if(telp){ pdf.text('Telp. '+telp, left, y); y += 5; }
  y += 5;
  pdf.text('Dengan hormat,', left, y); y += 10;
  const pembuka = pdf.splitTextToSize('Dengan surat ini kami mengirimkan barang pesanan dari saudara, dengan rincian barang sebagai berikut :', contentW);
  pdf.text(pembuka, left, y, {maxWidth:contentW, align:'justify'});
  y += pembuka.length*5 + 1;

  // --- Tabel barang ---
  const body = (d.items||[]).map((it,idx)=>[String(idx+1)+'.', it.nama||'', rupiahPlain(it.qty), it.satuan||'', it.keterangan||'']);
  body.push(['','','','','']);
  pdf.autoTable({
    startY:y, head:[['No','Nama Barang','Jumlah','Satuan','Keterangan']], body,
    margin:{left, right, bottom:bottom+10}, theme:'grid',
    styles:{font:F, fontSize:fs(10.5), textColor:0, lineColor:0, lineWidth:0.25, cellPadding:1.4, minCellHeight:6},
    headStyles:{font:F, fillColor:255, textColor:0, fontStyle:'normal', halign:'center', lineColor:0, lineWidth:0.25},
    columnStyles:{0:{cellWidth:10, halign:'center'}, 1:{cellWidth:contentW*0.33}, 2:{cellWidth:contentW*0.15, halign:'center'}, 3:{cellWidth:contentW*0.14, halign:'center'}},
  });
  y = pdf.lastAutoTable.finalY + 7;
  if(y > pageH - bottom - 55){ pdf.addPage(); y = top + 6; }

  // --- Info pengiriman & catatan ---
  pdf.setFont(F,'normal'); pdf.setFontSize(fs(10.5));
  const kirim = [d.ekspedisi && 'Ekspedisi: '+d.ekspedisi, d.noKendaraan && 'No. Kendaraan: '+d.noKendaraan].filter(Boolean).join('   ');
  if(kirim){ pdf.text(kirim, left, y); y += 6; }
  if(d.catatan){ const c = pdf.splitTextToSize('Catatan: '+d.catatan, contentW); pdf.text(c, left, y); y += c.length*5 + 1; }
  pdf.setFontSize(fs(11));
  pdf.text('Mohon diperiksa kembali keadaan barang dan diterima.', left, y);
  y += 14;
  const ttdSj = await muatTtd(p, 'suratjalan');
  const exSj = ttdSj ? 7 : 0; // ruang tambahan untuk gambar tanda tangan yang besar
  if(y + 40 + exSj > pageH - bottom){ pdf.addPage(); y = top + 10; }

  // --- Tanda tangan: Penerima, Supir, Hormat kami (sama seperti faktur menyusul) ---
  const kiriX = left + contentW*(1/6), tengahX = left + contentW/2, kananX = left + contentW*(5/6);
  pdf.text('Penerima,', kiriX, y + 6, {align:'center'});
  pdf.text('Supir,', tengahX, y + 6, {align:'center'});
  pdf.text('Hormat kami,', kananX, y, {align:'center'});
  pdf.text(p.nama || '', kananX, y + 6, {align:'center'});
  const ttdY = y + 34 + exSj;
  const garis = (txt, x) => {
    if(txt){ pdf.text(txt, x, ttdY, {align:'center'}); const w = pdf.getTextWidth(txt); pdf.setLineWidth(0.25); pdf.line(x-w/2, ttdY+0.9, x+w/2, ttdY+0.9); }
    else pdf.text('( ........................ )', x, ttdY, {align:'center'});
  };
  garis(d.penerima || '', kiriX);
  garis(d.namaSopir || '', tengahX);
  gambarTtd(pdf, ttdSj, kananX, ttdY - 4.5, Math.min(62, contentW/3 - 4), 26);
  garis(p.penandatangan || '', kananX);

  if(p.footer){
    const n = pdf.internal.getNumberOfPages();
    for(let i=1;i<=n;i++){ pdf.setPage(i); pdf.setFont(F,'normal'); pdf.setFontSize(8); pdf.text(p.footer, left, pageH - bottom + 8); }
  }
  const blob = pdf.output('blob');
  const filename = (d.nomor || 'Surat Jalan').replace(/[\/\\?%*:|"<>\s]+/g,'_') + '.pdf';
  await downloadBlob(filename, blob);
}

/* ---------- Cetak surat jalan: Faktur menyusul & Invoice ----------
   Satu kerangka yang sama supaya rapi: kop (logo + identitas toko, judul di kanan),
   dua kotak info sejajar, tabel barang bergaris, lalu kolom tanda tangan yang sama lebar. */
function sjPage(jenis){
  const m = (App.settings.margin||{})[jenis || 'suratjalan'] || {top:15,right:15,bottom:15,left:15,ukuran:'a4'};
  const format = formatKertas(m.ukuran);
  const { jsPDF } = window.jspdf;
  const pdf = dmPdf(new jsPDF({unit:'mm', format, orientation:'portrait'}));
  const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight();
  return { pdf, W, H, L:m.left, T:m.top, B:m.bottom, CW: W - m.left - m.right, s: format==='a5' ? 0.85 : 1 };
}
async function sjLogo(pdf, url, maxH){
  if(!(App.settings.tampilkanLogo && url)) return null;
  try{
    const img = await assetUrlToDataUrl(url);
    let h = maxH, w = maxH;
    try{ const pr = pdf.getImageProperties(img); const r = pr.width/pr.height; if(r >= 1){ w = Math.min(maxH*1.8, maxH*r); h = w/r; } else { w = maxH*r; } }catch(e){}
    return { img, w, h };
  }catch(e){ return null; }
}
const SJ_GRAY = 235;

// Kop: logo + nama/alamat/kontak di kiri, judul dokumen di kanan, garis ganda di bawah
async function sjKop(g, p, judul, subjudul){
  const { pdf, L, CW, s } = g;
  let y = g.T;
  const lg = await sjLogo(pdf, p.logoUrl, 18*s);
  let x = L;
  if(lg){ pdf.addImage(lg.img, L, y, lg.w, lg.h); x = L + lg.w + 4; }
  const kananW = 62*s, kiriW = CW - (x - L) - kananW - 4;
  let ty = y + 5*s;
  pdf.setTextColor(0);
  pdf.setFont('helvetica','bold'); pdf.setFontSize(13*s);
  pdf.splitTextToSize(p.nama || '(Profil penerbit belum diisi)', kiriW).slice(0, 2).forEach(t => { pdf.text(t, x, ty); ty += 5.2*s; });
  pdf.setFont('helvetica','normal'); pdf.setFontSize(8.5*s);
  const info = [p.tagline, p.alamat, [p.telepon && 'Telp. ' + p.telepon, p.email].filter(Boolean).join('  ·  ')].filter(Boolean);
  info.forEach(t => pdf.splitTextToSize(t, kiriW).slice(0, 2).forEach(l => { pdf.text(l, x, ty); ty += 3.8*s; }));
  // judul di kanan
  pdf.setFont('helvetica','bold'); pdf.setFontSize(17*s);
  pdf.text(judul, L + CW, y + 7*s, {align:'right'});
  if(subjudul){ pdf.setFont('helvetica','normal'); pdf.setFontSize(10*s); pdf.text(subjudul, L + CW, y + 12.5*s, {align:'right'}); }
  y = Math.max(ty - 2*s, y + (lg ? lg.h : 0), y + 15*s) + 3;
  pdf.setLineWidth(0.8); pdf.line(L, y, L + CW, y);
  pdf.setLineWidth(0.2); pdf.line(L, y + 1.1, L + CW, y + 1.1);
  return y + 6;
}

// Kotak info berjudul dengan baris "label : isi" yang rata
function sjInfoBox(g, x, y, w, judul, rows){
  const { pdf, s } = g;
  const pad = 3, lab = 24*s, lh = 4.6*s;
  pdf.setFontSize(9*s);
  const lines = rows.filter(r => r[1] !== undefined).map(([k, v]) => [k, pdf.splitTextToSize(String(v || '-'), w - pad*2 - lab - 3).slice(0, 3)]);
  const h = 7*s + lines.reduce((n, r) => n + r[1].length*lh, 0) + 2.5;
  pdf.setDrawColor(0); pdf.setLineWidth(0.25);
  pdf.setFillColor(SJ_GRAY); pdf.rect(x, y, w, 6*s, 'FD');   // garis luar digambar pemanggil (tinggi disamakan)
  pdf.setFont('helvetica','bold'); pdf.text(judul, x + pad, y + 4.2*s);
  let ty = y + 6*s + 4.2*s;
  lines.forEach(([k, v]) => {
    pdf.setFont('helvetica','normal'); pdf.text(k, x + pad, ty); pdf.text(':', x + pad + lab - 2, ty);
    pdf.setFont('helvetica', k === 'Nama' || k === 'Nomor' ? 'bold' : 'normal');
    v.forEach(t => { pdf.text(t, x + pad + lab, ty); ty += lh; });
  });
  pdf.setFont('helvetica','normal');
  return h;
}

// Kolom tanda tangan sama lebar: label, ruang tanda tangan, garis, nama di bawah garis
function sjTtd(g, y, cols, ttdData){
  const { pdf, L, CW, H, B, T, s } = g;
  const ex = ttdData ? 7 : 0; // ruang tambahan untuk gambar tanda tangan yang besar
  if(y + 34 + ex > H - B){ pdf.addPage(); y = T + 6; }
  const cw = CW / cols.length;
  pdf.setFontSize(9.5*s); pdf.setLineWidth(0.25);
  cols.forEach(([label, nama], i) => {
    const cx = L + cw*i + cw/2;
    pdf.setFont('helvetica','normal'); pdf.text(label, cx, y, {align:'center'});
    const gy = y + 22 + ex;
    if(ttdData && label === 'Hormat kami,') gambarTtd(pdf, ttdData, cx, gy - 0.5, Math.min(62, cw - 4), 24);
    pdf.line(cx - 22, gy, cx + 22, gy);
    if(nama){ pdf.setFont('helvetica','bold'); pdf.text(nama, cx, gy + 4.5, {align:'center'}); }
  });
  return y + 30 + ex;
}

function sjTabel(g, y, head, body, colStyles, minRows){
  const { pdf, L, CW, W, B, s } = g;
  while(body.length < minRows) body.push(head[0].map(() => ''));
  pdf.autoTable({
    startY: y, head, body, theme: 'grid',
    margin: { left: L, right: W - L - CW, bottom: B + 8 },
    styles: { font: 'helvetica', fontSize: 9*s, textColor: 0, lineColor: 0, lineWidth: 0.2, cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 }, minCellHeight: 7*s, valign: 'middle' },
    headStyles: { fillColor: SJ_GRAY, textColor: 0, fontStyle: 'bold', halign: 'center', lineColor: 0, lineWidth: 0.2 },
    columnStyles: colStyles,
    didParseCell: (c) => { if(c.section === 'head') c.cell.styles.halign = 'center'; },
  });
  return pdf.lastAutoTable.finalY;
}

async function sjSave(pdf, d, label){
  const blob = pdf.output('blob');
  await downloadBlob((d.nomor || label).replace(/[\/\\?%*:|"<>\s]+/g,'_') + '.pdf', blob);
}
const sjPenerima = (d) => { const pel = d.pelangganSnapshot || {}; return [['Nama', d.penerima || pel.nama || '-'], ['Alamat', d.penerimaAlamat || pel.alamat || '-'], ['Telepon', d.penerimaTelepon || pel.telepon || '-']]; };

/* Surat Jalan – Faktur menyusul (tanpa harga) */
async function generateFakturMenyusulPdf(d, menyusul = true){
  const g = sjPage(); const { pdf, L, CW, s } = g;
  const p = D.penerbitDok(d);
  let y = await sjKop(g, p, 'SURAT JALAN', menyusul ? 'Faktur menyusul' : '');
  const gap = 5, bw = (CW - gap) / 2;
  const kirim = [d.noKendaraan, d.ekspedisi].filter(Boolean).join(' / ');
  const h1 = sjInfoBox(g, L, y, bw, 'Penerima', sjPenerima(d));
  const h2 = sjInfoBox(g, L + bw + gap, y, bw, 'Surat Jalan', [['Nomor', d.nomor || '-'], ...(d.noPO ? [['No. PO', d.noPO]] : []), ['Tanggal', fmtTanggalIndo(d.tanggal)], ['Kendaraan', kirim || '-'], ['Sopir', d.namaSopir || '-']]);
  // samakan tinggi dua kotak
  const hb = Math.max(h1, h2); pdf.setLineWidth(0.25); pdf.rect(L, y, bw, hb); pdf.rect(L + bw + gap, y, bw, hb);
  y += hb + 5;
  const body = (d.items||[]).map((it, i) => [String(i + 1), it.nama || '', rupiahPlain(it.qty), it.satuan || '', it.keterangan || '']);
  y = sjTabel(g, y, [['No', 'Nama / Kode Barang', 'Qty', 'Satuan', 'Keterangan']], body,
    { 0: { cellWidth: 10, halign: 'center' }, 2: { cellWidth: 14, halign: 'center' }, 3: { cellWidth: 18, halign: 'center' }, 4: { cellWidth: CW*0.28 } },
    Math.max(body.length + 1, 4)) + 5;
  pdf.setFont('helvetica','normal');
  if(d.catatan){ pdf.setFontSize(9*s); const c = pdf.splitTextToSize('Catatan: ' + d.catatan, CW); pdf.text(c, L, y); y += c.length*4 + 2; }
  pdf.setFontSize(8*s);
  pdf.text(menyusul ? 'NB: Barang diterima dalam keadaan baik dan cukup. Faktur/tagihan menyusul.' : 'NB: Mohon diperiksa, barang diterima dalam keadaan baik dan cukup.', L, y);
  y += 9;
  sjTtd(g, y, [['Penerima,', ''], ['Sopir,', d.namaSopir || ''], ['Hormat kami,', p.penandatangan || '']], await muatTtd(p, 'suratjalan'));
  await sjSave(pdf, d, 'Surat Jalan');
}

/* Invoice (dengan harga), dulu bernama Nota Jual */
async function generateNotaJualPdf(d){
  const g = sjPage(); const { pdf, L, CW, s } = g;
  const p = D.penerbitDok(d);
  let y = await sjKop(g, p, 'INVOICE', '');
  const gap = 5, bw = (CW - gap) / 2;
  const h1 = sjInfoBox(g, L, y, bw, 'Customer', sjPenerima(d));
  const h2 = sjInfoBox(g, L + bw + gap, y, bw, 'Invoice', [['Nomor', d.nomor || '-'], ...(d.noPO ? [['No. PO', d.noPO]] : []), ['Tanggal', fmtTanggalIndo(d.tanggal)], ['Jatuh tempo', d.jatuhTempoSJ ? fmtTanggalIndo(d.jatuhTempoSJ) : '-']]);
  const hb = Math.max(h1, h2); pdf.setLineWidth(0.25); pdf.rect(L, y, bw, hb); pdf.rect(L + bw + gap, y, bw, hb);
  y += hb + 5;
  const items = d.items || [];
  const total = items.reduce((n, it) => n + toNum(it.qty) * toNum(it.harga), 0);
  const dibayar = toNum(d.dibayar), sisa = Math.max(0, total - dibayar);
  const body = items.map((it, i) => [String(i + 1), it.keterangan ? `${it.nama || ''}\n${it.keterangan}` : (it.nama || ''), rupiahPlain(it.qty), it.satuan || '', rupiahPlain(toNum(it.harga)), rupiahPlain(toNum(it.qty) * toNum(it.harga))]);
  y = sjTabel(g, y, [['No', 'Nama / Kode Barang', 'Qty', 'Satuan', 'Harga (Rp)', 'Jumlah (Rp)']], body,
    { 0: { cellWidth: 10, halign: 'center' }, 2: { cellWidth: 14, halign: 'center' }, 3: { cellWidth: 18, halign: 'center' }, 4: { cellWidth: 27, halign: 'right' }, 5: { cellWidth: 30, halign: 'right' } },
    Math.max(body.length + 1, 4));
  // kotak total di kanan, sejajar dua kolom angka terakhir
  const tw = 57, tx = L + CW - tw, rh = 6.5*s;
  const rows = [['Total', total, true], ['Dibayar / DP', dibayar, false], ['Sisa', sisa, true]];
  pdf.setLineWidth(0.2); pdf.setFontSize(9.5*s);
  rows.forEach(([lab, v, bold], i) => {
    const ry = y + i*rh;
    if(i === 2){ pdf.setFillColor(SJ_GRAY); pdf.rect(tx, ry, tw, rh, 'FD'); } else pdf.rect(tx, ry, tw, rh);
    pdf.line(tx + 27, ry, tx + 27, ry + rh);
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.text(lab, tx + 2, ry + rh*0.68);
    pdf.text('Rp ' + rupiahPlain(v), tx + tw - 2, ry + rh*0.68, {align:'right'});
  });
  // terbilang di kiri kotak total
  pdf.setFont('helvetica','italic'); pdf.setFontSize(8.5*s);
  const ter = pdf.splitTextToSize('Terbilang: ' + terbilang(total), CW - tw - 6);
  pdf.text(ter, L, y + 4.5*s);
  y += Math.max(rows.length*rh, ter.length*4) + 6;
  pdf.setFont('helvetica','normal'); pdf.setFontSize(9*s);
  if(d.catatan){ const c = pdf.splitTextToSize('Catatan: ' + d.catatan, CW); pdf.text(c, L, y); y += c.length*4 + 2; }
  pdf.setFontSize(8*s);
  pdf.text('NB: Retur barang maksimal 3 hari setelah barang diterima.', L, y);
  y += 9;
  sjTtd(g, y, [['Penerima,', ''], ['Sopir,', d.namaSopir || ''], ['Hormat kami,', p.penandatangan || '']], await muatTtd(p, 'suratjalan'));
  await sjSave(pdf, d, 'Invoice');
}

/* Invoice & Penawaran Harga bergaya kotak (sama dengan surat jalan model Invoice) */
async function generateKotakPdf(typeKey, d){
  const inv = typeKey === 'invoice';
  const g = sjPage(typeKey); const { pdf, L, CW, s, H, B, T } = g;
  const p = D.penerbitDok(d);
  const pel = d.pelangganSnapshot || {};
  let y = await sjKop(g, p, inv ? 'INVOICE' : 'PENAWARAN HARGA', '');
  const gap = 5, bw = (CW - gap) / 2;
  const kiri = [['Nama', d.kepada || pel.nama || '-'], ['Alamat', pel.alamat || '-'], ['Telepon', pel.telepon || '-']];
  const kanan = [['Nomor', d.nomor || '-'], ...(d.noPO && inv ? [['No. PO', d.noPO]] : []), ['Tanggal', fmtTanggalIndo(d.tanggal)]];
  if(inv) kanan.push(['Jatuh tempo', d.jatuhTempo ? fmtTanggalIndo(d.jatuhTempo) : '-']);
  else { kanan.push(['Berlaku s.d.', d.masaBerlakuSampai ? fmtTanggalIndo(d.masaBerlakuSampai) : '-']); if(d.perihal) kanan.push(['Perihal', d.perihal]); }
  const h1 = sjInfoBox(g, L, y, bw, inv ? 'Customer' : 'Kepada Yth', kiri);
  const h2 = sjInfoBox(g, L + bw + gap, y, bw, inv ? 'Invoice' : 'Penawaran', kanan);
  const hb = Math.max(h1, h2); pdf.setLineWidth(0.25); pdf.rect(L, y, bw, hb); pdf.rect(L + bw + gap, y, bw, hb);
  y += hb + 5;

  const items = d.items || [];
  const adaDiskon = items.some(it => toNum(it.diskon) > 0);
  const body = items.map((it, i) => {
    const r = [String(i + 1), it.keterangan ? `${it.nama || ''}\n${it.keterangan}` : (it.nama || ''), rupiahPlain(it.qty), it.satuan || '', rupiahPlain(toNum(it.harga))];
    if(adaDiskon) r.push(toNum(it.diskon) ? rupiahPlain(toNum(it.diskon)) : '-');
    r.push(rupiahPlain(computeItemJumlah(it)));
    return r;
  });
  const head = ['No', 'Nama / Kode Barang', 'Qty', 'Satuan', 'Harga (Rp)'].concat(adaDiskon ? ['Diskon (Rp)'] : [], ['Jumlah (Rp)']);
  const cs = { 0: { cellWidth: 10, halign: 'center' }, 2: { cellWidth: 14, halign: 'center' }, 3: { cellWidth: 18, halign: 'center' }, 4: { cellWidth: 27, halign: 'right' } };
  if(adaDiskon){ cs[5] = { cellWidth: 22, halign: 'right' }; cs[6] = { cellWidth: 30, halign: 'right' }; } else cs[5] = { cellWidth: 30, halign: 'right' };
  y = sjTabel(g, y, [head], body, cs, Math.max(body.length + 1, 4));

  // kotak total di kanan
  const subtotal = d.subtotal != null ? toNum(d.subtotal) : items.reduce((n, it) => n + computeItemJumlah(it), 0);
  const total = d.total != null ? toNum(d.total) : subtotal;
  const rows = [];
  const ekstra = toNum(d.diskonTotal) || toNum(d.ongkir) || toNum(d.ppn);
  if(ekstra) rows.push(['Subtotal', subtotal, false]);
  if(toNum(d.diskonTotal)) rows.push(['Diskon', -toNum(d.diskonTotal), false]);
  if(toNum(d.ongkir)) rows.push(['Ongkir', toNum(d.ongkir), false]);
  if(toNum(d.ppn)) rows.push(['PPN', toNum(d.ppn), false]);
  rows.push(['Total', total, true]);
  if(inv){
    const dibayar = (d.pembayaran || []).reduce((n, x) => n + toNum(x.nominal), 0);
    rows.push(['Dibayar / DP', dibayar, false], ['Sisa', Math.max(0, total - dibayar), true, true]);
  }
  const tw = 57, tx = L + CW - tw, rh = 6.5*s;
  if(y + rows.length*rh + 45 > H - B){ pdf.addPage(); y = T + 6; }
  pdf.setLineWidth(0.2); pdf.setFontSize(9.5*s);
  rows.forEach(([lab, v, bold, abu], i) => {
    const ry = y + i*rh;
    if(abu){ pdf.setFillColor(SJ_GRAY); pdf.rect(tx, ry, tw, rh, 'FD'); } else pdf.rect(tx, ry, tw, rh);
    pdf.line(tx + 27, ry, tx + 27, ry + rh);
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.text(lab, tx + 2, ry + rh*0.68);
    pdf.text((v < 0 ? '- Rp ' : 'Rp ') + rupiahPlain(Math.abs(v)), tx + tw - 2, ry + rh*0.68, {align:'right'});
  });
  // kiri kotak total: terbilang & rekening
  const kw = CW - tw - 6;
  let ky = y + 4.5*s;
  pdf.setFont('helvetica','italic'); pdf.setFontSize(8.5*s);
  const ter = pdf.splitTextToSize('Terbilang: ' + (d.terbilang || terbilang(total)), kw);
  pdf.text(ter, L, ky); ky += ter.length*4 + 2;
  if(inv && p.rekening){
    pdf.setFont('helvetica','bold'); pdf.setFontSize(9*s); pdf.text('Pembayaran ke:', L, ky); ky += 4.2;
    pdf.setFont('helvetica','normal');
    const rk = pdf.splitTextToSize(p.rekening, kw); pdf.text(rk, L, ky); ky += rk.length*4.2;
  }
  y = Math.max(y + rows.length*rh, ky) + 6;
  pdf.setFont('helvetica','normal'); pdf.setFontSize(9*s);
  if(d.catatan){ const c = pdf.splitTextToSize('Catatan: ' + d.catatan, CW); pdf.text(c, L, y); y += c.length*4 + 2; }
  if(!inv && d.sk){
    if(y + 20 > H - B){ pdf.addPage(); y = T + 6; }
    pdf.setFont('helvetica','bold'); pdf.text('Syarat & Ketentuan:', L, y); y += 4;
    pdf.setFont('helvetica','normal'); pdf.setFontSize(8.5*s);
    const sk = pdf.splitTextToSize(d.sk, CW); pdf.text(sk, L, y); y += sk.length*3.8 + 2;
  }
  y += 7;
  sjTtd(g, y, inv ? [['Penerima,', ''], ['Hormat kami,', p.penandatangan || '']] : [['Menyetujui,', ''], ['Hormat kami,', p.penandatangan || '']], await muatTtd(p, typeKey));
  if(p.footer){
    const n = pdf.internal.getNumberOfPages();
    for(let i = 1; i <= n; i++){ pdf.setPage(i); pdf.setFont('helvetica','normal'); pdf.setFontSize(8); pdf.text(p.footer, L, H - B + 8); }
  }
  await sjSave(pdf, d, inv ? 'Invoice' : 'Penawaran');
}

async function generateUjiCetakPdf(typeKey){
  if(!pdfLibsReady()){ D.showToast('Pustaka PDF belum siap, coba lagi sebentar.', 'err'); return; }
  const marginSet = (App.settings.margin||{})[typeKey] || {top:15,right:15,bottom:15,left:15,ukuran:'a4'};
  const format = formatKertas(marginSet.ukuran);
  const { jsPDF } = window.jspdf;
  const pdf = dmPdf(new jsPDF({unit:'mm', format, orientation:'portrait'}));
  const w = pdf.internal.pageSize.getWidth();
  const h = pdf.internal.pageSize.getHeight();
  pdf.setDrawColor(0); pdf.setTextColor(0);
  pdf.setLineWidth(0.1);
  for(let x=0; x<=w; x+=10) pdf.line(x,0,x,h);
  for(let yy=0; yy<=h; yy+=10) pdf.line(0,yy,w,yy);
  pdf.setFontSize(6); pdf.setFont('helvetica','normal');
  for(let x=10; x<=w; x+=10) pdf.text(String(x/10), x+0.4, 2.6);
  for(let yy=10; yy<=h; yy+=10) pdf.text(String(yy/10), 0.4, yy-0.3);
  pdf.setLineWidth(0.6);
  pdf.rect(marginSet.left, marginSet.top, w-marginSet.left-marginSet.right, h-marginSet.top-marginSet.bottom);
  pdf.setFont('helvetica','bold'); pdf.setFontSize(8.5);
  pdf.text(`Area aman cetak - margin atas ${marginSet.top}mm, bawah ${marginSet.bottom}mm, kiri ${marginSet.left}mm, kanan ${marginSet.right}mm`, marginSet.left, marginSet.top>6?marginSet.top-2.5:marginSet.top+6);
  pdf.setFont('helvetica','normal'); pdf.setFontSize(8);
  pdf.text(`Halaman Uji Cetak - ${DOC_TYPES[typeKey].label} - kertas ${format.toUpperCase()} - setiap kotak = 1 cm`, marginSet.left, h-marginSet.bottom+6);
  const blob = pdf.output('blob');
  await downloadBlob(`uji-cetak-${typeKey}.pdf`, blob);
}

/* ============================== EVENT DISPATCH ============================== */

function val(id){ const el = document.getElementById(id); return el ? el.value : ''; }

function handleRootClick(e){
  const el = e.target.closest('[data-action]');
  if(!el) return;
  const action = el.getAttribute('data-action');
  const type = el.getAttribute('data-type');
  const id = el.getAttribute('data-id');
  switch(action){
    case 'save-setup': saveSetupScreen(); break;
    case 'nav': D.goNav(el.getAttribute('data-mod')); break;
    case 'new-doc': D.goSub('form', null); break;
    case 'open-doc': D.goSub('detail', id); break;
    case 'back-list': D.goSub('list', null); break;
    case 'edit-doc': D.goSub('form', id); break;
    case 'back-detail-ubah': App.sub.ubahFinal = null; D.goSub('detail', id); break;
    case 'go-finalize': D.finalizeDoc(type, id); break;
    case 'add-row': addItemRow(); break;
    case 'remove-row': removeItemRow(el); break;
    case 'quick-pelanggan': openQuickPelangganModal(); break;
    case 'save-draft': D.saveDraft(type, id || null); break;
    case 'finalize-doc': D.finalizeDoc(type, id || null); break;
    case 'discard-draft': D.discardDraft(type, id); break;
    case 'set-status': D.setStatus(type, id, el.getAttribute('data-status')); break;
    case 'revise-doc': D.reviseDoc(type, id); break;
    case 'open-cancel': D.openCancelModal(type, id); break;
    case 'open-payment': D.openPaymentModal(type, id); break;
    case 'download-pdf': generateDocPdf(type, id); break;
    case 'toggle-copy': toggleCopyDropdown(id); break;
    case 'copy-to': D.copyToOtherType(type, id, el.getAttribute('data-target')); break;
    case 'new-pelanggan': openPelangganModal(null); break;
    case 'edit-pelanggan': openPelangganModal(id); break;
    case 'toggle-pelanggan': togglePelangganAktif(id, el.getAttribute('data-cur')==='1'); break;
    case 'new-penerbit': openPenerbitModal(null); break;
    case 'edit-penerbit': openPenerbitModal(id); break;
    case 'toggle-penerbit': togglePenerbitAktif(id, el.getAttribute('data-cur')==='1'); break;
    case 'save-settings': saveSettings(); break;
    case 'copy-connection': copyConnectionCode(); break;
    case 'reset-connection':
      openConfirmModal('Ganti koneksi Firebase?', 'Konfigurasi di perangkat ini akan dihapus dan layar Pengaturan Awal muncul lagi. Data di database tidak terhapus.', ()=>{
        if(window.__dpoFirebase) window.__dpoFirebase.clearConfig();
        location.reload();
      });
      break;
    case 'download-ujicetak-pdf': generateUjiCetakPdf(type); break;
    case 'close-modal': closeModal(); break;
    default: if(D.handleExportAction) D.handleExportAction(action, el); break;
  }
}

function handleModalClick(e){
  const overlay = e.target.closest('[data-action="overlay-close"]');
  if(overlay && e.target === overlay){ closeModal(); return; }
  const el = e.target.closest('[data-action]');
  if(!el) return;
  const action = el.getAttribute('data-action');
  const type = el.getAttribute('data-type');
  const id = el.getAttribute('data-id');
  switch(action){
    case 'close-modal': closeModal(); break;
    case 'confirm-cancel': D.confirmCancel(type, id); break;
    case 'confirm-payment': D.confirmPayment(type, id); break;
    case 'save-pelanggan': savePelanggan(id || null, el.getAttribute('data-quick')==='1'); break;
    case 'save-penerbit': savePenerbit(id || null); break;
    case 'hapus-ttd': hapusTtdDiModal(); break;
    default: if(D.handleExportAction) D.handleExportAction(action, el); break;
  }
}

const SETUP_KEYS = ['apiKey','authDomain','projectId','storageBucket','messagingSenderId','appId'];
function parseConnectionText(text){
  const out = {};
  // buang karakter tak terlihat yang sering ikut saat menyalin dari WhatsApp
  const t = String(text||'').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '').trim();
  // 1) kode koneksi (base64 JSON) dari tombol "Salin Kode Koneksi"; boleh ada teks lain di sekitarnya
  //    (mis. jam & nama pengirim WhatsApp) dan boleh terpotong baris/spasi
  const m1 = t.match(/DPO1\s*:\s*([A-Za-z0-9+/=\s]+)/i);
  if(m1){
    try{
      let b = m1[1].replace(/\s+/g, '');
      b = b.slice(0, b.length - (b.length % 4 === 1 ? 1 : 0));
      while(b.length % 4) b += '=';
      const j = JSON.parse(decodeURIComponent(escape(atob(b))));
      SETUP_KEYS.forEach(k=>{ if(j[k]) out[k]=String(j[k]); });
      if(Object.keys(out).length) return out;
    }catch(e){}
  }
  // 2) potongan kode firebaseConfig / JSON biasa
  SETUP_KEYS.forEach(k=>{
    const m = t.match(new RegExp('["\']?'+k+'["\']?\\s*:\\s*["\']([^"\']+)["\']'));
    if(m) out[k] = m[1].trim();
  });
  return out;
}
function applySetupPaste(text){
  const found = parseConnectionText(text);
  let n = 0;
  SETUP_KEYS.forEach(k=>{ if(found[k]){ const el = document.getElementById('su_'+k); if(el){ el.value = found[k]; n++; } } });
  const sig = SETUP_KEYS.map(k=>found[k]||'').join('|');
  if(n && sig !== applySetupPaste._last){ applySetupPaste._last = sig; D.showToast(n+' kolom terisi otomatis.', 'ok'); }
  else if(!n && String(text||'').trim().length > 20) D.showToast('Kode belum terbaca. Pastikan yang disalin lengkap, diawali DPO1: sampai huruf terakhir.', 'err');
}
async function copyConnectionCode(){
  const cfg = window.__dpoFirebase && window.__dpoFirebase.getSavedConfig();
  if(!cfg){ D.showToast('Belum ada koneksi tersimpan.', 'err'); return; }
  const code = 'DPO1:' + btoa(unescape(encodeURIComponent(JSON.stringify(cfg))));
  try{ await navigator.clipboard.writeText(code); D.showToast('Kode koneksi disalin. Kirim ke staf, lalu mereka tempel di layar Pengaturan Awal.', 'ok'); }
  catch(e){
    openModal(`<h3>Kode Koneksi</h3><p class="muted-text">Salin kode di bawah ini lalu kirim ke staf.</p><textarea rows="5" readonly style="width:100%" onclick="this.select()">${esc(code)}</textarea><div class="modal-actions"><button class="btn btn-primary" data-action="close-modal">Tutup</button></div>`);
  }
}

function handleRootInput(e){
  if(e.target.id === 'su_paste'){ applySetupPaste(e.target.value); return; }
  if(e.target.id === 'listSearch'){
    App.listFilter.q = e.target.value;
    D.refreshDocListResults(App.nav);
    return;
  }
  if(e.target.classList && e.target.classList.contains('rf')){
    D.recomputeFormTotals();
  }
}

function handleRootChange(e){
  if(e.target.name === 'f_kategoriSJ'){ const f = document.getElementById('docForm'); if(f) f.setAttribute('data-kat', e.target.value); return; }
  if(e.target.matches && e.target.matches('[data-action="setrole"]')){
    App.role = e.target.value;
    try{ localStorage.setItem('dpo_role', App.role); }catch(err){}
    D.goNav(allowedModules()[0]);
    return;
  }
  if(e.target.id === 'listStatusFilter'){
    App.listFilter.status = e.target.value;
    D.refreshDocListResults(App.nav);
    return;
  }
  if(e.target.id === 'ujiCetakType'){
    App._ujiCetakType = e.target.value;
    D.renderAll(true);
    return;
  }
}

function handleModalChange(e){
  if(e.target.id === 'm_pen_logoFile'){
    handleLogoFileChange(e.target);
  }
  if(e.target.id === 'm_pen_ttdFile'){
    handleTtdFileChange(e.target);
  }
}

function addItemRow(){
  const typeKey = (document.getElementById('docForm')||{}).getAttribute && document.getElementById('docForm').getAttribute('data-type');
  const cfg = DOC_TYPES[typeKey];
  const tbody = document.getElementById('itemRows');
  if(!tbody || !cfg) return;
  const idx = tbody.querySelectorAll('.itemrow').length;
  const row = D.emptyItemRow(cfg.hasPrice);
  tbody.insertAdjacentHTML('beforeend', D.itemRowHtml(cfg, row, idx));
  renumberRows();
  D.recomputeFormTotals();
}
function removeItemRow(btn){
  const tr = btn.closest('.itemrow');
  const tbody = document.getElementById('itemRows');
  if(!tr || !tbody) return;
  if(tbody.querySelectorAll('.itemrow').length <= 1){ D.showToast('Minimal satu baris barang.', 'err'); return; }
  tr.remove();
  renumberRows();
  D.recomputeFormTotals();
}
function renumberRows(){
  Array.from(document.querySelectorAll('#itemRows .itemrow')).forEach((tr,idx)=>{
    const cell = tr.querySelector('.col-no');
    if(cell) cell.textContent = String(idx+1);
  });
}

function toggleCopyDropdown(id){
  const dd = document.getElementById('copydd_'+id);
  if(!dd) return;
  const willOpen = dd.classList.contains('hidden');
  document.querySelectorAll('.copy-dropdown').forEach(x=>x.classList.add('hidden'));
  if(willOpen) dd.classList.remove('hidden');
}

function syncDatalists(){
  const unitDl = document.getElementById('unitList');
  if(unitDl && !unitDl.childElementCount){
    unitDl.innerHTML = D.UNITS.map(u=>`<option value="${esc(u)}"></option>`).join('');
  }
  const barangDl = document.getElementById('barangList');
  if(barangDl){
    barangDl.innerHTML = (App.barangList||[]).map(b=>`<option value="${esc(b.nama)}"></option>`).join('');
  }
}

Object.assign(window.__DPO, {
  openModal, closeModal, openConfirmModal, generateDocPdf,
  renderPelangganModule, renderPenerbitModule, renderPengaturanModule, renderUjiCetakModule,
  handleRootClick, handleRootInput, handleRootChange, handleModalClick, handleModalChange,
  syncDatalists,
});

})();
