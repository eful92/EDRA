import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter, Route, Routes, Navigate } from 'react-router-dom';
import './index.css';
import { AuthProvider, useAuth } from './lib/auth';
import Login from './pages/Login';
import PicHome from './pages/PicHome';
import PicForm from './pages/PicForm';
import PicHistory from './pages/PicHistory';
import PicLembur from './pages/PicLembur';
import SpvDashboard from './pages/SpvDashboard';
import SpvMyDashboard from './pages/SpvMyDashboard';
import SpvLemburSummary from './pages/SpvLemburSummary';
import DataExplorer from './pages/DataExplorer';
import ErrorBoundary from './components/ErrorBoundary';
import Toaster from './components/Toaster';
import SpvMobile from './pages/SpvMobile';
import ReportReview from './pages/ReportReview';
import AbnormalFollowup from './pages/AbnormalFollowup';
import PrintReport from './pages/PrintReport';
import Compare from './pages/Compare';
import DataChat from './pages/DataChat';
import Notifications from './pages/Notifications';
import Help from './pages/Help';
import AdminMenu from './pages/AdminMenu';
import AdminBuilder from './pages/AdminBuilder';
import AdminUsers from './pages/AdminUsers';
import AdminMaster from './pages/AdminMaster';
import AdminApps from './pages/AdminApps';
import AdminAudit from './pages/AdminAudit';
import AdminSettings from './pages/AdminSettings';
import AdminImport from './pages/AdminImport';

function Guard({ children, roles }: { children: React.ReactNode; roles?: string[] }) {
  const { user, profile, loading } = useAuth();
  if (loading) return <div style={{ padding: 20 }}>Memuat...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && profile && !roles.includes(profile.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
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
          <Route path="/admin/settings" element={<Guard roles={Admin}><AdminSettings /></Guard>} />
          <Route path="/admin/import" element={<Guard roles={Admin}><AdminImport /></Guard>} />
        </Routes>
      </HashRouter>
      <Toaster />
    </AuthProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
