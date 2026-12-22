import { useCallback, useEffect, useState } from 'react';
import { MotionProvider } from '../components/ui/MotionPrimitives';
import { useSeniorMode } from '../hooks/useSeniorMode';
import { ThemeProvider, useTheme } from '../hooks/useThemeMode';
import { AdminApiError, checkAdminSession, logoutAdmin } from './api';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminLoginGate } from './components/AdminLoginGate';
import type { AdminSessionState } from './types';

function AdminAppContent() {
  const { isDark, toggleTheme } = useTheme();
  const { seniorMode, highContrastLight, toggleSeniorMode, toggleHighContrastLight } =
    useSeniorMode();

  const [session, setSession] = useState<AdminSessionState | null>(null);
  const [checkingSession, setCheckingSession] = useState<boolean>(true);
  const [gateNotice, setGateNotice] = useState<string | null>(null);
  const [serviceUnavailable, setServiceUnavailable] = useState<boolean>(false);

  const effectivePolarity: 'dark' | 'light' = isDark && !highContrastLight ? 'dark' : 'light';

  const handleToggleTheme = useCallback(() => {
    if (highContrastLight) {
      toggleHighContrastLight();
    }
    toggleTheme();
  }, [highContrastLight, toggleHighContrastLight, toggleTheme]);

  useEffect(() => {
    let active = true;

    async function bootstrapSession(): Promise<void> {
      setCheckingSession(true);
      try {
        const result = await checkAdminSession();
        if (!active) return;
        if (result.authenticated) {
          setSession(result);
          setServiceUnavailable(false);
          setGateNotice(null);
        } else {
          setSession(null);
        }
      } catch (err) {
        if (!active) return;
        setSession(null);
        if (err instanceof AdminApiError && err.status === 503) {
          setServiceUnavailable(true);
          setGateNotice(
            'Painel administrativo desativado no servidor: a variável ADMIN_API_KEY não está configurada.',
          );
        } else if (err instanceof AdminApiError) {
          setGateNotice(err.message);
        } else {
          setGateNotice(
            'Não foi possível conectar ao servidor administrativo. Tente novamente em instantes.',
          );
        }
      } finally {
        if (active) {
          setCheckingSession(false);
        }
      }
    }

    void bootstrapSession();

    return () => {
      active = false;
    };
  }, []);

  const handleAuthenticated = useCallback((nextSession: AdminSessionState) => {
    setSession(nextSession);
    setGateNotice(null);
    setServiceUnavailable(false);
  }, []);

  const handleUnauthorized = useCallback((message?: string) => {
    setSession(null);
    setGateNotice(
      message ?? 'Sua sessão administrativa expirou ou foi revogada. Faça login novamente.',
    );
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await logoutAdmin();
    } catch {
      // Clear local session state regardless of network result
    } finally {
      setSession(null);
      setGateNotice(null);
    }
  }, []);

  return (
    <div
      className="admin-shell"
      data-polarity={effectivePolarity}
      data-senior-active={seniorMode ? 'true' : 'false'}
    >
      {checkingSession ? (
        <main id="admin-conteudo-principal">
          <LoadingSkeleton label="Verificando sessão administrativa" />
        </main>
      ) : session?.authenticated ? (
        <AdminDashboard
          session={session}
          polarity={effectivePolarity}
          seniorMode={seniorMode}
          highContrastLight={highContrastLight}
          onToggleTheme={handleToggleTheme}
          onToggleSeniorMode={toggleSeniorMode}
          onToggleHighContrastLight={toggleHighContrastLight}
          onUnauthorized={handleUnauthorized}
          onLogout={handleLogout}
        />
      ) : (
        <AdminLoginGate
          polarity={effectivePolarity}
          seniorMode={seniorMode}
          initialNotice={gateNotice}
          serviceUnavailable={serviceUnavailable}
          onToggleTheme={handleToggleTheme}
          onAuthenticated={handleAuthenticated}
        />
      )}
    </div>
  );
}

export function AdminApp() {
  return (
    <ThemeProvider>
      <MotionProvider>
        <AdminAppContent />
      </MotionProvider>
    </ThemeProvider>
  );
}
