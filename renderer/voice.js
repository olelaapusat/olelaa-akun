/*
  Voiceover: naskah -> suara lewat VoiceStudio yang berjalan di komputer yang sama (http://127.0.0.1:3900).
  Hasilnya bisa diputar dulu, lalu disimpan sebagai file. Tidak ada upload otomatis.
*/
const dlgVoice = $('#dlgVoice');
const formVoice = $('#formVoice');
const vsErr = (m) => { $('#vsErr').textContent = m || ''; $('#vsErr').hidden = !m; };
let vsReady = false;

async function vsCheck() {
  const s = $('#vsState');
  s.className = 'vs-state';
  s.textContent = 'Memeriksa VoiceStudio…';
  const r = await window.api.vsStatus();
  vsReady = r.ok;
  $('#vsGo').disabled = !r.ok;
  $('#vsGet').hidden = r.ok;
  if (!r.ok) {
    s.classList.add('bad');
    s.textContent = r.error;
    return;
  }
  s.classList.add('good');
  const where = (await window.api.vsGetCfg()).isDefault ? '' : ' (dari komputer lain)';
  s.textContent = r.voices.length
    ? `VoiceStudio siap${where}. ${r.voices.length} suara tersimpan.`
    : `VoiceStudio siap${where}. Belum ada suara tersimpan, jadi suara bawaan yang dipakai. Tambah suara brand di aplikasi VoiceStudio (menu Voice cloning).`;
  const keep = formVoice.voice.value;
  $('#vsVoice').innerHTML = '<option value="default">Suara bawaan</option>';
  r.voices.forEach((v) => {
    const o = document.createElement('option');
    o.value = v.id;
    o.textContent = v.language ? `${v.name} (${v.language})` : v.name;
    $('#vsVoice').appendChild(o);
  });
  if ([...$('#vsVoice').options].some((o) => o.value === keep)) formVoice.voice.value = keep;
}

async function vsLoadCfg() {
  const c = await window.api.vsGetCfg();
  formVoice.vsUrl.value = c.isDefault ? '' : c.url.replace(/^http:\/\//, '').replace(/:3900$/, '');
  formVoice.vsPin.value = c.pin || '';
  $('#vsRemote').open = !c.isDefault;
}
$('#btnVoice').onclick = async () => { vsErr(''); dlgVoice.showModal(); await vsLoadCfg(); vsCheck(); };
$('#vsConnect').onclick = async () => {
  vsErr('');
  if (!formVoice.vsUrl.value.trim()) { vsErr('Isi alamat komputer VoiceStudio dulu, misalnya 192.168.1.10.'); return; }
  const r = await window.api.vsSetCfg({ url: formVoice.vsUrl.value, pin: formVoice.vsPin.value });
  if (!r.ok) { vsErr(r.error); return; }
  vsCheck();
};
$('#vsLocal').onclick = async () => {
  await window.api.vsSetCfg({ url: '', pin: '' });
  await vsLoadCfg();
  vsCheck();
};
$('#vsTutup').onclick = () => dlgVoice.close();
$('#vsRetry').onclick = () => vsCheck();
$('#vsGet').onclick = () => window.api.vsOpenApp();
formVoice.text.addEventListener('input', () => { $('#vsCount').textContent = formVoice.text.value.length.toLocaleString('id-ID'); vsErr(''); });
formVoice.speed.addEventListener('input', () => { $('#vsSpeedVal').textContent = Number(formVoice.speed.value).toFixed(1).replace('.', ',') + 'x'; });

formVoice.addEventListener('submit', async (e) => {
  e.preventDefault();
  vsErr('');
  if (!formVoice.text.value.trim()) { vsErr('Naskah masih kosong.'); formVoice.text.focus(); return; }
  const btn = $('#vsGo');
  btn.disabled = true;
  btn.textContent = 'Membuat suara…';
  $('#vsResult').hidden = true;
  const t0 = performance.now();
  try {
    const r = await window.api.vsSpeak({
      text: formVoice.text.value, voice: formVoice.voice.value, language: formVoice.language.value, speed: formVoice.speed.value, format: 'mp3'
    });
    if (!r.ok) { vsErr(r.error); return; }
    $('#vsAudio').src = r.dataUrl;
    $('#vsResult').hidden = false;
    $('#vsState').textContent = `Selesai dalam ${((performance.now() - t0) / 1000).toFixed(1).replace('.', ',')} detik. Dengarkan dulu, lalu simpan.`;
  } finally {
    btn.disabled = !vsReady;
    btn.textContent = 'Buat suara';
  }
});

$('#vsSave').onclick = async () => {
  const r = await window.api.vsSave(formVoice.filename.value || formVoice.text.value.slice(0, 40));
  if (r.ok) $('#vsState').textContent = `Tersimpan: ${r.path}`;
  else if (!r.canceled) vsErr(r.error);
};
dlgVoice.addEventListener('close', () => { const a = $('#vsAudio'); a.pause(); });
