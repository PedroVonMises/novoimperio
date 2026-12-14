import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { SiteHeader } from './components/layout/SiteHeader';
import { SiteFooter } from './components/layout/SiteFooter';
import { HeroSection } from './components/sections/HeroSection';
import { Enredo2027Section, type GalleryInspectItem } from './components/sections/Enredo2027Section';
import { AlasShowcaseSection } from './components/sections/AlasShowcaseSection';
import { FAQSection } from './components/sections/FAQSection';
import { HistoryTimelineSection } from './components/sections/HistoryTimelineSection';
import { QuadraCommunitySection } from './components/sections/QuadraCommunitySection';
import { EditorialNewsSection } from './components/sections/EditorialNewsSection';
import { WhatsAppFloat } from './components/ui/WhatsAppFloat';
import { BackToTopFloat } from './components/ui/BackToTopFloat';
import { FestiveMarquee, MotionProvider } from './components/ui/MotionPrimitives';
import { SkeletonScreen } from './components/ui/SkeletonScreen';
import { useSeniorMode } from './hooks/useSeniorMode';
import { ThemeProvider, useTheme } from './hooks/useThemeMode';
import { useLiveCatalogStock } from './hooks/useLiveCatalogStock';
import { ALAS_2027, formatBrl, type AlaItem } from './data/alas';
import type { EditorialHighlight } from './data/news';
import { getCheckoutSession, trackCheckoutEvent } from './utils/referral';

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
  const { alas, refreshStock } = useLiveCatalogStock();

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
  const [rsvpOpen, setRsvpOpen] = useState(false);

  const [lightboxItems, setLightboxItems] = useState<readonly GalleryInspectItem[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number>(-1);

  const [activeArticle, setActiveArticle] = useState<EditorialHighlight | null>(null);
  const pageViewSentRef = useRef(false);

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

    // InfinitePay redirect recovery: ?pedido=NI2027-XXXX
    const pedidoParam = params.get('pedido')?.trim();
    if (pedidoParam) {
      const session = getCheckoutSession(pedidoParam);
      window.history.replaceState(
        {},
        document.title,
        window.location.pathname + window.location.hash,
      );
      if (session) {
        setCheckoutAlaId(session.items?.[0]?.alaId);
        setCheckoutProtocol(pedidoParam);
        setCheckoutOpen(true);
      } else {
        document.getElementById('alas')?.scrollIntoView({ behavior: 'smooth' });
      }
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
    setCheckoutAlaId(alaId);
    setCheckoutOpen(true);
  }, []);

  // Leva o usuário para a seção Fantasias para ver as fantasias antes de
  // comprar/preencher os dados. A compra efetiva continua pelo botão de
  // reserva de cada fantasia (onReserveAla), que abre o checkout já com a ala.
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
    checkoutOpen || rsvpOpen || lightboxIndex >= 0 || Boolean(activeArticle);

  return (
    <MotionProvider>
      <SiteHeader
          onScrollToFantasias={scrollToFantasias}
          seniorMode={seniorMode}
          onToggleSeniorMode={toggleSeniorMode}
          onToggleTheme={handleToggleTheme}
        />

      <main id="conteudo-principal">
        <HeroSection onScrollToFantasias={scrollToFantasias} />

        <FestiveMarquee />

        <AlasShowcaseSection
          alas={alas}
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
      />

      {/* Persistent Large Accessible WhatsApp Button (Option A: #0E7A40 + Anti-Scam Assistance Sheet) */}
      <BackToTopFloat suppressed={anyModalOpen} />
      <WhatsAppFloat suppressed={anyModalOpen} contextAlaId={checkoutAlaId} />

      <SkeletonScreen />

      <Suspense fallback={null}>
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
            initialAlaId={checkoutAlaId}
            initialProtocol={checkoutProtocol}
            onStockChanged={() => {
              void refreshStock();
            }}
            onClose={() => {
              setCheckoutOpen(false);
              setCheckoutProtocol(undefined);
            }}
          />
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
