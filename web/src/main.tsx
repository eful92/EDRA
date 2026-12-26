import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import Login from './pages/Login';
import PicHome from './pages/PicHome';
import PicForm from './pages/PicForm';
import PicHistory from './pages/PicHistory';
import SpvDashboard from './pages/SpvDashboard';
import ReportReview from './pages/ReportReview';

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

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<Guard><Home /></Guard>} />
          <Route path="/pic" element={<Guard roles={['PIC','ADMIN']}><PicHome /></Guard>} />
          <Route path="/pic/form/:code" element={<Guard roles={['PIC','ADMIN']}><PicForm /></Guard>} />
          <Route path="/pic/history" element={<Guard roles={['PIC','ADMIN']}><PicHistory /></Guard>} />
          <Route path="/spv" element={<Guard roles={['SPV','MANAGER','ADMIN']}><SpvDashboard /></Guard>} />
          <Route path="/spv/review/:code" element={<Guard roles={['SPV','MANAGER','ADMIN']}><ReportReview /></Guard>} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  </React.StrictMode>
);
