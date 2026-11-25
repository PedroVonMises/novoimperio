import { useCallback, useState } from 'react';
import { SiteHeader } from './components/layout/SiteHeader';
import { SiteFooter } from './components/layout/SiteFooter';
import { HeroSection } from './components/sections/HeroSection';
import { Enredo2027Section, type GalleryInspectItem } from './components/sections/Enredo2027Section';
import { AlasShowcaseSection } from './components/sections/AlasShowcaseSection';
import { OrquestraSection } from './components/sections/OrquestraSection';
import { HistoryTimelineSection } from './components/sections/HistoryTimelineSection';
import { QuadraCommunitySection } from './components/sections/QuadraCommunitySection';
import { EditorialNewsSection } from './components/sections/EditorialNewsSection';
import { CostumeLightbox } from './components/flows/CostumeLightbox';
import { CostumeCheckoutModal } from './components/flows/CostumeCheckoutModal';
import { QuadraRsvpModal } from './components/flows/QuadraRsvpModal';
import { NewsReaderDrawer } from './components/flows/NewsReaderDrawer';
import { WhatsAppFloat } from './components/ui/WhatsAppFloat';
import { useSeniorMode } from './hooks/useSeniorMode';
import { ALAS_2027, formatBrl, type AlaItem } from './data/alas';
import type { EditorialHighlight } from './data/news';

function alaToInspectItem(ala: AlaItem): GalleryInspectItem {
  return {
    id: ala.id,
    code: `${ala.code} · ${ala.category.toUpperCase()}`,
    title: `${ala.title} — ${formatBrl(ala.priceBrl)}`,
    subtitle: `${ala.chapter} · ${ala.pixAdvantage}`,
    image: ala.image,
    description: `${ala.description} Acabamento: ${ala.materials}`,
    detailNote: `${ala.quotaNote} · ${ala.sizeGuide}`,
    alaId: ala.id,
  };
}

export function App() {
  const {
    seniorMode,
    highContrastLight,
    toggleSeniorMode,
    toggleHighContrastLight,
  } = useSeniorMode();

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutAlaId, setCheckoutAlaId] = useState<string | undefined>(undefined);
  const [rsvpOpen, setRsvpOpen] = useState(false);

  const [lightboxItems, setLightboxItems] = useState<readonly GalleryInspectItem[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number>(-1);

  const [activeArticle, setActiveArticle] = useState<EditorialHighlight | null>(null);

  const openCheckout = useCallback((alaId?: string) => {
    setCheckoutAlaId(alaId);
    setCheckoutOpen(true);
  }, []);

  const handleInspectAla = useCallback((ala: AlaItem) => {
    const allAlaItems = ALAS_2027.map(alaToInspectItem);
    const idx = Math.max(0, ALAS_2027.findIndex((item) => item.id === ala.id));
    setLightboxItems(allAlaItems);
    setLightboxIndex(idx);
  }, []);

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
    <>
      <SiteHeader
        onOpenCheckout={() => openCheckout()}
        seniorMode={seniorMode}
        highContrastLight={highContrastLight}
        onToggleSeniorMode={toggleSeniorMode}
        onToggleHighContrastLight={toggleHighContrastLight}
      />

      <main id="conteudo-principal">
        <HeroSection onOpenRegistration={() => openCheckout()} />

        <Enredo2027Section
          onInspectArtwork={handleInspectSingle}
          onOpenRegistration={() => openCheckout()}
        />

        <AlasShowcaseSection
          onInspectAla={handleInspectAla}
          onReserveAla={(alaId) => openCheckout(alaId)}
        />

        <OrquestraSection onOpenRsvp={() => setRsvpOpen(true)} />

        <HistoryTimelineSection />

        <QuadraCommunitySection
          onOpenRsvp={() => setRsvpOpen(true)}
          onInspectPhoto={handleInspectSingle}
        />

        <EditorialNewsSection onSelectArticle={setActiveArticle} />
      </main>

      <SiteFooter
        onOpenRegistration={() => openCheckout()}
        onOpenRsvp={() => setRsvpOpen(true)}
      />

      {/* Persistent Large Accessible WhatsApp Button (Option A: #0E7A40 + Anti-Scam Assistance Sheet) */}
      <WhatsAppFloat suppressed={anyModalOpen} contextAlaId={checkoutAlaId} />

      <CostumeLightbox
        items={lightboxItems}
        currentIndex={lightboxIndex}
        onChangeIndex={setLightboxIndex}
        onClose={() => setLightboxIndex(-1)}
        onReserveAla={(alaId) => openCheckout(alaId)}
      />

      <CostumeCheckoutModal
        isOpen={checkoutOpen}
        initialAlaId={checkoutAlaId}
        onClose={() => setCheckoutOpen(false)}
      />

      <QuadraRsvpModal isOpen={rsvpOpen} onClose={() => setRsvpOpen(false)} />

      <NewsReaderDrawer
        article={activeArticle}
        onClose={() => setActiveArticle(null)}
        onTriggerAction={handleArticleAction}
      />
    </>
  );
}

export default App;
