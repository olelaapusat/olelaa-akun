-- Rapat Rabu: Kas & kewajiban.
-- Cicilan utang yang jatuh tempo, sisa utang, dan perkiraan laba bersih mingguan
-- (laba setelah iklan − perkiraan gaji − perkiraan operasional) dibanding cicilan.
create or replace function public.oa_rapat_kas(_tanggal date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d1 date := _tanggal - 7; d2 date := _tanggal - 1; hasil jsonb;
  gaji_bln numeric; gaji_periode date; opex_bln numeric; lembur numeric := 0; potongan numeric := 0;
begin
  if not public.is_manager(auth.uid()) then raise exception 'Hanya Owner/Admin'; end if;

  -- gaji pokok per staf (Keuangan > Lembur & Potongan); kalau belum diisi, kartu Gaji bulan terakhir
  select sum(gaji_pokok) into gaji_bln from hrd_gaji_pokok where gaji_pokok > 0;
  if coalesce(gaji_bln, 0) > 0 then gaji_periode := null;
  else
    select period, sum(amount) into gaji_periode, gaji_bln from fin_distributions
     where kind = 'gaji' and label <> 'Gaji (otomatis)' and period = (select max(period) from fin_distributions where kind = 'gaji' and label <> 'Gaji (otomatis)' and period <= _tanggal)
     group by period;
  end if;
  -- operasional: rata-rata 3 bulan terakhir, tanpa iklan & tanpa cicilan utang (dihitung terpisah)
  select avg(t) into opex_bln from (
    select e.period, sum(e.amount) t from fin_expenses e join fin_expense_items i on i.id = e.item_id
     where i.category <> 'Iklan Online' and coalesce(i.is_marketing, false) = false and i.name not ilike '%cicilan%' and i.name not ilike '%utang%'
       and e.period >= (date_trunc('month', _tanggal) - interval '3 months')::date and e.period < date_trunc('month', _tanggal)::date
     group by e.period) x;
  -- lembur & potongan minggu ini dari fingerprint
  begin
    select coalesce(sum(r.uang_lembur), 0), coalesce(sum(r.potongan), 0) into lembur, potongan from public.hrd_rekap_absen(d1, d2) r;
  exception when others then lembur := 0; potongan := 0;
  end;

  with u as (
    select u.id, u.pihak, u.kategori, u.total, u.jatuh_tempo, greatest(coalesce(u.jumlah_cicilan, 1), 1) n, coalesce(u.interval_cicilan, 'bulanan') iv,
           coalesce((select sum(b.nominal) from fin_utang_piutang_bayar b where b.up_id = u.id and b.dibatalkan_at is null), 0) dibayar,
           (select max(b.tanggal) from fin_utang_piutang_bayar b where b.up_id = u.id and b.dibatalkan_at is null) bayar_akhir
      from fin_utang_piutang u where u.dibatalkan_at is null and u.arah = 'utang'
  ), c as (
    select *, round(total / n) cicilan, total - dibayar sisa, least(n, floor(dibayar / nullif(round(total / n), 0) + 0.001))::int ke from u
  ), j as (
    select *, case when iv = 'mingguan' then jatuh_tempo + (ke * 7)
                   else (jatuh_tempo + make_interval(months => ke))::date end berikut
      from c where sisa > 0.5
  )
  select jsonb_build_object(
    'periode', jsonb_build_object('dari', d1, 'sampai', d2),
    'gaji_bulan', round(gaji_bln), 'gaji_periode', gaji_periode,
    'gaji_minggu', round(coalesce(gaji_bln, 0) * 7 / 30.4),
    'lembur', round(lembur), 'potongan', round(potongan),
    'opex_bulan', round(opex_bln), 'opex_minggu', round(coalesce(opex_bln, 0) * 7 / 30.4),
    'utang', coalesce((select jsonb_agg(jsonb_build_object('pihak', pihak, 'kategori', kategori, 'total', round(total), 'sisa', round(sisa),
        'cicilan', round(least(cicilan, sisa)), 'ke', ke + 1, 'dari', n, 'interval', iv, 'jatuh_tempo', berikut,
        'lewat', berikut < _tanggal, 'bayar_akhir', bayar_akhir) order by berikut) from j), '[]'),
    'sisa_utang', coalesce((select round(sum(sisa)) from j), 0),
    -- pinjaman & utang lain dibayar dari laba kotor; utang supplier (barang stok) dibayar dari omzet
    'cicilan_14hari', coalesce((select round(sum(least(cicilan, sisa))) from j where berikut <= _tanggal + 14 and kategori <> 'supplier'), 0),
    'cicilan_bulanan', coalesce((select round(sum(case when iv = 'mingguan' then least(cicilan, sisa) * 4.33 else least(cicilan, sisa) end)) from j where kategori <> 'supplier'), 0),
    'supplier_sisa', coalesce((select round(sum(sisa)) from j where kategori = 'supplier'), 0),
    'supplier_14hari', coalesce((select round(sum(least(cicilan, sisa))) from j where berikut <= _tanggal + 14 and kategori = 'supplier'), 0),
    'kas', (select nilai from fin_saldo_kas order by tanggal desc, created_at desc limit 1),
    'kas_tanggal', (select tanggal from fin_saldo_kas order by tanggal desc, created_at desc limit 1)
  ) into hasil;
  return hasil;
end $$;
revoke all on function public.oa_rapat_kas(date) from public, anon;
grant execute on function public.oa_rapat_kas(date) to authenticated;
