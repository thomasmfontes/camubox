import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useCallback, useEffect, useState, lazy, Suspense } from 'react';
import MainLayout from './components/MainLayout';

// Route-based Code Splitting (Lazy Loading)
const routeImporters = {
  '/': () => import('./pages/LoginPage'),
  '/privacidade': () => import('./pages/PrivacyPolicy'),
  '/termos-de-uso': () => import('./pages/TermsOfService'),
  '/dashboard': () => import('./pages/AdminHome'),
  '/dashboard/admin': () => import('./pages/AdminHome'),
  '/dashboard/admin/lockers': () => import('./pages/LockerManagement'),
  '/dashboard/admin/contracts': () => import('./pages/AdminContracts'),
  '/dashboard/admin/inspections': () => import('./pages/LockerInspection'),
  '/dashboard/admin/settings': () => import('./pages/AdminSettings'),
  '/dashboard/admin/payments': () => import('./pages/AdminPayments'),
  '/dashboard/admin/fees': () => import('./pages/AdminFees'),
  '/dashboard/lockers': () => import('./pages/UserLockerSelection'),
  '/dashboard/checkout/contract': () => import('./pages/DigitalContract'),
  '/dashboard/checkout/payment': () => import('./pages/PixPayment'),
  '/dashboard/my-locker': () => import('./pages/UserMyLockers'),
  '/dashboard/security': () => import('./pages/SecuritySettings'),
};

const preloadRouteForPath = (pathname) => {
  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  const tasks = [];
  if (routeImporters[cleanPath]) {
    tasks.push(routeImporters[cleanPath]().catch(() => {}));
  }
  if (cleanPath === '/dashboard' || cleanPath.startsWith('/dashboard/')) {
    tasks.push(routeImporters['/dashboard/lockers']().catch(() => {}));
  }
  return Promise.all(tasks);
};

const LoginPage = lazy(routeImporters['/']);
const AdminHome = lazy(routeImporters['/dashboard/admin']);
const LockerManagement = lazy(routeImporters['/dashboard/admin/lockers']);
const UserLockerSelection = lazy(routeImporters['/dashboard/lockers']);
const DigitalContract = lazy(routeImporters['/dashboard/checkout/contract']);
const PixPayment = lazy(routeImporters['/dashboard/checkout/payment']);
const LockerInspection = lazy(routeImporters['/dashboard/admin/inspections']);
const AdminSettings = lazy(routeImporters['/dashboard/admin/settings']);
const AdminContracts = lazy(routeImporters['/dashboard/admin/contracts']);
const AdminPayments = lazy(routeImporters['/dashboard/admin/payments']);
const AdminFees = lazy(routeImporters['/dashboard/admin/fees']);
const UserMyLockers = lazy(routeImporters['/dashboard/my-locker']);
const SecuritySettings = lazy(routeImporters['/dashboard/security']);
const PrivacyPolicy = lazy(routeImporters['/privacidade']);
const TermsOfService = lazy(routeImporters['/termos-de-uso']);

// Route Guard para painéis administrativos
const AdminRoute = ({ user, children }) => {
  return user?.isAdmin ? children : <Navigate to="/dashboard/lockers" replace />;
};

const SplashScreen = () => (
  <div style={{ 
    height: '100vh', 
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center', 
    justifyContent: 'center',
    background: '#003d2b',
    gap: '24px'
  }}>
    <img 
      src="/pwa-icon.png" 
      alt="CAMUBOX"
      style={{ width: '80px', height: '80px', borderRadius: '20px', boxShadow: '0 8px 24px rgba(0,0,0,0.3)' }} 
    />
    <div style={{
      width: '120px',
      height: '3px',
      background: 'rgba(255,255,255,0.15)',
      borderRadius: '100px',
      overflow: 'hidden'
    }}>
      <div style={{
        height: '100%',
        background: 'rgba(255,255,255,0.8)',
        borderRadius: '100px',
        animation: 'camubox-load 1.2s ease-in-out infinite'
      }} />
    </div>
    <style>{`
      @keyframes camubox-load {
        0%   { width: 0%; margin-left: 0; }
        50%  { width: 60%; margin-left: 20%; }
        100% { width: 0%; margin-left: 100%; }
      }
    `}</style>
  </div>
);

const PageFallback = () => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh', width: '100%' }}>
    <div style={{
      width: '36px',
      height: '36px',
      border: '3px solid rgba(0, 61, 43, 0.14)',
      borderTopColor: '#003d2b',
      borderRadius: '50%',
      animation: 'camubox-spin 0.8s linear infinite'
    }} />
    <style>{`
      @keyframes camubox-spin {
        to { transform: rotate(360deg); }
      }
    `}</style>
  </div>
);
import { supabase, dbService, authService } from './services/supabaseClient';
import InstallPWA from './components/InstallPWA';
import { requestFirebaseToken, setupForegroundListener } from './services/firebase';
import ScrollToTop from './components/ScrollToTop';
import ReloadPrompt from './components/ReloadPrompt';
import { biometricService } from './services/biometricService';
import { Fingerprint, CheckCircle, X } from 'lucide-react';

// User Mock Pages
// User Home is now replaced by direct redirection to lockers

function App() {


  const location = useLocation();
  const navigate = useNavigate();
  const [user, setUser] = useState(() => {
    try {
      const savedImpersonated = sessionStorage.getItem('camubox_impersonated_user');
      const savedBackup = sessionStorage.getItem('camubox_admin_backup');
      if (savedImpersonated && savedBackup) {
        return JSON.parse(savedImpersonated);
      }
      const savedUser = localStorage.getItem('camubox_user');
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  });

  const [isLoadingAuth, setIsLoadingAuth] = useState(true);

  useEffect(() => {
    biometricService.clearLegacyRegistrations();
    // Pré-carrega o chunk da rota atual enquanto a sessão é verificada na SplashScreen
    const importer = routeImporters[location.pathname];
    if (importer) {
      importer().catch(() => {});
    }
  }, [location.pathname]);

  const handleFCMRegistration = async (email) => {
    try {
      const token = await requestFirebaseToken();
      if (token && email) {
        await dbService.fcmTokens.upsert(email, token);
      }
    } catch (err) {
      console.error('[App] FCM Registration error:', err);
    }
  };

  const syncUserSession = async (supabaseUser) => {
    try {
      // Try to find user in our t_usuario table
      const { data: dbUser } = await dbService.users.getByEmail(supabaseUser.email);
      
      const userData = {
        uid: supabaseUser.id, // Auth UUID para FCM e referências nativas
        id_usuario: dbUser?.id_usuario || supabaseUser.id,
        name: dbUser?.nm_usuario || supabaseUser.user_metadata?.full_name || supabaseUser.email,
        email: dbUser?.dc_email || supabaseUser.email,
        phone: dbUser?.nr_celular || '',
        isAdmin: !!dbUser?.is_adm, // Real admin check from DB
        isOAuth: true
      };

      // Check if Detective mode is active in sessionStorage
      const savedImpersonated = sessionStorage.getItem('camubox_impersonated_user');
      const savedBackup = sessionStorage.getItem('camubox_admin_backup');
      if (savedImpersonated && savedBackup) {
        if (userData.email?.toLowerCase().trim() === 'thomas@fontes.ca') {
          const parsed = JSON.parse(savedImpersonated);
          setUser(parsed);
          return;
        } else {
          sessionStorage.removeItem('camubox_impersonated_user');
          sessionStorage.removeItem('camubox_admin_backup');
        }
      }

      console.log('[App] Syncing user data into state/storage:', userData);
      setUser(userData);
      localStorage.setItem('camubox_user', JSON.stringify(userData));
    } catch (err) {
      console.error('[App] Error syncing user session:', err);
    }
  };

  useEffect(() => {
    const syncSessionWithTimeout = async (sessionUser) => {
      let timeoutId;
      const timeout = new Promise((resolve) => {
        timeoutId = window.setTimeout(() => resolve('timeout'), 8000);
      });

      const result = await Promise.race([
        syncUserSession(sessionUser).then(() => 'synced'),
        timeout
      ]);
      window.clearTimeout(timeoutId);

      if (result === 'timeout') {
        console.warn('[App] User data sync timed out; releasing authentication loader.');
      }
    };

    // 1. Initial Session Check
    const checkSession = async () => {
      const preloadPromise = preloadRouteForPath(window.location.pathname);
      try {
        if (!supabase) return;

        const { data: { session }, error } = await authService.getSession();
        if (error) throw error;

        console.log('[App] Auth session check result:', session?.user ? 'Found session' : 'No session');
        if (session?.user) {
          await syncSessionWithTimeout(session.user);
        } else {
          // Legacy Google/biometric logins only stored a local profile and did not
          // create a server-authenticated session. Do not treat that cache as auth.
          setUser(null);
          localStorage.removeItem('camubox_user');
        }
      } catch (error) {
        console.error('[App] Failed to restore authentication session:', error);
        setUser(null);
        localStorage.removeItem('camubox_user');
      } finally {
        await preloadPromise;
        setIsLoadingAuth(false);
      }
    };

    checkSession();

    // 2. Auth State Change Listener. Supabase warns against awaiting another
    // Supabase request inside this callback because the auth lock is still held.
    const { data: { subscription } } = supabase?.auth.onAuthStateChange((event, session) => {
      window.setTimeout(() => {
        if (session?.user) {
          syncUserSession(session.user).catch((error) => {
            console.error('[App] Failed to sync changed auth session:', error);
          });
        } else if (event === 'SIGNED_OUT') {
          setUser(null);
          localStorage.removeItem('camubox_user');
        }
      }, 0);
    }) || { data: { subscription: null } };

    return () => {
      subscription?.unsubscribe();
    };
  }, []);

  useEffect(() => {
    // Escutar mensagens em foreground
    const unsubscribe = setupForegroundListener();
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (user?.email) {
      handleFCMRegistration(user.email);
    }
  }, [user?.email]);

  const handleLogin = useCallback((userData) => {
    setUser(userData);
    localStorage.setItem('camubox_user', JSON.stringify(userData));
    
    // Haptic feedback: vibrar duas vezes rápido no login
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([60, 100, 60]);
    }
  }, []);

  const handleLogout = async () => {
    const { error } = await authService.signOut();
    if (error) throw error;

    setUser(null);
    localStorage.removeItem('camubox_user');
    sessionStorage.removeItem('camubox_just_logged_in');
    sessionStorage.removeItem('camubox_impersonated_user');
    sessionStorage.removeItem('camubox_admin_backup');
  };

  const handleStartImpersonate = useCallback((targetUser) => {
    if (!targetUser) return;

    // Security check: ONLY thomas@fontes.ca can initiate impersonation!
    const activeEmail = (user?.email || '').toLowerCase().trim();
    const backupEmail = (user?.originalAdmin?.email || '').toLowerCase().trim();

    if (activeEmail !== 'thomas@fontes.ca' && backupEmail !== 'thomas@fontes.ca') {
      console.warn('[App] Acesso negado: apenas thomas@fontes.ca pode usar o Modo Detetive.');
      return;
    }

    const originalAdmin = user?.isImpersonating && user?.originalAdmin ? user.originalAdmin : user;

    const impersonatedData = {
      uid: targetUser.id_usuario?.toString() || targetUser.uid || `user-${targetUser.id_usuario}`,
      id_usuario: targetUser.id_usuario,
      name: targetUser.nm_usuario || targetUser.name || 'Aluno',
      email: targetUser.dc_email || targetUser.email || '',
      phone: targetUser.nr_celular || targetUser.phone || '',
      isAdmin: false,
      isImpersonating: true,
      originalAdmin: originalAdmin
    };

    sessionStorage.setItem('camubox_admin_backup', JSON.stringify(originalAdmin));
    sessionStorage.setItem('camubox_impersonated_user', JSON.stringify(impersonatedData));
    setUser(impersonatedData);

    navigate('/dashboard/my-locker');
  }, [user, navigate]);

  const handleStopImpersonate = useCallback(() => {
    const backup = sessionStorage.getItem('camubox_admin_backup');
    sessionStorage.removeItem('camubox_admin_backup');
    sessionStorage.removeItem('camubox_impersonated_user');

    if (backup) {
      try {
        const adminUser = JSON.parse(backup);
        setUser(adminUser);
        localStorage.setItem('camubox_user', JSON.stringify(adminUser));
      } catch (e) {
        console.error('[App] Failed to restore admin backup:', e);
      }
    }

    navigate('/dashboard/admin');
  }, [navigate]);

  if (isLoadingAuth) {
    return <SplashScreen />;
  }

  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<SplashScreen />}>
      <Routes location={location} key={location.pathname.split('/')[1] === 'dashboard' ? 'dashboard-root' : location.pathname}>
        <Route path="/" element={<LoginPage onLogin={handleLogin} />} />
        <Route path="/privacidade" element={<PrivacyPolicy />} />
        <Route path="/termos-de-uso" element={<TermsOfService />} />

        {/* Protected Dashboard Routes */}
        <Route
          path="/dashboard/*"
          element={
            user ? (
              <DashboardLayout 
                user={user} 
                handleLogout={handleLogout} 
                location={location}
                onStartImpersonate={handleStartImpersonate}
                onStopImpersonate={handleStopImpersonate}
              />
            ) : (
              <Navigate to="/" />
            )
          }
        />
      </Routes>
      </Suspense>
      <InstallPWA />
      <ReloadPrompt />
    </>
  );
}

// Separate component to help ESLint and clean up App
function DashboardLayout({ user, handleLogout, location, onStartImpersonate, onStopImpersonate }) {
  const [showBiometricPrompt, setShowBiometricPrompt] = useState(false);
  const [biometricStatus, setBiometricStatus] = useState(null);

  useEffect(() => {
    if (!biometricService.isLoginEnabled()) return;

    let isCancelled = false;
    let promptTimer;
    const justLoggedIn = sessionStorage.getItem('camubox_just_logged_in') === 'true';
    if (!justLoggedIn || !user?.email || !biometricService.isSupported()) return;

    const checkPasskeys = async () => {
      try {
        const hasRegistered = await biometricService.hasRegistered();
        const dismissed = localStorage.getItem(`camubox_biometric_prompt_dismissed_${user.email}`);

        if (!isCancelled && !hasRegistered && !dismissed) {
          promptTimer = window.setTimeout(() => {
            sessionStorage.removeItem('camubox_just_logged_in');
            setShowBiometricPrompt(true);
          }, 1200);
        }
      } catch (error) {
        console.error('[Passkey] Failed to inspect registered credentials:', error);
      }
    };

    checkPasskeys();

    return () => {
      isCancelled = true;
      window.clearTimeout(promptTimer);
    };
  }, [user?.email]);

  return (
    <MainLayout 
      user={user} 
      onLogout={handleLogout}
      onStartImpersonate={onStartImpersonate}
      onStopImpersonate={onStopImpersonate}
    >
      <div style={{ width: '100%', height: '100%', overflow: 'visible' }}>
        <Suspense fallback={<PageFallback />}>
          <Routes location={location}>
            <Route path="/" element={user.isAdmin ? <AdminHome /> : <Navigate to="/dashboard/lockers" replace />} />
            <Route path="/admin" element={<AdminRoute user={user}><AdminHome /></AdminRoute>} />
            <Route path="/admin/lockers" element={<AdminRoute user={user}><LockerManagement /></AdminRoute>} />
            <Route path="/admin/contracts" element={<AdminRoute user={user}><AdminContracts user={user} onStartImpersonate={onStartImpersonate} /></AdminRoute>} />
            <Route path="/admin/inspections" element={<AdminRoute user={user}><LockerInspection /></AdminRoute>} />
            <Route path="/admin/settings" element={<AdminRoute user={user}><AdminSettings /></AdminRoute>} />
            <Route path="/admin/payments" element={<AdminRoute user={user}><AdminPayments /></AdminRoute>} />
            <Route path="/admin/fees" element={<AdminRoute user={user}><AdminFees /></AdminRoute>} />
            <Route path="/lockers" element={<UserLockerSelection user={user} />} />
            <Route path="/checkout/contract" element={<DigitalContract />} />
            <Route path="/checkout/payment" element={<PixPayment user={user} />} />
            <Route path="/my-locker" element={<UserMyLockers user={user} />} />
            <Route path="/security" element={<SecuritySettings />} />
            <Route path="*" element={<div>Página em construção...</div>} />
          </Routes>
        </Suspense>
      </div>

      {showBiometricPrompt && (
        <div className="modal-overlay" onClick={() => {
          localStorage.setItem(`camubox_biometric_prompt_dismissed_${user?.email}`, 'true');
          setShowBiometricPrompt(false);
        }}>
          <div className="password-modal" onClick={e => e.stopPropagation()}>
            <button 
              className="btn-modal-close-x"
              onClick={() => {
                localStorage.setItem(`camubox_biometric_prompt_dismissed_${user?.email}`, 'true');
                setShowBiometricPrompt(false);
              }}
            >
              <X size={20} />
            </button>
            
            <div className="modal-header">
              <div className="alert-icon-container" style={{ background: '#f0fdf4', color: 'var(--primary)', display: 'inline-flex' }}>
                <Fingerprint size={48} style={{ animation: 'pulse-ring 2s infinite ease-in-out' }} />
              </div>
              <h2>Ativar Biometria ou PIN?</h2>
              <p>
                Cadastre uma Passkey protegida por biometria ou PIN para entrar com segurança nas próximas vezes.
              </p>
            </div>

            <div className="modal-footer-vertical">
              <button 
                className="btn-modal-confirm-primary" 
                onClick={async () => {
                  try {
                    await biometricService.register();
                    setShowBiometricPrompt(false);
                    setBiometricStatus({ message: 'Passkey ativada com sucesso!', type: 'success' });
                    setTimeout(() => setBiometricStatus(null), 5000);
                  } catch (err) {
                    console.error(err);
                    if (err.name !== 'NotAllowedError') {
                      alert(err.message || 'Erro ao registrar a Passkey.');
                    }
                  }
                }}
              >
                Ativar Passkey
              </button>
              <button 
                className="btn-modal-cancel" 
                onClick={() => {
                  localStorage.setItem(`camubox_biometric_prompt_dismissed_${user?.email}`, 'true');
                  setShowBiometricPrompt(false);
                }}
              >
                Agora não
              </button>
            </div>
          </div>
        </div>
      )}

      {biometricStatus && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          background: biometricStatus.type === 'success' ? '#dcfce7' : '#fee2e2',
          border: `1px solid ${biometricStatus.type === 'success' ? '#bbf7d0' : '#fecaca'}`,
          color: biometricStatus.type === 'success' ? '#15803d' : '#b91c1c',
          padding: '16px 24px',
          borderRadius: '12px',
          boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
          zIndex: 4000,
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          fontWeight: '600'
        }}>
          <CheckCircle size={20} />
          <span>{biometricStatus.message}</span>
        </div>
      )}
    </MainLayout>
  );
}

export default App;
