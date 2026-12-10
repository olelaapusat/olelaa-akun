-- Olelaa Akun: halaman Strategi (khusus Owner) dan Balas Ulasan (semua staf; template diatur Owner/Ketua).
-- Jalankan sekali di Supabase SQL editor (aman dijalankan ulang).

-- ---------- Strategi: PESTEL, Five Forces, VRIO, SWOT, strategi silang, prioritas ----------
create table if not exists public.oa_strategi (
  periode text not null check (periode ~ '^\d{4}-\d{2}$'),
  jenis text not null check (jenis in ('pestel', 'lima', 'vrio', 'swot', 'tows', 'prioritas')),
  baris jsonb not null default '[]'::jsonb check (jsonb_typeof(baris) = 'array' and jsonb_array_length(baris) <= 60),
  catatan text check (catatan is null or length(catatan) <= 4000),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (periode, jenis)
);
alter table public.oa_strategi enable row level security;
drop policy if exists "owner baca strategi" on public.oa_strategi;
create policy "owner baca strategi" on public.oa_strategi for select to authenticated using ((select public.oa_is_owner()));
drop policy if exists "owner tulis strategi" on public.oa_strategi;
create policy "owner tulis strategi" on public.oa_strategi for insert to authenticated with check ((select public.oa_is_owner()));
drop policy if exists "owner ubah strategi" on public.oa_strategi;
create policy "owner ubah strategi" on public.oa_strategi for update to authenticated
  using ((select public.oa_is_owner())) with check ((select public.oa_is_owner()));
drop policy if exists "owner hapus strategi" on public.oa_strategi;
create policy "owner hapus strategi" on public.oa_strategi for delete to authenticated using ((select public.oa_is_owner()));
grant select, insert, update, delete on public.oa_strategi to authenticated;

-- ---------- Template balasan ulasan ----------
create table if not exists public.oa_balasan_template (
  id uuid primary key default gen_random_uuid(),
  kategori text not null check (kategori in ('puas', 'hasil_bagus', 'mudah_pasang', 'kirim_cepat', 'kurang_rekat', 'rusak', 'salah_kirim', 'telat', 'warna_beda', 'kecewa_umum')),
  platform text not null default 'semua' check (platform in ('semua', 'shopee', 'tiktok')),
  teks text not null check (length(btrim(teks)) between 10 and 1000),
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.oa_balasan_template enable row level security;
drop policy if exists "anggota baca template balasan" on public.oa_balasan_template;
create policy "anggota baca template balasan" on public.oa_balasan_template for select to authenticated using ((select public.oa_is_member()));
drop policy if exists "manager tulis template balasan" on public.oa_balasan_template;
create policy "manager tulis template balasan" on public.oa_balasan_template for all to authenticated
  using ((select public.oa_is_manager())) with check ((select public.oa_is_manager()));
grant select, insert, update, delete on public.oa_balasan_template to authenticated;

-- versi 2.0: kategori baru 'panjang_kurang' & 'tipis' (+3 template masing-masing, diisi lewat migrasi Supabase)
alter table public.oa_balasan_template drop constraint if exists oa_balasan_template_kategori_check;
alter table public.oa_balasan_template add constraint oa_balasan_template_kategori_check check (kategori = any (array[
  'puas','hasil_bagus','mudah_pasang','kirim_cepat','kurang_rekat','rusak','salah_kirim','telat','warna_beda','kecewa_umum','panjang_kurang','tipis']));
