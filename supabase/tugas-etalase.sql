-- 1) Staf yang memakai login staf lain (mis. Diyan login lewat akun Arsyil).
--    Tugas harian tetap terpisah: di Tugas harian ada pilihan "Petugas", centang dicatat atas nama staf itu.
alter table public.oa_staff add column if not exists pakai_akun uuid references public.oa_staff(user_id) on delete set null;

create or replace function public.oa_atas_nama(_staff uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select _staff = auth.uid()
      or exists (select 1 from public.oa_staff s where s.user_id = _staff and s.pakai_akun = auth.uid())
$$;
grant execute on function public.oa_atas_nama(uuid) to authenticated;

drop policy if exists oa_sc_baca on public.oa_sop_cek;
create policy oa_sc_baca on public.oa_sop_cek for select to authenticated
  using (public.oa_atas_nama(staff_id) or (select public.oa_is_manager()));
drop policy if exists oa_sc_tulis on public.oa_sop_cek;
create policy oa_sc_tulis on public.oa_sop_cek for insert to authenticated
  with check (public.oa_atas_nama(staff_id) and (select public.oa_is_member()));
drop policy if exists oa_sc_ubah on public.oa_sop_cek;
create policy oa_sc_ubah on public.oa_sop_cek for update to authenticated
  using (public.oa_atas_nama(staff_id)) with check (public.oa_atas_nama(staff_id));

update public.oa_staff set pakai_akun = '53b37c55-140b-49f1-b12c-d14626178f43'  -- Arsyil
 where user_id = '517b3553-8ef4-4897-942e-daef54b5be3c';                         -- Diyan

-- 2) Tugas update etalase: Owner/Ketua menambah akun + gambar etalase, muncul di Tugas harian petugasnya.
create table if not exists public.oa_tugas_etalase (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.oa_staff(user_id) on delete cascade,
  akun_nama text not null check (length(btrim(akun_nama)) between 1 and 120),
  platform text,
  judul text not null check (length(btrim(judul)) between 1 and 200),
  catatan text check (catatan is null or length(catatan) <= 1000),
  gambar jsonb not null default '[]',          -- [{path, nama}] di bucket oa-bahan
  status text not null default 'baru' check (status in ('baru', 'dikerjakan', 'selesai')),
  hasil text check (hasil is null or length(hasil) <= 500),
  selesai_at timestamptz,
  selesai_oleh text,
  dibuat_oleh uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.oa_tugas_etalase enable row level security;
drop policy if exists "etalase baca" on public.oa_tugas_etalase;
create policy "etalase baca" on public.oa_tugas_etalase for select to authenticated
  using (public.oa_atas_nama(staff_id) or (select public.oa_is_manager()));
drop policy if exists "etalase buat" on public.oa_tugas_etalase;
create policy "etalase buat" on public.oa_tugas_etalase for insert to authenticated
  with check ((select public.oa_is_manager()));
drop policy if exists "etalase ubah" on public.oa_tugas_etalase;
create policy "etalase ubah" on public.oa_tugas_etalase for update to authenticated
  using (public.oa_atas_nama(staff_id) or (select public.oa_is_manager()))
  with check (public.oa_atas_nama(staff_id) or (select public.oa_is_manager()));
drop policy if exists "etalase hapus" on public.oa_tugas_etalase;
create policy "etalase hapus" on public.oa_tugas_etalase for delete to authenticated
  using ((select public.oa_is_manager()));

-- staf yang login lewat akun ini boleh dibaca profilnya (untuk pilihan Petugas)
drop policy if exists oa_staff_baca_ikut on public.oa_staff;
create policy oa_staff_baca_ikut on public.oa_staff for select to authenticated using (pakai_akun = auth.uid());
