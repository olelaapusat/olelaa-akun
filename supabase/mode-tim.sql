-- =====================================================================
-- Olelaa Akun: Mode Tim (versi 3: peran Ketua, tugas balas komentar, bank template, lihat layar staff)
-- Jalankan di Supabase: Dashboard > SQL Editor > New query > tempel semua > Run.
-- Aman dijalankan ulang, juga kalau versi 1 sudah pernah dijalankan.
-- Hanya MENAMBAH/MEMPERBARUI tabel berawalan "oa_", tidak menyentuh tabel Gudang/Keuangan.
-- Tidak ada data yang dihapus: tugas lama dinonaktifkan, bukan dihapus.
-- =====================================================================

-- 1. Profil staff (satu baris per login Supabase)
create table if not exists public.oa_staff (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text,
  nama       text not null check (length(trim(nama)) between 1 and 60),
  tim        text not null default 'lainnya',
  peran      text not null default 'staff',
  last_seen  timestamptz not null default now(),
  created_at timestamptz not null default now()
);
-- peran: staff, ketua (mengatur tugas tim), owner (semua, termasuk mengangkat ketua)
alter table public.oa_staff drop constraint if exists oa_staff_peran_check;
alter table public.oa_staff add constraint oa_staff_peran_check check (peran in ('staff', 'ketua', 'owner'));

-- 2. Status tiap akun yang dipegang staff (satu baris per akun)
create table if not exists public.oa_status (
  id         text primary key,                       -- "<user_id>:<id akun lokal>"
  staff_id   uuid not null references public.oa_staff(user_id) on delete cascade,
  akun_nama  text not null,
  platform   text not null,
  jenis      text not null default 'brand' check (jenis in ('brand', 'pribadi')),
  status     text not null check (status in ('mati', 'memuat', 'aktif', 'error', 'jeda')),
  updated_at timestamptz not null default now()
);

-- 3. Riwayat aksi (Suka, Balas komentar, Kirim, dll). Untuk animasi dan analitik.
create table if not exists public.oa_aktivitas (
  id         bigserial primary key,
  staff_id   uuid not null references public.oa_staff(user_id) on delete cascade,
  akun_nama  text not null,
  platform   text not null,
  aksi       text not null check (length(aksi) <= 60),
  pos        text check (pos in ('buka', 'komen', 'reaksi', 'ketik', 'kirim')),
  created_at timestamptz not null default now()
);
create index if not exists oa_aktivitas_waktu on public.oa_aktivitas (created_at desc);
create index if not exists oa_aktivitas_staff on public.oa_aktivitas (staff_id, created_at desc);
create index if not exists oa_status_staff on public.oa_status (staff_id);

-- Batas akun pribadi: satu per platform per staff (akun brand tidak dibatasi)
create unique index if not exists oa_status_satu_pribadi
  on public.oa_status (staff_id, platform) where jenis = 'pribadi';

-- 4. Tugas balas komentar pembeli: siapa memegang akun brand / konten apa, kapan.
--    Balasan selalu dikirim dari akun brand itu sendiri.
create table if not exists public.oa_tugas (
  id          uuid primary key default gen_random_uuid(),
  akun_nama   text not null,
  platform    text not null,
  konten      text check (konten is null or length(konten) <= 200),   -- kosong = semua konten di akun itu
  staff_id    uuid not null references public.oa_staff(user_id) on delete cascade,
  shift       text not null default 'semua' check (shift in ('pagi', 'siang', 'malam', 'semua')),
  hari        smallint[] not null default '{1,2,3,4,5,6,7}',          -- 1 = Senin ... 7 = Minggu
  aktif       boolean not null default true,
  dibuat_oleh uuid references public.oa_staff(user_id) on delete set null,
  created_at  timestamptz not null default now(),
  nonaktif_at timestamptz
);
create index if not exists oa_tugas_staff on public.oa_tugas (staff_id) where aktif;

-- 5. Bank template balasan untuk seluruh tim (satu baris, diatur Owner/Ketua)
create table if not exists public.oa_template_bank (
  id         smallint primary key default 1 check (id = 1),
  teks       text not null check (length(teks) <= 20000),
  updated_by uuid references public.oa_staff(user_id) on delete set null,
  updated_at timestamptz not null default now()
);

-- 6. Fungsi bantu (security definer supaya aturan tidak saling memanggil diri sendiri)
create or replace function public.oa_is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.oa_staff where user_id = auth.uid() and peran = 'owner');
$$;
create or replace function public.oa_is_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.oa_staff where user_id = auth.uid() and peran in ('owner', 'ketua'));
$$;
create or replace function public.oa_is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.oa_staff where user_id = auth.uid());
$$;
create or replace function public.oa_my_peran() returns text
language sql stable security definer set search_path = public as $$
  select peran from public.oa_staff where user_id = auth.uid();
$$;

-- 7. Aturan akses (RLS)
alter table public.oa_staff         enable row level security;
alter table public.oa_status        enable row level security;
alter table public.oa_aktivitas     enable row level security;
alter table public.oa_tugas         enable row level security;
alter table public.oa_template_bank enable row level security;

-- staff: lihat diri sendiri; Owner & Ketua lihat semua. Hanya Owner yang bisa mengubah peran/tim orang lain.
drop policy if exists oa_staff_baca   on public.oa_staff;
drop policy if exists oa_staff_daftar on public.oa_staff;
drop policy if exists oa_staff_ubah   on public.oa_staff;
create policy oa_staff_baca on public.oa_staff for select to authenticated
  using (user_id = auth.uid() or public.oa_is_manager());
create policy oa_staff_daftar on public.oa_staff for insert to authenticated
  with check (user_id = auth.uid() and peran = 'staff');
create policy oa_staff_ubah on public.oa_staff for update to authenticated
  using (user_id = auth.uid() or public.oa_is_owner())
  with check (public.oa_is_owner() or (user_id = auth.uid() and peran = public.oa_my_peran()));

drop policy if exists oa_status_baca  on public.oa_status;
drop policy if exists oa_status_tulis on public.oa_status;
drop policy if exists oa_status_ubah  on public.oa_status;
drop policy if exists oa_status_hapus on public.oa_status;
create policy oa_status_baca on public.oa_status for select to authenticated
  using (staff_id = auth.uid() or public.oa_is_manager());
create policy oa_status_tulis on public.oa_status for insert to authenticated
  with check (staff_id = auth.uid() and id like auth.uid()::text || ':%');
create policy oa_status_ubah on public.oa_status for update to authenticated
  using (staff_id = auth.uid()) with check (staff_id = auth.uid());
create policy oa_status_hapus on public.oa_status for delete to authenticated
  using (staff_id = auth.uid());

drop policy if exists oa_aktivitas_baca  on public.oa_aktivitas;
drop policy if exists oa_aktivitas_tulis on public.oa_aktivitas;
create policy oa_aktivitas_baca on public.oa_aktivitas for select to authenticated
  using (staff_id = auth.uid() or public.oa_is_manager());
create policy oa_aktivitas_tulis on public.oa_aktivitas for insert to authenticated
  with check (staff_id = auth.uid());

-- tugas: staff lihat tugasnya sendiri; Owner & Ketua lihat, buat, dan menonaktifkan. Tidak ada hapus.
drop policy if exists oa_tugas_baca  on public.oa_tugas;
drop policy if exists oa_tugas_buat  on public.oa_tugas;
drop policy if exists oa_tugas_ubah  on public.oa_tugas;
create policy oa_tugas_baca on public.oa_tugas for select to authenticated
  using (staff_id = auth.uid() or public.oa_is_manager());
create policy oa_tugas_buat on public.oa_tugas for insert to authenticated
  with check (public.oa_is_manager() and dibuat_oleh = auth.uid());
create policy oa_tugas_ubah on public.oa_tugas for update to authenticated
  using (public.oa_is_manager()) with check (public.oa_is_manager());

-- bank template: semua anggota tim bisa membaca; Owner & Ketua yang menulis
drop policy if exists oa_tpl_baca  on public.oa_template_bank;
drop policy if exists oa_tpl_tulis on public.oa_template_bank;
drop policy if exists oa_tpl_ubah  on public.oa_template_bank;
create policy oa_tpl_baca on public.oa_template_bank for select to authenticated
  using (public.oa_is_member());
create policy oa_tpl_tulis on public.oa_template_bank for insert to authenticated
  with check (public.oa_is_manager() and updated_by = auth.uid());
create policy oa_tpl_ubah on public.oa_template_bank for update to authenticated
  using (public.oa_is_manager()) with check (public.oa_is_manager() and updated_by = auth.uid());

grant select, insert, update on public.oa_staff to authenticated;
grant select, insert, update, delete on public.oa_status to authenticated;
grant select, insert on public.oa_aktivitas to authenticated;
grant select, insert, update on public.oa_tugas to authenticated;
grant select, insert, update on public.oa_template_bank to authenticated;
grant usage on sequence public.oa_aktivitas_id_seq to authenticated;

-- 8. Kirim perubahan secara langsung (realtime) ke aplikasi
do $$
declare t text;
begin
  foreach t in array array['oa_staff', 'oa_status', 'oa_aktivitas', 'oa_tugas', 'oa_template_bank'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- 8b. Lihat layar staff (versi 3). Gambar dikirim lewat realtime broadcast PRIVAT,
--     tidak disimpan di tabel mana pun. Staff hanya mengirim ke topik miliknya sendiri,
--     dan hanya Owner/Ketua yang bisa melihat atau meminta.
do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists oa_layar_baca on realtime.messages';
    execute 'drop policy if exists oa_layar_kirim on realtime.messages';
    execute $p$
      create policy oa_layar_baca on realtime.messages for select to authenticated using (
        (realtime.topic() like 'oa-%' and public.oa_is_manager())
        or realtime.topic() in ('oa-layar:' || auth.uid()::text, 'oa-minta:' || auth.uid()::text)
      )$p$;
    execute $p$
      create policy oa_layar_kirim on realtime.messages for insert to authenticated with check (
        realtime.topic() = 'oa-layar:' || auth.uid()::text
        or (realtime.topic() like 'oa-minta:%' and public.oa_is_manager())
      )$p$;
  end if;
end $$;

-- =====================================================================
-- 9. JADIKAN DIRI SENDIRI OWNER
-- Setelah Mas login sekali di Olelaa Akun (Mode tim), jalankan HANYA baris ini:
--
--   update public.oa_staff set peran = 'owner' where email = 'olelapusat@gmail.com';
--
-- Ketua cukup diangkat dari aplikasi: tab Tim > klik staff > Peran > Ketua.
-- =====================================================================
