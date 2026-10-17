/* ============================== CETAK LANGSUNG ==============================
   PDF yang sama dengan "Unduh PDF" digambar ulang per halaman (pdf.js), lalu dibuka
   jendela print bawaan (Ctrl+P). Bisa di Olelaa Akun, aplikasi .exe, dan browser HP.
*/
(function(){
const D = window.__DPO;
let pdfjsSiap = null;
function muatPdfjs(){
  if(window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if(pdfjsSiap) return pdfjsSiap;
  pdfjsSiap = new Promise((ok, gagal) => {
    const s = document.createElement('script');
    s.src = 'lib/pdf.min.js';
    s.onload = () => { try{ window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js'; ok(window.pdfjsLib); }catch(e){ gagal(e); } };
    s.onerror = () => { pdfjsSiap = null; gagal(new Error('Pustaka cetak tidak termuat')); };
    document.head.appendChild(s);
  });
  return pdfjsSiap;
}
// ubah ke hitam-putih murni (tanpa abu-abu tepi huruf), supaya tajam di printer dot matrix
function tegaskan(cx, w, h){
  const im = cx.getImageData(0, 0, w, h), a = im.data;
  for(let i = 0; i < a.length; i += 4){
    const v = (a[i] * 299 + a[i+1] * 587 + a[i+2] * 114) / 1000 < 150 ? 0 : 255;
    a[i] = a[i+1] = a[i+2] = v; a[i+3] = 255;
  }
  cx.putImageData(im, 0, 0);
}
// Mesin cetak bawaan aplikasi menebalkan huruf di printer dot matrix, sedangkan aplikasi PDF Windows mencetak tajam.
// Jadi di Olelaa Akun, pilihan awal tombol Cetak = buka di aplikasi PDF (sekali saja; pilihan printer langsung tidak diubah).
try{
  if(window.olelaaCetak && window.olelaaCetak.bukaPdf && localStorage.getItem('dpo_cetak_v2') !== '1'){
    if(!localStorage.getItem('dpo_printer')) localStorage.setItem('dpo_printer', '__pdf__');
    localStorage.setItem('dpo_cetak_v2', '1');
  }
}catch(x){}
async function cetakBlob(blob, nama){
  let pilihan = ''; try{ pilihan = localStorage.getItem('dpo_printer') || ''; }catch(x){}
  if(pilihan === '__pdf__' && window.olelaaCetak && window.olelaaCetak.bukaPdf){
    const r = await window.olelaaCetak.bukaPdf(await blob.arrayBuffer(), nama);
    if(r === '') D.showToast('Dokumen dibuka di aplikasi PDF. Tekan Ctrl+P, pilih printer, lalu Print.', 'ok');
    else D.showToast('Aplikasi PDF tidak bisa dibuka. Pakai Unduh PDF lalu cetak dari filenya.', 'err');
    return;
  }
  D.showToast('Menyiapkan cetak…', 'ok');
  try{
    const lib = await muatPdfjs();
    const doc = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
    let area = document.getElementById('cetakArea');
    if(area) area.remove();
    area = document.createElement('div'); area.id = 'cetakArea';
    let ukuran = null;
    for(let i = 1; i <= doc.numPages; i++){
      const page = await doc.getPage(i);
      const vp1 = page.getViewport({ scale: 1 });
      if(!ukuran) ukuran = { w: vp1.width * 25.4 / 72, h: vp1.height * 25.4 / 72 };
      // Utamakan VEKTOR (teks & garis asli, bukan gambar): printer dot matrix mencetaknya setajam "unduh lalu cetak PDF".
      // Gambar (raster) dipakai hanya kalau vektor gagal; abu-abu di tepi huruf dibuang supaya tidak buram.
      let el = null;
      try{
        if(lib.SVGGraphics){
          const ops = await page.getOperatorList();
          const g = new lib.SVGGraphics(page.commonObjs, page.objs);
          g.embedFonts = true;
          el = await g.getSVG(ops, vp1);
          el.classList.add('hal');
        }
      }catch(e){ console.warn('svg gagal, pakai gambar', e); el = null; }
      if(!el){
        const vp = page.getViewport({ scale: 300 / 72 });
        const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const cx = c.getContext('2d');
        cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: cx, viewport: vp }).promise;
        tegaskan(cx, c.width, c.height);
        el = document.createElement('img'); el.src = c.toDataURL('image/png'); el.alt = 'Halaman ' + i; el.classList.add('hal');
        c.width = c.height = 0;
      }
      area.appendChild(el);
    }
    // ukuran kertas mengikuti dokumen (A4 / A5 / custom), tanpa margin tambahan dari browser
    let st = document.getElementById('cetakUkuran');
    if(!st){ st = document.createElement('style'); st.id = 'cetakUkuran'; document.head.appendChild(st); }
    // ukuran baku (A4/A5) dikirim dengan namanya: ukuran "custom" membuat sebagian driver printer menggeser/memiringkan hasil
    const dekat = (a, b) => Math.abs(a - b) < 1.5;
    const kertas = dekat(ukuran.w, 210) && dekat(ukuran.h, 297) ? 'A4' : dekat(ukuran.w, 148) && dekat(ukuran.h, 210) ? 'A5' : '';
    const pw = kertas === 'A4' ? 210 : kertas === 'A5' ? 148 : ukuran.w, ph = kertas === 'A4' ? 297 : kertas === 'A5' ? 210 : ukuran.h;
    st.textContent = `@page { size: ${kertas ? kertas + ' portrait' : pw.toFixed(1) + 'mm ' + ph.toFixed(1) + 'mm'}; margin: 0; } #cetakArea .hal { width: ${pw}mm !important; height: ${ph}mm !important; }`;
    document.body.appendChild(area);
    await Promise.all([...area.querySelectorAll('img.hal')].map(im => im.decode ? im.decode().catch(()=>{}) : null));
    const milikIni = area;
    let printer = ''; try{ printer = localStorage.getItem('dpo_printer') || ''; }catch(x){}
    if(printer && printer !== '__pdf__' && window.olelaaCetak){
      try{ if(document.fonts && document.fonts.ready) await document.fonts.ready; }catch(x){}
      D.showToast('Mengirim ke ' + printer + '…', 'ok');
      const r = await window.olelaaCetak.cetak({ printer, w: pw, h: ph, kertas });
      setTimeout(() => { milikIni.remove(); }, 500);
      if(r && r.ok) D.showToast('Terkirim ke ' + printer + '.', 'ok');
      else if(r && r.alasan === 'printer-hilang') D.showToast('Printer "' + printer + '" tidak ditemukan. Nyalakan printernya atau pilih ulang di samping tombol Cetak.', 'err');
      else D.showToast('Gagal mencetak ke ' + printer + '. Cek printernya menyala & kertasnya terpasang.', 'err');
      return;
    }
    const bersih = () => { setTimeout(() => { milikIni.remove(); }, 500); window.removeEventListener('afterprint', bersih); };
    window.addEventListener('afterprint', bersih);
    window.print();
  }catch(e){
    console.error(e);
    D.showToast('Gagal menyiapkan cetak. Pakai Unduh PDF lalu cetak dari file PDF-nya.', 'err');
  }
}
function cetakDok(typeKey, id){
  if(!D.generateDocPdf){ D.showToast('Fitur cetak belum siap.', 'err'); return; }
  D.App._cetak = true;
  Promise.resolve(D.generateDocPdf(typeKey, id)).finally(() => { setTimeout(() => { D.App._cetak = false; }, 1000); });
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-cetak]'); if(!el) return;
  e.preventDefault(); e.stopPropagation();
  cetakDok(el.getAttribute('data-type'), el.getAttribute('data-id'));
}, true);
document.addEventListener('change', (e) => {
  const el = e.target.closest && e.target.closest('[data-dotmatrix]'); if(!el) return;
  try{ localStorage.setItem('dpo_dotmatrix', el.checked ? '1' : '0'); }catch(x){}
  D.showToast(el.checked ? 'Mode dot matrix aktif: hitam pekat tanpa arsiran abu-abu (Cetak dan Unduh PDF).' : 'Mode dot matrix dimatikan.', 'ok');
});
// daftar printer dimuat saat pilihan dibuka (hanya di Olelaa Akun)
async function isiPrinter(sel){
  if(sel.dataset.terisi || !window.olelaaCetak) return;
  sel.dataset.terisi = '1';
  const list = await window.olelaaCetak.printers();
  const pilih = sel.value;
  sel.innerHTML = '';
  if(window.olelaaCetak.bukaPdf) sel.appendChild(new Option('Cetak lewat aplikasi PDF (paling tajam, disarankan)', '__pdf__'));
  sel.appendChild(new Option('Cetak dengan jendela print aplikasi (huruf bisa tebal di dot matrix)', ''));
  list.forEach(p => { const o = new Option('Cetak langsung ke: ' + p.label + (p.utama ? ' (utama)' : ''), p.name); sel.appendChild(o); });
  if(pilih && pilih !== '__pdf__' && !list.some(p => p.name === pilih)) sel.appendChild(new Option('Cetak langsung ke: ' + pilih + ' (tidak ditemukan)', pilih));
  sel.value = pilih;
}
['mousedown', 'focusin', 'touchstart'].forEach(ev => document.addEventListener(ev, (e) => {
  const sel = e.target.closest && e.target.closest('[data-printer-pilih]'); if(sel) isiPrinter(sel);
}, true));
document.addEventListener('change', (e) => {
  const sel = e.target.closest && e.target.closest('[data-printer-pilih]'); if(!sel) return;
  try{ localStorage.setItem('dpo_printer', sel.value); }catch(x){}
  D.showToast(sel.value === '__pdf__' ? 'Tombol Cetak membuka dokumen di aplikasi PDF. Lalu tekan Ctrl+P.' : sel.value ? 'Tombol Cetak sekarang langsung ke ' + sel.value + ' (tanpa jendela print). Di dot matrix huruf bisa tebal.' : 'Tombol Cetak memakai jendela print aplikasi. Di dot matrix huruf bisa tebal.', 'ok');
});
/* ---------- Lihat hasil (pratinjau) tanpa mengunduh ---------- */
async function lihatBlob(blob, nama){
  tutupLihat();
  const ov = document.createElement('div'); ov.id = 'lihatArea'; ov.className = 'lihat-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Pratinjau ' + nama);
  ov.innerHTML = `<div class="lihat-bar"><b class="lihat-judul"></b><span class="lihat-gap"></span>
    <button class="btn btn-primary" data-l="cetak" type="button">${D.ic('pdf')} Cetak</button>
    <button class="btn btn-ghost" data-l="unduh" type="button">${D.ic('download')} Unduh PDF</button>
    <button class="btn btn-ghost" data-l="tutup" type="button">Tutup</button></div>
    <div class="lihat-isi"><p class="lihat-muat">Menyiapkan tampilan…</p></div>`;
  ov.querySelector('.lihat-judul').textContent = nama.replace(/\.pdf$/i, '');
  document.body.appendChild(ov);
  ov.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-l]');
    if(!b){ if(e.target === ov) tutupLihat(); return; }
    const a = b.getAttribute('data-l');
    if(a === 'tutup') tutupLihat();
    if(a === 'cetak'){ tutupLihat(); cetakBlob(blob, nama); }
    if(a === 'unduh'){
      if(!D.App.claudeDownloads){ D.showToast('Fitur unduh tidak tersedia di tampilan ini.', 'err'); return; }
      try{ await D.App.claudeDownloads.save({ filename: nama, data: blob }); D.showToast('PDF siap diunduh.', 'ok'); }
      catch(x){ if(!(x && x.code === 'declined')) D.showToast('Gagal mengunduh PDF.', 'err'); }
    }
  });
  ov.querySelector('[data-l="tutup"]').focus();
  try{
    const lib = await muatPdfjs();
    const doc = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
    const isi = ov.querySelector('.lihat-isi'); isi.innerHTML = '';
    const lebar = Math.min(isi.clientWidth - 24, 900), dpr = Math.min(window.devicePixelRatio || 1, 2);
    for(let i = 1; i <= doc.numPages; i++){
      if(!document.body.contains(ov)) return;
      const page = await doc.getPage(i);
      const vp1 = page.getViewport({ scale: 1 }), skala = lebar / vp1.width;
      const vp = page.getViewport({ scale: skala * dpr });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      c.style.width = Math.round(vp1.width * skala) + 'px'; c.className = 'lihat-hal'; c.setAttribute('aria-label', 'Halaman ' + i);
      const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: cx, viewport: vp }).promise;
      isi.appendChild(c);
    }
  }catch(e){
    console.error(e);
    const isi = ov.querySelector('.lihat-isi'); if(isi) isi.innerHTML = '<p class="lihat-muat">Tampilan belum bisa dibuka. Pakai Unduh PDF.</p>';
  }
}
function tutupLihat(){ const o = document.getElementById('lihatArea'); if(o) o.remove(); }
function lihatDok(typeKey, id){
  if(!D.generateDocPdf){ D.showToast('Fitur lihat belum siap.', 'err'); return; }
  D.App._lihat = true;
  Promise.resolve(D.generateDocPdf(typeKey, id)).finally(() => { setTimeout(() => { D.App._lihat = false; }, 1000); });
}
// setelah finalkan: tunggu data dokumen terbaru masuk, lalu tampilkan hasilnya
function lihatSetelah(typeKey, id){
  let n = 0;
  const cek = () => { const d = D.getDraftDoc(typeKey, id); if(d && d.finalized && d.nomor) return lihatDok(typeKey, id); if(++n < 30) setTimeout(cek, 200); };
  setTimeout(cek, 300);
}
document.addEventListener('keydown', (e) => { if(e.key === 'Escape' && document.getElementById('lihatArea')) tutupLihat(); });
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-lihat]'); if(!el) return;
  e.preventDefault(); e.stopPropagation();
  lihatDok(el.getAttribute('data-type'), el.getAttribute('data-id'));
}, true);
Object.assign(window.__DPO, { cetakBlob, cetakDok, lihatBlob, lihatDok, lihatSetelah });
})();
