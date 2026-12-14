import { useEffect, useId, useState, type FormEvent } from 'react';
import { AlertTriangle, Eye, EyeOff, KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { ActionButton } from '../../components/ui/ActionButton';
import { BrandCrest } from '../../components/ui/BrandCrest';
import { PavilionStar } from '../../components/ui/PavilionStar';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { AdminApiError, loginAdmin } from '../api';
import type { AdminSessionState } from '../types';

interface AdminLoginGateProps {
  polarity: 'dark' | 'light';
  seniorMode: boolean;
  initialNotice?: string | null;
  serviceUnavailable?: boolean;
  onToggleTheme: () => void;
  onAuthenticated: (session: AdminSessionState) => void;
}

export function AdminLoginGate({
  polarity,
  seniorMode,
  initialNotice = null,
  serviceUnavailable = false,
  onToggleTheme,
  onAuthenticated,
}: AdminLoginGateProps) {
  const operatorId = useId();
  const keyId = useId();

  const [operator, setOperator] = useState<string>('');
  const [accessKey, setAccessKey] = useState<string>('');
  const [showKey, setShowKey] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialNotice);
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(0);

  useEffect(() => {
    setErrorMessage(initialNotice);
  }, [initialNotice]);

  useEffect(() => {
    if (lockoutSeconds <= 0) return undefined;
    const timer = window.setInterval(() => {
      setLockoutSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSeconds]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (submitting || lockoutSeconds > 0) return;

    const trimmedKey = accessKey.trim();
    if (!trimmedKey) {
      setErrorMessage('Informe a chave de acesso administrativa para continuar.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const session = await loginAdmin({
        accessKey: trimmedKey,
        operator: operator.trim() || undefined,
      });
      setAccessKey('');
      onAuthenticated(session);
    } catch (err) {
      if (err instanceof AdminApiError) {
        if (err.status === 401) {
          setErrorMessage(
            'Chave de acesso inválida ou operador não autorizado. Verifique os dados e tente novamente.',
          );
        } else if (err.status === 429) {
          const seconds = err.retryAfterSeconds ?? 900;
          setLockoutSeconds(seconds);
          setErrorMessage(
            `Bloqueio temporário anti-força bruta ativado. Aguarde ${seconds}s antes de tentar novamente.`,
          );
        } else if (err.status === 503) {
          setErrorMessage(
            'Painel administrativo desativado: a chave ADMIN_API_KEY não está configurada no servidor.',
          );
        } else if (err.status === 403) {
          setErrorMessage(
            err.message ||
              'Requisição bloqueada pela proteção de origem (CSRF). Recarregue a página pelo endereço oficial.',
          );
        } else {
          setErrorMessage(err.message);
        }
      } else {
        setErrorMessage('Falha de conexão ao autenticar. Verifique sua rede e tente novamente.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-login-page">
      <header className="admin-login-topbar">
        <div className="admin-login-topbar__brand">
          <BrandCrest variant="compact" polarity={polarity} />
          <div>
            <p className="t-eyebrow t-eyebrow--accent">A.C.S.E.G.R.E.S. Novo Império</p>
            <p className="admin-login-topbar__sub">Gestão de Fantasias · Carnaval 2027</p>
          </div>
        </div>
        <ThemeToggle seniorMode={seniorMode} onToggle={onToggleTheme} />
      </header>

      <main id="admin-conteudo-principal" className="admin-login-main">
        <section className="admin-login-card" aria-labelledby="admin-login-title">
          <div className="admin-login-card__eyebrow-row">
            <span className="admin-restricted-badge">
              <ShieldCheck size={15} aria-hidden="true" />
              <span>Acesso Restrito · Equipe Autorizada</span>
            </span>
            <PavilionStar active size={22} />
          </div>

          <h1 id="admin-login-title" className="admin-login-card__title">
            Painel Administrativo de Pedidos
          </h1>
          <p className="admin-login-card__lead">
            Área exclusiva da diretoria e coordenação de alas para acompanhamento de vendas,
            reservas na quadra, CPFs e estoque de fantasias 2027.
          </p>

          {errorMessage && (
            <div className="admin-alert admin-alert--danger" role="alert" aria-live="assertive">
              <AlertTriangle size={18} className="admin-alert__icon" aria-hidden="true" />
              <div>
                <p>{errorMessage}</p>
                {lockoutSeconds > 0 && (
                  <p className="admin-alert__meta">
                    Tempo restante de bloqueio: <strong>{lockoutSeconds}s</strong>
                  </p>
                )}
              </div>
            </div>
          )}

          <form className="admin-login-form" onSubmit={handleSubmit} noValidate>
            <div className="ni-field">
              <label htmlFor={operatorId} className="ni-label admin-label-with-icon">
                <UserCheck size={16} aria-hidden="true" />
                <span>Operador / Diretoria (opcional)</span>
              </label>
              <input
                id={operatorId}
                name="operator"
                type="text"
                autoComplete="username"
                className="ni-input"
                placeholder="Ex.: Diretoria Financeira ou nome do responsável"
                value={operator}
                onChange={(event) => setOperator(event.target.value)}
                disabled={submitting || serviceUnavailable}
                maxLength={80}
              />
            </div>

            <div className="ni-field">
              <label htmlFor={keyId} className="ni-label admin-label-with-icon">
                <KeyRound size={16} aria-hidden="true" />
                <span>Chave de Acesso Administrativa</span>
              </label>
              <div className="admin-password-wrap">
                <input
                  id={keyId}
                  name="accessKey"
                  type={showKey ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  className="ni-input admin-password-wrap__input"
                  placeholder="Digite a chave oficial da diretoria"
                  value={accessKey}
                  onChange={(event) => setAccessKey(event.target.value)}
                  disabled={submitting || serviceUnavailable || lockoutSeconds > 0}
                />
                <button
                  type="button"
                  className="admin-password-toggle"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? 'Ocultar chave de acesso' : 'Mostrar chave de acesso'}
                  aria-pressed={showKey}
                  disabled={submitting}
                >
                  {showKey ? (
                    <EyeOff size={18} aria-hidden="true" />
                  ) : (
                    <Eye size={18} aria-hidden="true" />
                  )}
                  <span>{showKey ? 'Ocultar' : 'Mostrar'}</span>
                </button>
              </div>
            </div>

            <ActionButton
              type="submit"
              intent="confirm"
              className="admin-login-submit"
              disabled={submitting || serviceUnavailable || lockoutSeconds > 0}
            >
              <Lock size={18} aria-hidden="true" />
              <span>
                {submitting
                  ? 'Validando acesso…'
                  : lockoutSeconds > 0
                    ? `Aguarde ${lockoutSeconds}s`
                    : 'Entrar no Painel'}
              </span>
            </ActionButton>
          </form>

          <footer className="admin-login-card__foot">
            <p>
              Sessão protegida por cookie <code>HttpOnly</code> com expiração automática. Nenhuma
              chave é salva no navegador.
            </p>
          </footer>
        </section>
      </main>
    </div>
  );
}
