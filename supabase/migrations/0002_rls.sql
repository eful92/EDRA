create or replace function current_profile() returns profiles language sql stable as $$
  select * from profiles where id = auth.uid();
$$;

create or replace function is_admin() returns boolean language sql stable as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'ADMIN' and is_active);
$$;

create or replace function is_manager() returns boolean language sql stable as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('MANAGER','ADMIN') and is_active);
$$;

create or replace function is_spv() returns boolean language sql stable as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('SPV','MANAGER','ADMIN') and is_active);
$$;

create or replace function current_warehouse() returns uuid language sql stable as $$
  select warehouse_id from profiles where id = auth.uid();
$$;

create or replace function can_input(tc text) returns boolean language sql stable as $$
  select is_admin() or exists (select 1 from form_access where user_id = auth.uid() and template_code = tc and can_input);
$$;
create or replace function can_view(tc text) returns boolean language sql stable as $$
  select is_admin() or is_manager() or exists (select 1 from form_access where user_id = auth.uid() and template_code = tc and can_view);
$$;
create or replace function can_review(tc text) returns boolean language sql stable as $$
  select is_admin() or exists (select 1 from form_access where user_id = auth.uid() and template_code = tc and can_review);
$$;

alter table warehouses enable row level security;
alter table profiles enable row level security;
alter table menu_groups enable row level security;
alter table menu_items enable row level security;
alter table report_templates enable row level security;
alter table template_fields enable row level security;
alter table template_versions enable row level security;
alter table master_options enable row level security;
alter table master_items enable row level security;
alter table form_access enable row level security;
alter table reports enable row level security;
alter table report_photos enable row level security;
alter table report_signatures enable row level security;
alter table report_comments enable row level security;
alter table report_findings enable row level security;
alter table report_print_templates enable row level security;
alter table settings enable row level security;
alter table notifications enable row level security;
alter table audit_logs enable row level security;
alter table saved_views enable row level security;
alter table external_apps enable row level security;
alter table overtime enable row level security;
alter table imports enable row level security;

create policy read_all on warehouses for select using (auth.role() = 'authenticated');
create policy admin_write on warehouses for all using (is_admin()) with check (is_admin());

create policy read_self_or_admin on profiles for select using (id = auth.uid() or is_admin() or is_manager());
create policy update_self on profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy admin_write_profiles on profiles for all using (is_admin()) with check (is_admin());

create policy read_all_menu_groups on menu_groups for select using (auth.role() = 'authenticated');
create policy admin_write_menu_groups on menu_groups for all using (is_admin()) with check (is_admin());

create policy read_all_menu_items on menu_items for select using (auth.role() = 'authenticated');
create policy admin_write_menu_items on menu_items for all using (is_admin()) with check (is_admin());

create policy read_all_templates on report_templates for select using (auth.role() = 'authenticated');
create policy admin_write_templates on report_templates for all using (is_admin()) with check (is_admin());

create policy read_all_fields on template_fields for select using (auth.role() = 'authenticated');
create policy admin_write_fields on template_fields for all using (is_admin()) with check (is_admin());

create policy read_all_versions on template_versions for select using (auth.role() = 'authenticated');
create policy admin_write_versions on template_versions for all using (is_admin()) with check (is_admin());

create policy read_all_options on master_options for select using (auth.role() = 'authenticated');
create policy admin_write_options on master_options for all using (is_admin()) with check (is_admin());

create policy read_all_items on master_items for select using (auth.role() = 'authenticated');
create policy admin_write_items on master_items for all using (is_admin()) with check (is_admin());

create policy read_own_form_access on form_access for select using (user_id = auth.uid() or is_admin());
create policy admin_write_form_access on form_access for all using (is_admin()) with check (is_admin());

create policy insert_reports on reports for insert with check (can_input(template_code) and created_by = auth.uid());
create policy update_own_draft on reports for update using (created_by = auth.uid() and status in ('DRAFT','REJECTED')) with check (created_by = auth.uid());
create policy review_reports on reports for update using (can_review(template_code)) with check (can_review(template_code));
create policy select_reports on reports for select using (can_view(template_code) or created_by = auth.uid());
create policy admin_delete_reports on reports for delete using (is_admin());

create policy select_photos on report_photos for select using (exists (select 1 from reports r where r.id = report_id and (can_view(r.template_code) or r.created_by = auth.uid())));
create policy insert_photos on report_photos for insert with check (exists (select 1 from reports r where r.id = report_id and r.created_by = auth.uid()));
create policy admin_write_photos on report_photos for all using (is_admin()) with check (is_admin());

create policy select_signatures on report_signatures for select using (exists (select 1 from reports r where r.id = report_id and (can_view(r.template_code) or r.created_by = auth.uid())));
create policy insert_signatures on report_signatures for insert with check (signed_by = auth.uid());
create policy admin_write_signatures on report_signatures for all using (is_admin()) with check (is_admin());

create policy select_comments on report_comments for select using (exists (select 1 from reports r where r.id = report_id and (can_view(r.template_code) or r.created_by = auth.uid())));
create policy insert_comments on report_comments for insert with check (user_id = auth.uid() and exists (select 1 from reports r where r.id = report_id and (can_view(r.template_code) or r.created_by = auth.uid())));
create policy admin_write_comments on report_comments for all using (is_admin()) with check (is_admin());

create policy select_findings on report_findings for select using (exists (select 1 from reports r where r.id = report_id and (can_view(r.template_code) or r.created_by = auth.uid())));
create policy write_findings on report_findings for all using (is_spv()) with check (is_spv());

create policy read_all_print on report_print_templates for select using (auth.role() = 'authenticated');
create policy admin_write_print on report_print_templates for all using (is_admin()) with check (is_admin());

create policy read_settings on settings for select using (auth.role() = 'authenticated');
create policy admin_write_settings on settings for all using (is_admin()) with check (is_admin());

create policy read_own_notifications on notifications for select using (user_id = auth.uid());
create policy update_own_notifications on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy admin_insert_notifications on notifications for insert with check (is_admin());

create policy read_audit on audit_logs for select using (is_admin() or is_manager());

create policy own_saved_views on saved_views for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy read_apps_by_role on external_apps for select using (
  is_active and exists (select 1 from profiles p where p.id = auth.uid() and p.role = any(roles))
);
create policy admin_write_apps on external_apps for all using (is_admin()) with check (is_admin());

create policy insert_overtime on overtime for insert with check (user_id = auth.uid());
create policy update_overtime on overtime for update using (user_id = auth.uid() and status = 'PENDING') with check (user_id = auth.uid());
create policy review_overtime on overtime for update using (is_spv()) with check (is_spv());
create policy select_overtime on overtime for select using (user_id = auth.uid() or is_spv());

create policy admin_imports on imports for all using (is_admin()) with check (is_admin());
