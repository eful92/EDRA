create or replace function next_report_no(prefix text) returns text language plpgsql as $$
declare n int;
begin
  perform pg_advisory_xact_lock(hashtext('report_no_' || prefix));
  select coalesce(max((regexp_replace(no, '^.*-', ''))::int), 0) + 1 into n from reports where no like prefix || '-%';
  return prefix || '-' || lpad(n::text, 4, '0');
end $$;

create or replace function submit_report(
  p_template_code text, p_payload jsonb, p_client_id text, p_tgl date
) returns reports language plpgsql security definer as $$
declare v_row reports; v_prefix text; v_tpl report_templates;
begin
  if not can_input(p_template_code) then raise exception 'Tidak ada hak input untuk %', p_template_code; end if;
  select * into v_tpl from report_templates where code = p_template_code and is_active;
  if not found then raise exception 'Template tidak ditemukan atau nonaktif'; end if;
  v_prefix := upper(left(p_template_code, 4));
  select * into v_row from reports where client_submission_id = p_client_id;
  if found then return v_row; end if;
  insert into reports(no, template_code, template_version, warehouse_id, created_by, status, tgl, payload_json, client_submission_id, submitted_at)
  values (next_report_no(v_prefix), p_template_code, v_tpl.current_version, current_warehouse(), auth.uid(), 'SUBMITTED', p_tgl, p_payload, p_client_id, now())
  returning * into v_row;
  return v_row;
end $$;

create or replace function review_report(p_id uuid, p_decision status_t, p_reason text) returns reports language plpgsql security definer as $$
declare v_row reports;
begin
  select * into v_row from reports where id = p_id;
  if not found then raise exception 'Laporan tidak ditemukan'; end if;
  if not can_review(v_row.template_code) then raise exception 'Tidak ada hak review'; end if;
  if p_decision not in ('APPROVED','REJECTED') then raise exception 'Keputusan harus APPROVED atau REJECTED'; end if;
  if p_decision = 'REJECTED' and coalesce(trim(p_reason), '') = '' then raise exception 'Alasan penolakan wajib diisi'; end if;
  update reports set status = p_decision, reviewed_by = auth.uid(), reviewed_at = now(), reject_reason = p_reason where id = p_id returning * into v_row;
  return v_row;
end $$;

create or replace function activate_template(p_template_code text, p_snapshot jsonb) returns report_templates language plpgsql security definer as $$
declare v_tpl report_templates; v_next int;
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;
  select * into v_tpl from report_templates where code = p_template_code for update;
  if not found then raise exception 'Template tidak ditemukan'; end if;
  v_next := v_tpl.current_version + 1;
  insert into template_versions(template_id, version, snapshot_json, created_by) values (v_tpl.id, v_next, p_snapshot, auth.uid());
  update report_templates set current_version = v_next, is_active = true where id = v_tpl.id returning * into v_tpl;
  return v_tpl;
end $$;

create or replace function metrics_muat(p_warehouse uuid, p_from date, p_to date) returns table(total int, abnormal int, pct numeric) language sql stable as $$
  select
    count(*)::int as total,
    count(*) filter (where payload_json->>'keterangan' <> 'CUKUP')::int as abnormal,
    case when count(*) = 0 then 0 else round(count(*) filter (where payload_json->>'keterangan' <> 'CUKUP')::numeric / count(*) * 100, 2) end as pct
  from reports
  where template_code = 'muat' and status in ('SUBMITTED','APPROVED','REVIEWED')
    and (p_warehouse is null or warehouse_id = p_warehouse)
    and tgl between p_from and p_to;
$$;

create or replace function metrics_ot(p_warehouse uuid, p_from date, p_to date, p_jam_normal numeric) returns table(user_id uuid, nama text, jam_ot numeric, pct numeric) language sql stable as $$
  select o.user_id, p.full_name,
    sum(o.jam)::numeric as jam_ot,
    round(sum(o.jam) / nullif(p_jam_normal, 0) * 100, 2) as pct
  from overtime o join profiles p on p.id = o.user_id
  where o.status = 'APPROVED' and o.tgl between p_from and p_to
    and (p_warehouse is null or o.warehouse_id = p_warehouse)
  group by o.user_id, p.full_name
  order by pct desc;
$$;

create or replace function metrics_cuci(p_warehouse uuid, p_from date, p_to date) returns table(qty int, afkir int, pct numeric) language sql stable as $$
  select
    coalesce(sum((payload_json->>'qty')::int), 0)::int as qty,
    coalesce(sum((payload_json->>'afkir')::int), 0)::int as afkir,
    case when coalesce(sum((payload_json->>'qty')::int), 0) = 0 then 0
      else round(coalesce(sum((payload_json->>'afkir')::int), 0)::numeric / sum((payload_json->>'qty')::int) * 100, 2) end as pct
  from reports
  where template_code = 'cuci' and status in ('SUBMITTED','APPROVED','REVIEWED')
    and (p_warehouse is null or warehouse_id = p_warehouse)
    and tgl between p_from and p_to;
$$;
