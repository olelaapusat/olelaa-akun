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
      const vp = page.getViewport({ scale: 2.5 });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      const img = document.createElement('img'); img.src = c.toDataURL('image/png'); img.alt = 'Halaman ' + i;
      area.appendChild(img);
    }
    // ukuran kertas mengikuti dokumen (A4 / A5 / custom), tanpa margin tambahan dari browser
    let st = document.getElementById('cetakUkuran');
    if(!st){ st = document.createElement('style'); st.id = 'cetakUkuran'; document.head.appendChild(st); }
    st.textContent = `@page { size: ${ukuran.w.toFixed(1)}mm ${ukuran.h.toFixed(1)}mm; margin: 0; } #cetakArea img { width: ${ukuran.w.toFixed(1)}mm; height: ${ukuran.h.toFixed(1)}mm; }`;
    document.body.appendChild(area);
    await Promise.all([...area.querySelectorAll('img')].map(im => im.decode ? im.decode().catch(()=>{}) : null));
    const bersih = () => { setTimeout(() => { const a = document.getElementById('cetakArea'); if(a) a.remove(); }, 500); window.removeEventListener('afterprint', bersih); };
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
Object.assign(window.__DPO, { cetakBlob, cetakDok });
})();
