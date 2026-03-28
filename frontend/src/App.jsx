// src/App.jsx
import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import useStore from './store/useStore';
import api from './utils/api';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import MailApp from './pages/MailApp';
import AdminPanel from './pages/AdminPanel';

function AuthGuard({ children }) {
  const { isAuthenticated, authLoading } = useStore();
  if (authLoading) return (
    <div className="h-screen bg-surface-950 flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return children;
}

function AdminGuard({ children }) {
  const { isAuthenticated, authLoading, user } = useStore();
  if (authLoading) return (
    <div className="h-screen bg-surface-950 flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!user?.is_admin) return (
    <div className="h-screen bg-surface-950 flex items-center justify-center flex-col gap-4">
      <div className="text-red-400 text-6xl">🚫</div>
      <div className="text-white text-xl font-semibold">Access Denied</div>
      <div className="text-white/50 text-sm">You need admin privileges to access this page.</div>
      <a href="/mail" className="btn-primary mt-2">Go to Mail</a>
    </div>
  );
  return children;
}

function GuestGuard({ children }) {
  const { isAuthenticated, authLoading } = useStore();
  if (authLoading) return null;
  if (isAuthenticated) return <Navigate to="/mail" replace />;
  return children;
}

export default function App() {
  const setUser = useStore(s => s.setUser);

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      api.accessToken = token;
      api.refreshToken = localStorage.getItem('refreshToken');
      api.getMe()
        .then(user => setUser(user))
        .catch(() => setUser(null));
    } else {
      setUser(null);
    }
  }, []);

  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: '#1a1a2e',
            color: '#fff',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '12px',
            fontSize: '14px',
          },
          success: { iconTheme: { primary: '#6471fa', secondary: '#fff' } },
        }}
      />
      <Routes>
        <Route path="/login"    element={<GuestGuard><LoginPage /></GuestGuard>} />
        <Route path="/register" element={<GuestGuard><RegisterPage /></GuestGuard>} />
        <Route path="/mail/*"   element={<AuthGuard><MailApp /></AuthGuard>} />
        <Route path="/admin/*"  element={<AdminGuard><AdminPanel /></AdminGuard>} />
        <Route path="/"         element={<Navigate to="/mail" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
