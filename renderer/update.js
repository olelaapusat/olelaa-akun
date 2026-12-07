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
      tombol.hidden = false; tombol.disabled = false; tombol.textContent = 'Mulai ulang'; nanti.hidden = false; nanti.textContent = 'Nanti';
      pita.hidden = disembunyikan === kunci;
    } else if (st.tahap === 'cek' || st.tahap === 'terbaru' || st.tahap === 'gagal') {
      teks.textContent = st.tahap === 'cek' ? 'Mengecek versi baru…'
        : st.tahap === 'terbaru' ? `Sudah versi terbaru (${st.versi}).` : st.pesan || 'Gagal mengecek update.';
      tombol.hidden = true; nanti.hidden = st.tahap === 'cek'; nanti.textContent = 'Tutup';
      pita.hidden = false;
      clearTimeout(tampil.t);
      if (st.tahap !== 'cek') tampil.t = setTimeout(() => { if (pita.dataset.kunci === kunci) pita.hidden = true; }, 6000);
      return;
    } else if (st.tahap === 'portable') {
      teks.textContent = `Ada versi baru ${st.versi}. Versi Portable tidak bisa update sendiri: unduh OlelaaAkun-Setup.exe sekali, setelah itu update otomatis.`;
      tombol.hidden = false; tombol.disabled = false; tombol.textContent = 'Unduh Setup'; nanti.hidden = false; nanti.textContent = 'Nanti';
      pita.hidden = disembunyikan === kunci;
    }
  }
  window.api.onUpd(tampil);
  // tombol "Cek update" di bar atas
  const btn = document.getElementById('btnUpdate');
  if (btn && window.api.updCek) {
    window.api.versi?.().then((v) => { if (v) btn.textContent = `Cek update (v${v})`; }).catch(() => {});
    btn.onclick = async () => {
      btn.disabled = true; disembunyikan = '';
      tampil({ tahap: 'cek' });
      try { tampil(await window.api.updCek()); } catch { tampil({ tahap: 'gagal' }); }
      btn.disabled = false;
    };
  }
  window.api.updStatus().then(tampil).catch(() => {});
})();
