const PROPS = PropertiesService.getScriptProperties();
const SUPA_URL = PROPS.getProperty('SUPABASE_URL');
const SUPA_KEY = PROPS.getProperty('SUPABASE_SERVICE_ROLE_KEY')
              || PROPS.getProperty('SUPABASE_ANON_KEY')
              || PROPS.getProperty('SUPABASE_PUBLISHABLE_KEY')
              || PROPS.getProperty('SUPABASE_KEY');
const DRIVE_ROOT = PROPS.getProperty('DRIVE_FOLDER_ROOT_ID');

function assertProps_() {
  const missing = [];
  if (!SUPA_URL) missing.push('SUPABASE_URL');
  if (!SUPA_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY (atau SUPABASE_ANON_KEY)');
  if (missing.length) throw new Error('Script Properties kosong: ' + missing.join(', ') + '. Isi di Project Settings > Script Properties, lalu Deploy > Manage deployments > Edit > New version.');
}

function fetchSupabase(path, opts) {
  assertProps_();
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

function testSupabase() {
  const r = fetchSupabase('/rest/v1/warehouses?select=code,name');
  Logger.log(JSON.stringify(r));
  return r;
}

function showScriptProperties() {
  const p = PROPS.getProperties();
  const safe = {};
  for (const k in p) safe[k] = k.includes('KEY') ? (p[k].slice(0, 12) + '...' + p[k].length + ' chars') : p[k];
  Logger.log(JSON.stringify(safe, null, 2));
  return safe;
}
