/**
 * Auto-provision 1 Google Spreadsheet per template dengan 1 sheet "data" + header dari field_keys.
 * Tujuan: zero manual config — admin cuma publish, backend urus storage ke Spreadsheet (long-term sustainable).
 *
 * Idempoten: panggil berkali-kali aman — kalau spreadsheet sudah ada, hanya sinkron header baru (field yang baru ditambah).
 */
function activateTemplate(user, req) {
  const tplRes = fetchSupabase('/rest/v1/report_templates?code=eq.' + encodeURIComponent(req.templateCode) + '&select=*');
  if (!tplRes || !tplRes.length) throw new Error('Template tidak ditemukan: ' + req.templateCode);
  const t = tplRes[0];

  const extraKeys = req.fieldKeys || [];
  const baseHeaders = ['no','tgl','status','created_by','created_at','submitted_at','warehouse_id','template_version'];
  const wantedHeaders = baseHeaders.concat(extraKeys);

  let ssId = t.spreadsheet_id;
  let ssUrl = t.spreadsheet_url;
  let sheetName = t.sheet_name || 'data';

  if (!ssId) {
    // Nama yang ramah dibaca manusia: "EDRA — Nama Template (code · year)"
    const title = 'EDRA — ' + (t.name || t.code) + ' (' + t.code + ' · ' + new Date().getFullYear() + ')';
    const ss = SpreadsheetApp.create(title);
    ssId = ss.getId();
    ssUrl = ss.getUrl();
    const sheet = ss.getActiveSheet();
    sheet.setName(sheetName);
    sheet.getRange(1, 1, 1, wantedHeaders.length).setValues([wantedHeaders]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, wantedHeaders.length).setFontWeight('bold').setBackground('#0d9488').setFontColor('#ffffff');
    sheet.autoResizeColumns(1, wantedHeaders.length);
    // Pindah ke folder EDRA/Templates agar tidak berserakan di Drive root
    try {
      if (typeof DRIVE_ROOT !== 'undefined' && DRIVE_ROOT) {
        const root = DriveApp.getFolderById(DRIVE_ROOT);
        const subName = 'Templates';
        const sub = (function () {
          const it = root.getFoldersByName(subName);
          return it.hasNext() ? it.next() : root.createFolder(subName);
        })();
        DriveApp.getFileById(ssId).moveTo(sub);
      }
    } catch (e) { /* Drive root optional — abaikan kalau gagal */ }
    fetchSupabase('/rest/v1/report_templates?id=eq.' + t.id, {
      method: 'PATCH',
      body: {
        spreadsheet_id: ssId,
        spreadsheet_url: ssUrl,
        sheet_name: sheetName,
        auto_created_at: new Date().toISOString()
      }
    });
  } else {
    // Sync header untuk field yang baru ditambah (append column, jangan reshape existing data)
    try {
      const sheet = SpreadsheetApp.openById(ssId).getSheetByName(sheetName) || SpreadsheetApp.openById(ssId).insertSheet(sheetName);
      if (sheet.getLastRow() === 0) {
        sheet.getRange(1, 1, 1, wantedHeaders.length).setValues([wantedHeaders]);
        sheet.setFrozenRows(1);
        sheet.getRange(1, 1, 1, wantedHeaders.length).setFontWeight('bold').setBackground('#0d9488').setFontColor('#ffffff');
      } else {
        const cur = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0];
        const missing = [];
        for (var i = 0; i < wantedHeaders.length; i++) if (cur.indexOf(wantedHeaders[i]) === -1) missing.push(wantedHeaders[i]);
        if (missing.length) {
          sheet.getRange(1, cur.length + 1, 1, missing.length).setValues([missing]);
          sheet.getRange(1, cur.length + 1, 1, missing.length).setFontWeight('bold').setBackground('#0d9488').setFontColor('#ffffff');
        }
      }
    } catch (e) {
      // Spreadsheet manual dihapus / dipindah / no-access — reset supaya run berikutnya buat baru
      fetchSupabase('/rest/v1/report_templates?id=eq.' + t.id, {
        method: 'PATCH',
        body: { spreadsheet_id: null, spreadsheet_url: null }
      });
      throw new Error('Spreadsheet lama tidak dapat diakses (' + e.message + ') — sudah di-reset, publish ulang akan membuat yang baru');
    }
  }

  const rpcRes = rpc('activate_template', { p_template_code: req.templateCode, p_snapshot: req.snapshot });
  return { ok: true, spreadsheet_id: ssId, spreadsheet_url: ssUrl, sheet_name: sheetName, version: (rpcRes && rpcRes.current_version) || null };
}

/**
 * Append satu row report ke spreadsheet template-nya.
 * Dipanggil otomatis dari reports.gs saat report di-submit.
 */
function appendToSpreadsheet(templateCode, row) {
  const tpl = fetchSupabase('/rest/v1/report_templates?code=eq.' + encodeURIComponent(templateCode) + '&select=spreadsheet_id,sheet_name');
  if (!tpl || !tpl.length || !tpl[0].spreadsheet_id) return { ok: false, reason: 'no_spreadsheet' };
  const sheet = SpreadsheetApp.openById(tpl[0].spreadsheet_id).getSheetByName(tpl[0].sheet_name || 'data');
  if (!sheet) return { ok: false, reason: 'no_sheet' };
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const flat = Object.assign({}, row.payload_json || {}, {
    no: row.no,
    tgl: row.tgl,
    status: row.status,
    created_by: row.created_by,
    created_at: row.created_at,
    submitted_at: row.submitted_at || '',
    warehouse_id: row.warehouse_id || '',
    template_version: row.template_version || ''
  });
  sheet.appendRow(headers.map(function (h) { return flat[h] == null ? '' : flat[h]; }));
  return { ok: true, row_count: sheet.getLastRow() - 1 };
}

/**
 * Backfill: panggil sekali untuk template-template lama yang belum punya spreadsheet.
 * Aman dijalankan beberapa kali — idempoten per activateTemplate.
 */
function backfillSpreadsheets() {
  const tpls = fetchSupabase('/rest/v1/report_templates?select=id,code,name&spreadsheet_id=is.null');
  const results = [];
  for (var i = 0; i < tpls.length; i++) {
    const t = tpls[i];
    const fieldsRes = fetchSupabase('/rest/v1/template_fields?template_id=eq.' + t.id + '&select=field_key&order=order_index');
    const keys = (fieldsRes || []).map(function (f) { return f.field_key; });
    try {
      const r = activateTemplate({}, { templateCode: t.code, fieldKeys: keys, snapshot: { fields: [] } });
      results.push({ code: t.code, ok: true, url: r.spreadsheet_url });
    } catch (e) {
      results.push({ code: t.code, ok: false, error: e.message });
    }
  }
  return results;
}
