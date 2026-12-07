// Pita kecil di kanan bawah: versi baru sedang diunduh / siap dipasang (lihat mulaiUpdate di main.js).
(function () {
  if (!window.api?.onUpd) return;
  const pita = document.createElement('div');
  pita.className = 'upd-pita'; pita.hidden = true; pita.setAttribute('role', 'status');
  const teks = document.createElement('span');
  const tombol = document.createElement('button'); tombol.type = 'button'; tombol.className = 'primary sm';
  const nanti = document.createElement('button'); nanti.type = 'button'; nanti.className = 'ghost sm'; nanti.textContent = 'Nanti';
  pita.append(teks, tombol, nanti);
  document.body.appendChild(pita);
  let disembunyikan = '';
  nanti.onclick = () => { disembunyikan = pita.dataset.kunci || ''; pita.hidden = true; };
  tombol.onclick = () => {
    if (pita.dataset.kunci?.startsWith('siap')) { tombol.disabled = true; tombol.textContent = 'Memasang…'; }
    window.api.updPasang();
  };

  function tampil(st) {
    if (!st) { pita.hidden = true; return; }
    const kunci = st.tahap + ':' + st.versi;
    pita.dataset.kunci = kunci;
    if (st.tahap === 'unduh') {
      teks.textContent = `Mengunduh versi baru ${st.versi}… ${st.persen ? st.persen + '%' : ''}`;
      tombol.hidden = true; nanti.hidden = true;
      pita.hidden = disembunyikan === kunci;
    } else if (st.tahap === 'siap') {
      teks.textContent = `Versi baru ${st.versi} siap. Terpasang sendiri saat komputer tidak dipakai 3 menit atau saat aplikasi ditutup. Mau sekarang? Klik Mulai ulang.`;
      tombol.hidden = false; tombol.disabled = false; tombol.textContent = 'Mulai ulang'; nanti.hidden = false;
      pita.hidden = disembunyikan === kunci;
    } else if (st.tahap === 'portable') {
      teks.textContent = `Ada versi baru ${st.versi}. Versi Portable tidak bisa update sendiri: unduh OlelaaAkun-Setup.exe sekali, setelah itu update otomatis.`;
      tombol.hidden = false; tombol.disabled = false; tombol.textContent = 'Unduh Setup'; nanti.hidden = false;
      pita.hidden = disembunyikan === kunci;
    }
  }
  window.api.onUpd(tampil);
  window.api.updStatus().then(tampil).catch(() => {});
})();
