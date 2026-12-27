-- Tambah kolom is_active ke warehouses (ketinggalan dari 0001_init)
alter table warehouses add column if not exists is_active boolean not null default true;
update warehouses set is_active = true where is_active is null;
