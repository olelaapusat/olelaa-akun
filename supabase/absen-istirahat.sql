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
