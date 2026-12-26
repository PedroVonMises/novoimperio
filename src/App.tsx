import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { SiteHeader } from './components/layout/SiteHeader';
import { SiteFooter } from './components/layout/SiteFooter';
import { HeroSection } from './components/sections/HeroSection';
import { Enredo2027Section, type GalleryInspectItem } from './components/sections/Enredo2027Section';
import { AlasShowcaseSection } from './components/sections/AlasShowcaseSection';
import { FAQSection } from './components/sections/FAQSection';
import { HistoryTimelineSection } from './components/sections/HistoryTimelineSection';
import { QuadraCommunitySection } from './components/sections/QuadraCommunitySection';
import { EditorialNewsSection } from './components/sections/EditorialNewsSection';
import { ActionButton } from './components/ui/ActionButton';
import {
  AMIGOS_WHATSAPP_INTEREST_MESSAGE,
  WhatsAppFloat,
  WhatsAppIcon,
} from './components/ui/WhatsAppFloat';
import { BackToTopFloat } from './components/ui/BackToTopFloat';
import { FestiveMarquee, MotionProvider } from './components/ui/MotionPrimitives';
import { LoadingSkeleton } from './components/ui/LoadingSkeleton';
import { useDialogFocusTrap } from './hooks/useDialogFocusTrap';
import { useSeniorMode } from './hooks/useSeniorMode';
import { ThemeProvider, useTheme } from './hooks/useThemeMode';
import { useLiveCatalogStock } from './hooks/useLiveCatalogStock';
import { applyChristmasPromoToAlas, useChristmasPromo } from './hooks/useChristmasPromo';
import { AMIGOS_MAGIC_ALA_ID, isAlaActive } from '../shared/costumeCatalog';
import { ALAS_2027, formatBrl, type AlaItem } from './data/alas';
import { buildWhatsAppUrl } from './data/placeholders';
import type { EditorialHighlight } from './data/news';
import {
  clearCheckoutSession,
  getCheckoutSession,
  listCheckoutSessions,
  trackCheckoutEvent,
} from './utils/referral';

interface SiteNotice {
  eyebrow: string;
  title: string;
  message: string;
  whatsAppLabel: string;
  whatsAppMessage: string;
}

function magicLinkNotice(message: string): SiteNotice {
  return {
    eyebrow: 'ACESSO EXCLUSIVO · ALA AMIGOS DO IMPÉRIO',
    title: 'Link exclusivo indisponível',
    message,
    whatsAppLabel: 'Solicitar link no WhatsApp oficial',
    whatsAppMessage: AMIGOS_WHATSAPP_INTEREST_MESSAGE,
  };
}

function orderNotFoundNotice(pedidoParam: string): SiteNotice {
  // O parâmetro vem da URL: só repete o que tem formato de protocolo
  const protocol = /^NI2027-[A-Z0-9]{4,20}$/.test(pedidoParam) ? pedidoParam : undefined;
  return {
    eyebrow: protocol ? `PEDIDO ${protocol}` : 'MEU PEDIDO',
    title: 'Pedido não encontrado neste aparelho',
    message:
      'O comprovante fica guardado no aparelho e no navegador usados na compra. Abra o site por lá e toque em "Meu comprovante", no fim da página. Se não conseguir, nossa equipe localiza o pedido pelo WhatsApp.',
    whatsAppLabel: 'Falar no WhatsApp oficial',
    whatsAppMessage: protocol
      ? `Olá, Novo Império! Preciso consultar o comprovante do pedido ${protocol}.`
      : 'Olá, Novo Império! Preciso consultar o comprovante do meu pedido.',
  };
}

function allowDemoMagicFallback(): boolean {
  const env = (
    import.meta as unknown as { env?: { PROD?: boolean; VITE_ALLOW_DEMO_CHECKOUT?: string } }
  ).env;
  return !env?.PROD || env?.VITE_ALLOW_DEMO_CHECKOUT === 'true';
}

const CostumeLightbox = lazy(() =>
  import('./components/flows/CostumeLightbox').then((m) => ({ default: m.CostumeLightbox })),
);
const CostumeCheckoutModal = lazy(() =>
  import('./components/flows/CostumeCheckoutModal').then((m) => ({
    default: m.CostumeCheckoutModal,
  })),
);
const QuadraRsvpModal = lazy(() =>
  import('./components/flows/QuadraRsvpModal').then((m) => ({ default: m.QuadraRsvpModal })),
);
const NewsReaderDrawer = lazy(() =>
  import('./components/flows/NewsReaderDrawer').then((m) => ({ default: m.NewsReaderDrawer })),
);

function alaToInspectItem(ala: AlaItem): GalleryInspectItem {
  return {
    id: ala.id,
    code: `${ala.code} · ${ala.category.toUpperCase()}`,
    title: `${ala.title} - ${formatBrl(ala.priceBrl)}`,
    subtitle: `${ala.chapter} · ${ala.pixAdvantage}`,
    image: ala.image,
    documentaryImage: ala.documentaryImage,
    gallery: ala.gallery,
    description: `${ala.description} Acabamento: ${ala.materials}`,
    detailNote: ala.code,
    alaId: ala.id,
  };
}

function AppContent() {
  const {
    seniorMode,
    highContrastLight,
    toggleSeniorMode,
    toggleHighContrastLight,
  } = useSeniorMode();
  const { theme, setTheme, toggleTheme } = useTheme();
  const { alas: liveAlas, refreshStock } = useLiveCatalogStock();
  const christmasPromo = useChristmasPromo();
  const alas = useMemo(
    () => applyChristmasPromoToAlas(liveAlas, christmasPromo.isActive),
    [liveAlas, christmasPromo.isActive],
  );

  // Mutual exclusion: dark theme and high-contrast senior light cannot coexist.
  useEffect(() => {
    if (highContrastLight && theme === 'dark') {
      setTheme('light');
    }
  }, [highContrastLight, theme, setTheme]);

  const handleToggleTheme = useCallback(() => {
    if (theme === 'light' && highContrastLight) {
      toggleHighContrastLight();
    }
    toggleTheme();
  }, [theme, highContrastLight, toggleHighContrastLight, toggleTheme]);

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutAlaId, setCheckoutAlaId] = useState<string | undefined>(undefined);
  const [checkoutProtocol, setCheckoutProtocol] = useState<string | undefined>(undefined);
  const [checkoutMagicToken, setCheckoutMagicToken] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<SiteNotice | null>(null);
  const [savedOrders, setSavedOrders] = useState(listCheckoutSessions);
  const [rsvpOpen, setRsvpOpen] = useState(false);

  const [lightboxItems, setLightboxItems] = useState<readonly GalleryInspectItem[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number>(-1);

  const [activeArticle, setActiveArticle] = useState<EditorialHighlight | null>(null);
  const pageViewSentRef = useRef(false);
  const magicLinkHandledRef = useRef(false);
  const noticeRef = useDialogFocusTrap(Boolean(notice), () => setNotice(null));

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref')?.trim();
    if (ref) {
      try {
        window.sessionStorage.setItem('ni_referral_code', ref);
      } catch {
        // Ignore storage restrictions in private browsing modes
      }
    }

    if (!pageViewSentRef.current) {
      pageViewSentRef.current = true;
      trackCheckoutEvent('page_view');
    }

    // Retorno do pagamento ou link do comprovante: ?pedido=NI2027-XXXX
    const pedidoParam = params.get('pedido')?.trim();
    if (pedidoParam) {
      const session = getCheckoutSession(pedidoParam);
      window.history.replaceState(
        {},
        document.title,
        window.location.pathname + window.location.hash,
      );
      if (session) {
        setCheckoutProtocol(pedidoParam);
        setCheckoutOpen(true);
      } else {
        setNotice(orderNotFoundNotice(pedidoParam));
      }
    }

    // Exclusive Magic Link for Ala Amigos do Império: ?acesso=<TOKEN> or /amigos-do-imperio?acesso=<TOKEN>
    const acessoParam = params.get('acesso')?.trim();
    const isAmigosPath = window.location.pathname.replace(/\/+$/, '') === '/amigos-do-imperio';
    const amigosMagicActive = isAlaActive(AMIGOS_MAGIC_ALA_ID);

    if (acessoParam && !magicLinkHandledRef.current) {
      magicLinkHandledRef.current = true;
      window.history.replaceState({}, document.title, '/' + window.location.hash);

      if (!amigosMagicActive) {
        setNotice(
          magicLinkNotice(
            'Os links exclusivos da Ala Amigos do Império estão pausados no momento. Novas compras pelo site (Pix e Cartão) estão temporariamente indisponíveis — fale com nossa equipe no WhatsApp oficial.',
          ),
        );
        return;
      }

      void (async () => {
        try {
          const response = await fetch('/api/checkout/magic-access', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-magic-token': acessoParam,
            },
            body: '{}',
          });

          if (response.ok) {
            const data = (await response.json()) as { ok?: boolean; alaId?: string };
            setCheckoutProtocol(undefined);
            setCheckoutMagicToken(acessoParam);
            setCheckoutAlaId(data.alaId || AMIGOS_MAGIC_ALA_ID);
            setCheckoutOpen(true);
            return;
          }

          if (
            response.status === 404 &&
            amigosMagicActive &&
            allowDemoMagicFallback() &&
            acessoParam.length >= 8
          ) {
            setCheckoutProtocol(undefined);
            setCheckoutMagicToken(acessoParam);
            setCheckoutAlaId(AMIGOS_MAGIC_ALA_ID);
            setCheckoutOpen(true);
            return;
          }

          let errorMessage =
            'Este link exclusivo da Ala Amigos do Império é inválido ou foi renovado. Solicite o link oficial com nossa equipe no WhatsApp.';
          try {
            const errBody = (await response.json()) as { error?: string };
            if (typeof errBody?.error === 'string' && errBody.error.trim().length > 0) {
              errorMessage = errBody.error;
            }
          } catch {
            // Non-JSON error body
          }
          setNotice(magicLinkNotice(errorMessage));
        } catch {
          if (amigosMagicActive && allowDemoMagicFallback() && acessoParam.length >= 8) {
            setCheckoutProtocol(undefined);
            setCheckoutMagicToken(acessoParam);
            setCheckoutAlaId(AMIGOS_MAGIC_ALA_ID);
            setCheckoutOpen(true);
            return;
          }
          setNotice(
            magicLinkNotice(
              'Não foi possível validar seu link exclusivo agora. Verifique sua conexão ou fale com nossa equipe no WhatsApp oficial.',
            ),
          );
        }
      })();
      return;
    }

    if (isAmigosPath && !acessoParam && !pedidoParam && !magicLinkHandledRef.current) {
      magicLinkHandledRef.current = true;
      window.history.replaceState({}, document.title, '/' + window.location.hash);
      setNotice(
        magicLinkNotice(
          amigosMagicActive
            ? 'A Ala Amigos do Império está disponível exclusivamente por link enviado pela equipe oficial da Novo Império no WhatsApp.'
            : 'Os links exclusivos da Ala Amigos do Império estão pausados no momento. Novas compras pelo site (Pix e Cartão) estão temporariamente indisponíveis — fale com nossa equipe no WhatsApp oficial.',
        ),
      );
      return;
    }

    const alaParam = params.get('ala')?.trim();
    if (alaParam) {
      const matchedAla = ALAS_2027.find((item) => item.id === alaParam);
      if (matchedAla) {
        setCheckoutAlaId(matchedAla.id);
        if (params.get('checkout') === '1') {
          setCheckoutOpen(true);
        } else {
          document.getElementById('alas')?.scrollIntoView({ behavior: 'smooth' });
        }
      }
    }
  }, []);

  const openCheckout = useCallback((alaId?: string) => {
    setCheckoutProtocol(undefined);
    setCheckoutMagicToken(undefined);
    setCheckoutAlaId(alaId);
    setCheckoutOpen(true);
  }, []);

  const openSavedOrder = useCallback((protocol: string) => {
    setCheckoutMagicToken(undefined);
    setCheckoutAlaId(undefined);
    setCheckoutProtocol(protocol);
    setCheckoutOpen(true);
  }, []);

  const removeSavedOrder = useCallback((protocol: string) => {
    clearCheckoutSession(protocol);
    setSavedOrders(listCheckoutSessions());
  }, []);

  // Leva o usuário para a seção Fantasias para ver as fantasias antes de
  // comprar/preencher os dados. A compra efetiva continua pelo botão de
  // compra de cada fantasia (onReserveAla), que abre o checkout já com a ala.
  const scrollToFantasias = useCallback(() => {
    document.getElementById('alas')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const handleInspectAla = useCallback(
    (ala: AlaItem) => {
      trackCheckoutEvent('ala_detail_view', { alaId: ala.id, alaCode: ala.code });
      const allAlaItems = alas.map(alaToInspectItem);
      const idx = Math.max(0, alas.findIndex((item) => item.id === ala.id));
      setLightboxItems(allAlaItems);
      setLightboxIndex(idx);
    },
    [alas],
  );

  const handleInspectSingle = useCallback((item: GalleryInspectItem) => {
    setLightboxItems([item]);
    setLightboxIndex(0);
  }, []);

  const handleArticleAction = useCallback(
    (action: EditorialHighlight['ctaAction']) => {
      if (action === 'register-ala') {
        openCheckout();
      } else if (action === 'rsvp-quadra') {
        setRsvpOpen(true);
      } else {
        document.getElementById('enredo-2027')?.scrollIntoView({ behavior: 'smooth' });
      }
    },
    [openCheckout],
  );

  const anyModalOpen =
    checkoutOpen ||
    rsvpOpen ||
    lightboxIndex >= 0 ||
    Boolean(activeArticle) ||
    Boolean(notice);

  return (
    <MotionProvider>
      <SiteHeader
          onScrollToFantasias={scrollToFantasias}
          seniorMode={seniorMode}
          onToggleSeniorMode={toggleSeniorMode}
          onToggleTheme={handleToggleTheme}
        />

      <main id="conteudo-principal">
        <HeroSection
          onScrollToFantasias={scrollToFantasias}
          christmasPromo={christmasPromo}
        />

        <FestiveMarquee />

        <AlasShowcaseSection
          alas={alas}
          christmasPromo={christmasPromo}
          onInspectAla={handleInspectAla}
          onReserveAla={(alaId) => openCheckout(alaId)}
        />

        <Enredo2027Section
          onInspectArtwork={handleInspectSingle}
          onOpenRegistration={() => openCheckout()}
        />

        <HistoryTimelineSection />

        <QuadraCommunitySection onInspectPhoto={handleInspectSingle} />

        <FAQSection />

        <EditorialNewsSection onSelectArticle={setActiveArticle} />
      </main>

      <SiteFooter
        onScrollToFantasias={scrollToFantasias}
        onOpenRsvp={() => setRsvpOpen(true)}
        savedOrders={savedOrders}
        onOpenSavedOrder={openSavedOrder}
        onRemoveSavedOrder={removeSavedOrder}
      />

      {/* Persistent Large Accessible WhatsApp Button (Option A: #0E7A40 + Anti-Scam Assistance Sheet) */}
      <BackToTopFloat suppressed={anyModalOpen} />
      <WhatsAppFloat suppressed={anyModalOpen} />

      <Suspense fallback={<LoadingSkeleton overlay label="Abrindo" />}>
        {lightboxIndex >= 0 && (
          <CostumeLightbox
            alas={alas}
            items={lightboxItems}
            currentIndex={lightboxIndex}
            onChangeIndex={setLightboxIndex}
            onClose={() => setLightboxIndex(-1)}
            onReserveAla={(alaId) => openCheckout(alaId)}
          />
        )}

        {checkoutOpen && (
          <CostumeCheckoutModal
            isOpen={checkoutOpen}
            alas={alas}
            christmasPromo={christmasPromo}
            initialAlaId={checkoutAlaId}
            initialProtocol={checkoutProtocol}
            magicAccessToken={checkoutMagicToken}
            onStockChanged={() => {
              void refreshStock();
            }}
            onClose={() => {
              setCheckoutOpen(false);
              setCheckoutProtocol(undefined);
              setCheckoutMagicToken(undefined);
              setSavedOrders(listCheckoutSessions());
            }}
          />
        )}

        {notice && (
          <div
            className="ni-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) setNotice(null);
            }}
          >
            <div
              ref={noticeRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="site-notice-title"
              data-polarity="light"
              className="ni-modal ni-modal--light"
              style={{ maxWidth: '520px' }}
              tabIndex={-1}
            >
              <div className="ni-modal__head">
                <div>
                  <p className="t-eyebrow t-eyebrow--accent">
                    {notice.eyebrow}
                  </p>
                  <h2 id="site-notice-title" className="t-h3" style={{ marginTop: '4px' }}>
                    {notice.title}
                  </h2>
                </div>
                <ActionButton
                  intent="cancel"
                  size="sm"
                  aria-label="Fechar aviso"
                  onClick={() => setNotice(null)}
                >
                  <X size={18} aria-hidden="true" />
                  <span>Fechar</span>
                </ActionButton>
              </div>
              <div className="ni-modal__body">
                <p style={{ lineHeight: 1.6 }}>{notice.message}</p>
              </div>
              <div className="ni-modal__foot">
                <ActionButton intent="cancel" onClick={() => setNotice(null)}>
                  Fechar
                </ActionButton>
                <a
                  href={buildWhatsAppUrl(notice.whatsAppMessage)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ni-btn ni-btn--confirm"
                >
                  <WhatsAppIcon className="wa-float__icon" />
                  <span>{notice.whatsAppLabel}</span>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        )}

        {rsvpOpen && <QuadraRsvpModal isOpen={rsvpOpen} onClose={() => setRsvpOpen(false)} />}

        {activeArticle && (
          <NewsReaderDrawer
            article={activeArticle}
            onClose={() => setActiveArticle(null)}
            onTriggerAction={handleArticleAction}
          />
        )}
      </Suspense>
    </MotionProvider>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

export default App;
