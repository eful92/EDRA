function submitReport(user, req) {
  const row = rpc('submit_report', {
    p_template_code: req.templateCode,
    p_payload: req.payload || {},
    p_client_id: req.clientSubmissionId,
    p_tgl: req.tgl
  });
  appendToSpreadsheet(req.templateCode, row);
  if (req.photos && req.photos.length) savePhotos(row.id, req.photos);
  return row;
}

function saveDraft(user, req) {
  return fetchSupabase('/rest/v1/reports', {
    method: 'POST',
    body: {
      template_code: req.templateCode,
      template_version: req.templateVersion || 1,
      status: 'DRAFT',
      tgl: req.tgl,
      payload_json: req.payload || {},
      client_submission_id: req.clientSubmissionId,
      created_by: user.id
    }
  });
}

function listReports(user, req) {
  const q = buildQuery(req);
  return fetchSupabase('/rest/v1/reports?' + q);
}

function getReport(user, req) {
  const rows = fetchSupabase('/rest/v1/reports?id=eq.' + req.id + '&select=*,report_photos(*),report_comments(*)');
  if (!rows || !rows.length) throw new Error('Not found');
  return rows[0];
}

function reviewReport(user, req) {
  return rpc('review_report', { p_id: req.id, p_decision: req.decision, p_reason: req.reason || '' });
}

function buildQuery(req) {
  const parts = ['select=*'];
  if (req.templateCode) parts.push('template_code=eq.' + encodeURIComponent(req.templateCode));
  if (req.status) parts.push('status=eq.' + encodeURIComponent(req.status));
  if (req.from) parts.push('tgl=gte.' + req.from);
  if (req.to) parts.push('tgl=lte.' + req.to);
  parts.push('order=tgl.desc,created_at.desc');
  parts.push('limit=' + (req.limit || 50));
  return parts.join('&');
}
