const PROPS = PropertiesService.getScriptProperties();
const SUPA_URL = PROPS.getProperty('SUPABASE_URL');
const SUPA_KEY = PROPS.getProperty('SUPABASE_SERVICE_ROLE_KEY');
const DRIVE_ROOT = PROPS.getProperty('DRIVE_FOLDER_ROOT_ID');

function fetchSupabase(path, opts) {
  const method = (opts && opts.method) || 'GET';
  const body = opts && opts.body;
  const headers = Object.assign({
    'apikey': SUPA_KEY,
    'Authorization': 'Bearer ' + SUPA_KEY,
    'Content-Type': 'application/json',
    'Prefer': 'return=representation'
  }, (opts && opts.headers) || {});
  const res = UrlFetchApp.fetch(SUPA_URL + path, {
    method: method,
    headers: headers,
    payload: body ? JSON.stringify(body) : undefined,
    muteHttpExceptions: true
  });
  const code = res.getResponseCode();
  const text = res.getContentText();
  if (code >= 400) throw new Error('Supabase ' + code + ': ' + text);
  return text ? JSON.parse(text) : null;
}

function rpc(fn, args) {
  return fetchSupabase('/rest/v1/rpc/' + fn, { method: 'POST', body: args || {} });
}
