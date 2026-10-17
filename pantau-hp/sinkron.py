# Salin tampilan kantor (office.js, gambar, gaya .o-*) dari Olelaa Akun ke Pantau Tim HP.
# Jalankan dari folder repo:  python3 pantau-hp/sinkron.py
import os, re, shutil
R = os.path.dirname(os.path.abspath(__file__)); A = os.path.join(R, '..', 'renderer')
shutil.copy(os.path.join(A, 'office.js'), os.path.join(R, 'office.js'))
dst = os.path.join(R, 'assets', 'office')
if os.path.exists(dst): shutil.rmtree(dst)
shutil.copytree(os.path.join(A, 'assets', 'office'), dst)
css = open(os.path.join(A, 'style.css'), encoding='utf8').read()
css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
out, i, depth, start = [], 0, 0, 0
while i < len(css):
    c = css[i]
    if c == '{': depth += 1
    elif c == '}':
        depth -= 1
        if depth == 0:
            block = css[start:i + 1].strip(); sel = block[:block.index('{')]
            if '.o-' in sel or re.match(r'@keyframes\s+(o[A-Z]|st[A-Z])', sel) or (sel.startswith('@media') and '.o-' in block):
                out.append(block)
            start = i + 1
    i += 1
open(os.path.join(R, 'kantor.css'), 'w', encoding='utf8').write('/* disalin otomatis dari renderer/style.css oleh sinkron.py */\n' + '\n'.join(out) + '\n')
print('ok', len(out), 'aturan gaya')
