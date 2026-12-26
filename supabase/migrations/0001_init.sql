create extension if not exists "uuid-ossp";
create extension if not exists pgcrypto;

create type role_t as enum ('PIC','ADMIN','MANAGER','SPV');
create type status_t as enum ('DRAFT','SUBMITTED','REVIEWED','APPROVED','REJECTED');
create type finding_t as enum ('OPEN','PROSES','SELESAI');
create type ot_status_t as enum ('PENDING','APPROVED','REJECTED');

create table warehouses (
  id          uuid primary key default uuid_generate_v4(),
  code        text unique not null,
  name        text not null,
  address     text,
  created_at  timestamptz not null default now()
);

create table profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  username       text unique not null,
  full_name      text not null,
  role           role_t not null default 'PIC',
  warehouse_id   uuid references warehouses(id),
  is_active      boolean not null default true,
  allow_mobile_spv boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table menu_groups (
  id            uuid primary key default uuid_generate_v4(),
  code          text unique not null,
  name          text not null,
  description   text,
  icon          text,
  order_index   int not null default 0,
  is_active     boolean not null default true,
  roles_allowed role_t[] not null default array['PIC','ADMIN','MANAGER','SPV']::role_t[],
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table menu_items (
  id                uuid primary key default uuid_generate_v4(),
  group_id          uuid not null references menu_groups(id) on delete cascade,
  group_code        text not null,
  code              text not null,
  label             text not null,
  description       text,
  icon              text,
  tone              text,
  route             text,
  template_code     text,
  order_index       int not null default 0,
  is_active         boolean not null default true,
  roles_allowed     role_t[] not null default array['PIC','ADMIN','MANAGER','SPV']::role_t[],
  show_in_dashboard boolean not null default true,
  show_in_pic_menu  boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (group_id, code)
);

create table report_templates (
  id                uuid primary key default uuid_generate_v4(),
  code              text unique not null,
  name              text not null,
  description       text,
  category          text,
  group_name        text,
  form_code         text,
  icon              text,
  tone              text,
  metric_label      text,
  metric_note       text,
  is_active         boolean not null default true,
  current_version   int not null default 1,
  spreadsheet_id    text,
  spreadsheet_url   text,
  sheet_name        text,
  auto_created_at   timestamptz,
  created_by        uuid references profiles(id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table template_fields (
  id                uuid primary key default uuid_generate_v4(),
  template_id       uuid not null references report_templates(id) on delete cascade,
  field_key         text not null,
  label             text not null,
  field_type        text not null,
  is_required       boolean not null default false,
  options_json      jsonb,
  source_json       jsonb,
  validation_json   jsonb,
  default_value     text,
  placeholder       text,
  help_text         text,
  order_index       int not null default 0,
  section           text,
  show_in_table     boolean not null default true,
  dashboard_widget  text,
  created_at        timestamptz not null default now(),
  unique (template_id, field_key)
);

create table template_versions (
  id              uuid primary key default uuid_generate_v4(),
  template_id     uuid not null references report_templates(id) on delete cascade,
  version         int not null,
  snapshot_json   jsonb not null,
  created_by      uuid references profiles(id),
  created_at      timestamptz not null default now(),
  unique (template_id, version)
);

create table master_options (
  id           uuid primary key default uuid_generate_v4(),
  category     text not null,
  value        text not null,
  label        text not null,
  order_index  int not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (category, value)
);

create table master_items (
  id           uuid primary key default uuid_generate_v4(),
  kode         text unique not null,
  nama         text not null,
  tipe         text,
  ukuran       text,
  satuan       text not null default 'Batang',
  is_active    boolean not null default true,
  created_at   timestamptz not null default now()
);

create table form_access (
  user_id        uuid not null references profiles(id) on delete cascade,
  template_code  text not null,
  can_input      boolean not null default false,
  can_view       boolean not null default false,
  can_review     boolean not null default false,
  primary key (user_id, template_code)
);

create table reports (
  id                    uuid primary key default uuid_generate_v4(),
  no                    text unique not null,
  template_code         text not null,
  template_version      int not null,
  warehouse_id          uuid references warehouses(id),
  created_by            uuid references profiles(id),
  reviewed_by           uuid references profiles(id),
  status                status_t not null default 'DRAFT',
  tgl                   date,
  payload_json          jsonb not null,
  reject_reason         text,
  client_submission_id  text unique,
  created_at            timestamptz not null default now(),
  submitted_at          timestamptz,
  reviewed_at           timestamptz,
  updated_at            timestamptz not null default now()
);
create index reports_template_tgl_idx on reports(template_code, tgl);
create index reports_status_idx on reports(status);
create index reports_warehouse_idx on reports(warehouse_id);

create table report_photos (
  id              uuid primary key default uuid_generate_v4(),
  report_id       uuid not null references reports(id) on delete cascade,
  field_key       text not null,
  drive_file_id   text,
  thumb_url       text,
  file_url        text,
  size_bytes      int,
  mime            text,
  created_at      timestamptz not null default now()
);

create table report_signatures (
  id            uuid primary key default uuid_generate_v4(),
  report_id     uuid not null references reports(id) on delete cascade,
  field_key     text not null,
  png_base64    text not null,
  signed_by     uuid references profiles(id),
  signed_at     timestamptz not null default now()
);

create table report_comments (
  id          uuid primary key default uuid_generate_v4(),
  report_id   uuid not null references reports(id) on delete cascade,
  user_id     uuid references profiles(id),
  body        text not null,
  created_at  timestamptz not null default now()
);

create table report_findings (
  id            uuid primary key default uuid_generate_v4(),
  report_id     uuid not null references reports(id) on delete cascade,
  pj_user_id    uuid references profiles(id),
  tenggat       date,
  akar_masalah  text,
  tindakan      text,
  status        finding_t not null default 'OPEN',
  created_by    uuid references profiles(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table report_print_templates (
  id            uuid primary key default uuid_generate_v4(),
  code          text unique not null,
  title         text not null,
  sections_json jsonb not null,
  orientation   text not null default 'portrait',
  kop_json      jsonb,
  created_at    timestamptz not null default now()
);

create table settings (
  warehouse_id  uuid not null references warehouses(id) on delete cascade,
  key           text not null,
  value         text,
  primary key (warehouse_id, key)
);

create table notifications (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references profiles(id) on delete cascade,
  kind        text not null,
  title       text not null,
  body        text,
  href        text,
  dedupe_key  text,
  read_at     timestamptz,
  created_at  timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_user_unread_idx on notifications(user_id) where read_at is null;

create table audit_logs (
  id          bigserial primary key,
  user_id     uuid references profiles(id),
  action      text not null,
  entity      text not null,
  entity_id   text,
  before_json jsonb,
  after_json  jsonb,
  ip          text,
  created_at  timestamptz not null default now()
);
create index audit_logs_entity_idx on audit_logs(entity, entity_id);

create table saved_views (
  id            uuid primary key default uuid_generate_v4(),
  user_id       uuid not null references profiles(id) on delete cascade,
  screen_code   text not null,
  name          text not null,
  filter_json   jsonb not null,
  created_at    timestamptz not null default now()
);

create table external_apps (
  id          uuid primary key default uuid_generate_v4(),
  name        text not null,
  url         text not null check (url ~* '^https?://'),
  category    text not null,
  color       text,
  description text,
  roles       role_t[] not null default array['PIC']::role_t[],
  target      text not null default 'tab',
  is_active   boolean not null default true,
  created_by  uuid references profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table overtime (
  id            uuid primary key default uuid_generate_v4(),
  no            text unique not null,
  user_id       uuid not null references profiles(id),
  warehouse_id  uuid references warehouses(id),
  tgl           date not null,
  mulai         time not null,
  selesai       time not null,
  jam           numeric(5,2) not null,
  kategori      text not null,
  uraian        text,
  approved_by   uuid references profiles(id),
  status        ot_status_t not null default 'PENDING',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index overtime_user_tgl_idx on overtime(user_id, tgl);

create table imports (
  id            uuid primary key default uuid_generate_v4(),
  user_id       uuid references profiles(id),
  target        text not null,
  from_date     date,
  to_date       date,
  rows_total    int,
  rows_ok       int,
  rows_err      int,
  rows_dup      int,
  status        text not null default 'DRAFT',
  log_json      jsonb,
  created_at    timestamptz not null default now()
);

create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger trg_profiles_updated before update on profiles for each row execute function touch_updated_at();
create trigger trg_menu_groups_updated before update on menu_groups for each row execute function touch_updated_at();
create trigger trg_menu_items_updated before update on menu_items for each row execute function touch_updated_at();
create trigger trg_report_templates_updated before update on report_templates for each row execute function touch_updated_at();
create trigger trg_reports_updated before update on reports for each row execute function touch_updated_at();
create trigger trg_findings_updated before update on report_findings for each row execute function touch_updated_at();
create trigger trg_external_apps_updated before update on external_apps for each row execute function touch_updated_at();
create trigger trg_overtime_updated before update on overtime for each row execute function touch_updated_at();

create or replace function audit_write() returns trigger language plpgsql security definer as $$
declare uid uuid := nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
begin
  insert into audit_logs(user_id, action, entity, entity_id, before_json, after_json)
  values (uid, tg_op, tg_table_name,
    coalesce((case when tg_op = 'DELETE' then old.id else new.id end)::text, 'na'),
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

create trigger trg_audit_reports after insert or update or delete on reports for each row execute function audit_write();
create trigger trg_audit_report_findings after insert or update or delete on report_findings for each row execute function audit_write();
create trigger trg_audit_report_templates after insert or update or delete on report_templates for each row execute function audit_write();
create trigger trg_audit_template_fields after insert or update or delete on template_fields for each row execute function audit_write();
create trigger trg_audit_form_access after insert or update or delete on form_access for each row execute function audit_write();
create trigger trg_audit_external_apps after insert or update or delete on external_apps for each row execute function audit_write();
create trigger trg_audit_profiles after insert or update or delete on profiles for each row execute function audit_write();

create or replace function enforce_finding_closure() returns trigger language plpgsql as $$
begin
  if new.status = 'SELESAI' and (coalesce(trim(new.akar_masalah), '') = '' or coalesce(trim(new.tindakan), '') = '') then
    raise exception 'Akar masalah dan tindakan wajib diisi sebelum status Selesai';
  end if;
  return new;
end $$;
create trigger trg_finding_closure before insert or update on report_findings for each row execute function enforce_finding_closure();
