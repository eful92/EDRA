/**
 * ============================================================
 * SCHEDULED REPORTS — Rekap otomatis via email
 * ============================================================
 *
 * Dipicu oleh time-driven trigger (set manual sekali):
 *   1. Buka GAS editor → Triggers → Add Trigger
 *   2. Function: runScheduledReports
 *   3. Deployment: Head
 *   4. Event source: Time-driven
 *   5. Type: Minutes timer → Every 5 minutes (atau 10)
 *   6. Save → authorize sekali
 *
 * Setelah itu, setiap 5 menit script akan:
 *   - Query table scheduled_reports di Supabase yang is_active
 *   - Check mana yang due (hour/minute match + hari/tanggal match)
 *   - Generate HTML digest dari reports di periode (daily/weekly/
 *     monthly)
 *   - Kirim email ke recipients via MailApp.sendEmail
 *   - Log eksekusi ke scheduled_report_runs table
 *
 * Batas free tier:
 *   - MailApp: 100 recipients/day consumer, 1500/day Workspace
 *   - GAS execution: 90 min/day consumer, 6 jam Workspace
 *   - URL fetch: 20K/day — lebih dari cukup
 *
 * Untuk test manual tanpa tunggu trigger: panggil
 * runScheduledReports() dari editor, atau runScheduledReport(id)
 * untuk 1 jadwal spesifik.
 */

function runScheduledReports() {
  const started = Date.now();
  const now = new Date();
  const utcNow = new Date(now.toISOString());  // ISO baseline
  // Time in Asia/Jakarta (UTC+7) — sesuaikan kalau beda
  const jakartaOffsetMs = 7 * 3600 * 1000;
  const localNow = new Date(utcNow.getTime() + jakartaOffsetMs);
  const curHour = localNow.getUTCHours();
  const curMinute = localNow.getUTCMinutes();
  const curDow = localNow.getUTCDay();   // 0=Minggu .. 6=Sabtu
  const curDom = localNow.getUTCDate();

  const schedules = supabaseFetch('scheduled_reports', {
    'select': 'id,name,description,template_codes,period,cron_hour,cron_minute,cron_dow,cron_dom,recipients,format,include_charts,include_photos,is_active,last_run_at',
    'is_active': 'eq.true'
  });

  let processed = 0, skipped = 0, errored = 0;
  for (const s of schedules) {
    try {
      // Due check: hour + minute (dalam window 5 menit), + dow (weekly) + dom (monthly)
      const hourMatch = s.cron_hour === curHour;
      const minuteMatch = Math.abs(s.cron_minute - curMinute) < 5;
      let periodMatch = false;
      if (s.period === 'daily') periodMatch = true;
      else if (s.period === 'weekly') periodMatch = s.cron_dow === curDow;
      else if (s.period === 'monthly') periodMatch = s.cron_dom === curDom;

      if (!hourMatch || !minuteMatch || !periodMatch) { skipped++; continue; }

      // Dedupe: kalau last_run_at dalam 1 jam terakhir, skip (hindari double run)
      if (s.last_run_at) {
        const lastRun = new Date(s.last_run_at).getTime();
        if (Date.now() - lastRun < 3600 * 1000) { skipped++; continue; }
      }

      const result = runScheduledReport(s.id);
      if (result.status === 'success') processed++;
      else errored++;
    } catch (e) {
      Logger.log('Error processing schedule ' + s.id + ': ' + e.toString());
      errored++;
    }
  }

  Logger.log('scheduled reports run: ' + processed + ' sent, ' + skipped + ' skipped, ' + errored + ' errored in ' + (Date.now() - started) + 'ms');
}

/**
 * Jalankan 1 jadwal (public — bisa dipanggil manual dari editor).
 */
function runScheduledReport(scheduleId) {
  const started = Date.now();
  const [sched] = supabaseFetch('scheduled_reports', { 'id': 'eq.' + scheduleId, 'limit': '1' });
  if (!sched) throw new Error('Schedule not found: ' + scheduleId);

  try {
    // Hitung periode window
    const [fromDate, toDate] = computePeriodWindow(sched.period);
    const fromStr = Utilities.formatDate(fromDate, 'Asia/Jakarta', 'yyyy-MM-dd');
    const toStr = Utilities.formatDate(toDate, 'Asia/Jakarta', 'yyyy-MM-dd');

    // Fetch reports di periode, filter template kalau ada
    let q = { 'select': 'id,no,template_code,tgl,status,payload_json,created_by,submitted_at,reject_reason', 'tgl': 'gte.' + fromStr + ',lte.' + toStr };
    if (sched.template_codes && sched.template_codes.length > 0) {
      q['template_code'] = 'in.(' + sched.template_codes.map(encodeURIComponent).join(',') + ')';
    }
    const reports = supabaseFetch('reports', q);

    // Fetch template names + user names (untuk display)
    const tpls = supabaseFetch('report_templates', { 'select': 'code,name' });
    const tplName = {};
    tpls.forEach((t) => { tplName[t.code] = t.name; });

    const userIds = [...new Set(reports.map((r) => r.created_by))].filter(Boolean);
    const userName = {};
    if (userIds.length > 0) {
      const users = supabaseFetch('profiles', { 'id': 'in.(' + userIds.map(encodeURIComponent).join(',') + ')', 'select': 'id,full_name,username' });
      users.forEach((u) => { userName[u.id] = u.full_name || u.username; });
    }

    // Build HTML digest
    const html = buildDigestHtml(sched, reports, { tplName, userName, fromStr, toStr });

    // CSV attachment kalau dibutuhkan
    const attachments = [];
    if (sched.format === 'csv' || sched.format === 'both') {
      const csv = buildDigestCsv(reports, { tplName, userName });
      attachments.push(Utilities.newBlob(csv, 'text/csv', sched.name.replace(/[^a-zA-Z0-9]+/g, '_') + '_' + toStr + '.csv'));
    }

    // Send email
    const subject = '[EDRA] ' + sched.name + ' — ' + toStr;
    const sentTo = [];
    sched.recipients.forEach((email) => {
      try {
        MailApp.sendEmail({
          to: email,
          subject: subject,
          htmlBody: html,
          attachments: attachments.length > 0 ? attachments : undefined
        });
        sentTo.push(email);
      } catch (e) {
        Logger.log('Email failed to ' + email + ': ' + e.toString());
      }
    });

    // Update last_run + log
    supabasePatch('scheduled_reports', { 'id': 'eq.' + sched.id }, {
      last_run_at: new Date().toISOString(),
      last_run_status: 'success'
    });
    supabaseInsert('scheduled_report_runs', {
      schedule_id: sched.id,
      status: 'success',
      message: 'Sent to ' + sentTo.length + '/' + sched.recipients.length + ' recipients',
      rows_counted: reports.length,
      recipients_sent: sentTo,
      duration_ms: Date.now() - started
    });

    return { status: 'success', rows: reports.length, sent: sentTo.length };

  } catch (e) {
    const errMsg = e.toString().slice(0, 500);
    supabasePatch('scheduled_reports', { 'id': 'eq.' + sched.id }, {
      last_run_at: new Date().toISOString(),
      last_run_status: 'error:' + errMsg
    });
    supabaseInsert('scheduled_report_runs', {
      schedule_id: sched.id,
      status: 'error',
      message: errMsg,
      duration_ms: Date.now() - started
    });
    return { status: 'error', message: errMsg };
  }
}

/**
 * Compute [from, to] window dari period type.
 */
function computePeriodWindow(period) {
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);

  if (period === 'daily') {
    return [yesterday, yesterday];
  }
  if (period === 'weekly') {
    // Senin minggu lalu s/d Minggu minggu lalu
    const lastSunday = new Date(now);
    lastSunday.setDate(now.getDate() - now.getDay());
    const lastMonday = new Date(lastSunday);
    lastMonday.setDate(lastSunday.getDate() - 6);
    return [lastMonday, lastSunday];
  }
  if (period === 'monthly') {
    // Tanggal 1 s/d akhir bulan lalu
    const firstThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastPrevMonth = new Date(firstThisMonth.getTime() - 86400 * 1000);
    const firstPrevMonth = new Date(lastPrevMonth.getFullYear(), lastPrevMonth.getMonth(), 1);
    return [firstPrevMonth, lastPrevMonth];
  }
  return [yesterday, yesterday];
}

/**
 * Build HTML body — ringkas, mobile-friendly email.
 */
function buildDigestHtml(sched, reports, meta) {
  const total = reports.length;
  const byStatus = { APPROVED: 0, SUBMITTED: 0, REJECTED: 0, DRAFT: 0 };
  reports.forEach((r) => { byStatus[r.status] = (byStatus[r.status] || 0) + 1; });

  const byTemplate = {};
  reports.forEach((r) => {
    const code = r.template_code;
    if (!byTemplate[code]) byTemplate[code] = { total: 0, approved: 0, rejected: 0, submitted: 0 };
    byTemplate[code].total++;
    if (r.status === 'APPROVED') byTemplate[code].approved++;
    else if (r.status === 'REJECTED') byTemplate[code].rejected++;
    else if (r.status === 'SUBMITTED') byTemplate[code].submitted++;
  });

  const rows = Object.keys(byTemplate).sort().map((code) => {
    const b = byTemplate[code];
    const pct = b.total ? Math.round(b.approved / b.total * 100) : 0;
    return (
      '<tr>' +
      '<td style="padding:8px 12px;border-bottom:1px solid #e4e8eb;">' + (meta.tplName[code] || code) + '</td>' +
      '<td style="padding:8px 12px;border-bottom:1px solid #e4e8eb;text-align:right;font-variant-numeric:tabular-nums;">' + b.total + '</td>' +
      '<td style="padding:8px 12px;border-bottom:1px solid #e4e8eb;text-align:right;color:#0d8a60;font-variant-numeric:tabular-nums;">' + b.approved + '</td>' +
      '<td style="padding:8px 12px;border-bottom:1px solid #e4e8eb;text-align:right;color:#c57d00;font-variant-numeric:tabular-nums;">' + b.submitted + '</td>' +
      '<td style="padding:8px 12px;border-bottom:1px solid #e4e8eb;text-align:right;color:#d32f2f;font-variant-numeric:tabular-nums;">' + b.rejected + '</td>' +
      '<td style="padding:8px 12px;border-bottom:1px solid #e4e8eb;text-align:right;font-weight:600;font-variant-numeric:tabular-nums;">' + pct + '%</td>' +
      '</tr>'
    );
  }).join('');

  return (
    '<!doctype html><html><body style="font-family:-apple-system,BlinkMacSystemFont,Inter,Segoe UI,Roboto,sans-serif;background:#fafbfc;margin:0;padding:24px;color:#0f141a;">' +
    '<div style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #e4e8eb;border-radius:8px;overflow:hidden;">' +
    '<div style="padding:20px 24px;border-bottom:1px solid #e4e8eb;">' +
    '<div style="font-size:11px;color:#6b7680;text-transform:uppercase;letter-spacing:.5px;font-weight:600;">EDRA · Rekap ' + sched.period + '</div>' +
    '<h1 style="margin:4px 0 0;font-size:20px;font-weight:600;letter-spacing:-.01em;">' + sched.name + '</h1>' +
    '<div style="font-size:12px;color:#6b7680;margin-top:4px;">Periode ' + meta.fromStr + ' s/d ' + meta.toStr + '</div>' +
    '</div>' +

    // Summary row
    '<div style="padding:16px 24px;background:#fafbfc;border-bottom:1px solid #e4e8eb;display:flex;gap:24px;flex-wrap:wrap;">' +
    '<div><div style="font-size:11px;color:#6b7680;text-transform:uppercase;letter-spacing:.4px;">Total</div><div style="font-size:24px;font-weight:600;color:#0f141a;font-variant-numeric:tabular-nums;">' + total + '</div></div>' +
    '<div><div style="font-size:11px;color:#6b7680;text-transform:uppercase;letter-spacing:.4px;">Disetujui</div><div style="font-size:24px;font-weight:600;color:#0d8a60;font-variant-numeric:tabular-nums;">' + byStatus.APPROVED + '</div></div>' +
    '<div><div style="font-size:11px;color:#6b7680;text-transform:uppercase;letter-spacing:.4px;">Menunggu</div><div style="font-size:24px;font-weight:600;color:#c57d00;font-variant-numeric:tabular-nums;">' + byStatus.SUBMITTED + '</div></div>' +
    '<div><div style="font-size:11px;color:#6b7680;text-transform:uppercase;letter-spacing:.4px;">Ditolak</div><div style="font-size:24px;font-weight:600;color:#d32f2f;font-variant-numeric:tabular-nums;">' + byStatus.REJECTED + '</div></div>' +
    '</div>' +

    // Table per template
    (total > 0 ?
    '<table style="width:100%;border-collapse:collapse;font-size:13px;">' +
    '<thead><tr style="background:#f3f5f7;"><th style="padding:8px 12px;text-align:left;font-weight:600;color:#4a5560;font-size:11px;text-transform:uppercase;letter-spacing:.4px;">Template</th>' +
    '<th style="padding:8px 12px;text-align:right;font-weight:600;color:#4a5560;font-size:11px;text-transform:uppercase;letter-spacing:.4px;">Total</th>' +
    '<th style="padding:8px 12px;text-align:right;font-weight:600;color:#4a5560;font-size:11px;text-transform:uppercase;letter-spacing:.4px;">Ok</th>' +
    '<th style="padding:8px 12px;text-align:right;font-weight:600;color:#4a5560;font-size:11px;text-transform:uppercase;letter-spacing:.4px;">Tunggu</th>' +
    '<th style="padding:8px 12px;text-align:right;font-weight:600;color:#4a5560;font-size:11px;text-transform:uppercase;letter-spacing:.4px;">Tolak</th>' +
    '<th style="padding:8px 12px;text-align:right;font-weight:600;color:#4a5560;font-size:11px;text-transform:uppercase;letter-spacing:.4px;">% Ok</th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table>'
    : '<div style="padding:40px;text-align:center;color:#6b7680;font-size:13px;">Tidak ada laporan di periode ini.</div>') +

    '<div style="padding:16px 24px;background:#fafbfc;font-size:11px;color:#6b7680;text-align:center;border-top:1px solid #e4e8eb;">' +
    'Dikirim otomatis oleh EDRA · <a href="https://eful92.github.io/EDRA/" style="color:#0d8a60;text-decoration:none;">Buka dashboard →</a>' +
    '</div>' +
    '</div></body></html>'
  );
}

function buildDigestCsv(reports, meta) {
  const esc = (v) => v === null || v === undefined ? '' : /[,"\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  const lines = ['no,template,tanggal,status,pic,reject_reason'];
  reports.forEach((r) => {
    lines.push([
      r.no,
      meta.tplName[r.template_code] || r.template_code,
      r.tgl,
      r.status,
      meta.userName[r.created_by] || '',
      r.reject_reason || ''
    ].map(esc).join(','));
  });
  return '\ufeff' + lines.join('\n');
}

/**
 * Supabase REST helpers — require SUPABASE_URL dan SUPABASE_SERVICE_KEY di
 * Script Properties (File → Project Properties → Script Properties).
 *
 * SERVICE KEY punya akses full bypass RLS — jangan expose ke client.
 * Alternative: pakai anon key + buat RLS policy yang allow service role,
 * tapi service key lebih simpel untuk backend task.
 */
function supabaseFetch(table, params) {
  const url = getSupabaseUrl() + '/rest/v1/' + table + buildQuery(params);
  const res = UrlFetchApp.fetch(url, {
    headers: {
      'apikey': getSupabaseKey(),
      'Authorization': 'Bearer ' + getSupabaseKey()
    },
    muteHttpExceptions: true
  });
  if (res.getResponseCode() >= 400) throw new Error('Supabase ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
  return JSON.parse(res.getContentText() || '[]');
}

function supabasePatch(table, filter, data) {
  const url = getSupabaseUrl() + '/rest/v1/' + table + buildQuery(filter);
  const res = UrlFetchApp.fetch(url, {
    method: 'patch',
    headers: {
      'apikey': getSupabaseKey(),
      'Authorization': 'Bearer ' + getSupabaseKey(),
      'Content-Type': 'application/json',
      'Prefer': 'return=minimal'
    },
    payload: JSON.stringify(data),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() >= 400) throw new Error('Supabase ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
}

function supabaseInsert(table, data) {
  const url = getSupabaseUrl() + '/rest/v1/' + table;
  const res = UrlFetchApp.fetch(url, {
    method: 'post',
    headers: {
      'apikey': getSupabaseKey(),
      'Authorization': 'Bearer ' + getSupabaseKey(),
      'Content-Type': 'application/json',
      'Prefer': 'return=minimal'
    },
    payload: JSON.stringify(data),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() >= 400) throw new Error('Supabase ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
}

function buildQuery(params) {
  if (!params) return '';
  const parts = Object.keys(params).map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
  return parts.length > 0 ? '?' + parts.join('&') : '';
}

function getSupabaseUrl() {
  const u = PropertiesService.getScriptProperties().getProperty('SUPABASE_URL');
  if (!u) throw new Error('Set SUPABASE_URL di Script Properties');
  return u;
}

function getSupabaseKey() {
  const k = PropertiesService.getScriptProperties().getProperty('SUPABASE_SERVICE_KEY');
  if (!k) throw new Error('Set SUPABASE_SERVICE_KEY di Script Properties (Project Settings → Script Properties)');
  return k;
}
