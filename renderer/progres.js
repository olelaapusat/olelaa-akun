/*
  Progres staff untuk Owner/Ketua: tugas seperti "Baca laporan sore dari cici" atau "Cek progres Arsyil"
  dapat tombol "Lihat progres <nama>". Isinya: laporan yang ditulis staff, checklist tugas harian hari ini
  (jam selesai & catatan/kendala), isian Tabel nilai hari ini, jobdesk yang masih jalan, dan kehadiran.
*/
const PG = { buka: new Set(), nilai: new Map() };

// cari staff yang disebut di judul tugas (hanya untuk Owner/Ketua)
function pgOrangDari(s) {
  if (!Team.isManager || !/laporan|progres|kerjaan|hasil kerja/i.test(s.judul || '')) return null;
  const judul = (s.judul || '').toLowerCase();
  return [...Team.staff.values()].find((x) => x.user_id !== Team.uid && x.nama && new RegExp('\\b' + x.nama.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(judul)) || null;
}
function pgTombol(s) {
  const o = pgOrangDari(s); if (!o) return null;
  const b = node('button', PG.buka.has(s.id) ? 'ghost sm' : 'primary sm', PG.buka.has(s.id) ? 'Tutup progres' : `Lihat progres ${o.nama}`); b.type = 'button';
  b.onclick = () => { PG.buka.has(s.id) ? PG.buka.delete(s.id) : PG.buka.add(s.id); hjRender(); };
  return b;
}
function pgPanel(li, s) {
  const o = pgOrangDari(s); if (!o || !PG.buka.has(s.id)) return;
  const box = node('div', 'pg-box'); li.appendChild(box);
  const today = hjTgl(new Date()), uid = o.user_id;
  const d = HJ.data;

  // kepala: kehadiran & status
  const ab = d.absen.find((a) => a.staff_id === uid && a.tanggal === today);
  const st = Team.staffStatus(uid);
  const head = node('div', 'pg-head');
  head.appendChild(node('b', '', `${o.nama} · ${hjDiv(o)}`));
  head.appendChild(node('span', 'pill ' + st, st === 'mati' ? 'Offline' : 'Online'));
  head.appendChild(node('small', '', ab ? (ab.status === 'hadir' ? `Masuk ${ab.masuk ? new Date(ab.masuk).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-'}` : IZIN_LABEL?.[ab.status] || ab.status) : 'Belum tercatat masuk hari ini'));
  box.appendChild(head);

  // tugas harian hari ini
  const list = hjSopFor(o, hjHariKe(today));
  const cek = new Map(d.cek.filter((c) => c.staff_id === uid && c.tanggal === today).map((c) => [c.sop_id, c]));
  const selesai = list.filter((x) => cek.get(x.id)?.selesai).length;
  // laporan yang ditulis staff (tugas berjudul "Laporan ...")
  const lap = list.filter((x) => /laporan/i.test(x.judul) && cek.get(x.id)?.catatan);
  if (lap.length) {
    const q = node('div', 'pg-lap');
    q.appendChild(node('span', '', 'Isi laporan:'));
    lap.forEach((x) => q.appendChild(node('p', '', cek.get(x.id).catatan)));
    box.appendChild(q);
  } else if (list.some((x) => /laporan/i.test(x.judul))) box.appendChild(node('p', 'pg-kosong', `${o.nama} belum menulis laporan hari ini.`));

  box.appendChild(node('h4', '', `Tugas harian: ${selesai} dari ${list.length} selesai`));
  box.appendChild(hjBar(list.length ? selesai / list.length * 100 : 0, selesai === list.length && list.length ? 'full' : ''));
  const ul = node('ul', 'pg-list');
  const mnt = new Date().getHours() * 60 + new Date().getMinutes();
  list.forEach((x) => {
    const c = cek.get(x.id), ok = !!c?.selesai, m = pwMenit(x.jam);
    const telat = !ok && m != null && mnt >= m + 30;
    const r = node('li', ok ? 'ok' : telat ? 'telat' : '');
    r.appendChild(node('span', 'pg-ik', ok ? '✓' : telat ? '!' : '·'));
    const t = node('div');
    t.appendChild(node('b', '', `${x.jam ? x.jam + ' ' : ''}${x.judul}`));
    const ket = ok ? `Selesai ${new Date(c.selesai_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}` : telat ? 'Terlambat, belum dikerjakan' : 'Belum';
    t.appendChild(node('small', '', ket + (c?.catatan ? ' · ' + c.catatan : '')));
    r.appendChild(t);
    ul.appendChild(r);
  });
  box.appendChild(ul);

  // isian Tabel nilai hari ini
  const key = uid + '|' + today;
  const nl = PG.nilai.get(key);
  if (nl === undefined) {
    PG.nilai.set(key, null);
    Team.from('oa_nilai').select('jenis,data').eq('staff_id', uid).eq('tanggal', today).then(({ data }) => { PG.nilai.set(key, data || []); hjRender(); });
  } else if (nl?.length && typeof nlJenisId === 'function') {
    box.appendChild(node('h4', '', 'Tabel nilai hari ini'));
    const u2 = node('ul', 'pg-list');
    nl.forEach((x) => { const j = nlJenisId(nlBase(x.jenis)); if (!j) return; const r = node('li', 'ok'); r.appendChild(node('span', 'pg-ik', '▦')); const t = node('div'); t.appendChild(node('b', '', j.judul)); t.appendChild(node('small', '', nlRingkas(j, x.data?.rows || []).replace(' · lihat Tabel nilai', ''))); r.appendChild(t); u2.appendChild(r); });
    box.appendChild(u2);
  }

  // jobdesk yang masih jalan
  const jobs = (typeof kState !== 'undefined' ? kState.jobs || [] : []).filter((j) => j.staff_id === uid && ['baru', 'dikerjakan'].includes(j.status));
  if (jobs.length) {
    box.appendChild(node('h4', '', `Jobdesk berjalan: ${jobs.length}`));
    const u3 = node('ul', 'pg-list');
    jobs.slice(0, 8).forEach((j) => {
      const lewat = j.tenggat && j.tenggat < today;
      const r = node('li', lewat ? 'telat' : ''); r.appendChild(node('span', 'pg-ik', lewat ? '!' : '·'));
      const t = node('div'); t.appendChild(node('b', '', j.judul)); t.appendChild(node('small', '', `${j.status === 'baru' ? 'Belum dimulai' : 'Sedang dikerjakan'}${j.tenggat ? ' · tenggat ' + new Date(j.tenggat + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : ''}${lewat ? ' (lewat)' : ''}${j.catatan ? ' · ' + j.catatan : ''}`));
      r.appendChild(t); u3.appendChild(r);
    });
    box.appendChild(u3);
  }

  // aktivitas hari ini
  const kirim = d.akt.filter((a) => a.staff_id === uid && hjTgl(new Date(a.created_at)) === today);
  const posting = kirim.filter((a) => /^Posting konten/.test(a.aksi || '')).length;
  box.appendChild(node('p', 'hint', `Hari ini: ${kirim.length - posting} balasan terkirim · ${posting} konten diposting · ${Team.accountsOf(uid).filter((r) => r.status === 'aktif').length} akun sedang dibuka.`));

  const bar = node('div', 'nl-bar');
  const b1 = node('button', 'ghost sm', 'Rekap semua staff'); b1.type = 'button'; b1.onclick = () => { HJ.tab = 'rekap'; hjRender(); };
  const b2 = node('button', 'ghost sm', `Tabel nilai ${o.nama}`); b2.type = 'button'; b2.onclick = () => { HJ.tab = 'nilai'; if (typeof NL !== 'undefined') { NL.staff = uid; NL.data = null; } hjRender(); };
  const b3 = node('button', 'ghost sm', 'Segarkan'); b3.type = 'button'; b3.onclick = () => { PG.nilai.delete(key); hjLoad(true); };
  bar.append(b1, b2, b3);
  box.appendChild(bar);
}
