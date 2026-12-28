import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter, Route, Routes, Navigate } from 'react-router-dom';
import './index.css';
import { AuthProvider, useAuth } from './lib/auth';
import { registerSW } from './lib/sw-register';
import { startAutoDrain } from './lib/outbox';
import { initTheme } from './lib/theme';
import ErrorBoundary from './components/ErrorBoundary';
import Toaster from './components/Toaster';
import StatusBar from './components/StatusBar';
import CommandPalette from './components/CommandPalette';
import OnboardingTour from './components/OnboardingTour';

initTheme();
import Login from './pages/Login';  // eager — first entry point
import PicHome from './pages/PicHome';  // eager — most common PIC landing

// Lazy load — split per role bundle
const PicForm = lazy(() => import('./pages/PicForm'));
const PicHistory = lazy(() => import('./pages/PicHistory'));
const PicLembur = lazy(() => import('./pages/PicLembur'));
const SpvDashboard = lazy(() => import('./pages/SpvDashboard'));
const SpvMyDashboard = lazy(() => import('./pages/SpvMyDashboard'));
const SpvLemburSummary = lazy(() => import('./pages/SpvLemburSummary'));
const DataExplorer = lazy(() => import('./pages/DataExplorer'));
const SpvMobile = lazy(() => import('./pages/SpvMobile'));
const ReportReview = lazy(() => import('./pages/ReportReview'));
const AbnormalFollowup = lazy(() => import('./pages/AbnormalFollowup'));
const PrintReport = lazy(() => import('./pages/PrintReport'));
const Compare = lazy(() => import('./pages/Compare'));
const DataChat = lazy(() => import('./pages/DataChat'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Help = lazy(() => import('./pages/Help'));
const AdminMenu = lazy(() => import('./pages/AdminMenu'));
const AdminBuilder = lazy(() => import('./pages/AdminBuilder'));
const AdminUsers = lazy(() => import('./pages/AdminUsers'));
const AdminMaster = lazy(() => import('./pages/AdminMaster'));
const AdminApps = lazy(() => import('./pages/AdminApps'));
const AdminAudit = lazy(() => import('./pages/AdminAudit'));
const AdminHealth = lazy(() => import('./pages/AdminHealth'));
const AdminBackup = lazy(() => import('./pages/AdminBackup'));
const AdminSettings = lazy(() => import('./pages/AdminSettings'));
const AdminImport = lazy(() => import('./pages/AdminImport'));
const AdminSetup = lazy(() => import('./pages/AdminSetup'));
const SheetDashboardList = lazy(() => import('./pages/SheetDashboardList'));
const SheetDashboardNew = lazy(() => import('./pages/SheetDashboardNew'));
const SheetDashboardView = lazy(() => import('./pages/SheetDashboardView'));
const SheetDashboardEdit = lazy(() => import('./pages/SheetDashboardEdit'));
const Automation = lazy(() => import('./pages/Automation'));
const DataQuality = lazy(() => import('./pages/DataQuality'));
const Performance = lazy(() => import('./pages/Performance'));
const ExecutiveCenter = lazy(() => import('./pages/ExecutiveCenter'));
const Briefing = lazy(() => import('./pages/Briefing'));
const CrossReport = lazy(() => import('./pages/CrossReport'));
const Predictive = lazy(() => import('./pages/Predictive'));
const Integrations = lazy(() => import('./pages/Integrations'));

function RouteFallback() {
  return (
    <div style={{ padding: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--gray-500)', fontSize: 13 }}>
        <div style={{ width: 16, height: 16, border: '2px solid var(--gray-200)', borderTopColor: 'var(--accent)', borderRadius: '50%', animation: 'edra-spin 0.6s linear infinite' }} />
        Memuat halaman…
      </div>
      <style>{`@keyframes edra-spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

function Guard({ children, roles }: { children: React.ReactNode; roles?: string[] }) {
  const { user, profile, loading } = useAuth();
  if (loading) return <RouteFallback />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && profile && !roles.includes(profile.role)) return <Navigate to="/" replace />;
  return <Suspense fallback={<RouteFallback />}>{children}</Suspense>;
}

function Home() {
  const { profile } = useAuth();
  if (!profile) return null;
  return profile.role === 'PIC' ? <Navigate to="/pic" replace /> : <Navigate to="/spv" replace />;
}

const Admin = ['ADMIN'];
const Spv = ['SPV','MANAGER','ADMIN'];
const Pic = ['PIC','ADMIN'];

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
    <AuthProvider>
      <StatusBar />
      <HashRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<Guard><Home /></Guard>} />
          <Route path="/pic" element={<Guard roles={Pic}><PicHome /></Guard>} />
          <Route path="/pic/form/:code" element={<Guard roles={Pic}><PicForm /></Guard>} />
          <Route path="/pic/lembur" element={<Guard roles={Pic}><PicLembur /></Guard>} />
          <Route path="/pic/history" element={<Guard roles={Pic}><PicHistory /></Guard>} />
          <Route path="/spv" element={<Guard roles={Spv}><SpvDashboard /></Guard>} />
          <Route path="/spv/my" element={<Guard roles={Spv}><SpvMyDashboard /></Guard>} />
          <Route path="/spv/lembur-summary" element={<Guard roles={Spv}><SpvLemburSummary /></Guard>} />
          <Route path="/spv/explorer" element={<Guard roles={Spv}><DataExplorer /></Guard>} />
          <Route path="/spv/mobile" element={<Guard roles={Spv}><SpvMobile /></Guard>} />
          <Route path="/spv/review/:code" element={<Guard roles={Spv}><ReportReview /></Guard>} />
          <Route path="/spv/abnormal" element={<Guard roles={Spv}><AbnormalFollowup /></Guard>} />
          <Route path="/spv/cetak" element={<Guard roles={Spv}><PrintReport /></Guard>} />
          <Route path="/spv/compare" element={<Guard roles={Spv}><Compare /></Guard>} />
          <Route path="/spv/chat" element={<Guard roles={Spv}><DataChat /></Guard>} />
          <Route path="/spv/notifications" element={<Guard roles={Spv}><Notifications /></Guard>} />
          <Route path="/spv/help" element={<Guard roles={Spv}><Help /></Guard>} />
          <Route path="/admin/menu" element={<Guard roles={Admin}><AdminMenu /></Guard>} />
          <Route path="/admin/builder" element={<Guard roles={Admin}><AdminBuilder /></Guard>} />
          <Route path="/admin/users" element={<Guard roles={Admin}><AdminUsers /></Guard>} />
          <Route path="/admin/master" element={<Guard roles={Admin}><AdminMaster /></Guard>} />
          <Route path="/admin/apps" element={<Guard roles={Admin}><AdminApps /></Guard>} />
          <Route path="/admin/audit" element={<Guard roles={Admin}><AdminAudit /></Guard>} />
          <Route path="/admin/health" element={<Guard roles={Admin}><AdminHealth /></Guard>} />
          <Route path="/admin/backup" element={<Guard roles={Admin}><AdminBackup /></Guard>} />
          <Route path="/admin/settings" element={<Guard roles={Admin}><AdminSettings /></Guard>} />
          <Route path="/admin/import" element={<Guard roles={Admin}><AdminImport /></Guard>} />
          <Route path="/admin/setup" element={<Guard roles={Admin}><AdminSetup /></Guard>} />
          <Route path="/spv/sheets" element={<Guard roles={Spv}><SheetDashboardList /></Guard>} />
          <Route path="/spv/sheets/new" element={<Guard roles={Spv}><SheetDashboardNew /></Guard>} />
          <Route path="/spv/sheets/:id" element={<Guard roles={Spv}><SheetDashboardView /></Guard>} />
          <Route path="/spv/sheets/:id/edit" element={<Guard roles={Spv}><SheetDashboardEdit /></Guard>} />
          <Route path="/spv/automation" element={<Guard roles={Spv}><Automation /></Guard>} />
          <Route path="/spv/quality" element={<Guard roles={Spv}><DataQuality /></Guard>} />
          <Route path="/spv/performance" element={<Guard roles={Spv}><Performance /></Guard>} />
          <Route path="/spv/executive" element={<Guard roles={Spv}><ExecutiveCenter /></Guard>} />
          <Route path="/spv/briefing" element={<Guard roles={Spv}><Briefing /></Guard>} />
          <Route path="/spv/cross" element={<Guard roles={Spv}><CrossReport /></Guard>} />
          <Route path="/spv/predictive" element={<Guard roles={Spv}><Predictive /></Guard>} />
          <Route path="/admin/integrations" element={<Guard roles={Admin}><Integrations /></Guard>} />
        </Routes>
        <CommandPalette />
        <OnboardingTour />
      </HashRouter>
      <Toaster />
    </AuthProvider>
    </ErrorBoundary>
  </React.StrictMode>
);

// Register Service Worker setelah initial render
registerSW();

// Auto-drain outbox saat online (background submission untuk form yang gagal kirim)
startAutoDrain();
