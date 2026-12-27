/**
 * Route prefetch map — key sinkron dengan main.tsx React.lazy imports.
 * Hover on link di sidebar/menu → prefetch chunk sebelum user klik.
 *
 * Pakai: onMouseEnter={() => prefetchRoute('pic-form')}
 */

const prefetchers: Record<string, () => Promise<unknown>> = {
  'pic-form':          () => import('../pages/PicForm'),
  'pic-history':       () => import('../pages/PicHistory'),
  'pic-lembur':        () => import('../pages/PicLembur'),
  'spv':               () => import('../pages/SpvDashboard'),
  'spv-my':            () => import('../pages/SpvMyDashboard'),
  'spv-lembur':        () => import('../pages/SpvLemburSummary'),
  'spv-explorer':      () => import('../pages/DataExplorer'),
  'spv-mobile':        () => import('../pages/SpvMobile'),
  'spv-review':        () => import('../pages/ReportReview'),
  'spv-abnormal':      () => import('../pages/AbnormalFollowup'),
  'spv-cetak':         () => import('../pages/PrintReport'),
  'spv-compare':       () => import('../pages/Compare'),
  'spv-chat':          () => import('../pages/DataChat'),
  'spv-notifications': () => import('../pages/Notifications'),
  'spv-help':          () => import('../pages/Help'),
  'admin-menu':        () => import('../pages/AdminMenu'),
  'admin-builder':     () => import('../pages/AdminBuilder'),
  'admin-users':       () => import('../pages/AdminUsers'),
  'admin-master':      () => import('../pages/AdminMaster'),
  'admin-apps':        () => import('../pages/AdminApps'),
  'admin-audit':       () => import('../pages/AdminAudit'),
  'admin-settings':    () => import('../pages/AdminSettings'),
  'admin-import':      () => import('../pages/AdminImport'),
  'admin-setup':       () => import('../pages/AdminSetup'),
  'spv-sheets':        () => import('../pages/SheetDashboardList'),
  'spv-sheets-new':    () => import('../pages/SheetDashboardNew'),
};

const fetched = new Set<string>();

export function prefetchRoute(key: string) {
  if (fetched.has(key)) return;
  const fn = prefetchers[key];
  if (!fn) return;
  fetched.add(key);
  // Fire-and-forget; browser prioritaskan main thread
  if ('requestIdleCallback' in window) {
    (window as unknown as { requestIdleCallback: (cb: () => void) => void }).requestIdleCallback(() => fn().catch(() => fetched.delete(key)));
  } else {
    setTimeout(() => fn().catch(() => fetched.delete(key)), 50);
  }
}

/**
 * Derive key dari URL path — dipakai di NavLink sidebar.
 */
export function routeKeyFromPath(path: string): string | null {
  if (path.startsWith('/pic/form')) return 'pic-form';
  if (path === '/pic/history') return 'pic-history';
  if (path === '/pic/lembur') return 'pic-lembur';
  if (path === '/spv') return 'spv';
  if (path === '/spv/my') return 'spv-my';
  if (path === '/spv/lembur-summary') return 'spv-lembur';
  if (path === '/spv/explorer') return 'spv-explorer';
  if (path === '/spv/mobile') return 'spv-mobile';
  if (path.startsWith('/spv/review')) return 'spv-review';
  if (path === '/spv/abnormal') return 'spv-abnormal';
  if (path === '/spv/cetak') return 'spv-cetak';
  if (path === '/spv/compare') return 'spv-compare';
  if (path === '/spv/chat') return 'spv-chat';
  if (path === '/spv/notifications') return 'spv-notifications';
  if (path === '/spv/help') return 'spv-help';
  if (path === '/admin/menu') return 'admin-menu';
  if (path === '/admin/builder') return 'admin-builder';
  if (path === '/admin/users') return 'admin-users';
  if (path === '/admin/master') return 'admin-master';
  if (path === '/admin/apps') return 'admin-apps';
  if (path === '/admin/audit') return 'admin-audit';
  if (path === '/admin/settings') return 'admin-settings';
  if (path === '/admin/import') return 'admin-import';
  if (path === '/admin/setup') return 'admin-setup';
  if (path === '/spv/sheets') return 'spv-sheets';
  if (path === '/spv/sheets/new') return 'spv-sheets-new';
  return null;
}
