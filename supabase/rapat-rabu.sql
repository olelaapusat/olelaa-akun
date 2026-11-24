-- Rapat Rabu: bahan rapat (angka otomatis + catatan Claude), notulen, dan keputusan yang jadi tugas staf.
-- Tugas rapat disimpan di ceo_tugas (sama dengan tugas dari Dasbor CEO), jadi muncul di Tugas Saya (web),
-- pengingat Jumat, dan daftar pekerjaan Olelaa Akun.
create table if not exists public.oa_rapat (
  id uuid primary key default gen_random_uuid(),
  tanggal date not null unique,
  judul text not null default 'Rapat mingguan' check (length(btrim(judul)) between 1 and 120),
  peserta text[] not null default '{}',
  agenda text check (agenda is null or length(agenda) <= 4000),
  ringkasan text check (ringkasan is null or length(ringkasan) <= 12000),
  catatan text check (catatan is null or length(catatan) <= 4000),
  bahan_claude text check (bahan_claude is null or length(bahan_claude) <= 30000),
  tugas jsonb not null default '[]',
  status text not null default 'draf' check (status in ('draf', 'final')),
  final_at timestamptz,
  dibuat_oleh uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.oa_rapat enable row level security;
drop policy if exists "rapat manager" on public.oa_rapat;
create policy "rapat manager" on public.oa_rapat for all to authenticated
  using ((select public.is_manager(auth.uid()))) with check ((select public.is_manager(auth.uid())));

alter table public.ceo_tugas add column if not exists rapat_id uuid references public.oa_rapat(id) on delete cascade;
alter table public.ceo_tugas drop constraint if exists ceo_tugas_check;
alter table public.ceo_tugas drop constraint if exists ceo_tugas_sumber;
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = 'public.ceo_tugas'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%keputusan_id IS NOT NULL%' loop
    execute format('alter table public.ceo_tugas drop constraint %I', c);
  end loop;
end $$;
alter table public.ceo_tugas add constraint ceo_tugas_sumber check (keputusan_id is not null or prioritas_id is not null or rapat_id is not null);

-- Rabu tanggal rapat untuk minggu berjalan (Senin + 2)
create or replace function public.oa_rabu_ini() returns date language sql stable as $$
  select (date_trunc('week', (now() at time zone 'Asia/Jakarta')))::date + 2
$$;

-- Angka otomatis untuk rapat: 7 hari sebelum rapat (Rabu–Selasa) dibanding 7 hari sebelumnya.
create or replace function public.oa_rapat_angka(_tanggal date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d1 date := _tanggal - 7; d2 date := _tanggal - 1; p1 date := _tanggal - 14; p2 date := _tanggal - 8;
  hasil jsonb; rapat_lalu uuid;
begin
  if not public.is_manager(auth.uid()) then raise exception 'Hanya Owner/Admin'; end if;
  select id into rapat_lalu from oa_rapat where tanggal < _tanggal order by tanggal desc limit 1;
  select jsonb_build_object(
    'periode', jsonb_build_object('dari', d1, 'sampai', d2, 'dari_lalu', p1, 'sampai_lalu', p2),
    'penjualan', (select coalesce(jsonb_agg(x order by x->>'platform'), '[]') from (
        select jsonb_build_object('platform', coalesce(platform, '-'),
          'omzet', round(sum(omzet) filter (where tanggal between d1 and d2)),
          'laba', round(sum(laba_kotor) filter (where tanggal between d1 and d2)),
          'trx', count(*) filter (where tanggal between d1 and d2),
          'omzet_lalu', round(sum(omzet) filter (where tanggal between p1 and p2)),
          'laba_lalu', round(sum(laba_kotor) filter (where tanggal between p1 and p2))) x
        from analitik.penjualan where tanggal between p1 and d2 group by platform) s),
    'iklan', (select jsonb_build_object('biaya', round(coalesce(sum(biaya) filter (where tanggal between d1 and d2), 0)),
          'biaya_lalu', round(coalesce(sum(biaya) filter (where tanggal between p1 and p2), 0)),
          'omzet_iklan', round(coalesce(sum(omzet_iklan) filter (where tanggal between d1 and d2), 0)))
        from analitik.iklan where tanggal between p1 and d2),
    'produk_top', (select coalesce(jsonb_agg(jsonb_build_object('produk', produk, 'qty', q, 'omzet', o, 'laba', l)), '[]') from (
        select coalesce(produk, '-') produk, round(sum(qty)) q, round(sum(omzet)) o, round(sum(laba_kotor)) l
        from analitik.penjualan where tanggal between d1 and d2 group by 1 order by 3 desc limit 5) t),
    'tipis', (select count(*) from analitik.penjualan where tanggal between d1 and d2 and omzet > 0 and laba_kotor < omzet * 0.1),
    'retur', jsonb_build_object(
        'minggu_ini', (select count(*) from out_orders where status = 'retur' and returned_at::date between d1 and d2),
        'belum_diproses', (select count(*) from out_orders where status = 'retur' and sale_id is null),
        'batal_belum_kembali', (select count(*) from out_orders where status = 'terkirim' and batal_kirim_at is not null)),
    'stok', jsonb_build_object(
        'kritis', (select count(*) from analitik.stok_motif where jenis = 'jual' and stok <= batas_minimal),
        'minus', (select count(*) from analitik.stok_motif where jenis = 'jual' and stok < 0),
        'kekurangan', (select count(*) from out_stock_debts where status = 'terbuka')),
    'kas', (select nilai from analitik.saldo_kas order by tanggal desc limit 1),
    'tindak_lanjut', (select coalesce(jsonb_agg(jsonb_build_object('judul', t.judul, 'pic', s.nama, 'deadline', t.deadline, 'status', t.status, 'catatan', t.catatan_pic) order by t.deadline nulls last), '[]')
        from ceo_tugas t left join oa_staff s on s.user_id = t.staff_id where rapat_lalu is not null and t.rapat_id = rapat_lalu),
    'terlambat', (select coalesce(jsonb_agg(jsonb_build_object('judul', t.judul, 'pic', s.nama, 'deadline', t.deadline, 'status', t.status) order by t.deadline), '[]')
        from ceo_tugas t left join oa_staff s on s.user_id = t.staff_id where t.status <> 'selesai' and t.deadline < _tanggal),
    'keputusan_ceo', (select coalesce(jsonb_agg(jsonb_build_object('judul', k.judul, 'pic', s.nama, 'persetujuan', k.persetujuan, 'dampak_rp', k.dampak_rp) order by k.urutan), '[]')
        from ceo_keputusan k left join oa_staff s on s.user_id = k.pic where k.minggu = _tanggal - 2)
  ) into hasil;
  return hasil;
end $$;
revoke all on function public.oa_rapat_angka(date) from public, anon;
grant execute on function public.oa_rapat_angka(date) to authenticated;

-- Simpan notulen. Saat difinalkan, tiap baris tugas (judul + PIC) dibuatkan ceo_tugas & PIC diberi tahu lewat Olelaa Akun.
-- Baris yang sudah jadi tugas menyimpan tugas_id, jadi finalkan ulang tidak membuat tugas dobel.
create or replace function public.oa_rapat_simpan(_tanggal date, _judul text, _peserta text[], _agenda text, _ringkasan text, _catatan text, _tugas jsonb, _final boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r_id uuid; t jsonb; baru jsonb := '[]'; tid uuid; dibuat int := 0; pic uuid; nama text;
begin
  if not public.is_manager(auth.uid()) then raise exception 'Hanya Owner/Admin'; end if;
  if jsonb_array_length(coalesce(_tugas, '[]')) > 40 then raise exception 'Maksimal 40 tugas per rapat'; end if;
  insert into oa_rapat (tanggal, judul, peserta, agenda, ringkasan, catatan, dibuat_oleh)
  values (_tanggal, coalesce(nullif(btrim(_judul), ''), 'Rapat mingguan'), coalesce(_peserta, '{}'), nullif(_agenda, ''), nullif(_ringkasan, ''), nullif(_catatan, ''), auth.uid())
  on conflict (tanggal) do update set judul = excluded.judul, peserta = excluded.peserta, agenda = excluded.agenda,
    ringkasan = excluded.ringkasan, catatan = excluded.catatan, updated_at = now()
  returning id into r_id;
  select coalesce(full_name, 'Owner') into nama from profiles where id = auth.uid();
  for t in select * from jsonb_array_elements(coalesce(_tugas, '[]')) loop
    continue when coalesce(btrim(t->>'judul'), '') = '';
    tid := nullif(t->>'tugas_id', '')::uuid;
    pic := nullif(t->>'staff_id', '')::uuid;
    if _final and tid is null and pic is not null then
      insert into ceo_tugas (rapat_id, staff_id, judul, rincian, deadline)
      values (r_id, pic, left(btrim(t->>'judul'), 200), nullif(left(coalesce(t->>'rincian', ''), 1000), ''), nullif(t->>'deadline', '')::date)
      returning id into tid;
      insert into oa_agent_catatan (jenis, judul, isi, untuk, dibuat_oleh)
      values ('tugas', left('Tugas dari rapat ' || to_char(_tanggal, 'DD-MM') || ': ' || btrim(t->>'judul'), 200),
        'Hasil rapat ' || to_char(_tanggal, 'DD-MM-YYYY') || E'.\n\nTugas: ' || btrim(t->>'judul') ||
        coalesce(E'\nRincian: ' || nullif(t->>'rincian', ''), '') ||
        coalesce(E'\nTenggat: ' || to_char(nullif(t->>'deadline', '')::date, 'DD-MM-YYYY'), '') ||
        E'\n\nUbah status di OlelaaGudang > Tugas Saya.', array[pic], auth.uid());
      dibuat := dibuat + 1;
    elsif tid is not null then
      update ceo_tugas set judul = left(btrim(t->>'judul'), 200), rincian = nullif(left(coalesce(t->>'rincian', ''), 1000), ''),
        deadline = nullif(t->>'deadline', '')::date where id = tid and rapat_id = r_id;
    end if;
    baru := baru || jsonb_build_object('judul', btrim(t->>'judul'), 'rincian', coalesce(t->>'rincian', ''), 'staff_id', coalesce(t->>'staff_id', ''),
      'deadline', coalesce(t->>'deadline', ''), 'tugas_id', coalesce(tid::text, ''));
  end loop;
  update oa_rapat set tugas = baru,
    status = case when _final then 'final' else status end,
    final_at = case when _final then coalesce(final_at, now()) else final_at end
  where id = r_id;
  return jsonb_build_object('id', r_id, 'tugas_dibuat', dibuat);
end $$;
revoke all on function public.oa_rapat_simpan(date, text, text[], text, text, text, jsonb, boolean) from public, anon;
grant execute on function public.oa_rapat_simpan(date, text, text[], text, text, text, jsonb, boolean) to authenticated;

-- Catatan Claude jenis 'rapat' = bahan rapat Rabu minggu ini
alter table public.oa_agent_catatan drop constraint if exists oa_agent_catatan_jenis_check;
alter table public.oa_agent_catatan add constraint oa_agent_catatan_jenis_check
  check (jenis = any (array['kompetitor','tren','harian','template','lain','keputusan','tugas','data','rapat']));
