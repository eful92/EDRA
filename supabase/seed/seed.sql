insert into warehouses (code, name) values
  ('LA', 'Plant Lemah Abang'),
  ('CBT', 'Plant Cibitung')
on conflict (code) do nothing;

insert into menu_groups (code, name, order_index) values
  ('CHECKER', 'CHECKER', 1),
  ('PK_NCUP', 'PK NCUP', 2),
  ('OPERASIONAL', 'OPERASIONAL', 3),
  ('ADMIN', 'Admin', 9),
  ('LAIN', 'Lainnya', 10)
on conflict (code) do nothing;

insert into report_templates (code, name, category, group_name, form_code, tone, is_active) values
  ('muat',   'Kesesuaian Muat', 'CHECKER',     'CHECKER', 'F-WLA-13', 'blue',   true),
  ('penyok', 'Pipa Penyok',     'CHECKER',     'CHECKER', null,       'orange', true),
  ('cuci',   'Cuci Pipa',       'PK_NCUP',     'PK NCUP', 'F-WLA-12', 'green',  true),
  ('meter',  'Meteran Air',     'PK_NCUP',     'PK NCUP', null,       'purple', true),
  ('lembur', 'Lemburan',        'OPERASIONAL', 'OPERASIONAL', null,   'orange', true)
on conflict (code) do nothing;

insert into menu_items (group_id, group_code, code, label, order_index, show_in_pic_menu)
  select g.id, 'CHECKER', 'muat', 'Kesesuaian Muat', 1, true from menu_groups g where g.code='CHECKER'
  union all select g.id, 'CHECKER', 'penyok', 'Pipa Penyok', 2, true from menu_groups g where g.code='CHECKER'
  union all select g.id, 'PK_NCUP', 'cuci', 'Cuci Pipa', 1, true from menu_groups g where g.code='PK_NCUP'
  union all select g.id, 'PK_NCUP', 'meter', 'Meteran Air', 2, true from menu_groups g where g.code='PK_NCUP'
  union all select g.id, 'OPERASIONAL', 'lembur', 'Lemburan', 1, true from menu_groups g where g.code='OPERASIONAL'
on conflict do nothing;

insert into master_options (category, value, label, order_index) values
  ('ekspedisi', 'A', 'Ekspedisi A', 1),
  ('ekspedisi', 'B', 'Ekspedisi B', 2),
  ('ekspedisi', 'LAIN', 'Lainnya', 3),
  ('plant', '1', 'Plant 1', 1),
  ('plant', '2', 'Plant 2', 2),
  ('plant', '3', 'Plant 3', 3),
  ('kendaraan', 'TRUK', 'Truk', 1),
  ('kendaraan', 'PICKUP', 'Pickup', 2),
  ('kendaraan', 'TRAILER', 'Trailer', 3),
  ('kendaraan', 'LAIN', 'Lainnya', 4),
  ('keterangan', 'CUKUP', 'CUKUP', 1),
  ('keterangan', 'KURANG', 'KURANG', 2),
  ('keterangan', 'LEBIH', 'LEBIH', 3),
  ('keterangan', 'KL', 'KURANG, LEBIH', 4),
  ('keterangan', 'LAIN', 'LAINNYA', 5),
  ('severity', 'MINOR', 'Minor', 1),
  ('severity', 'SEDANG', 'Sedang', 2),
  ('severity', 'PARAH', 'Parah', 3),
  ('lokasi_penyok', 'SAMPING', 'Samping', 1),
  ('lokasi_penyok', 'BAWAH', 'Bawah', 2),
  ('lokasi_penyok', 'TENGAH', 'Tengah', 3),
  ('kategori_cuci', 'RITEL', 'RITEL', 1),
  ('kategori_cuci', 'PTM', 'PTM', 2),
  ('kotor', 'DEBU', 'Debu', 1),
  ('kotor', 'GETAH_DAUN', 'Getah Daun', 2),
  ('kotor', 'KOTORAN_BURUNG', 'Kotoran Burung', 3),
  ('kotor', 'SERBUK_HITAM', 'Serbuk Hitam', 4),
  ('kotor', 'GETAH_MANGGA', 'Getah Mangga', 5),
  ('kotor', 'KUNING_KARAT', 'Kuning Karat', 6),
  ('kotor', 'LAIN', 'Lainnya', 7),
  ('hasil_cuci', 'MASUK_RAK', 'Barang Bagus Masuk Rak', 1),
  ('hasil_cuci', 'AFKIR', 'Afkir', 2),
  ('hasil_cuci', 'MC', 'Disimpan di MC', 3),
  ('hasil_cuci', 'LAIN', 'Lainnya', 4),
  ('ot_kategori', 'OPS', 'Operasional', 1),
  ('ot_kategori', 'LANJUT_MUAT', 'Lanjutan Muat', 2),
  ('ot_kategori', 'PERBAIKAN', 'Perbaikan', 3),
  ('ot_kategori', 'LAIN', 'Lainnya', 4),
  ('checker', 'SAEFURROHMAN', 'Saefurrohman', 1),
  ('checker', 'ROSADI', 'Rosadi', 2),
  ('checker', 'KELIK', 'Kelik S.', 3),
  ('checker', 'TRI', 'Tri Ismadi', 4),
  ('checker', 'SYAIFUL', 'Syaiful A.', 5)
on conflict (category, value) do nothing;

insert into master_items (kode, nama, tipe, ukuran, satuan) values
  ('PP-001','PIPA RUCIKA STANDARD AW 1/2" SC 4M','AW','1/2"','Batang'),
  ('PP-002','PIPA RUCIKA STANDARD AW 1/2" SC 5.8M','AW','1/2"','Batang'),
  ('PP-003','PIPA RUCIKA STANDARD AW 3/4" SC 4M','AW','3/4"','Batang'),
  ('PP-004','PIPA RUCIKA STANDARD AW 3/4" SC 5.8M','AW','3/4"','Batang'),
  ('PP-005','PIPA RUCIKA STANDARD AW 1" SC 4M','AW','1"','Batang'),
  ('PP-006','PIPA RUCIKA STANDARD AW 1" SC 5.8M','AW','1"','Batang'),
  ('PP-007','PIPA RUCIKA STANDARD AW 1 1/4" SC 4M','AW','1 1/4"','Batang'),
  ('PP-008','PIPA RUCIKA STANDARD AW 1 1/2" SC 4M','AW','1 1/2"','Batang'),
  ('PP-009','PIPA RUCIKA STANDARD AW 2" SC 4M','AW','2"','Batang'),
  ('PP-010','PIPA RUCIKA STANDARD AW 2" SC 5.8M','AW','2"','Batang'),
  ('PP-011','PIPA RUCIKA STANDARD AW 3" SC 4M','AW','3"','Batang'),
  ('PP-012','PIPA RUCIKA STANDARD AW 3" SC 5.8M','AW','3"','Batang'),
  ('PP-013','PIPA RUCIKA STANDARD D 1 1/4" SC 4M','D','1 1/4"','Batang'),
  ('PP-014','PIPA RUCIKA STANDARD D 2" SC 4M','D','2"','Batang'),
  ('PP-015','PIPA RUCIKA STANDARD JIS AW 1/2" SC 4M','JIS AW','1/2"','Batang'),
  ('PP-016','PIPA RUCIKA STANDARD JIS AW 1" SC 4M','JIS AW','1"','Batang'),
  ('PP-017','PIPA RUCIKA STANDARD JIS AW 2" SC 4M','JIS AW','2"','Batang'),
  ('PP-018','PIPA RUCIKA STANDARD JIS D 2" SC 4M','JIS D','2"','Batang'),
  ('PP-019','TATAKAN PVC AW4 @5M','TATAKAN','4"','Batang'),
  ('PP-020','TATAKAN PVC AW4 @4,5M','TATAKAN','4"','Batang')
on conflict (kode) do nothing;

insert into settings (warehouse_id, key, value)
  select id, 'target_ot_pct', '8' from warehouses where code = 'LA'
  union all select id, 'ambang_abnormal_pct', '10' from warehouses where code = 'LA'
  union all select id, 'target_afkir_pct', '5' from warehouses where code = 'LA'
  union all select id, 'target_akurasi_stok_pct', '98' from warehouses where code = 'LA'
  union all select id, 'sla_review_jam', '24' from warehouses where code = 'LA'
  union all select id, 'jam_rekap_harian', '17:00' from warehouses where code = 'LA'
  union all select id, 'tenggat_abnormal_hari', '3' from warehouses where code = 'LA'
  union all select id, 'jam_normal_bulan', '196' from warehouses where code = 'LA'
on conflict do nothing;

insert into external_apps (name, url, category, color, description, roles)
values
  ('WMS Oracle', 'https://wms.rucika.internal', 'CHECKER', '#1769aa', 'Buka sistem WMS utama', array['PIC','ADMIN']::role_t[]),
  ('Count Pipa', 'https://count.rucika.internal', 'CHECKER', '#16845b', 'Hitung batang pipa dari foto', array['PIC']::role_t[]),
  ('AppSheet WOLA', 'https://appsheet.com/start/wola', 'OPERASIONAL', '#bd6a17', 'Capture aktivitas tim', array['PIC','ADMIN','MANAGER']::role_t[]),
  ('Request Barang', 'https://appsheet.com/start/req', 'OPERASIONAL', '#7351b5', 'Buat nota request barang', array['PIC','ADMIN']::role_t[])
on conflict do nothing;
