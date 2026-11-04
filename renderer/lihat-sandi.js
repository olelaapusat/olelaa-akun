/* Tombol 👁 di setiap kolom kata sandi: tekan untuk melihat ketikan (cek Caps Lock / spasi / salah ketik). */
(() => {
  function pasang(input) {
    if (input.dataset.lihatSandi) return;
    input.dataset.lihatSandi = '1';
    const bungkus = document.createElement('span');
    bungkus.className = 'sandi-bungkus';
    input.parentNode.insertBefore(bungkus, input);
    bungkus.appendChild(input);
    const tombol = document.createElement('button');
    tombol.type = 'button';
    tombol.className = 'sandi-lihat';
    tombol.textContent = '👁';
    tombol.title = 'Lihat kata sandi';
    tombol.setAttribute('aria-label', 'Lihat kata sandi');
    tombol.onclick = () => {
      const lihat = input.type === 'password';
      input.type = lihat ? 'text' : 'password';
      tombol.title = lihat ? 'Sembunyikan kata sandi' : 'Lihat kata sandi';
      tombol.setAttribute('aria-label', tombol.title);
      tombol.classList.toggle('aktif', lihat);
      input.focus();
    };
    // peringatan Caps Lock
    const capsInfo = document.createElement('small');
    capsInfo.className = 'sandi-caps';
    capsInfo.textContent = 'Caps Lock menyala';
    capsInfo.hidden = true;
    bungkus.after(capsInfo);
    let caps = false;
    const tampil = () => {
      const v = input.value;
      const pesan = [];
      if (caps) pesan.push('Caps Lock menyala');
      if (v && v !== v.trim()) pesan.push('Ada spasi di awal/akhir kata sandi');
      capsInfo.textContent = pesan.join(' · ');
      capsInfo.hidden = !pesan.length;
    };
    const cekCaps = (e) => { if (e.getModifierState) caps = e.getModifierState('CapsLock'); tampil(); };
    input.addEventListener('keydown', cekCaps);
    input.addEventListener('keyup', cekCaps);
    input.addEventListener('input', tampil);
    input.addEventListener('blur', () => { caps = false; tampil(); });
    // sembunyikan lagi setelah form dikirim / ditutup
    input.form?.addEventListener('submit', () => { input.type = 'password'; tombol.classList.remove('aktif'); });
    bungkus.appendChild(tombol);
  }
  const semua = () => document.querySelectorAll('input[type="password"]').forEach(pasang);
  semua();
  new MutationObserver(semua).observe(document.body, { childList: true, subtree: true });
})();
