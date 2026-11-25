-- Rapat Rabu: perbandingan konten 3 minggu (7 hari sebelum Rabu itu).
-- Posting dihitung dari catatan "Posting konten" Olelaa Akun. Satu unggahan bisa tercatat beberapa kali
-- (beberapa klik dalam hitungan detik), jadi klik yang jaraknya < 30 detik di akun yang sama dihitung 1 unggahan.
-- Target dari Kalender posting (jumlah per hari × hari terjadwal).
create or replace function public.oa_rapat_konten(_tanggal date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare hasil jsonb;
begin
  if not public.is_manager(auth.uid()) then raise exception 'Hanya Owner/Admin'; end if;
  with minggu as (
    select i, _tanggal - 7 * (i + 1) dari, _tanggal - 7 * i - 1 sampai from generate_series(0, 2) i
  ), klik as (
    select lower(trim(a.akun_nama)) akun, a.platform, a.created_at,
           (a.created_at at time zone 'Asia/Jakarta')::date tgl,
           lag(a.created_at) over (partition by lower(trim(a.akun_nama)), a.platform order by a.created_at) sebelum
      from oa_aktivitas a
     where a.pos = 'kirim' and a.aksi like 'Posting konten%'
       and a.created_at >= ((_tanggal - 21)::timestamp at time zone 'Asia/Jakarta')
       and a.created_at < (_tanggal::timestamp at time zone 'Asia/Jakarta')
  ), unggah as (
    select akun, platform, tgl from klik where sebelum is null or created_at - sebelum > interval '30 seconds'
  ), jadwal as (
    select lower(trim(j.akun_nama)) akun, j.platform, j.hari, j.jumlah from oa_jadwal_posting j where j.aktif
  ), hari as (
    select m.i, d::date tgl, extract(isodow from d)::int dow from minggu m, generate_series(m.dari, m.sampai, interval '1 day') d
  ), target as (
    select h.i, j.akun, j.platform, h.tgl, j.jumlah from hari h join jadwal j on h.dow = any(j.hari)
  ), per_hari as (
    select t.i, t.akun, t.platform, t.tgl, t.jumlah,
           (select count(*) from unggah u where u.akun = t.akun and u.platform = t.platform and u.tgl = t.tgl) jadi
      from target t
  ), per_akun as (
    select p.i, p.akun, p.platform, sum(p.jumlah) target, sum(p.jadi) jadi,
           count(*) filter (where p.jadi = 0) hari_kosong
      from per_hari p group by 1, 2, 3
  ), luar as (   -- akun yang posting tapi tidak ada di kalender
    select m.i, u.akun, u.platform, count(*) jadi
      from unggah u join minggu m on u.tgl between m.dari and m.sampai
     where not exists (select 1 from jadwal j where j.akun = u.akun and j.platform = u.platform)
     group by 1, 2, 3
  ), ringkas as (
    select m.i, m.dari, m.sampai,
      coalesce((select sum(jadi) from per_akun p where p.i = m.i), 0) + coalesce((select sum(jadi) from luar l where l.i = m.i), 0) unggahan,
      coalesce((select sum(target) from per_akun p where p.i = m.i), 0) target,
      coalesce((select count(*) from per_akun p where p.i = m.i and p.jadi >= p.target), 0) akun_tercapai,
      coalesce((select count(*) from per_akun p where p.i = m.i), 0) akun_jadwal,
      coalesce((select sum(hari_kosong) from per_akun p where p.i = m.i), 0) hari_kosong,
      (select count(*) from oa_naskah n where (n.created_at at time zone 'Asia/Jakarta')::date between m.dari and m.sampai) naskah_baru,
      (select round(coalesce(sum(s.omzet), 0)) from analitik.penjualan s where s.platform ilike 'tiktok%' and s.tanggal between m.dari and m.sampai) omzet_tiktok,
      (select count(*) from analitik.penjualan s where s.platform ilike 'tiktok%' and s.tanggal between m.dari and m.sampai) trx_tiktok
    from minggu m
  )
  select jsonb_build_object(
    'minggu', (select jsonb_agg(to_jsonb(r) order by r.i) from ringkas r),
    'akun', coalesce((select jsonb_agg(jsonb_build_object('akun', a.akun, 'platform', a.platform,
        'jadi', a.jadi, 'target', a.target, 'hari_kosong', a.hari_kosong,
        'jadi_lalu', coalesce(b.jadi, 0), 'target_lalu', coalesce(b.target, 0)) order by a.platform, (a.jadi::numeric / nullif(a.target, 0)), a.akun)
      from per_akun a left join per_akun b on b.i = 1 and b.akun = a.akun and b.platform = a.platform where a.i = 0), '[]'),
    'akun_luar', coalesce((select jsonb_agg(jsonb_build_object('akun', akun, 'platform', platform, 'jadi', jadi)) from luar where i = 0), '[]')
  ) into hasil;
  return hasil;
end $$;
revoke all on function public.oa_rapat_konten(date) from public, anon;
grant execute on function public.oa_rapat_konten(date) to authenticated;
