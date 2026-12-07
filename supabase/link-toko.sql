-- LINK SHOPEE (versi 1.91): link produk yang sudah dipendekkan, disimpan bersama untuk tim.
create table if not exists public.oa_link_toko (
  id          uuid primary key default gen_random_uuid(),
  staff_id    uuid not null default auth.uid() references public.oa_staff(user_id) on delete cascade,
  nama        text check (nama is null or length(nama) <= 120),
  toko        text check (toko is null or length(toko) <= 80),
  link_pendek text not null unique check (link_pendek ~ '^https?://' and length(link_pendek) <= 300),
  link_asli   text check (link_asli is null or length(link_asli) <= 2000),
  created_at  timestamptz not null default now()
);
create index if not exists oa_link_toko_baru on public.oa_link_toko (created_at desc);
alter table public.oa_link_toko enable row level security;
drop policy if exists oa_lt_baca on public.oa_link_toko;
drop policy if exists oa_lt_tulis on public.oa_link_toko;
drop policy if exists oa_lt_ubah on public.oa_link_toko;
drop policy if exists oa_lt_hapus on public.oa_link_toko;
create policy oa_lt_baca on public.oa_link_toko for select to authenticated using (public.oa_is_member());
create policy oa_lt_tulis on public.oa_link_toko for insert to authenticated with check (staff_id = auth.uid() and public.oa_is_member());
create policy oa_lt_ubah on public.oa_link_toko for update to authenticated
  using (staff_id = auth.uid() or public.oa_is_manager()) with check (staff_id = auth.uid() or public.oa_is_manager());
create policy oa_lt_hapus on public.oa_link_toko for delete to authenticated using (staff_id = auth.uid() or public.oa_is_manager());
grant select, insert, update, delete on public.oa_link_toko to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'oa_link_toko') then
    alter publication supabase_realtime add table public.oa_link_toko;
  end if;
end $$;

-- versi 1.93: beberapa teks (caption) siap salin per link
alter table public.oa_link_toko add column if not exists teks text[] not null default '{}';
alter table public.oa_link_toko drop constraint if exists oa_link_toko_teks_check;
alter table public.oa_link_toko add constraint oa_link_toko_teks_check check (cardinality(teks) <= 20 and length(array_to_string(teks, '')) <= 20000);
