function activateTemplate(user, req) {
  const tpl = fetchSupabase('/rest/v1/report_templates?code=eq.' + req.templateCode + '&select=*');
  if (!tpl || !tpl.length) throw new Error('Template tidak ditemukan');
  const t = tpl[0];

  let ssId = t.spreadsheet_id;
  if (!ssId) {
    const ss = SpreadsheetApp.create('EDRA_' + t.code.toUpperCase() + '_' + new Date().getFullYear());
    ssId = ss.getId();
    const sheet = ss.getActiveSheet();
    sheet.setName('data');
    const headers = ['no','tgl','status','created_by','created_at'].concat(req.fieldKeys || []);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    if (DRIVE_ROOT) DriveApp.getFileById(ssId).moveTo(DriveApp.getFolderById(DRIVE_ROOT));
    fetchSupabase('/rest/v1/report_templates?id=eq.' + t.id, {
      method: 'PATCH',
      body: { spreadsheet_id: ssId, spreadsheet_url: ss.getUrl(), sheet_name: 'data', auto_created_at: new Date().toISOString() }
    });
  }

  return rpc('activate_template', { p_template_code: req.templateCode, p_snapshot: req.snapshot });
}

function appendToSpreadsheet(templateCode, row) {
  const tpl = fetchSupabase('/rest/v1/report_templates?code=eq.' + templateCode + '&select=spreadsheet_id,sheet_name');
  if (!tpl || !tpl.length || !tpl[0].spreadsheet_id) return;
  const sheet = SpreadsheetApp.openById(tpl[0].spreadsheet_id).getSheetByName(tpl[0].sheet_name || 'data');
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const flat = Object.assign({}, row.payload_json || {}, {
    no: row.no, tgl: row.tgl, status: row.status, created_by: row.created_by, created_at: row.created_at
  });
  sheet.appendRow(headers.map(function (h) { return flat[h] == null ? '' : flat[h]; }));
}
