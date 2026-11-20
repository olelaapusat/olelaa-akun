-- Tugas harian tercentang otomatis dari pekerjaan nyata di Gudang/Keuangan.
-- Versi 1: mencatat utang/piutang atau pembayaran cicilan di Keuangan > Utang Piutang
-- mencentang tugas hari ini milik orang itu yang judulnya tentang utang/piutang/cicilan
-- (kecuali "piutang B2B", yang dikerjakan dari Dokumen Penjualan).
-- Aman: kalau gagal karena apa pun, penyimpanan utang tetap jalan.

create or replace function public.oa_centang_otomatis(_pola text, _kecuali text, _catatan text)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  hari_ini date := (now() at time zone 'Asia/Jakarta')::date;
  hk int := extract(isodow from (now() at time zone 'Asia/Jakarta'))::int;
  st public.oa_staff;
begin
  if uid is null then return; end if;
  select * into st from public.oa_staff where user_id = uid;
  if not found then return; end if;
  insert into public.oa_sop_cek (sop_id, staff_id, tanggal, selesai, catatan)
  select s.id, uid, hari_ini, true, left(_catatan, 300)
  from public.oa_sop s
  where s.aktif
    and hk = any (s.hari)
    and (s.staff_id = uid or (s.staff_id is null and s.divisi = st.divisi))
    and s.judul ~* _pola
    and (_kecuali is null or s.judul !~* _kecuali)
  on conflict (sop_id, staff_id, tanggal) do update
    set selesai = true, catatan = coalesce(public.oa_sop_cek.catatan, excluded.catatan)
    where not public.oa_sop_cek.selesai;
exception when others then
  return;
end $$;
revoke all on function public.oa_centang_otomatis(text, text, text) from public, anon, authenticated;

create or replace function public.oa_centang_dari_utang() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.oa_centang_otomatis('utang|cicilan', 'b2b|invoice',
    case when tg_table_name = 'fin_utang_piutang_bayar' then 'Otomatis: catat pembayaran di Utang Piutang'
         else 'Otomatis: catat utang/piutang di Keuangan' end);
  return null;
end $$;

drop trigger if exists oa_centang_utang on public.fin_utang_piutang;
create trigger oa_centang_utang after insert or update on public.fin_utang_piutang
  for each row execute function public.oa_centang_dari_utang();
drop trigger if exists oa_centang_utang_bayar on public.fin_utang_piutang_bayar;
create trigger oa_centang_utang_bayar after insert or update on public.fin_utang_piutang_bayar
  for each row execute function public.oa_centang_dari_utang();

-- Versi 2: retur yang disambungkan ke transaksi Keuangan (Pesanan Retur) mencentang tugas "Proses retur ..." orang itu.
create or replace function public.oa_centang_dari_retur() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'retur' and new.sale_id is not null and old.sale_id is null then
    perform public.oa_centang_otomatis('proses retur', null, 'Otomatis: retur diproses di Keuangan (' || new.order_id || ')');
  end if;
  return null;
end $$;
drop trigger if exists oa_centang_retur on public.out_orders;
create trigger oa_centang_retur after update of sale_id on public.out_orders
  for each row execute function public.oa_centang_dari_retur();
