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
-- tampilan: 'lengkap' (laporan, isi data, otomatis) atau 'konten' (hanya ide konten dari iklan TikTok & ulasan). Datanya sama.
alter table public.oa_kp_akses add column if not exists tampilan text not null default 'lengkap';
alter table public.oa_kp_akses drop constraint if exists oa_kp_akses_tampilan_cek;
alter table public.oa_kp_akses add constraint oa_kp_akses_tampilan_cek check (tampilan in ('lengkap', 'konten'));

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
