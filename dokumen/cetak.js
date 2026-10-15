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
    const v = (a[i] * 299 + a[i+1] * 587 + a[i+2] * 114) / 1000 < 215 ? 0 : 255;
    a[i] = a[i+1] = a[i+2] = v; a[i+3] = 255;
  }
  cx.putImageData(im, 0, 0);
}
async function cetakBlob(blob, nama){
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
      // Utamakan VEKTOR (teks & garis asli, bukan gambar): printer dot matrix mencetaknya setajam "print PDF biasa"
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
        const vp = page.getViewport({ scale: 3.4 });
        const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const cx = c.getContext('2d');
        cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: cx, viewport: vp }).promise;
        tegaskan(cx, c.width, c.height);
        el = document.createElement('img'); el.src = c.toDataURL('image/png'); el.alt = 'Halaman ' + i; el.classList.add('hal');
      }
      area.appendChild(el);
    }
    // ukuran kertas mengikuti dokumen (A4 / A5 / custom), tanpa margin tambahan dari browser
    let st = document.getElementById('cetakUkuran');
    if(!st){ st = document.createElement('style'); st.id = 'cetakUkuran'; document.head.appendChild(st); }
    st.textContent = `@page { size: ${ukuran.w.toFixed(1)}mm ${ukuran.h.toFixed(1)}mm; margin: 0; } #cetakArea .hal { width: ${ukuran.w.toFixed(1)}mm !important; height: ${ukuran.h.toFixed(1)}mm !important; }`;
    document.body.appendChild(area);
    await Promise.all([...area.querySelectorAll('img.hal')].map(im => im.decode ? im.decode().catch(()=>{}) : null));
    const milikIni = area;
    let printer = ''; try{ printer = localStorage.getItem('dpo_printer') || ''; }catch(x){}
    if(printer && window.olelaaCetak){
      try{ if(document.fonts && document.fonts.ready) await document.fonts.ready; }catch(x){}
      D.showToast('Mengirim ke ' + printer + '…', 'ok');
      const r = await window.olelaaCetak.cetak({ printer, w: ukuran.w, h: ukuran.h });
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
  sel.appendChild(new Option('Cetak: tampilkan jendela print', ''));
  list.forEach(p => { const o = new Option('Cetak langsung ke: ' + p.label + (p.utama ? ' (utama)' : ''), p.name); sel.appendChild(o); });
  if(pilih && !list.some(p => p.name === pilih)) sel.appendChild(new Option('Cetak langsung ke: ' + pilih + ' (tidak ditemukan)', pilih));
  sel.value = pilih;
}
['mousedown', 'focusin', 'touchstart'].forEach(ev => document.addEventListener(ev, (e) => {
  const sel = e.target.closest && e.target.closest('[data-printer-pilih]'); if(sel) isiPrinter(sel);
}, true));
document.addEventListener('change', (e) => {
  const sel = e.target.closest && e.target.closest('[data-printer-pilih]'); if(!sel) return;
  try{ localStorage.setItem('dpo_printer', sel.value); }catch(x){}
  D.showToast(sel.value ? 'Tombol Cetak sekarang langsung ke ' + sel.value + ' (tanpa jendela print).' : 'Tombol Cetak menampilkan jendela print lagi.', 'ok');
});
Object.assign(window.__DPO, { cetakBlob, cetakDok });
})();
