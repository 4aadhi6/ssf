import { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { signOutFirebase } from './firebase';
import { api, getAdminToken, setAdminToken, type AdminAccount } from './lib/api';
import { navigate, useLocationPath } from './lib/router';
import { AdminAnalyticsPage } from './pages/AdminAnalyticsPage';
import { AdminAttendancePage } from './pages/AdminAttendancePage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminRegistrationsPage } from './pages/AdminRegistrationsPage';
import { AdminStaffPage } from './pages/AdminStaffPage';
import { AdminWalkInPage } from './pages/AdminWalkInPage';
import { LandingPage } from './pages/LandingPage';
import { RegisterPage } from './pages/RegisterPage';
import { IntroSplash } from './components/IntroSplash';

function AppRoutes() {
  const { pathname } = useLocationPath();
  const [adminAccount, setAdminAccount] = useState<AdminAccount | null>(null);
  const [checkingSession, setCheckingSession] = useState(false);

  const isAdminRoute = pathname.startsWith('/admin');
  const isLoginRoute = pathname === '/admin/login';

  useEffect(() => {
    const token = getAdminToken();
    if (!token || adminAccount) return;
    let active = true;
    setCheckingSession(true);
    api
      .getMe()
      .then((res) => {
        if (active) setAdminAccount(res.account);
      })
      .catch(() => {
        if (active) {
          setAdminToken(null);
          setAdminAccount(null);
        }
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, [pathname, adminAccount]);

  useEffect(() => {
    if (isAdminRoute && !isLoginRoute && !checkingSession) {
      if (!adminAccount || adminAccount.mustChangePassword) {
        navigate('/admin/login', { replace: true });
      }
    }
  }, [isAdminRoute, isLoginRoute, checkingSession, adminAccount]);

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Ignore network errors on logout
    }
    try {
      await signOutFirebase();
    } catch {
      // Ignore if not signed in with Firebase
    }
    setAdminToken(null);
    setAdminAccount(null);
    navigate('/admin/login', { replace: true });
  };

  if (pathname === '/') {
    return <LandingPage />;
  }

  if (pathname.startsWith('/register')) {
    return <RegisterPage />;
  }

  if (pathname === '/admin/login') {
    return <AdminLoginPage currentAccount={adminAccount} onAuthenticated={setAdminAccount} />;
  }

  if (isAdminRoute) {
    if (checkingSession || !adminAccount || adminAccount.mustChangePassword) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-sm text-slate-600">
          Verifying admin session...
        </div>
      );
    }

    if (pathname === '/admin') {
      return (
        <AdminDashboardPage
          account={adminAccount}
          onLogout={() => void handleLogout()}
          onAccountUpdated={setAdminAccount}
        />
      );
    }
    if (pathname === '/admin/attendance') {
      return (
        <AdminAttendancePage
          account={adminAccount}
          onLogout={() => void handleLogout()}
          onAccountUpdated={setAdminAccount}
        />
      );
    }
    if (pathname === '/admin/walk-in') {
      return (
        <AdminWalkInPage
          account={adminAccount}
          onLogout={() => void handleLogout()}
          onAccountUpdated={setAdminAccount}
        />
      );
    }
    if (pathname === '/admin/registrations') {
      return (
        <AdminRegistrationsPage
          account={adminAccount}
          onLogout={() => void handleLogout()}
          onAccountUpdated={setAdminAccount}
        />
      );
    }
    if (pathname === '/admin/analytics') {
      return (
        <AdminAnalyticsPage
          account={adminAccount}
          onLogout={() => void handleLogout()}
          onAccountUpdated={setAdminAccount}
        />
      );
    }
    if (pathname === '/admin/staff') {
      return (
        <AdminStaffPage
          account={adminAccount}
          onLogout={() => void handleLogout()}
          onAccountUpdated={setAdminAccount}
        />
      );
    }
  }

  // Fallback to landing page for unmatched client routes
  return <LandingPage />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <IntroSplash />
      <AppRoutes />
    </ErrorBoundary>
  );
}
