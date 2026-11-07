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
