import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { KPI, Bars } from '../components/Chart';

type Template = { code: string; name: string; group_name: string | null; tone: string | null };
type Counts = Record<string, { total: number; menunggu: number; disetujui: number; ditolak: number }>;

export default function SpvDashboard() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [counts, setCounts] = useState<Counts>({});

  useEffect(() => {
    supabase.from('report_templates').select('code,name,group_name,tone').eq('is_active', true).order('group_name').then(({ data }) => {
      const list = (data as Template[]) ?? [];
      setTemplates(list);
      Promise.all(list.map(async (t) => {
        const [a, w, ok, no] = await Promise.all([
          supabase.from('reports').select('*', { count: 'exact', head: true }).eq('template_code', t.code),
          supabase.from('reports').select('*', { count: 'exact', head: true }).eq('template_code', t.code).eq('status', 'SUBMITTED'),
          supabase.from('reports').select('*', { count: 'exact', head: true }).eq('template_code', t.code).eq('status', 'APPROVED'),
          supabase.from('reports').select('*', { count: 'exact', head: true }).eq('template_code', t.code).eq('status', 'REJECTED')
        ]);
        return [t.code, { total: a.count ?? 0, menunggu: w.count ?? 0, disetujui: ok.count ?? 0, ditolak: no.count ?? 0 }] as const;
      })).then((rows) => setCounts(Object.fromEntries(rows)));
    });
  }, []);

  const total = Object.values(counts).reduce((a, c) => a + c.total, 0);
  const menunggu = Object.values(counts).reduce((a, c) => a + c.menunggu, 0);
  const disetujui = Object.values(counts).reduce((a, c) => a + c.disetujui, 0);
  const ditolak = Object.values(counts).reduce((a, c) => a + c.ditolak, 0);

  return (
    <Shell>
      <h1 style={{ margin: '0 0 4px', fontSize: 22 }}>Dashboard Utama</h1>
      <div style={{ fontSize: 13, color: '#5b6b80', marginBottom: 14 }}>Ringkasan semua laporan</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 14 }}>
        <KPI label="Total laporan" value={total} color="#102b46" />
        <KPI label="Menunggu review" value={menunggu} color="#a85c10" note={ditolak + ' ditolak'} />
        <KPI label="Disetujui" value={disetujui} color="#16845b" />
        <KPI label="Ditolak" value={ditolak} color="#c43d42" />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14, marginBottom: 14 }}>
        {templates.map((t) => {
          const c = counts[t.code] ?? { total: 0, menunggu: 0, disetujui: 0, ditolak: 0 };
          return (
            <Link key={t.code} to={'/spv/review/' + t.code} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16, textDecoration: 'none', color: '#172536' }}>
              <div style={{ fontSize: 12, color: '#5b6b80' }}>{t.group_name}</div>
              <b style={{ fontSize: 15 }}>{t.name}</b>
              <div style={{ display: 'flex', gap: 16, marginTop: 10 }}>
                <div><div style={{ fontSize: 11, color: '#5b6b80' }}>Total</div><div style={{ fontSize: 24, fontWeight: 800 }}>{c.total}</div></div>
                <div><div style={{ fontSize: 11, color: '#5b6b80' }}>Menunggu</div><div style={{ fontSize: 24, fontWeight: 800, color: '#a85c10' }}>{c.menunggu}</div></div>
              </div>
            </Link>
          );
        })}
      </div>
      <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16 }}>
        <b style={{ fontSize: 14 }}>Volume per laporan</b>
        <div style={{ marginTop: 10 }}>
          <Bars items={templates.map((t) => ({ label: t.name, value: counts[t.code]?.total ?? 0 }))} />
        </div>
      </div>
    </Shell>
  );
}
