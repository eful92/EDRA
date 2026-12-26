create or replace function notify_insert(p_user uuid, p_kind text, p_title text, p_body text, p_href text, p_dedupe text) returns void language plpgsql security definer as $$
begin
  insert into notifications(user_id, kind, title, body, href, dedupe_key)
  values (p_user, p_kind, p_title, p_body, p_href, p_dedupe)
  on conflict (user_id, dedupe_key) do nothing;
end $$;

create or replace function notify_submit_to_reviewer() returns trigger language plpgsql security definer as $$
declare u uuid;
begin
  if new.status <> 'SUBMITTED' then return new; end if;
  for u in
    select distinct p.id from profiles p
    left join form_access fa on fa.user_id = p.id and fa.template_code = new.template_code
    where p.is_active and (p.role in ('SPV','MANAGER','ADMIN') or (fa.can_review is true))
  loop
    perform notify_insert(u, 'SLA', 'Laporan baru menunggu review', new.no || ' · ' || new.template_code, '/spv/review/' || new.template_code, 'submit:' || new.id);
  end loop;
  return new;
end $$;
drop trigger if exists trg_notify_submit on reports;
create trigger trg_notify_submit after insert or update of status on reports for each row execute function notify_submit_to_reviewer();

create or replace function notify_review_back_to_pic() returns trigger language plpgsql security definer as $$
begin
  if old.status = new.status then return new; end if;
  if new.status = 'APPROVED' then
    perform notify_insert(new.created_by, 'Sistem', 'Laporan disetujui', new.no || ' · ' || new.template_code, '/pic/history', 'approved:' || new.id);
  elsif new.status = 'REJECTED' then
    perform notify_insert(new.created_by, 'SLA', 'Laporan ditolak', new.no || (case when new.reject_reason is null then '' else ' · ' || new.reject_reason end), '/pic/history', 'rejected:' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists trg_notify_review on reports;
create trigger trg_notify_review after update of status on reports for each row execute function notify_review_back_to_pic();

create or replace function notify_abnormal_muat() returns trigger language plpgsql security definer as $$
declare ket text; u uuid;
begin
  if new.template_code <> 'muat' then return new; end if;
  ket := new.payload_json->>'keterangan';
  if ket is null or ket = 'CUKUP' then return new; end if;
  for u in
    select distinct p.id from profiles p
    left join form_access fa on fa.user_id = p.id and fa.template_code = 'muat'
    where p.is_active and (p.role in ('SPV','MANAGER','ADMIN') or (fa.can_review is true))
  loop
    perform notify_insert(u, 'Abnormal', 'Muatan abnormal baru', new.no || ' · ' || ket, '/spv/abnormal', 'abnormal:' || new.id);
  end loop;
  return new;
end $$;
drop trigger if exists trg_notify_abnormal on reports;
create trigger trg_notify_abnormal after insert on reports for each row execute function notify_abnormal_muat();

create or replace function enforce_submit_report_template_active() returns trigger language plpgsql as $$
declare v report_templates;
begin
  if new.status = 'SUBMITTED' then
    select * into v from report_templates where code = new.template_code;
    if not found or not v.is_active then raise exception 'Template tidak aktif: %', new.template_code; end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_enforce_submit_active on reports;
create trigger trg_enforce_submit_active before insert or update on reports for each row execute function enforce_submit_report_template_active();

create or replace function sweep_sla_review(p_sla_hours int default 24) returns int language plpgsql security definer as $$
declare r reports; n int := 0; u uuid;
begin
  for r in select * from reports where status = 'SUBMITTED' and submitted_at < now() - (p_sla_hours || ' hours')::interval loop
    for u in
      select distinct p.id from profiles p
      left join form_access fa on fa.user_id = p.id and fa.template_code = r.template_code
      where p.is_active and (p.role in ('SPV','MANAGER','ADMIN') or (fa.can_review is true))
    loop
      perform notify_insert(u, 'SLA', 'Lewat SLA review', r.no || ' · ' || r.template_code || ' belum direview > ' || p_sla_hours || ' jam', '/spv/review/' || r.template_code, 'sla:' || r.id);
    end loop;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function sweep_abnormal_overdue() returns int language plpgsql security definer as $$
declare f report_findings; n int := 0;
begin
  for f in select * from report_findings where status <> 'SELESAI' and tenggat is not null and tenggat < current_date loop
    if f.pj_user_id is not null then
      perform notify_insert(f.pj_user_id, 'Abnormal', 'Temuan lewat tenggat', 'Tenggat ' || to_char(f.tenggat, 'DD/MM/YYYY') || ' sudah lewat', '/spv/abnormal', 'overdue:' || f.id);
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function sweep_pic_belum_lapor_today() returns int language plpgsql security definer as $$
declare p profiles; n int := 0;
begin
  for p in select * from profiles where is_active and role = 'PIC' loop
    if not exists (select 1 from reports where created_by = p.id and tgl = current_date) then
      perform notify_insert(p.id, 'Reminder', 'Belum ada laporan hari ini', 'Jangan lupa isi laporan harian', '/pic', 'reminder:' || to_char(current_date, 'YYYY-MM-DD') || ':' || p.id);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
