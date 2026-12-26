function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    const action = req.action;
    const user = requireUser(req.userToken);
    let out;
    switch (action) {
      case 'reports.submit':   out = submitReport(user, req); break;
      case 'reports.draft':    out = saveDraft(user, req); break;
      case 'reports.list':     out = listReports(user, req); break;
      case 'reports.get':      out = getReport(user, req); break;
      case 'reports.review':   out = reviewReport(user, req); break;
      case 'templates.activate': out = activateTemplate(user, req); break;
      case 'uploads.photo':    out = uploadPhoto(user, req); break;
      case 'metrics':          out = metrics(user, req); break;
      case 'imports.rows':     out = importRows(user, req); break;
      default: throw new Error('Unknown action: ' + action);
    }
    return json({ ok: true, data: out });
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  }
}

function doGet(e) {
  return json({ ok: true, service: 'EDRA Backend', version: 1 });
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function requireUser(token) {
  if (!token) throw new Error('Missing userToken');
  const rows = fetchSupabase('/auth/v1/user', { headers: { 'Authorization': 'Bearer ' + token } });
  if (!rows || !rows.id) throw new Error('Invalid token');
  return { id: rows.id, email: rows.email, token: token };
}
