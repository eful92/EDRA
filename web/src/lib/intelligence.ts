/**
 * Shared intelligence functions dipakai oleh:
 * - Executive Command Center (/spv/executive)
 * - Automated Management Briefing (/spv/briefing)
 * - Cross-Report Intelligence (/spv/cross)
 * - Predictive Performance (/spv/predictive)
 *
 * Semua rule-based (bukan AI/ML): statistik dasar, trend linear,
 * correlation Pearson, period-over-period delta. Zero paid API.
 */

export type RawReport = {
  id: string;
  template_code: string;
  tgl: string;              // YYYY-MM-DD
  status: string;
  created_by: string;
  created_at: string;
  submitted_at: string | null;
  reject_reason: string | null;
  payload_json: Record<string, unknown>;
};

export type Period = { from: string; to: string; label: string };

// ============================================================
// Period helpers
// ============================================================

export function iso(d: Date): string { return d.toISOString().slice(0, 10); }
export function addDays(d: Date, n: number): Date { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

export function lastNDays(n: number): Period {
  const to = iso(new Date());
  const from = iso(addDays(new Date(), -n + 1));
  return { from, to, label: n + ' hari terakhir' };
}

export function prevNDays(n: number): Period {
  const to = iso(addDays(new Date(), -n));
  const from = iso(addDays(new Date(), -n * 2 + 1));
  return { from, to, label: n + ' hari sebelumnya' };
}

export function reportsInPeriod(reports: RawReport[], p: Period): RawReport[] {
  return reports.filter((r) => r.tgl >= p.from && r.tgl <= p.to);
}

// ============================================================
// Period-over-period delta
// ============================================================

export type PoP = {
  curr: number;
  prev: number;
  delta: number;         // curr - prev (absolute)
  pct: number | null;    // % change; null kalau prev = 0 dan curr > 0 (infinite)
  direction: 'up' | 'down' | 'flat';
};

export function pop(curr: number, prev: number, higherIsBetter = true): PoP & { trend: 'improve' | 'degrade' | 'flat' } {
  const delta = curr - prev;
  const pct = prev === 0 ? (curr === 0 ? 0 : null) : Math.round((delta / prev) * 100);
  const direction = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
  const trend = delta === 0 ? 'flat' : (higherIsBetter ? (delta > 0 ? 'improve' : 'degrade') : (delta > 0 ? 'degrade' : 'improve'));
  return { curr, prev, delta, pct, direction, trend };
}

// ============================================================
// Daily aggregate per template → untuk trend + forecasting
// ============================================================

export type DailyPoint = { date: string; value: number };

export function dailyCount(reports: RawReport[], days: number): DailyPoint[] {
  const map = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) {
    const d = iso(addDays(new Date(), -i));
    map.set(d, 0);
  }
  for (const r of reports) {
    if (map.has(r.tgl)) map.set(r.tgl, (map.get(r.tgl) || 0) + 1);
  }
  return Array.from(map.entries()).map(([date, value]) => ({ date, value }));
}

// ============================================================
// Linear regression — simple forecast
// ============================================================

export function linearRegression(points: DailyPoint[]): { slope: number; intercept: number; r2: number } {
  if (points.length < 2) return { slope: 0, intercept: points[0]?.value || 0, r2: 0 };
  const n = points.length;
  const xs = points.map((_, i) => i);
  const ys = points.map((p) => p.value);
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0, ssTot = 0, ssRes = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - meanX) * (ys[i] - meanY);
    den += (xs[i] - meanX) ** 2;
    ssTot += (ys[i] - meanY) ** 2;
  }
  const slope = den === 0 ? 0 : num / den;
  const intercept = meanY - slope * meanX;
  for (let i = 0; i < n; i++) ssRes += (ys[i] - (slope * xs[i] + intercept)) ** 2;
  const r2 = ssTot === 0 ? 1 : Math.max(0, 1 - ssRes / ssTot);
  return { slope, intercept, r2 };
}

export function forecast(points: DailyPoint[], aheadDays: number): DailyPoint[] {
  const { slope, intercept } = linearRegression(points);
  const result: DailyPoint[] = [];
  const lastIdx = points.length - 1;
  const lastDate = new Date(points[points.length - 1]?.date || new Date());
  for (let i = 1; i <= aheadDays; i++) {
    const projected = Math.max(0, Math.round(slope * (lastIdx + i) + intercept));
    result.push({ date: iso(addDays(lastDate, i)), value: projected });
  }
  return result;
}

// ============================================================
// Correlation (Pearson) — cross-report intelligence
// ============================================================

export function pearson(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length < 2) return 0;
  const n = a.length;
  const meanA = a.reduce((s, x) => s + x, 0) / n;
  const meanB = b.reduce((s, x) => s + x, 0) / n;
  let num = 0, denA = 0, denB = 0;
  for (let i = 0; i < n; i++) {
    const dA = a[i] - meanA, dB = b[i] - meanB;
    num += dA * dB;
    denA += dA * dA;
    denB += dB * dB;
  }
  const den = Math.sqrt(denA * denB);
  return den === 0 ? 0 : num / den;
}

export type Correlation = {
  codeA: string; codeB: string;
  r: number;              // -1..1
  strength: 'strong-positive' | 'moderate-positive' | 'weak' | 'moderate-negative' | 'strong-negative';
  interpretation: string;
};

export function correlationMatrix(reports: RawReport[], templateCodes: string[], days: number): Correlation[] {
  const seriesByCode: Record<string, number[]> = {};
  for (const code of templateCodes) {
    seriesByCode[code] = dailyCount(reports.filter((r) => r.template_code === code), days).map((p) => p.value);
  }
  const result: Correlation[] = [];
  for (let i = 0; i < templateCodes.length; i++) {
    for (let j = i + 1; j < templateCodes.length; j++) {
      const r = pearson(seriesByCode[templateCodes[i]], seriesByCode[templateCodes[j]]);
      const strength: Correlation['strength'] =
        r >= 0.7 ? 'strong-positive' :
        r >= 0.4 ? 'moderate-positive' :
        r <= -0.7 ? 'strong-negative' :
        r <= -0.4 ? 'moderate-negative' : 'weak';
      const interpretation =
        strength === 'strong-positive' ? 'Sangat berkorelasi — hari ramai ' + templateCodes[i] + ' = hari ramai ' + templateCodes[j] :
        strength === 'moderate-positive' ? 'Ada hubungan positif' :
        strength === 'strong-negative' ? 'Berlawanan kuat — ' + templateCodes[i] + ' naik, ' + templateCodes[j] + ' turun' :
        strength === 'moderate-negative' ? 'Ada hubungan negatif' :
        'Tidak ada pola jelas';
      result.push({ codeA: templateCodes[i], codeB: templateCodes[j], r: Math.round(r * 100) / 100, strength, interpretation });
    }
  }
  return result.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
}

// ============================================================
// Insight generation — rule-based narrative
// ============================================================

export type Insight = {
  id: string;
  severity: 'info' | 'warn' | 'alert';
  category: 'volume' | 'quality' | 'timing' | 'pic' | 'anomaly';
  headline: string;              // satu baris
  detail: string;                // penjelasan + angka
  actionHint?: string;           // saran aksi, kalau applicable
};

export function generateInsights(
  reports: RawReport[],
  users: Map<string, string>,
  templateNames: Map<string, string>
): Insight[] {
  const insights: Insight[] = [];
  const curr = reportsInPeriod(reports, lastNDays(7));
  const prev = reportsInPeriod(reports, prevNDays(7));

  // 1. Volume total
  const vol = pop(curr.length, prev.length);
  if (vol.pct !== null && Math.abs(vol.pct) >= 20) {
    insights.push({
      id: 'vol-total',
      severity: vol.trend === 'degrade' ? 'warn' : 'info',
      category: 'volume',
      headline: 'Total laporan ' + (vol.direction === 'up' ? 'naik' : 'turun') + ' ' + Math.abs(vol.pct) + '% minggu ini',
      detail: curr.length + ' laporan minggu ini vs ' + prev.length + ' minggu lalu (Δ ' + (vol.delta > 0 ? '+' : '') + vol.delta + ')',
      actionHint: vol.trend === 'degrade' ? 'Cek apakah ada PIC yang tidak submit laporan' : undefined,
    });
  }

  // 2. Approval rate
  const approvedCurr = curr.filter((r) => r.status === 'APPROVED').length;
  const approvedPrev = prev.filter((r) => r.status === 'APPROVED').length;
  const ratCurr = curr.length ? Math.round(approvedCurr / curr.length * 100) : 0;
  const ratPrev = prev.length ? Math.round(approvedPrev / prev.length * 100) : 0;
  if (Math.abs(ratCurr - ratPrev) >= 10) {
    insights.push({
      id: 'approval-rate',
      severity: ratCurr < ratPrev ? 'warn' : 'info',
      category: 'quality',
      headline: 'Approval rate ' + (ratCurr > ratPrev ? 'naik' : 'turun') + ' ke ' + ratCurr + '%',
      detail: ratCurr + '% minggu ini vs ' + ratPrev + '% minggu lalu',
      actionHint: ratCurr < ratPrev ? 'Review kualitas laporan yang ditolak minggu ini' : undefined,
    });
  }

  // 3. Rejected spike
  const rejectedCurr = curr.filter((r) => r.status === 'REJECTED').length;
  if (rejectedCurr >= 5 && rejectedCurr > curr.filter((r) => r.status === 'REJECTED').length / 2) {
    insights.push({
      id: 'rejected-spike',
      severity: 'alert',
      category: 'quality',
      headline: rejectedCurr + ' laporan ditolak minggu ini',
      detail: 'Alasan paling umum dapat dilihat di Review per template',
      actionHint: 'Group training untuk PIC dengan reject rate tinggi',
    });
  }

  // 4. SLA breach aktif
  const slaBreach = reports.filter((r) => {
    if (r.status !== 'SUBMITTED' || !r.submitted_at) return false;
    return (Date.now() - new Date(r.submitted_at).getTime()) / 3600000 > 24;
  }).length;
  if (slaBreach > 0) {
    insights.push({
      id: 'sla-breach',
      severity: slaBreach >= 5 ? 'alert' : 'warn',
      category: 'timing',
      headline: slaBreach + ' laporan lewat SLA review 24 jam',
      detail: 'Laporan menunggu review lebih dari 24 jam',
      actionHint: 'Buka Mobile Review untuk approve cepat dari HP',
    });
  }

  // 5. Silent templates (template aktif tapi 0 laporan minggu ini)
  const codesWithReports = new Set(curr.map((r) => r.template_code));
  const silentTemplates: string[] = [];
  for (const [code, name] of templateNames.entries()) {
    const hadPrev = prev.filter((r) => r.template_code === code).length > 0;
    if (hadPrev && !codesWithReports.has(code)) silentTemplates.push(name || code);
  }
  if (silentTemplates.length > 0) {
    insights.push({
      id: 'silent-templates',
      severity: 'warn',
      category: 'anomaly',
      headline: 'Template berhenti aktif: ' + silentTemplates.slice(0, 3).join(', ') + (silentTemplates.length > 3 ? ', +' + (silentTemplates.length - 3) + ' lain' : ''),
      detail: 'Template ini biasanya ada laporan tapi minggu ini 0',
      actionHint: 'Cek ke PIC apakah ada perubahan proses atau lupa submit',
    });
  }

  // 6. Top contributor
  const byUser = new Map<string, number>();
  for (const r of curr) byUser.set(r.created_by, (byUser.get(r.created_by) || 0) + 1);
  const topUser = Array.from(byUser.entries()).sort((a, b) => b[1] - a[1])[0];
  if (topUser && topUser[1] >= 5) {
    insights.push({
      id: 'top-contributor',
      severity: 'info',
      category: 'pic',
      headline: (users.get(topUser[0]) || 'PIC') + ' kontributor teraktif (' + topUser[1] + ' laporan)',
      detail: 'Minggu ini submit ' + topUser[1] + ' laporan — di atas rata-rata',
    });
  }

  // 7. PIC dengan reject rate tinggi
  const userStats = new Map<string, { total: number; rejected: number }>();
  for (const r of curr) {
    const s = userStats.get(r.created_by) || { total: 0, rejected: 0 };
    s.total++;
    if (r.status === 'REJECTED') s.rejected++;
    userStats.set(r.created_by, s);
  }
  for (const [uid, s] of userStats.entries()) {
    if (s.total >= 3 && s.rejected / s.total >= 0.3) {
      insights.push({
        id: 'high-reject-' + uid,
        severity: 'warn',
        category: 'pic',
        headline: (users.get(uid) || 'PIC') + ' reject rate ' + Math.round(s.rejected / s.total * 100) + '%',
        detail: s.rejected + ' dari ' + s.total + ' laporan ditolak minggu ini',
        actionHint: 'Coaching kualitas pengisian form',
      });
    }
  }

  // 8. Abnormal muat tinggi
  const muat = curr.filter((r) => r.template_code === 'muat');
  const abnormal = muat.filter((r) => r.payload_json?.keterangan && r.payload_json.keterangan !== 'CUKUP').length;
  if (muat.length >= 10 && abnormal / muat.length >= 0.2) {
    insights.push({
      id: 'muat-abnormal',
      severity: 'alert',
      category: 'anomaly',
      headline: Math.round(abnormal / muat.length * 100) + '% muat abnormal minggu ini',
      detail: abnormal + ' dari ' + muat.length + ' laporan muat tidak CUKUP',
      actionHint: 'Audit prosedur loading dan briefing checker',
    });
  }

  // Sort: alert → warn → info
  const sevRank = { alert: 0, warn: 1, info: 2 };
  return insights.sort((a, b) => sevRank[a.severity] - sevRank[b.severity]);
}

// ============================================================
// At-risk PIC detection (predictive)
// ============================================================

export type AtRiskPic = {
  userId: string;
  userName: string;
  reason: string;
  severity: 'low' | 'medium' | 'high';
  metric: string;        // teks ringkas seperti "slope -2/minggu"
};

export function detectAtRiskPics(
  reports: RawReport[],
  users: Map<string, string>
): AtRiskPic[] {
  const result: AtRiskPic[] = [];
  const userIds = new Set(reports.map((r) => r.created_by));
  for (const uid of userIds) {
    const uReports = reports.filter((r) => r.created_by === uid);
    const points = dailyCount(uReports, 30);
    const { slope, r2 } = linearRegression(points);
    const name = users.get(uid) || 'PIC';

    // Downward trend: slope < -0.1 (laporan/hari turun) + R² > 0.2 (fit meaningful)
    if (slope < -0.1 && r2 > 0.2) {
      const weeklyDelta = Math.round(slope * 7 * 10) / 10;
      result.push({
        userId: uid, userName: name,
        reason: 'Tren laporan menurun',
        severity: slope < -0.3 ? 'high' : slope < -0.2 ? 'medium' : 'low',
        metric: weeklyDelta + ' laporan/minggu (R² ' + r2.toFixed(2) + ')'
      });
    }

    // Streak zero: 7 hari terakhir tidak ada submit
    const recent = reportsInPeriod(uReports, lastNDays(7));
    const historical = reportsInPeriod(uReports, prevNDays(7));
    if (recent.length === 0 && historical.length >= 3) {
      result.push({
        userId: uid, userName: name,
        reason: 'Diam 7 hari (biasanya aktif)',
        severity: 'high',
        metric: '0 minggu ini vs ' + historical.length + ' minggu lalu'
      });
    }

    // Reject rate naik
    const currRej = recent.filter((r) => r.status === 'REJECTED').length;
    const histRej = historical.filter((r) => r.status === 'REJECTED').length;
    if (recent.length >= 3 && currRej >= 2 && currRej >= histRej * 2) {
      result.push({
        userId: uid, userName: name,
        reason: 'Reject rate melonjak',
        severity: 'medium',
        metric: currRej + ' reject minggu ini vs ' + histRej + ' minggu lalu'
      });
    }
  }
  return result.sort((a, b) => (a.severity === 'high' ? -2 : a.severity === 'medium' ? -1 : 0) - (b.severity === 'high' ? -2 : b.severity === 'medium' ? -1 : 0));
}

// ============================================================
// Shared PIC map — PIC yang handle multi-template
// ============================================================

export type MultiPicStat = {
  userId: string;
  userName: string;
  templateCodes: string[];
  totalReports: number;
};

export function detectMultiTemplatePics(
  reports: RawReport[],
  users: Map<string, string>
): MultiPicStat[] {
  const byUser = new Map<string, { codes: Set<string>; total: number }>();
  for (const r of reports) {
    const s = byUser.get(r.created_by) || { codes: new Set(), total: 0 };
    s.codes.add(r.template_code);
    s.total++;
    byUser.set(r.created_by, s);
  }
  const result: MultiPicStat[] = [];
  for (const [uid, s] of byUser.entries()) {
    if (s.codes.size >= 2) {
      result.push({ userId: uid, userName: users.get(uid) || 'PIC', templateCodes: Array.from(s.codes).sort(), totalReports: s.total });
    }
  }
  return result.sort((a, b) => b.templateCodes.length - a.templateCodes.length || b.totalReports - a.totalReports);
}
