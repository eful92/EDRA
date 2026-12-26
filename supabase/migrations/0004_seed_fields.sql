insert into template_fields (template_id, field_key, label, field_type, is_required, order_index, section, options_json)
select t.id, 'tanggal', 'Tanggal', 'date', true, 1, 'Data pengiriman', null::jsonb from report_templates t where t.code='muat'
union all select t.id, 'polisi', 'No. Polisi', 'text', true, 2, 'Data pengiriman', null::jsonb from report_templates t where t.code='muat'
union all select t.id, 'tujuan', 'Tujuan', 'text', true, 3, 'Data pengiriman', null::jsonb from report_templates t where t.code='muat'
union all select t.id, 'ekspedisi', 'Ekspedisi', 'select', false, 4, 'Data pengiriman', jsonb_build_object('source','master_options:ekspedisi') from report_templates t where t.code='muat'
union all select t.id, 'checker', 'Checker', 'select', false, 5, 'Data pengiriman', jsonb_build_object('source','master_options:checker') from report_templates t where t.code='muat'
union all select t.id, 'juru', 'Juru muat', 'text', false, 6, 'Data pengiriman', null::jsonb from report_templates t where t.code='muat'
union all select t.id, 'mulai', 'Jam mulai muat', 'time', true, 7, 'Data pengiriman', null::jsonb from report_templates t where t.code='muat'
union all select t.id, 'selesai', 'Jam selesai muat', 'time', true, 8, 'Data pengiriman', null::jsonb from report_templates t where t.code='muat'
union all select t.id, 'keterangan', 'Keterangan', 'radio', true, 9, 'Hasil cek', jsonb_build_object('source','master_options:keterangan') from report_templates t where t.code='muat'
union all select t.id, 'abnormal', 'Uraian abnormal', 'textarea', false, 10, 'Hasil cek', null::jsonb from report_templates t where t.code='muat'
union all select t.id, 'foto', 'Foto muatan', 'photo', true, 11, 'Hasil cek', null::jsonb from report_templates t where t.code='muat'
on conflict do nothing;

insert into template_fields (template_id, field_key, label, field_type, is_required, order_index, section, options_json, validation_json)
select t.id, 'produk', 'Produk', 'select', true, 1, 'Kerusakan', jsonb_build_object('source','master_items'), null::jsonb from report_templates t where t.code='penyok'
union all select t.id, 'jumlah', 'Jumlah batang', 'number', true, 2, 'Kerusakan', null::jsonb, jsonb_build_object('min',1) from report_templates t where t.code='penyok'
union all select t.id, 'severity', 'Tingkat kerusakan', 'radio', false, 3, 'Kerusakan', jsonb_build_object('source','master_options:severity'), null::jsonb from report_templates t where t.code='penyok'
union all select t.id, 'lokasi', 'Lokasi penyok', 'radio', false, 4, 'Kerusakan', jsonb_build_object('source','master_options:lokasi_penyok'), null::jsonb from report_templates t where t.code='penyok'
union all select t.id, 'plant', 'Plant', 'select', false, 5, 'Asal', jsonb_build_object('source','master_options:plant'), null::jsonb from report_templates t where t.code='penyok'
union all select t.id, 'ekspedisi', 'Ekspedisi', 'select', false, 6, 'Asal', jsonb_build_object('source','master_options:ekspedisi'), null::jsonb from report_templates t where t.code='penyok'
union all select t.id, 'plat', 'Plat nomor', 'text', false, 7, 'Asal', null, null::jsonb from report_templates t where t.code='penyok'
union all select t.id, 'kendaraan', 'Kendaraan', 'select', false, 8, 'Asal', jsonb_build_object('source','master_options:kendaraan'), null::jsonb from report_templates t where t.code='penyok'
union all select t.id, 'checker', 'Checker', 'select', false, 9, 'Asal', jsonb_build_object('source','master_options:checker'), null::jsonb from report_templates t where t.code='penyok'
union all select t.id, 'foto1', 'Foto 1', 'photo', true, 10, 'Bukti', null, null::jsonb from report_templates t where t.code='penyok'
union all select t.id, 'foto2', 'Foto 2', 'photo', false, 11, 'Bukti', null, null::jsonb from report_templates t where t.code='penyok'
union all select t.id, 'foto3', 'Foto 3', 'photo', false, 12, 'Bukti', null, null::jsonb from report_templates t where t.code='penyok'
union all select t.id, 'keterangan', 'Keterangan', 'textarea', false, 13, 'Bukti', null, null::jsonb from report_templates t where t.code='penyok'
on conflict do nothing;

insert into template_fields (template_id, field_key, label, field_type, is_required, order_index, section, options_json, validation_json)
select t.id, 'tanggal', 'Tanggal', 'date', true, 1, 'Data cuci', null, null::jsonb from report_templates t where t.code='cuci'
union all select t.id, 'kategori', 'Kategori', 'select', false, 2, 'Data cuci', jsonb_build_object('source','master_options:kategori_cuci'), null::jsonb from report_templates t where t.code='cuci'
union all select t.id, 'item', 'Item', 'select', false, 3, 'Data cuci', jsonb_build_object('source','master_items'), null::jsonb from report_templates t where t.code='cuci'
union all select t.id, 'qty', 'Qty dicuci', 'number', true, 4, 'Data cuci', null::jsonb, jsonb_build_object('min',1) from report_templates t where t.code='cuci'
union all select t.id, 'rak', 'Asal rak', 'text', false, 5, 'Data cuci', null, null::jsonb from report_templates t where t.code='cuci'
union all select t.id, 'kotor', 'Jenis kotoran', 'checkbox', true, 6, 'Hasil', jsonb_build_object('source','master_options:kotor','min',1), null::jsonb from report_templates t where t.code='cuci'
union all select t.id, 'hasil', 'Hasil', 'radio', false, 7, 'Hasil', jsonb_build_object('source','master_options:hasil_cuci'), null::jsonb from report_templates t where t.code='cuci'
union all select t.id, 'afkir', 'Jumlah afkir', 'number', false, 8, 'Hasil', null::jsonb, jsonb_build_object('min',0,'custom','afkir_lte_qty') from report_templates t where t.code='cuci'
union all select t.id, 'sebelum', 'Foto sebelum', 'photo', true, 9, 'Bukti', null, null::jsonb from report_templates t where t.code='cuci'
union all select t.id, 'sesudah', 'Foto sesudah', 'photo', true, 10, 'Bukti', null, null::jsonb from report_templates t where t.code='cuci'
union all select t.id, 'keterangan', 'Keterangan', 'textarea', false, 11, 'Bukti', null, null::jsonb from report_templates t where t.code='cuci'
on conflict do nothing;

insert into template_fields (template_id, field_key, label, field_type, is_required, order_index, section, options_json, validation_json)
select t.id, 'bulan', 'Bulan', 'month', true, 1, 'Pencatatan', null, null::jsonb from report_templates t where t.code='meter'
union all select t.id, 'tanggal', 'Tanggal catat', 'date', true, 2, 'Pencatatan', null, null::jsonb from report_templates t where t.code='meter'
union all select t.id, 'lokasi', 'Lokasi meteran', 'text', false, 3, 'Pencatatan', null, null::jsonb from report_templates t where t.code='meter'
union all select t.id, 'angka', 'Angka meteran', 'number', true, 4, 'Pencatatan', null::jsonb, jsonb_build_object('min',0) from report_templates t where t.code='meter'
union all select t.id, 'petugas', 'Petugas', 'text', false, 5, 'Pencatatan', null, null::jsonb from report_templates t where t.code='meter'
union all select t.id, 'foto', 'Foto meteran', 'photo', true, 6, 'Bukti', null, null::jsonb from report_templates t where t.code='meter'
union all select t.id, 'keterangan', 'Keterangan', 'textarea', false, 7, 'Bukti', null, null::jsonb from report_templates t where t.code='meter'
on conflict do nothing;

insert into template_fields (template_id, field_key, label, field_type, is_required, order_index, section, options_json)
select t.id, 'tanggal', 'Tanggal', 'date', true, 1, 'Catat lembur', null::jsonb from report_templates t where t.code='lembur'
union all select t.id, 'mulai', 'Jam mulai', 'time', true, 2, 'Catat lembur', null::jsonb from report_templates t where t.code='lembur'
union all select t.id, 'selesai', 'Jam selesai', 'time', true, 3, 'Catat lembur', null::jsonb from report_templates t where t.code='lembur'
union all select t.id, 'kategori', 'Kategori', 'radio', true, 4, 'Catat lembur', jsonb_build_object('source','master_options:ot_kategori') from report_templates t where t.code='lembur'
union all select t.id, 'uraian', 'Uraian pekerjaan', 'textarea', false, 5, 'Catat lembur', null::jsonb from report_templates t where t.code='lembur'
on conflict do nothing;

create or replace function check_cuci_afkir() returns trigger language plpgsql as $$
begin
  if new.template_code = 'cuci' then
    if coalesce((new.payload_json->>'afkir')::numeric, 0) > coalesce((new.payload_json->>'qty')::numeric, 0) then
      raise exception 'Afkir tidak boleh melebihi qty';
    end if;
  end if;
  return new;
end $$;
create trigger trg_cuci_afkir before insert or update on reports for each row execute function check_cuci_afkir();
