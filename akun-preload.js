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

function actionOf(el) {
  const raw = [el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('data-e2e'), (el.innerText || '').slice(0, 30)]
    .filter(Boolean).join(' ');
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
