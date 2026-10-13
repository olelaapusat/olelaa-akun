-- =====================================================================
-- Olelaa Akun: Mode Tim (versi 4: + bank hook & CTA per platform, jobdesk konten)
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

-- =====================================================================
-- 7b. STUDIO KONTEN (versi 3): bank hook & CTA, jenis jobdesk, jobdesk
-- =====================================================================

-- Bank hook & CTA bersama. Semua anggota tim boleh menambah; hanya Owner/Ketua yang menonaktifkan.
create table if not exists public.oa_konten_bank (
  id          uuid primary key default gen_random_uuid(),
  jenis       text not null check (jenis in ('hook', 'cta')),
  teks        text not null check (length(trim(teks)) between 3 and 300),
  kategori    text not null default 'Umum' check (length(kategori) <= 40),
  dipakai     integer not null default 0,
  aktif       boolean not null default true,
  dibuat_oleh uuid references public.oa_staff(user_id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists oa_konten_bank_jenis on public.oa_konten_bank (jenis) where aktif;
-- hook/CTA per platform (versi 4)
alter table public.oa_konten_bank add column if not exists platform text not null default 'Semua';
alter table public.oa_konten_bank drop constraint if exists oa_konten_bank_platform_cek;
alter table public.oa_konten_bank add constraint oa_konten_bank_platform_cek
  check (platform in ('Semua', 'TikTok', 'Instagram', 'Facebook', 'Shopee', 'YouTube'));

-- Jenis jobdesk (bisa ditambah Owner/Ketua)
create table if not exists public.oa_jobdesk_jenis (
  id         uuid primary key default gen_random_uuid(),
  nama       text not null unique check (length(trim(nama)) between 2 and 40),
  aktif      boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.oa_jobdesk_jenis (nama) values
  ('Buat video AI'), ('Edit video'), ('Voiceover'), ('Upload konten'), ('Balas komentar'), ('Foto produk')
on conflict (nama) do nothing;

-- Jobdesk: siapa mengerjakan apa, untuk akun mana, kapan tenggatnya
create table if not exists public.oa_jobdesk (
  id          uuid primary key default gen_random_uuid(),
  judul       text not null check (length(trim(judul)) between 2 and 120),
  jenis       text not null check (length(jenis) <= 40),
  akun_nama   text check (akun_nama is null or length(akun_nama) <= 80),
  platform    text,
  staff_id    uuid not null references public.oa_staff(user_id) on delete cascade,
  tenggat     date,
  status      text not null default 'baru' check (status in ('baru', 'dikerjakan', 'review', 'selesai', 'batal')),
  naskah      text check (naskah is null or length(naskah) <= 20000),
  catatan     text check (catatan is null or length(catatan) <= 1000),
  dibuat_oleh uuid references public.oa_staff(user_id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists oa_jobdesk_staff on public.oa_jobdesk (staff_id, status);

-- Staff hanya boleh mengubah status dan catatan jobdesk miliknya; kolom lain dikunci.
create or replace function public.oa_jobdesk_jaga() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.oa_is_manager() then
    if new.judul is distinct from old.judul or new.jenis is distinct from old.jenis
       or new.akun_nama is distinct from old.akun_nama or new.platform is distinct from old.platform
       or new.staff_id is distinct from old.staff_id or new.tenggat is distinct from old.tenggat
       or new.naskah is distinct from old.naskah or new.dibuat_oleh is distinct from old.dibuat_oleh then
      raise exception 'Staff hanya boleh mengubah status dan catatan';
    end if;
    if new.status = 'batal' then
      raise exception 'Hanya Owner atau Ketua yang boleh membatalkan jobdesk';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists oa_jobdesk_jaga on public.oa_jobdesk;
create trigger oa_jobdesk_jaga before update on public.oa_jobdesk
  for each row execute function public.oa_jobdesk_jaga();

alter table public.oa_konten_bank   enable row level security;
alter table public.oa_jobdesk_jenis enable row level security;
alter table public.oa_jobdesk       enable row level security;

drop policy if exists oa_kb_baca  on public.oa_konten_bank;
drop policy if exists oa_kb_tulis on public.oa_konten_bank;
drop policy if exists oa_kb_ubah  on public.oa_konten_bank;
create policy oa_kb_baca on public.oa_konten_bank for select to authenticated using (public.oa_is_member());
create policy oa_kb_tulis on public.oa_konten_bank for insert to authenticated
  with check (public.oa_is_member() and dibuat_oleh = auth.uid());
create policy oa_kb_ubah on public.oa_konten_bank for update to authenticated
  using (public.oa_is_member()) with check (public.oa_is_member());

drop policy if exists oa_jj_baca  on public.oa_jobdesk_jenis;
drop policy if exists oa_jj_tulis on public.oa_jobdesk_jenis;
drop policy if exists oa_jj_ubah  on public.oa_jobdesk_jenis;
create policy oa_jj_baca on public.oa_jobdesk_jenis for select to authenticated using (public.oa_is_member());
create policy oa_jj_tulis on public.oa_jobdesk_jenis for insert to authenticated with check (public.oa_is_manager());
create policy oa_jj_ubah on public.oa_jobdesk_jenis for update to authenticated
  using (public.oa_is_manager()) with check (public.oa_is_manager());

drop policy if exists oa_jd_baca  on public.oa_jobdesk;
drop policy if exists oa_jd_buat  on public.oa_jobdesk;
drop policy if exists oa_jd_ubah  on public.oa_jobdesk;
create policy oa_jd_baca on public.oa_jobdesk for select to authenticated
  using (staff_id = auth.uid() or public.oa_is_manager());
create policy oa_jd_buat on public.oa_jobdesk for insert to authenticated
  with check (public.oa_is_manager() and dibuat_oleh = auth.uid());
create policy oa_jd_ubah on public.oa_jobdesk for update to authenticated
  using (staff_id = auth.uid() or public.oa_is_manager())
  with check (staff_id = auth.uid() or public.oa_is_manager());

grant select, insert, update on public.oa_konten_bank   to authenticated;
grant select, insert, update on public.oa_jobdesk_jenis to authenticated;
grant select, insert, update on public.oa_jobdesk       to authenticated;

-- 8. Kirim perubahan secara langsung (realtime) ke aplikasi
do $$
declare t text;
begin
  foreach t in array array['oa_staff', 'oa_status', 'oa_aktivitas', 'oa_tugas', 'oa_template_bank', 'oa_konten_bank', 'oa_jobdesk_jenis', 'oa_jobdesk'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- =====================================================================
-- 9. JADIKAN DIRI SENDIRI OWNER
-- Setelah Mas login sekali di Olelaa Akun (Mode tim), jalankan HANYA baris ini:
--
--   update public.oa_staff set peran = 'owner' where email = 'olelapusat@gmail.com';
--
-- Ketua cukup diangkat dari aplikasi: tab Tim > klik staff > Peran > Ketua.
-- =====================================================================
