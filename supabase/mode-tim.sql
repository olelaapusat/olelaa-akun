-- =====================================================================
-- Olelaa Akun: Mode Tim (versi 19: + bisa satu database dengan Gudang & Keuangan)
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

-- Akun pribadi boleh lebih dari satu per platform (batas lama dihapus sejak v1.43.1)
drop index if exists public.oa_status_satu_pribadi;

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

-- Bank hook & CTA bersama. Hanya Owner yang menambah dan mengubah; semua anggota tim boleh melihat.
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
-- versi 5: hanya Owner yang menambah/mengubah hook & CTA; staff cukup melihat dan menyalin
create policy oa_kb_tulis on public.oa_konten_bank for insert to authenticated
  with check (public.oa_is_owner() and dibuat_oleh = auth.uid());
create policy oa_kb_ubah on public.oa_konten_bank for update to authenticated
  using (public.oa_is_owner()) with check (public.oa_is_owner());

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


-- =====================================================================
-- 7c. NASKAH & BAHAN KONTEN (versi 5)
-- =====================================================================

-- Naskah video: Owner menulis, semua anggota tim boleh membaca dan menyalin
create table if not exists public.oa_naskah (
  id          uuid primary key default gen_random_uuid(),
  judul       text not null check (length(trim(judul)) between 1 and 120),
  platform    text not null default 'TikTok' check (platform in ('Semua', 'TikTok', 'Instagram', 'Facebook', 'Shopee', 'YouTube')),
  akun_nama   text check (akun_nama is null or length(akun_nama) <= 80),
  hook        text check (hook is null or length(hook) <= 300),
  isi         text check (isi is null or length(isi) <= 8000),
  cta         text check (cta is null or length(cta) <= 300),
  caption     text check (caption is null or length(caption) <= 2200),
  aktif       boolean not null default true,
  dibuat_oleh uuid references public.oa_staff(user_id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create or replace function public.oa_naskah_waktu() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists oa_naskah_waktu on public.oa_naskah;
create trigger oa_naskah_waktu before update on public.oa_naskah
  for each row execute function public.oa_naskah_waktu();

-- Bahan konten (foto/video). Filenya di Storage bucket "oa-bahan", datanya di tabel ini.
create table if not exists public.oa_bahan (
  id          uuid primary key default gen_random_uuid(),
  nama        text not null check (length(trim(nama)) between 1 and 200),
  path        text not null unique check (length(path) <= 300),
  tipe        text not null check (tipe in ('foto', 'video', 'lain')),
  mime        text check (mime is null or length(mime) <= 100),
  ukuran      bigint not null default 0 check (ukuran >= 0),
  keterangan  text check (keterangan is null or length(keterangan) <= 300),
  dibuat_oleh uuid not null default auth.uid() references public.oa_staff(user_id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists oa_bahan_waktu on public.oa_bahan (created_at desc);

alter table public.oa_naskah enable row level security;
alter table public.oa_bahan  enable row level security;

drop policy if exists oa_nk_baca  on public.oa_naskah;
drop policy if exists oa_nk_tulis on public.oa_naskah;
drop policy if exists oa_nk_ubah  on public.oa_naskah;
create policy oa_nk_baca on public.oa_naskah for select to authenticated using (public.oa_is_member());
create policy oa_nk_tulis on public.oa_naskah for insert to authenticated
  with check (public.oa_is_owner() and dibuat_oleh = auth.uid());
create policy oa_nk_ubah on public.oa_naskah for update to authenticated
  using (public.oa_is_owner()) with check (public.oa_is_owner());

drop policy if exists oa_bh_baca  on public.oa_bahan;
drop policy if exists oa_bh_tulis on public.oa_bahan;
drop policy if exists oa_bh_hapus on public.oa_bahan;
create policy oa_bh_baca on public.oa_bahan for select to authenticated using (public.oa_is_member());
create policy oa_bh_tulis on public.oa_bahan for insert to authenticated
  with check (public.oa_is_member() and dibuat_oleh = auth.uid());
create policy oa_bh_hapus on public.oa_bahan for delete to authenticated
  using (dibuat_oleh = auth.uid() or public.oa_is_owner());

grant select, insert, update on public.oa_naskah to authenticated;
grant select, insert, delete on public.oa_bahan  to authenticated;

-- Tempat file: bucket privat, maksimal 50 MB per file, hanya foto & video
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('oa-bahan', 'oa-bahan', false, 52428800, array['image/*', 'video/*'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists oa_bahan_lihat  on storage.objects;
drop policy if exists oa_bahan_unggah on storage.objects;
drop policy if exists oa_bahan_hapus  on storage.objects;
create policy oa_bahan_lihat on storage.objects for select to authenticated
  using (bucket_id = 'oa-bahan' and public.oa_is_member());
create policy oa_bahan_unggah on storage.objects for insert to authenticated
  with check (bucket_id = 'oa-bahan' and public.oa_is_member());
create policy oa_bahan_hapus on storage.objects for delete to authenticated
  using (bucket_id = 'oa-bahan' and (owner_id = auth.uid()::text or public.oa_is_owner()));


-- =====================================================================
-- 7d. AKSES SURAT JALAN & GOOGLE DRIVE (versi 6)
-- =====================================================================

-- Owner menentukan staff mana yang boleh membuka Surat jalan & invoice di Olelaa Akun
alter table public.oa_staff add column if not exists akses_dokumen boolean not null default false;
alter table public.oa_staff add column if not exists divisi text not null default 'Lainnya';
alter table public.oa_staff drop constraint if exists oa_staff_divisi_cek;
alter table public.oa_staff add constraint oa_staff_divisi_cek check (length(trim(divisi)) between 1 and 30);
-- Karakter di Kantor (versi 13): cowok / cewek, diatur Owner atau staff sendiri. Kosong = otomatis.
alter table public.oa_staff add column if not exists karakter text;
alter table public.oa_staff drop constraint if exists oa_staff_karakter_cek;
alter table public.oa_staff add constraint oa_staff_karakter_cek check (karakter is null or karakter in ('cowok', 'cewek'));
-- Akses tombol Gudang & Keuangan di Olelaa Akun (versi 14), diatur Owner per staff.
-- Gudang: awalnya boleh untuk semua. Keuangan: awalnya hanya divisi Keuangan (dan Owner).
alter table public.oa_staff add column if not exists akses_gudang boolean not null default true;
alter table public.oa_staff add column if not exists akses_keuangan boolean not null default false;
-- Izin impor absen fingerprint (versi 19), diatur Owner. Untuk admin yang mengurus absen tanpa jadi Ketua.
alter table public.oa_staff add column if not exists akses_absen boolean not null default false;
-- Nomor ID staff di mesin absen fingerprint (versi 15), untuk impor log absen dari flashdisk. Diatur Owner.
alter table public.oa_staff add column if not exists id_fingerprint text;
alter table public.oa_staff drop constraint if exists oa_staff_idfp_cek;
alter table public.oa_staff add constraint oa_staff_idfp_cek check (id_fingerprint is null or length(trim(id_fingerprint)) between 1 and 20);
create or replace function public.oa_staff_jaga() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if not public.oa_is_owner() then new.akses_dokumen := false; new.divisi := 'Lainnya'; new.akses_gudang := true; new.akses_keuangan := false; new.id_fingerprint := null; new.akses_absen := false; end if;
  elsif not public.oa_is_owner() and coalesce(current_setting('oa.sinkron', true), '') <> '1'
        and (new.akses_dokumen is distinct from old.akses_dokumen or new.divisi is distinct from old.divisi
        or new.akses_absen is distinct from old.akses_absen
        or new.akses_gudang is distinct from old.akses_gudang or new.akses_keuangan is distinct from old.akses_keuangan
        or new.id_fingerprint is distinct from old.id_fingerprint) then
    raise exception 'Hanya Owner yang boleh mengatur akses surat jalan, gudang, keuangan, dan divisi';
  end if;
  return new;
end $$;
drop trigger if exists oa_staff_jaga on public.oa_staff;
create trigger oa_staff_jaga before insert or update on public.oa_staff
  for each row execute function public.oa_staff_jaga();

-- Pengaturan tim sederhana (misalnya alamat folder Google Drive untuk mentahan video)
create table if not exists public.oa_pengaturan (
  kunci      text primary key check (length(kunci) <= 40),
  nilai      text check (nilai is null or length(nilai) <= 500),
  updated_at timestamptz not null default now()
);
alter table public.oa_pengaturan enable row level security;
drop policy if exists oa_pg_baca  on public.oa_pengaturan;
drop policy if exists oa_pg_tulis on public.oa_pengaturan;
drop policy if exists oa_pg_ubah  on public.oa_pengaturan;
create policy oa_pg_baca on public.oa_pengaturan for select to authenticated using (public.oa_is_member());
create policy oa_pg_tulis on public.oa_pengaturan for insert to authenticated with check (public.oa_is_owner());
create policy oa_pg_ubah on public.oa_pengaturan for update to authenticated
  using (public.oa_is_owner()) with check (public.oa_is_owner());
grant select, insert, update on public.oa_pengaturan to authenticated;

-- Bahan konten boleh berupa link Google Drive (file besar tetap di Drive)
alter table public.oa_bahan add column if not exists url text;
alter table public.oa_bahan drop constraint if exists oa_bahan_tipe_check;
alter table public.oa_bahan add constraint oa_bahan_tipe_check check (tipe in ('foto', 'video', 'lain', 'drive'));
alter table public.oa_bahan drop constraint if exists oa_bahan_url_cek;
alter table public.oa_bahan add constraint oa_bahan_url_cek
  check (url is null or (length(url) <= 500 and url ~ '^https://(drive|docs)\.google\.com/'));


-- =====================================================================
-- 7e. HRD: ABSENSI OTOMATIS & IZIN (versi 7)
-- Jam masuk & pulang dicatat server dari aplikasi yang menyala (tidak bisa diatur staff).
-- Staff boleh mengajukan izin/sakit/cuti untuk tanggal tertentu.
-- =====================================================================
create table if not exists public.oa_absen (
  id         uuid primary key default gen_random_uuid(),
  staff_id   uuid not null references public.oa_staff(user_id) on delete cascade,
  tanggal    date not null,
  masuk      timestamptz,
  pulang     timestamptz,
  status     text not null default 'hadir' check (status in ('hadir', 'izin', 'sakit', 'cuti', 'libur')),
  catatan    text check (catatan is null or length(catatan) <= 300),
  updated_at timestamptz not null default now(),
  unique (staff_id, tanggal)
);
create index if not exists oa_absen_tgl on public.oa_absen (tanggal);
-- versi 16: jam scan mesin fingerprint (dasar hitung lembur), terpisah dari jam aplikasi menyala
alter table public.oa_absen add column if not exists fp_masuk  timestamptz;
alter table public.oa_absen add column if not exists fp_pulang timestamptz;

-- tanda hadir dari aplikasi (dipanggil berkala selama Olelaa Akun menyala)
create or replace function public.oa_absen_hadir(tgl date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.oa_is_member() then return; end if;
  if tgl < (now() at time zone 'Asia/Jakarta')::date - 1 or tgl > (now() at time zone 'Asia/Jakarta')::date + 1 then return; end if;
  perform set_config('oa.hadir', '1', true);   -- tanda bagi penjaga: jam ini dari server
  insert into public.oa_absen (staff_id, tanggal, masuk, pulang, status)
  values (auth.uid(), tgl, now(), now(), 'hadir')
  on conflict (staff_id, tanggal) do update
    set pulang = now(), masuk = coalesce(public.oa_absen.masuk, now()), updated_at = now();
end $$;
grant execute on function public.oa_absen_hadir(date) to authenticated;

-- staff hanya boleh mengubah status izin & catatan miliknya; jam dijaga server
-- Owner, Ketua, atau staf yang diberi izin impor absen
create or replace function public.oa_bisa_absen() returns boolean
language sql stable security definer set search_path = public as $$
  select public.oa_is_manager() or exists (select 1 from public.oa_staff where user_id = auth.uid() and akses_absen);
$$;
drop policy if exists oa_staff_baca_absen on public.oa_staff;
create policy oa_staff_baca_absen on public.oa_staff for select to authenticated using (public.oa_bisa_absen());

create or replace function public.oa_absen_jaga() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.oa_bisa_absen() and coalesce(current_setting('oa.hadir', true), '') <> '1' then
    if tg_op = 'INSERT' then
      new.masuk := null; new.pulang := null; new.fp_masuk := null; new.fp_pulang := null;
      if new.status = 'hadir' then raise exception 'Kehadiran dicatat otomatis oleh aplikasi'; end if;
    else
      new.masuk := old.masuk; new.pulang := old.pulang; new.fp_masuk := old.fp_masuk; new.fp_pulang := old.fp_pulang; new.staff_id := old.staff_id; new.tanggal := old.tanggal;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists oa_absen_jaga on public.oa_absen;
create trigger oa_absen_jaga before insert or update on public.oa_absen
  for each row execute function public.oa_absen_jaga();

alter table public.oa_absen enable row level security;
drop policy if exists oa_ab_baca  on public.oa_absen;
drop policy if exists oa_ab_tulis on public.oa_absen;
drop policy if exists oa_ab_ubah  on public.oa_absen;
create policy oa_ab_baca on public.oa_absen for select to authenticated
  using (staff_id = auth.uid() or public.oa_bisa_absen());
create policy oa_ab_tulis on public.oa_absen for insert to authenticated
  with check ((staff_id = auth.uid() and public.oa_is_member()) or public.oa_bisa_absen());
create policy oa_ab_ubah on public.oa_absen for update to authenticated
  using (staff_id = auth.uid() or public.oa_bisa_absen())
  with check (staff_id = auth.uid() or public.oa_bisa_absen());
grant select, insert, update on public.oa_absen to authenticated;

-- =====================================================================
-- 7f. TUGAS HARIAN (SOP) PER DIVISI, TARGET & BONUS (versi 8)
-- Owner & Ketua menulis SOP per divisi; staff mencentang yang sudah dikerjakan tiap hari.
-- Target & bonus hanya diatur Owner; staff hanya bisa melihat miliknya sendiri.
-- =====================================================================
create table if not exists public.oa_sop (
  id          uuid primary key default gen_random_uuid(),
  divisi      text not null check (length(divisi) between 1 and 30),
  staff_id    uuid references public.oa_staff(user_id) on delete cascade,   -- kosong = semua orang di divisi
  judul       text not null check (length(trim(judul)) between 2 and 120),
  jam         text check (jam is null or length(jam) <= 20),
  hari        int[] not null default '{1,2,3,4,5,6}',
  langkah     text check (langkah is null or length(langkah) <= 4000),
  urutan      int not null default 0,
  aktif       boolean not null default true,
  dibuat_oleh uuid references public.oa_staff(user_id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists oa_sop_divisi on public.oa_sop (divisi, aktif);

create table if not exists public.oa_sop_cek (
  id         uuid primary key default gen_random_uuid(),
  sop_id     uuid not null references public.oa_sop(id) on delete cascade,
  staff_id   uuid not null references public.oa_staff(user_id) on delete cascade,
  tanggal    date not null,
  selesai    boolean not null default true,
  catatan    text check (catatan is null or length(catatan) <= 300),
  selesai_at timestamptz not null default now(),
  unique (sop_id, staff_id, tanggal)
);
create index if not exists oa_sop_cek_tgl on public.oa_sop_cek (tanggal);

-- staff hanya boleh mencentang hari ini / kemarin, dan tidak bisa memindahkan centangan
create or replace function public.oa_sop_cek_jaga() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.sop_id := old.sop_id; new.staff_id := old.staff_id; new.tanggal := old.tanggal;
  end if;
  if not public.oa_is_manager()
     and new.tanggal not between (now() at time zone 'Asia/Jakarta')::date - 1 and (now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Centang tugas hanya untuk hari ini';
  end if;
  new.selesai_at := now();
  return new;
end $$;
drop trigger if exists oa_sop_cek_jaga on public.oa_sop_cek;
create trigger oa_sop_cek_jaga before insert or update on public.oa_sop_cek
  for each row execute function public.oa_sop_cek_jaga();

-- versi 17: tabel nilai (angka penilaian tugas harian, mis. iklan & ROAS, balas chat, kas harian)
create table if not exists public.oa_nilai (
  id         uuid primary key default gen_random_uuid(),
  jenis      text not null check (length(jenis) between 1 and 30),
  staff_id   uuid not null references public.oa_staff(user_id) on delete cascade,
  tanggal    date not null,
  sop_id     uuid references public.oa_sop(id) on delete set null,
  data       jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 20000),
  updated_at timestamptz not null default now(),
  unique (jenis, staff_id, tanggal)
);
create index if not exists oa_nilai_tgl on public.oa_nilai (tanggal);

-- isian hanya untuk hari ini / kemarin (Owner & Ketua bebas), dan tidak bisa dipindah ke orang/tanggal lain
create or replace function public.oa_nilai_jaga() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.jenis := old.jenis; new.staff_id := old.staff_id; new.tanggal := old.tanggal;
  end if;
  if not public.oa_is_manager()
     and new.tanggal not between (now() at time zone 'Asia/Jakarta')::date - 1 and (now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Isian nilai hanya untuk hari ini';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists oa_nilai_jaga on public.oa_nilai;
create trigger oa_nilai_jaga before insert or update on public.oa_nilai
  for each row execute function public.oa_nilai_jaga();

alter table public.oa_nilai enable row level security;
drop policy if exists oa_nl_baca  on public.oa_nilai;
drop policy if exists oa_nl_tulis on public.oa_nilai;
drop policy if exists oa_nl_ubah  on public.oa_nilai;
create policy oa_nl_baca  on public.oa_nilai for select to authenticated using (staff_id = auth.uid() or public.oa_is_manager());
create policy oa_nl_tulis on public.oa_nilai for insert to authenticated with check (staff_id = auth.uid() and public.oa_is_member());
create policy oa_nl_ubah  on public.oa_nilai for update to authenticated using (staff_id = auth.uid()) with check (staff_id = auth.uid());
grant select, insert, update on public.oa_nilai to authenticated;

create table if not exists public.oa_target (
  staff_id       uuid primary key references public.oa_staff(user_id) on delete cascade,
  balas_hari     int not null default 0 check (balas_hari between 0 and 100000),
  posting_minggu int not null default 0 check (posting_minggu between 0 and 1000),
  cek_persen     int not null default 90 check (cek_persen between 0 and 100),
  hadir_persen   int not null default 95 check (hadir_persen between 0 and 100),
  bonus          bigint not null default 0 check (bonus between 0 and 1000000000),
  catatan        text check (catatan is null or length(catatan) <= 300),
  updated_at     timestamptz not null default now()
);

alter table public.oa_sop     enable row level security;
alter table public.oa_sop_cek enable row level security;
alter table public.oa_target  enable row level security;
drop policy if exists oa_sop_baca  on public.oa_sop;
drop policy if exists oa_sop_tulis on public.oa_sop;
drop policy if exists oa_sop_ubah  on public.oa_sop;
create policy oa_sop_baca  on public.oa_sop for select to authenticated using (public.oa_is_member());
create policy oa_sop_tulis on public.oa_sop for insert to authenticated with check (public.oa_is_manager());
create policy oa_sop_ubah  on public.oa_sop for update to authenticated using (public.oa_is_manager()) with check (public.oa_is_manager());
grant select, insert, update on public.oa_sop to authenticated;

drop policy if exists oa_sc_baca  on public.oa_sop_cek;
drop policy if exists oa_sc_tulis on public.oa_sop_cek;
drop policy if exists oa_sc_ubah  on public.oa_sop_cek;
create policy oa_sc_baca  on public.oa_sop_cek for select to authenticated using (staff_id = auth.uid() or public.oa_is_manager());
create policy oa_sc_tulis on public.oa_sop_cek for insert to authenticated with check (staff_id = auth.uid() and public.oa_is_member());
create policy oa_sc_ubah  on public.oa_sop_cek for update to authenticated using (staff_id = auth.uid()) with check (staff_id = auth.uid());
grant select, insert, update on public.oa_sop_cek to authenticated;

drop policy if exists oa_tg_baca  on public.oa_target;
drop policy if exists oa_tg_tulis on public.oa_target;
drop policy if exists oa_tg_ubah  on public.oa_target;
create policy oa_tg_baca  on public.oa_target for select to authenticated using (staff_id = auth.uid() or public.oa_is_owner());
create policy oa_tg_tulis on public.oa_target for insert to authenticated with check (public.oa_is_owner());
create policy oa_tg_ubah  on public.oa_target for update to authenticated using (public.oa_is_owner()) with check (public.oa_is_owner());
grant select, insert, update on public.oa_target to authenticated;

-- =====================================================================
-- 7g. KALENDER POSTING (versi 9)
-- Owner & Ketua menjadwalkan akun mana posting hari apa. Posting dihitung dari aksi
-- "Posting konten" di aplikasi, termasuk yang ditandai staff karena diunggah dari HP.
-- =====================================================================
create table if not exists public.oa_jadwal_posting (
  id          uuid primary key default gen_random_uuid(),
  akun_nama   text not null check (length(trim(akun_nama)) between 1 and 80),
  platform    text not null check (length(platform) between 1 and 30),
  hari        int[] not null default '{1,2,3,4,5,6,7}',
  jumlah      int not null default 1 check (jumlah between 1 and 20),
  jam         text check (jam is null or length(jam) <= 20),
  staff_id    uuid references public.oa_staff(user_id) on delete set null,
  catatan     text check (catatan is null or length(catatan) <= 300),
  aktif       boolean not null default true,
  dibuat_oleh uuid references public.oa_staff(user_id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.oa_jadwal_posting enable row level security;
drop policy if exists oa_jp_baca  on public.oa_jadwal_posting;
drop policy if exists oa_jp_tulis on public.oa_jadwal_posting;
drop policy if exists oa_jp_ubah  on public.oa_jadwal_posting;
create policy oa_jp_baca  on public.oa_jadwal_posting for select to authenticated using (public.oa_is_member());
create policy oa_jp_tulis on public.oa_jadwal_posting for insert to authenticated with check (public.oa_is_manager());
create policy oa_jp_ubah  on public.oa_jadwal_posting for update to authenticated using (public.oa_is_manager()) with check (public.oa_is_manager());
grant select, insert, update on public.oa_jadwal_posting to authenticated;

-- jumlah posting per akun per hari untuk semua anggota (tanpa nama staff)
create or replace function public.oa_posting_ringkas(dari date)
returns table (akun_nama text, platform text, tanggal date, jumlah int)
language sql stable security definer set search_path = public as $$
  select lower(trim(a.akun_nama)), a.platform, (a.created_at at time zone 'Asia/Jakarta')::date, count(*)::int
  from public.oa_aktivitas a
  where public.oa_is_member()
    and a.pos = 'kirim' and a.aksi like 'Posting konten%'
    and a.created_at >= (dari::timestamp at time zone 'Asia/Jakarta')
  group by 1, 2, 3;
$$;
grant execute on function public.oa_posting_ringkas(date) to authenticated;

-- =====================================================================
-- 7h. SCREENSHOT BUKTI POSTING (versi 10)
-- TikTok diunggah dari HP, jadi staff melampirkan screenshot sebagai bukti.
-- Filenya di bucket "oa-bahan" folder bukti/, datanya di tabel ini. Tidak bisa dihapus staff.
-- =====================================================================
create table if not exists public.oa_bukti (
  id         uuid primary key default gen_random_uuid(),
  staff_id   uuid not null default auth.uid() references public.oa_staff(user_id) on delete cascade,
  jobdesk_id uuid references public.oa_jobdesk(id) on delete cascade,
  akun_nama  text check (akun_nama is null or length(akun_nama) <= 80),
  platform   text check (platform is null or length(platform) <= 30),
  tanggal    date not null default (now() at time zone 'Asia/Jakarta')::date,
  path       text not null unique check (path like 'bukti/%' and length(path) <= 300),
  link       text check (link is null or (link ~ '^https://' and length(link) <= 500)),
  created_at timestamptz not null default now()
);
create index if not exists oa_bukti_job on public.oa_bukti (jobdesk_id);
create index if not exists oa_bukti_tgl on public.oa_bukti (tanggal);
alter table public.oa_bukti enable row level security;
drop policy if exists oa_bk_baca  on public.oa_bukti;
drop policy if exists oa_bk_tulis on public.oa_bukti;
create policy oa_bk_baca on public.oa_bukti for select to authenticated
  using (staff_id = auth.uid() or public.oa_is_manager());
create policy oa_bk_tulis on public.oa_bukti for insert to authenticated
  with check (staff_id = auth.uid() and public.oa_is_member()
    and (jobdesk_id is null or public.oa_is_manager()
         or exists (select 1 from public.oa_jobdesk j where j.id = jobdesk_id and j.staff_id = auth.uid())));
grant select, insert on public.oa_bukti to authenticated;

-- jobdesk TikTok: staff wajib melampirkan screenshot sebelum mengirim untuk review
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
    if new.status in ('review', 'selesai') and new.status is distinct from old.status
       and lower(coalesce(new.platform, '')) like 'tiktok%'
       and not exists (select 1 from public.oa_bukti b where b.jobdesk_id = new.id) then
      raise exception 'Lampirkan screenshot bukti posting TikTok dulu';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- =====================================================================
-- 7i. PERFORMA CHAT TOKO (versi 11)
-- Angka resmi dari halaman Kesehatan Toko Shopee / TikTok Shop (persentase chat dibalas
-- dan waktu respons), dibaca aplikasi dari akun yang sudah login. Isi chat tidak pernah dibaca.
-- =====================================================================
create table if not exists public.oa_chat_performa (
  id             uuid primary key default gen_random_uuid(),
  akun_nama      text not null check (length(trim(akun_nama)) between 1 and 80),
  akun_key       text generated always as (lower(trim(akun_nama))) stored,
  platform       text not null check (length(platform) between 1 and 30),
  tanggal        date not null default (now() at time zone 'Asia/Jakarta')::date,
  respons_persen numeric(5,2) check (respons_persen is null or respons_persen between 0 and 100),
  waktu_menit    numeric(8,1) check (waktu_menit is null or waktu_menit between 0 and 100000),
  sumber         text not null default 'otomatis' check (sumber in ('otomatis', 'manual')),
  dicatat_oleh   uuid default auth.uid() references public.oa_staff(user_id) on delete set null,
  updated_at     timestamptz not null default now(),
  unique (akun_key, platform, tanggal)
);
alter table public.oa_chat_performa enable row level security;
drop policy if exists oa_cp_baca  on public.oa_chat_performa;
drop policy if exists oa_cp_tulis on public.oa_chat_performa;
drop policy if exists oa_cp_ubah  on public.oa_chat_performa;
create policy oa_cp_baca  on public.oa_chat_performa for select to authenticated using (public.oa_is_member());
create policy oa_cp_tulis on public.oa_chat_performa for insert to authenticated
  with check (public.oa_is_member() and (sumber = 'otomatis' or public.oa_is_manager()));
create policy oa_cp_ubah  on public.oa_chat_performa for update to authenticated
  using (public.oa_is_member()) with check (public.oa_is_member() and (sumber = 'otomatis' or public.oa_is_manager()));
grant select, insert, update on public.oa_chat_performa to authenticated;

-- =====================================================================
-- 7j. PETA JALAN (versi 12)
-- Rencana belajar & pengembangan per orang (Owner dan setiap staff), daftar relasi bisnis,
-- catatan mingguan, dan daftar suplier. Tidak ada hapus: yang tidak dipakai dinonaktifkan.
-- =====================================================================
create table if not exists public.oa_pj_tugas (
  id          uuid primary key default gen_random_uuid(),
  staff_id    uuid not null references public.oa_staff(user_id) on delete cascade,
  fase        smallint not null default 1 check (fase between 1 and 3),
  tangga      text not null default 'ilmu' check (tangga in ('ilmu','skill','komunitas','kontribusi','relasi','reputasi','akses','peluang')),
  judul       text not null check (length(trim(judul)) between 1 and 200),
  langkah     text check (langkah is null or length(langkah) <= 1500),
  target      date,
  urutan      int not null default 0,
  selesai     boolean not null default false,
  selesai_at  timestamptz,
  hasil       text check (hasil is null or length(hasil) <= 400),
  aktif       boolean not null default true,
  dibuat_oleh uuid not null default auth.uid() references public.oa_staff(user_id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists oa_pj_tugas_staff on public.oa_pj_tugas (staff_id, aktif);

-- Staff boleh mencentang & mengisi hasil tugas yang diberikan Ketua/Owner, tapi tidak mengubah isinya.
-- Tugas yang dia tulis sendiri boleh diubah. Ketua/Owner boleh mengubah semua.
create or replace function public.oa_pj_tugas_jaga() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.dibuat_oleh := auth.uid();
    if not public.oa_is_manager() and new.staff_id <> auth.uid() then
      raise exception 'Hanya Owner atau Ketua yang bisa memberi rencana ke staff lain';
    end if;
  else
    new.dibuat_oleh := old.dibuat_oleh; new.created_at := old.created_at;
    if not public.oa_is_manager() then
      if new.staff_id <> old.staff_id then raise exception 'Tidak bisa memindahkan rencana ke orang lain'; end if;
      if old.dibuat_oleh <> auth.uid() and (new.judul, new.langkah, new.fase, new.tangga, new.target, new.aktif, new.urutan)
         is distinct from (old.judul, old.langkah, old.fase, old.tangga, old.target, old.aktif, old.urutan) then
        raise exception 'Rencana dari Owner/Ketua hanya bisa dicentang dan diisi hasilnya';
      end if;
    end if;
  end if;
  new.selesai_at := case when new.selesai then coalesce(case when tg_op = 'UPDATE' and old.selesai then old.selesai_at end, now()) else null end;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists oa_pj_tugas_jaga on public.oa_pj_tugas;
create trigger oa_pj_tugas_jaga before insert or update on public.oa_pj_tugas for each row execute function public.oa_pj_tugas_jaga();

create table if not exists public.oa_pj_relasi (
  id          uuid primary key default gen_random_uuid(),
  staff_id    uuid not null default auth.uid() references public.oa_staff(user_id) on delete cascade,
  nama        text not null check (length(trim(nama)) between 1 and 80),
  perusahaan  text check (perusahaan is null or length(perusahaan) <= 100),
  kategori    text not null default 'lainnya' check (kategori in ('desainer','kontraktor','purchasing','developer','suplier','konsultan','mentor','komunitas','lainnya')),
  telepon     text check (telepon is null or length(telepon) <= 30),
  kota        text check (kota is null or length(kota) <= 60),
  sumber      text check (sumber is null or length(sumber) <= 100),
  status      text not null default 'baru' check (status in ('baru','dihubungi','bertemu','penawaran','deal','tidak_lanjut')),
  catatan     text check (catatan is null or length(catatan) <= 1000),
  terakhir    date,
  follow_up   date,
  aktif       boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists oa_pj_relasi_staff on public.oa_pj_relasi (staff_id, aktif);

create table if not exists public.oa_pj_mingguan (
  id             uuid primary key default gen_random_uuid(),
  staff_id       uuid not null default auth.uid() references public.oa_staff(user_id) on delete cascade,
  minggu         date not null,                       -- hari Senin minggu itu
  angka          text check (angka is null or length(angka) <= 600),
  kontak         text check (kontak is null or length(kontak) <= 600),
  belajar        text check (belajar is null or length(belajar) <= 1000),
  macet          text check (macet is null or length(macet) <= 600),
  rencana        text check (rencana is null or length(rencana) <= 600),
  tanggapan      text check (tanggapan is null or length(tanggapan) <= 600),
  tanggapan_oleh uuid references public.oa_staff(user_id),
  tanggapan_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (staff_id, minggu)
);
-- staff menulis catatannya sendiri; Owner/Ketua hanya menulis tanggapan di catatan orang lain
create or replace function public.oa_pj_mingguan_jaga() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if extract(isodow from new.minggu) <> 1 then raise exception 'Tanggal minggu harus hari Senin'; end if;
  if tg_op = 'INSERT' then
    if new.staff_id <> auth.uid() then raise exception 'Catatan mingguan hanya bisa ditulis sendiri'; end if;
    new.tanggapan := null; new.tanggapan_oleh := null; new.tanggapan_at := null;
  else
    if new.staff_id <> old.staff_id or new.minggu <> old.minggu then raise exception 'Tidak bisa memindahkan catatan'; end if;
    if old.staff_id <> auth.uid() and (new.angka, new.kontak, new.belajar, new.macet, new.rencana)
       is distinct from (old.angka, old.kontak, old.belajar, old.macet, old.rencana) then
      raise exception 'Catatan orang lain tidak bisa diubah, hanya ditanggapi';
    end if;
    if new.tanggapan is distinct from old.tanggapan then
      if not public.oa_is_manager() or old.staff_id = auth.uid() then raise exception 'Tanggapan hanya dari Owner atau Ketua'; end if;
      new.tanggapan_oleh := auth.uid(); new.tanggapan_at := now();
    else
      new.tanggapan_oleh := old.tanggapan_oleh; new.tanggapan_at := old.tanggapan_at;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists oa_pj_mingguan_jaga on public.oa_pj_mingguan;
create trigger oa_pj_mingguan_jaga before insert or update on public.oa_pj_mingguan for each row execute function public.oa_pj_mingguan_jaga();

create table if not exists public.oa_pj_suplier (
  id          uuid primary key default gen_random_uuid(),
  nama        text not null check (length(trim(nama)) between 1 and 100),
  produk      text check (produk is null or length(produk) <= 200),
  harga       text check (harga is null or length(harga) <= 300),
  termin      text check (termin is null or length(termin) <= 80),
  kontak      text check (kontak is null or length(kontak) <= 120),
  kota        text check (kota is null or length(kota) <= 60),
  peran       text not null default 'utama' check (peran in ('utama','cadangan','calon')),
  nilai       smallint check (nilai is null or nilai between 1 and 5),
  catatan     text check (catatan is null or length(catatan) <= 600),
  aktif       boolean not null default true,
  dicatat_oleh uuid not null default auth.uid() references public.oa_staff(user_id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
-- harga suplier hanya untuk Owner, Ketua, dan staff divisi Keuangan / Admin (bukan Gudang)
create or replace function public.oa_pj_bisa_suplier() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.oa_staff where user_id = auth.uid()
                 and (peran in ('owner','ketua') or lower(divisi) in ('keuangan','admin')));
$$;

alter table public.oa_pj_tugas    enable row level security;
alter table public.oa_pj_relasi   enable row level security;
alter table public.oa_pj_mingguan enable row level security;
alter table public.oa_pj_suplier  enable row level security;
drop policy if exists oa_pjt_baca  on public.oa_pj_tugas;
drop policy if exists oa_pjt_tulis on public.oa_pj_tugas;
drop policy if exists oa_pjt_ubah  on public.oa_pj_tugas;
create policy oa_pjt_baca  on public.oa_pj_tugas for select to authenticated using (staff_id = auth.uid() or public.oa_is_manager());
create policy oa_pjt_tulis on public.oa_pj_tugas for insert to authenticated with check (public.oa_is_member() and (staff_id = auth.uid() or public.oa_is_manager()));
create policy oa_pjt_ubah  on public.oa_pj_tugas for update to authenticated using (staff_id = auth.uid() or public.oa_is_manager()) with check (staff_id = auth.uid() or public.oa_is_manager());
grant select, insert, update on public.oa_pj_tugas to authenticated;

drop policy if exists oa_pjr_baca  on public.oa_pj_relasi;
drop policy if exists oa_pjr_tulis on public.oa_pj_relasi;
drop policy if exists oa_pjr_ubah  on public.oa_pj_relasi;
create policy oa_pjr_baca  on public.oa_pj_relasi for select to authenticated using (staff_id = auth.uid() or public.oa_is_manager());
create policy oa_pjr_tulis on public.oa_pj_relasi for insert to authenticated with check (staff_id = auth.uid() and public.oa_is_member());
create policy oa_pjr_ubah  on public.oa_pj_relasi for update to authenticated using (staff_id = auth.uid() or public.oa_is_manager()) with check (staff_id = auth.uid() or public.oa_is_manager());
grant select, insert, update on public.oa_pj_relasi to authenticated;

drop policy if exists oa_pjm_baca  on public.oa_pj_mingguan;
drop policy if exists oa_pjm_tulis on public.oa_pj_mingguan;
drop policy if exists oa_pjm_ubah  on public.oa_pj_mingguan;
create policy oa_pjm_baca  on public.oa_pj_mingguan for select to authenticated using (staff_id = auth.uid() or public.oa_is_manager());
create policy oa_pjm_tulis on public.oa_pj_mingguan for insert to authenticated with check (staff_id = auth.uid() and public.oa_is_member());
create policy oa_pjm_ubah  on public.oa_pj_mingguan for update to authenticated using (staff_id = auth.uid() or public.oa_is_manager()) with check (staff_id = auth.uid() or public.oa_is_manager());
grant select, insert, update on public.oa_pj_mingguan to authenticated;

drop policy if exists oa_pjs_baca  on public.oa_pj_suplier;
drop policy if exists oa_pjs_tulis on public.oa_pj_suplier;
drop policy if exists oa_pjs_ubah  on public.oa_pj_suplier;
create policy oa_pjs_baca  on public.oa_pj_suplier for select to authenticated using (public.oa_pj_bisa_suplier());
create policy oa_pjs_tulis on public.oa_pj_suplier for insert to authenticated with check (public.oa_pj_bisa_suplier());
create policy oa_pjs_ubah  on public.oa_pj_suplier for update to authenticated using (public.oa_pj_bisa_suplier()) with check (public.oa_pj_bisa_suplier());
grant select, insert, update on public.oa_pj_suplier to authenticated;

-- v18. Daftar akun marketplace milik tiap staff (ikut orangnya di laptop mana pun).
-- HANYA nama, platform, link, shortcut, prompt. TIDAK ADA sandi, cookie, atau data login:
-- login marketplace tetap dilakukan sendiri di tiap laptop. Catatan akun tidak dikirim.
create table if not exists public.oa_akun (
  id         text primary key check (length(id) between 4 and 40),
  staff_id   uuid not null references public.oa_staff(user_id) on delete cascade,
  data       jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 30000),
  rumah      text check (rumah is null or length(rumah) <= 64),   -- id laptop tempat akun dibuat
  aktif      boolean not null default true,
  updated_at timestamptz not null default now()
);
create index if not exists oa_akun_staff on public.oa_akun (staff_id);

create or replace function public.oa_akun_jaga() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then new.staff_id := old.staff_id; new.id := old.id; end if;
  -- jaga-jaga: buang kolom yang bisa berisi sandi / data login
  new.data := new.data - 'note' - 'catatan' - 'password' - 'sandi' - 'cookie' - 'cookies' - 'token' - 'session';
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists oa_akun_jaga on public.oa_akun;
create trigger oa_akun_jaga before insert or update on public.oa_akun
  for each row execute function public.oa_akun_jaga();

alter table public.oa_akun enable row level security;
drop policy if exists oa_akun_baca  on public.oa_akun;
drop policy if exists oa_akun_tulis on public.oa_akun;
drop policy if exists oa_akun_ubah  on public.oa_akun;
create policy oa_akun_baca  on public.oa_akun for select to authenticated using (staff_id = auth.uid() or public.oa_is_owner());
create policy oa_akun_tulis on public.oa_akun for insert to authenticated with check (staff_id = auth.uid() and public.oa_is_member());
create policy oa_akun_ubah  on public.oa_akun for update to authenticated using (staff_id = auth.uid()) with check (staff_id = auth.uid());
revoke delete on public.oa_akun from authenticated, anon;
grant select, insert, update on public.oa_akun to authenticated;

-- 8. Kirim perubahan secara langsung (realtime) ke aplikasi
do $$
declare t text;
begin
  foreach t in array array['oa_staff', 'oa_status', 'oa_aktivitas', 'oa_tugas', 'oa_template_bank', 'oa_konten_bank', 'oa_jobdesk_jenis', 'oa_jobdesk', 'oa_naskah', 'oa_bahan', 'oa_pengaturan', 'oa_absen', 'oa_sop', 'oa_sop_cek', 'oa_target', 'oa_jadwal_posting', 'oa_bukti', 'oa_chat_performa', 'oa_pj_tugas', 'oa_pj_relasi', 'oa_pj_mingguan', 'oa_pj_suplier'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- =====================================================================
-- v19. SATU DATABASE DENGAN GUDANG & KEUANGAN
-- Bagian ini hanya aktif kalau file ini dijalankan di database Gudang/Keuangan
-- (ada tabel user_roles & user_modules). Di database Mode Tim lama tidak melakukan apa-apa.
--  - Owner Keuangan otomatis Owner Mode Tim.
--  - Tombol/akses Gudang & Keuangan satu sumber: user_modules. Staf baru TIDAK punya akses
--    Gudang/Keuangan sampai Owner menyalakannya (di Olelaa Akun atau di menu Pengguna Gudang).
--  - Alat salin data dari database Mode Tim lama (khusus Owner).
-- =====================================================================
do $v19$
begin
  if to_regclass('public.user_roles') is null or to_regclass('public.user_modules') is null then
    return;
  end if;

  execute $f$
    create or replace function public.oa_is_owner() returns boolean
    language sql stable security definer set search_path = public as $q$
      select exists (select 1 from public.oa_staff where user_id = auth.uid() and peran = 'owner')
          or public.is_owner(auth.uid());
    $q$;
    create or replace function public.oa_is_manager() returns boolean
    language sql stable security definer set search_path = public as $q$
      select exists (select 1 from public.oa_staff where user_id = auth.uid() and peran in ('owner', 'ketua'))
          or public.is_owner(auth.uid());
    $q$;
  $f$;

  -- akses Gudang/Keuangan staf = isi user_modules (bukan lagi bawaan "boleh")
  execute 'alter table public.oa_staff alter column akses_gudang set default false';
  execute $f$
    create or replace function public.oa_staff_modul() returns trigger
    language plpgsql security definer set search_path = public as $q$
    begin
      if tg_op = 'INSERT' and not public.oa_is_owner() then
        new.akses_gudang := exists (select 1 from public.user_modules where user_id = new.user_id and module = 'gudang');
        new.akses_keuangan := exists (select 1 from public.user_modules where user_id = new.user_id and module = 'keuangan');
      end if;
      return new;
    end $q$;
    create or replace function public.oa_staff_ke_modul() returns trigger
    language plpgsql security definer set search_path = public as $q$
    declare m text; boleh boolean;
    begin
      foreach m in array array['gudang', 'keuangan'] loop
        boleh := case m when 'gudang' then new.akses_gudang else new.akses_keuangan end;
        if boleh then
          insert into public.user_modules (user_id, module) values (new.user_id, m) on conflict do nothing;
        else
          delete from public.user_modules where user_id = new.user_id and module = m;
        end if;
      end loop;
      return null;
    end $q$;
    create or replace function public.oa_modul_ke_staff() returns trigger
    language plpgsql security definer set search_path = public as $q$
    declare r record;
    begin
      r := coalesce(new, old);
      if r.module not in ('gudang', 'keuangan') then return null; end if;
      -- perubahan dari menu Pengguna Gudang (Owner/Admin) boleh lewat penjaga akses oa_staff, hanya untuk baris ini
      perform set_config('oa.sinkron', '1', true);
      update public.oa_staff s
         set akses_gudang = exists (select 1 from public.user_modules u where u.user_id = s.user_id and u.module = 'gudang'),
             akses_keuangan = exists (select 1 from public.user_modules u where u.user_id = s.user_id and u.module = 'keuangan')
       where s.user_id = r.user_id;
      perform set_config('oa.sinkron', '', true);
      return null;
    end $q$;
  $f$;
  execute 'drop trigger if exists oa_staff_modul on public.oa_staff';
  execute 'create trigger oa_staff_modul before insert on public.oa_staff for each row execute function public.oa_staff_modul()';
  execute 'drop trigger if exists oa_staff_ke_modul on public.oa_staff';
  execute $f$create trigger oa_staff_ke_modul after update of akses_gudang, akses_keuangan on public.oa_staff for each row
    when (old.akses_gudang is distinct from new.akses_gudang or old.akses_keuangan is distinct from new.akses_keuangan)
    execute function public.oa_staff_ke_modul()$f$;
  execute 'drop trigger if exists oa_modul_ke_staff on public.user_modules';
  execute 'create trigger oa_modul_ke_staff after insert or delete or update on public.user_modules for each row execute function public.oa_modul_ke_staff()';
  -- samakan yang sudah ada (user_modules yang menang)
  execute $f$update public.oa_staff s
     set akses_gudang = exists (select 1 from public.user_modules u where u.user_id = s.user_id and u.module = 'gudang'),
         akses_keuangan = exists (select 1 from public.user_modules u where u.user_id = s.user_id and u.module = 'keuangan')
   where s.peran <> 'owner'$f$;

  -- ---------- Alat salin data dari database Mode Tim lama (khusus Owner) ----------
  execute $f$
    create table if not exists public._oa_peta (lama uuid primary key, baru uuid not null);
    alter table public._oa_peta enable row level security;
    revoke all on public._oa_peta from anon, authenticated;

    create or replace function public._oa_tabel_salin() returns text[] language sql immutable as $q$
      select array['oa_staff','oa_pengaturan','oa_template_bank','oa_konten_bank','oa_jobdesk_jenis','oa_jobdesk',
                   'oa_naskah','oa_bahan','oa_absen','oa_sop','oa_sop_cek','oa_nilai','oa_target','oa_jadwal_posting',
                   'oa_bukti','oa_chat_performa','oa_pj_tugas','oa_pj_relasi','oa_pj_mingguan','oa_pj_suplier',
                   'oa_tugas','oa_akun','oa_aktivitas'];
    $q$;

    -- kolom berisi id orang (menunjuk oa_staff / auth.users) yang perlu diganti ke id baru
    create or replace function public._oa_kolom_orang(_tabel text) returns text[]
    language sql stable security definer set search_path = public as $q$
      select coalesce(array_agg(a.attname::text order by a.attnum), '{}')
        from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
       where c.contype = 'f' and c.conrelid = ('public.' || quote_ident(_tabel))::regclass
         and c.confrelid in ('public.oa_staff'::regclass, 'auth.users'::regclass);
    $q$;

    -- _staf: [{"lama": "<id lama>", "email": "..."}]. Mengembalikan email yang belum punya akun di database ini.
    create or replace function public.oa_salin_mulai(_staf jsonb) returns jsonb
    language plpgsql security definer set search_path = public, auth as $q$
    declare t text; belum jsonb; kolom jsonb := '{}';
    begin
      if not public.is_owner(auth.uid()) then raise exception 'Hanya Owner'; end if;
      delete from public._oa_peta where true;
      insert into public._oa_peta (lama, baru)
      select (s->>'lama')::uuid, u.id from jsonb_array_elements(_staf) s
        join auth.users u on lower(u.email) = lower(trim(s->>'email'))
      on conflict (lama) do update set baru = excluded.baru;
      select coalesce(jsonb_agg(s->>'email'), '[]') into belum from jsonb_array_elements(_staf) s
       where not exists (select 1 from public._oa_peta p where p.lama = (s->>'lama')::uuid);
      foreach t in array public._oa_tabel_salin() loop
        execute format('alter table public.%I disable trigger user', t);
        kolom := kolom || jsonb_build_object(t, to_jsonb(public._oa_kolom_orang(t)));
      end loop;
      return jsonb_build_object('belum', belum, 'kolom', kolom);
    end $q$;

    create or replace function public.oa_salin_baris(_tabel text, _baris jsonb) returns integer
    language plpgsql security definer set search_path = public as $q$
    declare k text; kolom text; kunci text; ubah text; n integer; t regclass; u record; ux text; ub text;
    begin
      if not public.is_owner(auth.uid()) then raise exception 'Hanya Owner'; end if;
      if not (_tabel = any(public._oa_tabel_salin())) then raise exception 'Tabel tidak dikenal'; end if;
      t := ('public.' || quote_ident(_tabel))::regclass;
      -- ganti id orang lama -> baru; baris milik staf yang tidak ada di peta dibuang
      foreach k in array public._oa_kolom_orang(_tabel) loop
        select coalesce(jsonb_agg(case when e->>k is null then e
                                      else e || jsonb_build_object(k, p.baru) end), '[]')
          into _baris
          from jsonb_array_elements(_baris) e
          left join public._oa_peta p on p.lama::text = e->>k
         where e->>k is null or p.baru is not null;
      end loop;
      select string_agg(quote_ident(attname), ',' order by attnum) into kolom
        from pg_attribute where attrelid = t and attnum > 0 and not attisdropped and attgenerated = '';
      select string_agg(quote_ident(a.attname), ',' order by a.attnum) into kunci
        from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
       where c.conrelid = t and c.contype = 'p';
      -- data lama menang: baris di database ini yang bentrok di kolom unik lain (mis. jenis jobdesk bawaan
      -- dengan nama sama, absen hari ini yang sudah tercatat) diganti oleh baris dari database lama
      for u in select c.oid from pg_constraint c where c.conrelid = t and c.contype = 'u' loop
        select string_agg(format('x.%I', a.attname), ',' order by a.attnum), string_agg(format('b.%I', a.attname), ',' order by a.attnum)
          into ux, ub
          from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey) where c.oid = u.oid;
        execute format('delete from public.%I x using jsonb_populate_recordset(null::public.%I, $1) b where (%s) = (%s) and (%s) is distinct from (%s)',
                       _tabel, _tabel, ux, ub, 'x.' || kunci, 'b.' || kunci) using _baris;  -- semua tabel salin punya kunci 1 kolom
      end loop;
      select string_agg(format('%1$I = excluded.%1$I', a.attname), ',' order by a.attnum) into ubah
        from pg_attribute a where a.attrelid = t and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
         and not exists (select 1 from pg_constraint c where c.conrelid = t and c.contype = 'p' and a.attnum = any(c.conkey));
      execute format('insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1) on conflict (%s) do %s',
                     _tabel, kolom, kolom, _tabel, kunci,
                     case when ubah is null then 'nothing' else 'update set ' || ubah end) using _baris;
      get diagnostics n = row_count;
      return n;
    end $q$;

    create or replace function public.oa_salin_selesai() returns void
    language plpgsql security definer set search_path = public as $q$
    declare t text;
    begin
      if not public.is_owner(auth.uid()) then raise exception 'Hanya Owner'; end if;
      foreach t in array public._oa_tabel_salin() loop
        execute format('alter table public.%I enable trigger user', t);
      end loop;
      perform setval(pg_get_serial_sequence('public.oa_aktivitas', 'id'), greatest(1, (select coalesce(max(id), 0) from public.oa_aktivitas)));
      -- akses Gudang/Keuangan ikut user_modules, bukan bawaan database lama
      update public.oa_staff s
         set akses_gudang = exists (select 1 from public.user_modules u where u.user_id = s.user_id and u.module = 'gudang'),
             akses_keuangan = exists (select 1 from public.user_modules u where u.user_id = s.user_id and u.module = 'keuangan')
       where not public.is_owner(s.user_id);
      update public.oa_staff s set peran = 'owner' where public.is_owner(s.user_id);
      delete from public._oa_peta where true;
    end $q$;

    -- Halaman Gudang/Keuangan yang dibuka (dari Olelaa Akun, Chrome, atau HP) masuk ke Aktivitas kantor.
    -- Hanya nama halaman. Hanya anggota tim yang punya akses Gudang/Keuangan.
    create or replace function public.catat_halaman(_app text, _aksi text) returns void
    language plpgsql security definer set search_path = public as $q$
    declare a text := left(coalesce(_aksi, ''), 60);
    begin
      if auth.uid() is null or _app not in ('Gudang', 'Keuangan') or a = '' then return; end if;
      if not exists (select 1 from public.oa_staff where user_id = auth.uid()) then return; end if;
      if not (public.has_module(auth.uid(), 'gudang') or public.has_module(auth.uid(), 'keuangan')) then return; end if;
      if exists (select 1 from public.oa_aktivitas where staff_id = auth.uid() and akun_nama = _app and aksi = a
                 and created_at > now() - interval '8 seconds') then return; end if;
      insert into public.oa_aktivitas (staff_id, akun_nama, platform, aksi, pos) values (auth.uid(), _app, 'lainnya', a, 'ketik');
    end $q$;
    revoke all on function public.catat_halaman(text, text) from public, anon;
    grant execute on function public.catat_halaman(text, text) to authenticated;

    revoke all on function public.oa_salin_mulai(jsonb), public.oa_salin_baris(text, jsonb), public.oa_salin_selesai(),
      public._oa_kolom_orang(text), public.oa_staff_modul(), public.oa_staff_ke_modul(), public.oa_modul_ke_staff()
      from public, anon;
    grant execute on function public.oa_salin_mulai(jsonb), public.oa_salin_baris(text, jsonb), public.oa_salin_selesai() to authenticated;
  $f$;
end $v19$;

-- =====================================================================
-- v20. AKUN LAPTOP DARI DATABASE LAMA
-- Setelah pindah database, id akun staf berubah. Akun marketplace yang tersimpan di laptop masih
-- tercatat atas id lama, jadi tersembunyi. Fungsi ini memberi tahu id mana yang tidak ada di database
-- ini (= id dari database lama), supaya aplikasi bisa menanyakan "ini akun milikmu?" lalu memindahkannya.
-- Hanya mengembalikan id yang dikirim aplikasi; tidak membuka data siapa pun.
-- =====================================================================
create or replace function public.oa_id_tidak_dikenal(_ids uuid[]) returns uuid[]
language sql stable security definer set search_path = public, auth as $$
  select coalesce(array_agg(i), '{}') from unnest(_ids) i
   where auth.uid() is not null and not exists (select 1 from auth.users u where u.id = i);
$$;
revoke all on function public.oa_id_tidak_dikenal(uuid[]) from public, anon;
grant execute on function public.oa_id_tidak_dikenal(uuid[]) to authenticated;

-- =====================================================================
-- v21. DATA KOMPETITOR (semi-otomatis mingguan) — tab "Kompetitor" di Olelaa Akun
-- Admin mengisi produk Shopee & iklan TikTok kompetitor (data publik). Laporan mingguan dihitung di aplikasi.
-- Boleh membuka: Owner/Ketua + staff yang diberi akses (tabel oa_kp_akses, diatur Owner di tab Akses).
-- Staff boleh menambah & membetulkan data 7 hari terakhir. Menghapus data hanya Owner/Ketua.
-- Penerima info terbaru (terima_info) dapat pemberitahuan di Olelaa Akun setiap ada data baru.
-- Aman dijalankan berkali-kali.
-- =====================================================================
create table if not exists public.oa_kp_akses (
  staff_id      uuid primary key references public.oa_staff(user_id) on delete cascade,
  ditambah_oleh uuid references public.oa_staff(user_id) on delete set null,
  created_at    timestamptz not null default now()
);
-- penerima "info kompetitor terbaru" (pemberitahuan di Olelaa Akun setiap ada data baru)
alter table public.oa_kp_akses add column if not exists terima_info boolean not null default false;

create or replace function public.oa_kp_boleh() returns boolean
language sql stable security definer set search_path = public as $$
  select public.oa_is_manager() or exists (select 1 from public.oa_kp_akses where staff_id = auth.uid());
$$;
revoke all on function public.oa_kp_boleh() from public, anon;
grant execute on function public.oa_kp_boleh() to authenticated;

create table if not exists public.oa_kp_shopee (
  id            uuid primary key default gen_random_uuid(),
  tanggal       date not null check (tanggal >= date '2024-01-01'),
  keyword       text not null check (length(trim(keyword)) between 1 and 80),
  nama_toko     text not null check (length(trim(nama_toko)) between 1 and 80),
  nama_produk   text not null check (length(trim(nama_produk)) between 1 and 200),
  harga_normal  numeric check (harga_normal is null or harga_normal >= 0),
  harga_jual    numeric not null check (harga_jual >= 0),
  diskon_persen numeric check (diskon_persen is null or diskon_persen between 0 and 100),
  rating        numeric check (rating is null or rating between 0 and 5),
  jumlah_ulasan int check (jumlah_ulasan is null or jumlah_ulasan >= 0),
  terjual       int check (terjual is null or terjual >= 0),
  varian        text check (varian is null or length(varian) <= 200),
  link_produk   text not null check (link_produk ilike '%shopee.co.id%' and length(link_produk) <= 1000),
  tipe_listing  text check (tipe_listing is null or tipe_listing in ('iklan', 'flash_sale', 'organik')),
  poin_review   text check (poin_review is null or length(poin_review) <= 300),
  catatan       text check (catatan is null or length(catatan) <= 300),
  kunci         text not null check (length(kunci) between 1 and 300),
  data_source   text not null default 'manual' check (data_source in ('manual', 'auto')),
  dibuat_oleh   uuid default auth.uid() references public.oa_staff(user_id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (tanggal, kunci)
);
create index if not exists oa_kp_shopee_tgl on public.oa_kp_shopee (tanggal);

create table if not exists public.oa_kp_tiktok (
  id           uuid primary key default gen_random_uuid(),
  tanggal      date not null check (tanggal >= date '2024-01-01'),
  brand        text check (brand is null or length(brand) <= 300),
  nama_toko    text check (nama_toko is null or length(nama_toko) <= 300),
  keyword      text check (keyword is null or length(keyword) <= 300),
  link_video   text not null check (link_video ilike '%tiktok.com%' and length(link_video) <= 1000),
  hook_3_detik text check (hook_3_detik is null or length(hook_3_detik) <= 300),
  angle        text check (angle is null or length(angle) <= 300),
  format       text check (format is null or length(format) <= 300),
  offer        text check (offer is null or length(offer) <= 300),
  cta          text check (cta is null or length(cta) <= 300),
  catatan      text check (catatan is null or length(catatan) <= 300),
  data_source  text not null default 'manual' check (data_source in ('manual', 'auto')),
  dibuat_oleh  uuid default auth.uid() references public.oa_staff(user_id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists oa_kp_tiktok_tgl on public.oa_kp_tiktok (tanggal);

alter table public.oa_kp_akses  enable row level security;
alter table public.oa_kp_shopee enable row level security;
alter table public.oa_kp_tiktok enable row level security;

drop policy if exists oa_kpa_baca  on public.oa_kp_akses;
drop policy if exists oa_kpa_tulis on public.oa_kp_akses;
drop policy if exists oa_kpa_hapus on public.oa_kp_akses;
drop policy if exists oa_kpa_ubah  on public.oa_kp_akses;
create policy oa_kpa_baca  on public.oa_kp_akses for select to authenticated using (staff_id = auth.uid() or public.oa_is_manager());
create policy oa_kpa_tulis on public.oa_kp_akses for insert to authenticated with check (public.oa_is_manager());
create policy oa_kpa_hapus on public.oa_kp_akses for delete to authenticated using (public.oa_is_manager());
create policy oa_kpa_ubah  on public.oa_kp_akses for update to authenticated using (public.oa_is_manager()) with check (public.oa_is_manager());

do $$
declare t text;
begin
  foreach t in array array['oa_kp_shopee', 'oa_kp_tiktok'] loop
    execute format('drop policy if exists %I on public.%I', t || '_baca', t);
    execute format('drop policy if exists %I on public.%I', t || '_tulis', t);
    execute format('drop policy if exists %I on public.%I', t || '_ubah', t);
    execute format('drop policy if exists %I on public.%I', t || '_hapus', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.oa_kp_boleh())', t || '_baca', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.oa_kp_boleh() and dibuat_oleh = auth.uid())', t || '_tulis', t);
    -- membetulkan: data 7 hari terakhir (Owner/Ketua: kapan saja)
    execute format('create policy %I on public.%I for update to authenticated using (public.oa_kp_boleh() and (public.oa_is_manager() or created_at > now() - interval ''7 days'')) with check (public.oa_kp_boleh())', t || '_ubah', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.oa_is_manager())', t || '_hapus', t);
  end loop;
end $$;

grant select, insert, update, delete on public.oa_kp_akses, public.oa_kp_shopee, public.oa_kp_tiktok to authenticated;

-- akses awal: Olela, Dillah, Cici (yang belum terdaftar dilewati)
insert into public.oa_kp_akses (staff_id)
select user_id from public.oa_staff
 where (nama ilike 'olela%' or nama ilike 'dilla%' or nama ilike 'cici%') and coalesce(peran, '') not in ('owner', 'ketua')
on conflict (staff_id) do nothing;
-- Dillah menerima info terbaru (pengisi: Olela)
update public.oa_kp_akses a set terima_info = true from public.oa_staff o where o.user_id = a.staff_id and o.nama ilike 'dilla%';

-- tugas mingguan (Senin) di Tugas harian: Shopee & TikTok dipegang Olela: tombol "Buka Data Kompetitor" langsung ke tab isian
do $$
declare
  own uuid; ola uuid; odiv text; dil uuid; ddiv text; cic uuid; cdiv text;
  t_s text := 'Isi data kompetitor Shopee mingguan';
  t_t text := 'Isi data kompetitor TikTok mingguan';
  aturan text := $a$
ATURAN: hanya isi data publik yang terlihat di Shopee/TikTok (tanpa data pembeli). Data lama tidak dihapus; salah isi cukup klik "Ubah" (bisa sampai 7 hari). Ada yang aneh: lapor Owner.$a$;
begin
  select user_id into own from public.oa_staff where peran = 'owner' order by created_at limit 1;
  select user_id, divisi into ola, odiv from public.oa_staff where nama ilike 'olela%' order by created_at limit 1;
  select user_id, divisi into dil, ddiv from public.oa_staff where nama ilike 'dilla%' order by created_at limit 1;
  select user_id, divisi into cic, cdiv from public.oa_staff where nama ilike 'cici%' order by created_at limit 1;
  if ola is null then raise notice 'Olela tidak ditemukan di Mode tim: tugas Shopee ke Cici (cadangan)'; ola := cic; odiv := cdiv; end if;
  dil := ola; ddiv := odiv;   -- dua tugas dipegang Olela; Dillah menerima info terbaru
  if ola is null then raise notice 'Olela/Cici belum terdaftar di Mode tim: tugas dilewati'; return; end if;

  -- versi lama (isi CSV di laptop) dinonaktifkan, tidak dihapus
  update public.oa_sop set aktif = false, updated_at = now() where judul in ('Isi shopee_isi.csv mingguan', 'Isi tiktok_isi.csv mingguan');
  update public.oa_sop set aktif = false, updated_at = now() where judul = t_s and staff_id is distinct from ola;
  update public.oa_sop set aktif = false, updated_at = now() where judul = t_t and staff_id is distinct from dil;

  insert into public.oa_sop (divisi, staff_id, judul, jam, hari, langkah, urutan, dibuat_oleh)
  select coalesce(odiv, 'Admin'), ola, t_s, 'paling lambat 15.00', '{1}', '', 6, own
  where not exists (select 1 from public.oa_sop where judul = t_s and staff_id = ola);
  update public.oa_sop set aktif = true, jam = 'paling lambat 15.00', hari = '{1}', updated_at = now(), langkah = $t$Pelaksana: Olela. Cadangan: Cici (kalau Olela tidak masuk).
OTOMATIS: setiap Senin 13.00 data Shopee terisi sendiri dari laptop yang menyalakan Kompetitor > Otomatis (akun riset). Tugasmu memeriksa & melengkapi:
- Buka Isi Shopee: penghitung tiap keyword harus 20/20. Kalau belum, buka Kompetitor > Otomatis > Jalankan sekarang. Kalau berhenti karena "minta login atau verifikasi", selesaikan sendiri di jendela "Riset kompetitor" lalu jalankan lagi.
- Lengkapi "Poin ulasan" (klik Ubah) untuk produk teratas: buka produknya, baca ulasan, tulis yang sering disebut.
Kalau otomatis tidak bisa sama sekali, isi manual seperti biasa:
1. Klik "Buka Data Kompetitor" (atau tab Kompetitor di atas), lalu Isi Shopee.
2. Untuk tiap keyword (wallpaper dinding 10 meter, wallpaper sticker dinding motif kayu, wallfoam 3d, wallpanel pvc dinding, list foam dinding): cari di Shopee, isi 20 produk teratas. Penghitung "x/20" per keyword ada di atas form.
   - Harga jual = yang dibayar pembeli; harga normal = harga coret (boleh kosong).
   - Tipe listing: Iklan (ada label Ad), Flash sale, atau Organik.
   - Poin ulasan: hal yang sering disebut pembeli, pisahkan titik koma (mis. mudah dipasang; lem kuat; tipis).
   - Link produk: salin link produk Shopee.
3. Lebih cepat: isi di Excel dengan urutan kolom yang tertulis, lalu "Tempel banyak baris sekaligus". Klik "Salin contoh terisi" untuk melihat bentuknya.
4. Kalau muncul "perlu diperbaiki", betulkan baris itu lalu klik Periksa lagi sampai 0 baris salah.
5. Cek tab Laporan mingguan: pastikan angkanya masuk akal.
Catat di sini: "Shopee [tanggal]: X produk, 0 baris salah".$t$ || aturan
   where judul = t_s and staff_id = ola;

  insert into public.oa_sop (divisi, staff_id, judul, jam, hari, langkah, urutan, dibuat_oleh)
  select coalesce(ddiv, 'Admin'), dil, t_t, 'paling lambat 16.00', '{1}', '', 7, own
  where not exists (select 1 from public.oa_sop where judul = t_t and staff_id = dil);
  update public.oa_sop set aktif = true, jam = 'paling lambat 16.00', hari = '{1}', updated_at = now(), langkah = $t$Pelaksana: Olela. Cadangan: Cici (kalau Olela tidak masuk). Setelah disimpan, Dillah otomatis dapat pemberitahuan info terbaru untuk ide konten.
OTOMATIS: Top Ads TikTok Creative Center ikut diambil Senin 13.00 (akun riset TikTok harus login di jendela "Riset kompetitor"). Untuk wallpaper, Top Ads sering kosong, jadi iklan dari FYP tetap dicatat manual:
1. Klik "Buka Data Kompetitor" (atau tab Kompetitor di atas), lalu Isi TikTok.
2. Isi minimal 5-10 iklan/konten kompetitor yang relevan (wallpaper, wallfoam, wallpanel, list foam) dari FYP atau TikTok Creative Center minggu ini.
   - Link video: salin link videonya (harus link tiktok.com).
   - Hook 3 detik: kalimat/adegan pembuka.
   - Angle (mis. transformasi ruangan, harga murah), Format (mis. UGC before-after, tutorial pasang), Offer (mis. diskon 40% + gratis ongkir), CTA (mis. cek keranjang kuning).
   - Kolom yang tidak tahu boleh kosong (ditandai "belum diisi"), tapi usahakan lengkap.
3. Banyak sekaligus: isi di Excel lalu "Tempel banyak baris sekaligus".
4. Kalau muncul "perlu diperbaiki", betulkan lalu Periksa lagi sampai 0 baris salah.
Catat di sini: "TikTok [tanggal]: X iklan, 0 baris salah".$t$ || aturan
   where judul = t_t and staff_id = dil;
end $$;

-- cek hasil
select o.nama, 'akses Data Kompetitor' || case when a.terima_info then ' + terima info terbaru' else '' end as apa from public.oa_kp_akses a join public.oa_staff o on o.user_id = a.staff_id
union all
select o.nama, s.judul || ' (' || s.jam || ')' from public.oa_sop s join public.oa_staff o on o.user_id = s.staff_id
 where s.aktif and s.judul like 'Isi data kompetitor%';

-- =====================================================================
-- v22. CATATAN CLAUDE (agent terjadwal)
-- Claude (agent terjadwal, lewat browser PC Owner yang sudah login sebagai Owner) menulis analisa di halaman
-- Gudang "Meja Claude". Catatan tampil di Olelaa Akun (Kompetitor > Catatan Claude) untuk penerima yang dipilih.
-- Aman dijalankan berkali-kali.
-- =====================================================================
create table if not exists public.oa_agent_catatan (
  id          uuid primary key default gen_random_uuid(),
  jenis       text not null check (jenis in ('kompetitor', 'tren', 'harian', 'template', 'lain')),
  judul       text not null check (length(trim(judul)) between 1 and 200),
  isi         text not null check (length(isi) between 1 and 30000),
  untuk       uuid[] not null default '{}',
  dibuat_oleh uuid default auth.uid() references public.oa_staff(user_id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists oa_agent_catatan_waktu on public.oa_agent_catatan (created_at desc);
alter table public.oa_agent_catatan enable row level security;

drop policy if exists oa_agc_baca  on public.oa_agent_catatan;
drop policy if exists oa_agc_tulis on public.oa_agent_catatan;
drop policy if exists oa_agc_hapus on public.oa_agent_catatan;
-- Owner/Ketua melihat semua; penerima melihat catatan untuknya; yang punya akses Data Kompetitor melihat analisa kompetitor & tren
create policy oa_agc_baca on public.oa_agent_catatan for select to authenticated
  using (public.oa_is_manager() or auth.uid() = any(untuk) or (jenis in ('kompetitor', 'tren') and public.oa_kp_boleh()));
create policy oa_agc_tulis on public.oa_agent_catatan for insert to authenticated
  with check (public.oa_is_manager() and dibuat_oleh = auth.uid());
create policy oa_agc_hapus on public.oa_agent_catatan for delete to authenticated using (public.oa_is_manager());
grant select, insert, delete on public.oa_agent_catatan to authenticated;

-- v23: jam istirahat & balik istirahat dari scan fingerprint (dijaga sama seperti jam masuk/pulang)
alter table public.oa_absen add column if not exists fp_istirahat timestamptz;
alter table public.oa_absen add column if not exists fp_kembali timestamptz;
-- null = otomatis (masuk mulai 12:00 atau pulang sebelum 13:00), true/false = ditandai manual
alter table public.oa_absen add column if not exists setengah_hari boolean;

create or replace function public.oa_absen_jaga() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.oa_bisa_absen() and coalesce(current_setting('oa.hadir', true), '') <> '1' then
    if tg_op = 'INSERT' then
      new.masuk := null; new.pulang := null; new.fp_masuk := null; new.fp_pulang := null;
      new.fp_istirahat := null; new.fp_kembali := null; new.setengah_hari := null;
      if new.status = 'hadir' then raise exception 'Kehadiran dicatat otomatis oleh aplikasi'; end if;
    else
      new.masuk := old.masuk; new.pulang := old.pulang; new.fp_masuk := old.fp_masuk; new.fp_pulang := old.fp_pulang;
      new.fp_istirahat := old.fp_istirahat; new.fp_kembali := old.fp_kembali; new.setengah_hari := old.setengah_hari;
      new.staff_id := old.staff_id; new.tanggal := old.tanggal;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- =====================================================================
-- 9. JADIKAN DIRI SENDIRI OWNER
-- Setelah Mas login sekali di Olelaa Akun (Mode tim), jalankan HANYA baris ini:
--
--   update public.oa_staff set peran = 'owner' where email = 'olelapusat@gmail.com';
--
-- Ketua cukup diangkat dari aplikasi: tab Tim > klik staff > Peran > Ketua.
-- =====================================================================
