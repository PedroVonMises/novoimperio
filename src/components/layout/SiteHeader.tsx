import { useState } from 'react';
import { Menu, Sun, Type, X } from 'lucide-react';
import {
  AnimatePresence,
  m,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
} from 'motion/react';
import { BrandCrest } from '../ui/BrandCrest';
import { ActionButton } from '../ui/ActionButton';
import { ThemeToggle } from '../ui/ThemeToggle';
import { FestiveScrollProgress } from '../ui/MotionPrimitives';
import { useDialogFocusTrap } from '../../hooks/useDialogFocusTrap';
import { useTheme } from '../../hooks/useThemeMode';

interface SiteHeaderProps {
  onOpenCheckout: () => void;
  seniorMode: boolean;
  highContrastLight: boolean;
  onToggleSeniorMode: () => void;
  onToggleHighContrastLight: () => void;
  onToggleTheme?: () => void;
}

const NAV_LINKS = [
  { href: '#enredo-2027', label: 'Enredo 2027' },
  { href: '#alas', label: 'Fantasias' },
  { href: '#historia', label: 'História' },
  { href: '#quadra', label: 'Quadra' },
  { href: '#faq', label: 'Perguntas Frequentes' },
  { href: '#noticias', label: 'Destaque' },
] as const;

export function SiteHeader({
  onOpenCheckout,
  seniorMode,
  highContrastLight,
  onToggleSeniorMode,
  onToggleHighContrastLight,
  onToggleTheme,
}: SiteHeaderProps) {
  const { theme } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const shouldReduceMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const drawerRef = useDialogFocusTrap(drawerOpen, () => setDrawerOpen(false));

  useMotionValueEvent(scrollY, 'change', (latest) => {
    const isScrolled = latest > 24;
    if (isScrolled !== scrolled) {
      setScrolled(isScrolled);
    }
  });

  return (
    <>
      <header
        data-polarity={theme}
        className={`site-header ${scrolled ? 'site-header--scrolled' : ''}`.trim()}
      >
        <div className="wrap site-header__inner">
          <a
            href="#inicio"
            className="site-header__brand"
            aria-label="A.C.S.E.G.R.E.S. Novo Império - Ir para o início"
          >
            <BrandCrest variant="header" polarity={theme} />
          </a>

          <nav className="site-nav" aria-label="Navegação principal">
            {NAV_LINKS.map((item) => (
              <a key={item.href} href={item.href} className="site-nav__link">
                {item.label}
              </a>
            ))}
          </nav>

          <div className="site-header__actions">
            <ThemeToggle seniorMode={seniorMode} onToggle={onToggleTheme} />
            <button
              type="button"
              className="senior-toggle-btn"
              aria-pressed={seniorMode}
              aria-label={
                seniorMode
                  ? 'Desativar Modo Leitura Ampliada (Texto Maior)'
                  : 'Ativar Modo Leitura Ampliada (Texto Maior para leitura confortável)'
              }
              onClick={onToggleSeniorMode}
            >
              <Type size={16} aria-hidden="true" />
              <span>{seniorMode ? 'Texto Maior: Ligado' : 'A+ Texto Maior'}</span>
            </button>

            <ActionButton
              intent="purchase"
              size="sm"
              className="site-header__desktop-cta"
              onClick={onOpenCheckout}
            >
              Comprar Fantasia 2027
            </ActionButton>

            <ActionButton
              intent="proceed"
              size="sm"
              className="mobile-menu-toggle"
              aria-label="Abrir menu de navegação"
              aria-expanded={drawerOpen}
              aria-controls="menu-movel"
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={20} aria-hidden="true" />
              <span>Menu</span>
            </ActionButton>
          </div>
        </div>

        <FestiveScrollProgress />
      </header>

      {seniorMode && (
        <div
          data-polarity="light"
          className="senior-comfort-bar"
          role="region"
          aria-label="Controles de leitura ampliada"
        >
          <div className="wrap senior-comfort-bar__inner">
            <p style={{ fontWeight: 700, fontSize: '0.9375rem' }}>
              Modo Leitura Ampliada ativado: textos maiores, botões amplos e sem animações.
            </p>
            <div className="senior-comfort-bar__actions">
              <ActionButton
                intent={highContrastLight ? 'confirm' : 'proceed'}
                size="sm"
                aria-pressed={highContrastLight}
                onClick={onToggleHighContrastLight}
              >
                <Sun size={16} aria-hidden="true" />
                {highContrastLight ? 'Fundo Claro: Ligado' : 'Ativar Fundo Claro'}
              </ActionButton>
              <ActionButton intent="cancel" size="sm" onClick={onToggleSeniorMode}>
                Desativar Texto Maior
              </ActionButton>
            </div>
          </div>
        </div>
      )}

      <AnimatePresence>
        {drawerOpen && (
          <m.div
            id="menu-movel"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menu principal"
            data-polarity={theme}
            className="mobile-drawer"
            tabIndex={-1}
            initial={shouldReduceMotion ? false : { opacity: 0, x: '100%' }}
            animate={{ opacity: 1, x: 0 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0, x: '100%' }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <div>
              <div className="mobile-drawer__head">
                <BrandCrest variant="compact" polarity={theme} />
                <ActionButton
                  intent="cancel"
                  size="sm"
                  aria-label="Fechar menu"
                  onClick={() => setDrawerOpen(false)}
                >
                  <X size={18} aria-hidden="true" />
                  <span>Fechar</span>
                </ActionButton>
              </div>

              <nav className="mobile-drawer__links" aria-label="Links do menu móvel">
                {NAV_LINKS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    className="mobile-drawer__link"
                    onClick={() => setDrawerOpen(false)}
                  >
                    <span>{item.label}</span>
                    <span className="t-eyebrow t-eyebrow--accent">→</span>
                  </a>
                ))}
              </nav>
            </div>

            <div
              className="ni-btn-stack-mobile"
              style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
            >
              <ActionButton
                intent="proceed"
                onClick={() => {
                  onToggleHighContrastLight();
                }}
              >
                <Sun size={18} aria-hidden="true" />
                {highContrastLight ? 'Desativar Fundo Claro' : 'Ativar Fundo Claro (Alto Contraste)'}
              </ActionButton>

              <ActionButton
                intent="purchase"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenCheckout();
                }}
              >
                Comprar Fantasia 2027
              </ActionButton>

              <ActionButton intent="cancel" onClick={() => setDrawerOpen(false)}>
                Fechar Menu
              </ActionButton>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </>
  );
}
