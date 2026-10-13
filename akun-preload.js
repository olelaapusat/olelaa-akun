// Berjalan di jendela tiap akun. Hanya melaporkan JENIS tombol yang diklik
// (Suka, Komen, Kirim, dll.) ke dashboard. Isi chat/komen tidak dibaca.
const { ipcRenderer } = require('electron');

// [pola nama tombol, label aksi, pos robot]
const RULES = [
  [/\b(unlike|batal suka|tidak suka lagi)\b/i, 'Batal suka', 'reaksi'],
  [/\b(like|suka|love|menyukai)\b/i, 'Suka', 'reaksi'],
  [/\b(reply|balas)\b/i, 'Balas komentar', 'komen'],
  [/\b(comment|komentar|komen)\b/i, 'Buka komentar', 'komen'],
  [/\b(send|kirim|post|posting|publish|unggah|upload)\b/i, 'Kirim', 'kirim'],
  [/\b(share|bagikan|repost)\b/i, 'Bagikan', 'reaksi'],
  [/\b(follow|ikuti)\b/i, 'Ikuti', 'reaksi'],
  [/\b(save|simpan)\b/i, 'Simpan', 'reaksi']
];

// Halaman membuat/mengunggah konten (TikTok Studio upload, Business Suite composer, Seller Center video, dll.).
// Di halaman ini tombol Post/Posting/Unggah/Publish dicatat sebagai "Posting konten", bukan "Kirim" chat.
const UPLOAD_PAGE = /upload|composer|\/create|creator|content\/(new|post)|video\/(new|upload|post)|reels?\/create|publish/i;
const POST_BUTTON = /\b(post|posting|posted|publish|publikasikan|terbitkan|unggah|upload|bagikan sekarang|share now|schedule|jadwalkan)\b/i;
const onUploadPage = () => UPLOAD_PAGE.test(location.pathname + location.search + location.hash);

function actionOf(el) {
  const raw = [el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('data-e2e'), (el.innerText || '').slice(0, 30)]
    .filter(Boolean).join(' ');
  if (onUploadPage() && POST_BUTTON.test(raw) && !/\b(reply|balas|comment|komen)/i.test(raw)) return { name: 'Posting konten', st: 'kirim' };
  for (const [re, name, st] of RULES) if (re.test(raw)) return { name, st };
  return null;
}

let last = { name: '', at: 0 };
function report(act) {
  const now = Date.now();
  if (act.name === last.name && now - last.at < 800) return;
  last = { name: act.name, at: now };
  ipcRenderer.send('acc-action', act);
}

window.addEventListener('click', (e) => {
  let el = e.target;
  for (let i = 0; el && i < 6; i++, el = el.parentElement) {
    if (!(el instanceof Element)) break;
    if (el.matches('button, a, [role="button"], [aria-label], [data-e2e]')) {
      const act = actionOf(el);
      if (act) return report(act);
    }
  }
}, true);

window.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
  const a = document.activeElement;
  if (a && (a.isContentEditable || a.tagName === 'TEXTAREA')) report({ name: 'Kirim (Enter)', st: 'kirim' });
}, true);

// Memilih file video/foto untuk diunggah. Hanya kejadiannya yang dicatat; nama dan isi file tidak dikirim.
window.addEventListener('change', (e) => {
  const el = e.target;
  if (el && el.tagName === 'INPUT' && el.type === 'file' && el.files && el.files.length) {
    report({ name: el.files.length > 1 ? `Pilih ${el.files.length} file konten` : 'Pilih file konten', st: 'ketik' });
  }
}, true);
