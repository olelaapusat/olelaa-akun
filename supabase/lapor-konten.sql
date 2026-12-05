-- =====================================================================
-- LAPORAN KONTEN (versi 1.86)
-- Staff melapor konten yang sudah dibuat/diposting (checklist harian) dan konten viral (views banyak)
-- lengkap dengan link, supaya Owner bisa cek dan semua orang bisa menyalin link-nya.
-- =====================================================================
create table if not exists public.oa_lapor_konten (
  id         uuid primary key default gen_random_uuid(),
  staff_id   uuid not null default auth.uid() references public.oa_staff(user_id) on delete cascade,
  jenis      text not null check (jenis in ('dibuat', 'viral')),
  platform   text not null check (length(platform) between 1 and 30),
  akun_nama  text check (akun_nama is null or length(akun_nama) <= 80),
  link       text not null check (link ~ '^https?://' and length(link) <= 500),
  judul      text check (judul is null or length(judul) <= 200),
  views      bigint check (views is null or views >= 0),
  catatan    text check (catatan is null or length(catatan) <= 300),
  tanggal    date not null default (now() at time zone 'Asia/Jakarta')::date,
  dicek      boolean not null default false,
  dicek_oleh uuid references public.oa_staff(user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists oa_lk_tgl on public.oa_lapor_konten (tanggal desc);
alter table public.oa_lapor_konten enable row level security;
drop policy if exists oa_lk_baca  on public.oa_lapor_konten;
drop policy if exists oa_lk_tulis on public.oa_lapor_konten;
drop policy if exists oa_lk_ubah  on public.oa_lapor_konten;
drop policy if exists oa_lk_hapus on public.oa_lapor_konten;
-- semua anggota tim bisa melihat dan menyalin link
create policy oa_lk_baca  on public.oa_lapor_konten for select to authenticated using (public.oa_is_member());
create policy oa_lk_tulis on public.oa_lapor_konten for insert to authenticated
  with check (staff_id = auth.uid() and public.oa_is_member() and dicek = false);
-- pemilik laporan memperbarui views/link; Owner & Ketua menandai sudah dicek
create policy oa_lk_ubah  on public.oa_lapor_konten for update to authenticated
  using (staff_id = auth.uid() or public.oa_is_manager())
  with check (staff_id = auth.uid() or public.oa_is_manager());
-- salah input: dihapus sendiri di hari yang sama, atau oleh Owner & Ketua
create policy oa_lk_hapus on public.oa_lapor_konten for delete to authenticated
  using ((staff_id = auth.uid() and tanggal = (now() at time zone 'Asia/Jakarta')::date) or public.oa_is_manager());
grant select, insert, update, delete on public.oa_lapor_konten to authenticated;

-- staff tidak boleh menandai laporannya sendiri "sudah dicek"
create or replace function public.oa_lk_jaga() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.oa_is_manager() then
    new.dicek := old.dicek; new.dicek_oleh := old.dicek_oleh; new.staff_id := old.staff_id;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists oa_lk_jaga on public.oa_lapor_konten;
create trigger oa_lk_jaga before update on public.oa_lapor_konten for each row execute function public.oa_lk_jaga();

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'oa_lapor_konten') then
    alter publication supabase_realtime add table public.oa_lapor_konten;
  end if;
end $$;

-- versi 1.87: jenis 'referensi' (contoh konten dari Owner ke tim; hanya Owner & Ketua), kolom untuk
alter table public.oa_lapor_konten drop constraint if exists oa_lapor_konten_jenis_check;
alter table public.oa_lapor_konten add constraint oa_lapor_konten_jenis_check check (jenis in ('dibuat', 'viral', 'referensi'));
alter table public.oa_lapor_konten add column if not exists untuk uuid references public.oa_staff(user_id) on delete set null;
drop policy if exists oa_lk_tulis on public.oa_lapor_konten;
create policy oa_lk_tulis on public.oa_lapor_konten for insert to authenticated
  with check (staff_id = auth.uid() and public.oa_is_member() and dicek = false
              and (jenis <> 'referensi' or public.oa_is_manager()));
