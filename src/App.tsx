import { useCallback, useEffect, useState } from 'react';
import { AuthViews } from './components/AuthViews';
import { PublicWebsite } from './components/PublicWebsite';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { StudentPortal } from './components/student/StudentPortal';
import { apiRequest, setAuthToken } from './lib/api';
import type { AuthUser, PublicOverviewResponse } from './types/api';

type AppRoute = 'home' | 'student-login' | 'student-register' | 'admin-login' | 'student-portal' | 'admin-panel';

export default function App() {
  const [route, setRoute] = useState<AppRoute>('home');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [publicOverview, setPublicOverview] = useState<PublicOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);

  const loadPublicOverview = useCallback(async () => {
    try {
      const data = await apiRequest<PublicOverviewResponse>('/api/public/overview');
      setPublicOverview(data);
    } catch {
      // Keep UI resilient even if overview momentarily fails
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  useEffect(() => {
    loadPublicOverview();
  }, [loadPublicOverview]);

  const handleAuthSuccess = (authedUser: AuthUser) => {
    setUser(authedUser);
    setRoute(authedUser.role === 'admin' ? 'admin-panel' : 'student-portal');
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setRoute('home');
    loadPublicOverview();
  };

  // Strict route guard: never render Admin Panel unless verified role === 'admin'
  if (route === 'admin-panel') {
    if (user?.role === 'admin') {
      return (
        <AdminDashboard
          user={user}
          onLogout={handleLogout}
          onViewPublicSite={() => {
            loadPublicOverview();
            setRoute('home');
          }}
        />
      );
    }
    return (
      <AuthViews
        mode="admin-login"
        onBackHome={() => setRoute('home')}
        onSwitchMode={(m) => setRoute(m)}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  if (route === 'student-portal') {
    if (user?.role === 'student') {
      return (
        <StudentPortal
          user={user}
          onLogout={handleLogout}
          onViewPublicSite={() => {
            loadPublicOverview();
            setRoute('home');
          }}
        />
      );
    }
    return (
      <AuthViews
        mode="student-login"
        onBackHome={() => setRoute('home')}
        onSwitchMode={(m) => setRoute(m)}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  if (route === 'student-login' || route === 'student-register' || route === 'admin-login') {
    return (
      <AuthViews
        mode={route}
        onBackHome={() => {
          loadPublicOverview();
          setRoute('home');
        }}
        onSwitchMode={(m) => setRoute(m)}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  return (
    <PublicWebsite
      overview={publicOverview}
      loading={loadingOverview}
      user={user}
      onNavigateRegister={() => setRoute('student-register')}
      onNavigateStudentLogin={() => setRoute('student-login')}
      onNavigateAdminLogin={() => {
        if (user?.role === 'admin') {
          setRoute('admin-panel');
        } else {
          setRoute('admin-login');
        }
      }}
      onEnterPortal={() => {
        if (!user) return;
        setRoute(user.role === 'admin' ? 'admin-panel' : 'student-portal');
      }}
    />
  );
}
