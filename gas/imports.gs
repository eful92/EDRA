function importRows(user, req) {
  if (!req.templateCode || !req.rows || !req.rows.length) throw new Error('templateCode & rows wajib');
  const tpl = fetchSupabase('/rest/v1/report_templates?code=eq.' + req.templateCode + '&select=id,current_version,spreadsheet_id,sheet_name');
  if (!tpl || !tpl.length) throw new Error('Template tidak ada');
  const t = tpl[0];
  const fields = fetchSupabase('/rest/v1/template_fields?template_id=eq.' + t.id + '&select=field_key,label,is_required&order=order_index');
  const keys = (fields || []).map(function (f) { return f.field_key; });

  let ok = 0, err = 0, dup = 0;
  const errors = [];
  const batch = [];
  for (let i = 0; i < req.rows.length; i++) {
    const row = req.rows[i];
    const cid = 'import:' + req.importId + ':' + (row._row || i);
    const payload = {};
    keys.forEach(function (k) { if (row[k] != null) payload[k] = row[k]; });
    const tgl = row.tanggal || row.tgl || null;
    if (!tgl) { err++; errors.push({ row: i + 1, msg: 'tanggal/tgl kosong' }); continue; }
    batch.push({
      no: 'IMP-' + req.templateCode.toUpperCase() + '-' + String(Date.now() + i).slice(-6),
      template_code: req.templateCode, template_version: t.current_version,
      status: 'APPROVED', tgl: tgl, payload_json: payload,
      client_submission_id: cid, created_by: user.id, submitted_at: new Date().toISOString(), reviewed_at: new Date().toISOString()
    });
    if (batch.length >= 100) { const r = flush(batch); ok += r.ok; dup += r.dup; batch.length = 0; }
  }
  if (batch.length) { const r = flush(batch); ok += r.ok; dup += r.dup; }

  fetchSupabase('/rest/v1/imports?id=eq.' + req.importId, { method: 'PATCH', body: { rows_total: req.rows.length, rows_ok: ok, rows_err: err, rows_dup: dup, status: 'DONE', log_json: errors.slice(0, 50) } });
  return { ok: ok, err: err, dup: dup, total: req.rows.length };
}

function flush(batch) {
  const res = UrlFetchApp.fetch(SUPA_URL + '/rest/v1/reports', {
    method: 'POST',
    headers: { apikey: SUPA_KEY, 'Authorization': 'Bearer ' + SUPA_KEY, 'Content-Type': 'application/json', Prefer: 'return=representation,resolution=ignore-duplicates' },
    payload: JSON.stringify(batch), muteHttpExceptions: true
  });
  const code = res.getResponseCode();
  if (code >= 400) throw new Error('Supabase ' + code + ': ' + res.getContentText());
  const rows = JSON.parse(res.getContentText() || '[]');
  return { ok: rows.length, dup: batch.length - rows.length };
}

function sweepsCron() {
  const out = {};
  try { out.sla = rpc('sweep_sla_review', { p_sla_hours: 24 }); } catch (e) { out.sla_err = String(e); }
  try { out.overdue = rpc('sweep_abnormal_overdue', {}); } catch (e) { out.overdue_err = String(e); }
  try { out.reminder = rpc('sweep_pic_belum_lapor_today', {}); } catch (e) { out.reminder_err = String(e); }
  Logger.log(JSON.stringify(out));
  return out;
}

function installSweepsTrigger() {
  const existing = ScriptApp.getProjectTriggers();
  existing.forEach(function (t) { if (t.getHandlerFunction() === 'sweepsCron') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sweepsCron').timeBased().everyHours(1).create();
}
