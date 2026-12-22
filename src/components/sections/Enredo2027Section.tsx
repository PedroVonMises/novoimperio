import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Maximize2, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { SectionShell } from '../ui/SectionShell';
import { ActionButton } from '../ui/ActionButton';
import { ScrollReveal } from '../ui/MotionPrimitives';
import type { AlaGalleryImage } from '../../data/alas';
import { ENREDO_2027 } from '../../data/heritage';
import { SAMBA_ENREDO_2027, SAMBA_ACK_TIME } from '../../data/samba-enredo';
import '../../styles/samba-player.css';

export interface GalleryInspectItem {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  image: string;
  documentaryImage?: string;
  gallery?: readonly AlaGalleryImage[];
  description: string;
  detailNote: string;
  alaId?: string;
}

function formatTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const m = Math.floor(clamped / 60);
  const s = Math.floor(clamped % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function EnredoAudioDeck() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const activeLineRef = useRef<HTMLDivElement>(null);
  const refrainRef = useRef<HTMLQuoteElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  const [volumeHover, setVolumeHover] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused || audio.ended) {
      const promise = audio.play();
      if (promise !== undefined) {
        promise
          .then(() => setIsPlaying(true))
          .catch((err) => {
            setIsPlaying(false);
            setLoadError(
              'Não foi possível iniciar a reprodução. Toque novamente no botão.',
            );
            console.error('Erro ao reproduzir áudio:', err);
          });
      } else {
        setIsPlaying(true);
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, []);

  const toggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !audio.muted;
  }, []);

  const setVolumeHandler = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const audio = audioRef.current;
      if (!audio) return;
      const value = Number(event.target.value);
      setVolume(value);
      audio.volume = value;
      audio.muted = value === 0;
    },
    [],
  );

  const seek = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const audio = audioRef.current;
      if (!audio) return;
      const value = Number(event.target.value);
      audio.currentTime = value;
      setCurrentTime(value);
    },
    [],
  );

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => {
      const t = audio.currentTime;
      setCurrentTime(t);
      let idx: number | null = null;
      for (let i = SAMBA_ENREDO_2027.length - 1; i >= 0; i--) {
        if (t >= SAMBA_ENREDO_2027[i].t) {
          idx = i;
          break;
        }
      }
      setActiveIndex(idx);
    };
    const onMeta = () => setDuration(audio.duration);
    const onPlay = () => {
      setIsPlaying(true);
      setLoadError(null);
    };
    const onPause = () => setIsPlaying(false);
    const onEnded = () => setIsPlaying(false);
    const onError = () => {
      setLoadError(
        'Não foi possível carregar o arquivo de áudio. Verifique se o arquivo existe.',
      );
    };
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, []);

  // Rolagem da linha ativa da letra, SEM nunca deslocar a página do usuário.
  //
  // RAIZ DO PROBLEMA (redirecionamento indesejado): o efeito anterior chamava
  // line.scrollIntoView() a cada troca de frase no timeupdate do áudio. Como o
  // .samba-deck tem overflow:hidden (não é um contêiner de rolagem), a rolagem
  // subia até o documento e saltava a página direto para a seção Enredo 2027 a
  // cada frase, impedindo o visitante de navegar livremente enquanto o samba toca.
  //
  // CORREÇÃO: rola apenas dentro de um contêiner de overflow interno ao deck.
  // Se nenhum existir (o deck não é rolável), não move a página. O destaque
  // visual da frase ativa (samba-deck__phrase--active) continua funcionando.
  useEffect(() => {
    const line = activeLineRef.current;
    if (!line) return;
    const shouldReduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let scrollable: HTMLElement | null = line.parentElement;
    while (scrollable && scrollable !== document.documentElement) {
      const style = getComputedStyle(scrollable);
      const isScrollContainer =
        (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        scrollable.scrollHeight > scrollable.clientHeight;
      if (isScrollContainer) {
        line.scrollIntoView({ behavior: shouldReduceMotion ? 'auto' : 'smooth', block: 'center' });
        return;
      }
      scrollable = scrollable.parentElement;
    }
  }, [activeIndex]);

  // Ajusta o font-size do refrain para que a frase ativa nunca quebre linha.
  useEffect(() => {
    const el = refrainRef.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = '';
      let size = parseFloat(getComputedStyle(el).fontSize);
      const minSize = 10;
      while (el.scrollWidth > el.clientWidth && size > minSize) {
        size -= 1;
        el.style.fontSize = size + 'px';
      }
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [activeIndex, currentTime]);

  const isMuted = audioRef.current?.muted || volume === 0;

  return (
    <section
      className={[
        'samba-deck',
        isPlaying ? 'samba-deck--playing' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label="Samba-Enredo Oficial 2027"
    >
      <div className="samba-deck__topbar">
        <span className="samba-deck__kicker">SAMBA-ENREDO OFICIAL 2027</span>

        <span className={`samba-deck__tempo${isPlaying ? ' samba-deck__tempo--live' : ''}`}>
          <span className="samba-deck__meter" aria-hidden="true">
            <span className="samba-deck__meter-bar" />
            <span className="samba-deck__meter-bar" />
            <span className="samba-deck__meter-bar" />
            <span className="samba-deck__meter-bar" />
          </span>
          140 BPM · {isPlaying ? 'Ao vivo' : 'Pronto'}
        </span>
      </div>

      <div className="samba-deck__stage">
        <div className="samba-deck__editorial">
          <blockquote ref={refrainRef} className="samba-deck__refrain" aria-live="off">
            <span className="samba-deck__quote open" aria-hidden="true">“</span>
            {currentTime < (SAMBA_ENREDO_2027[0]?.t ?? 57) ? (
              <span className="samba-deck__phrase samba-deck__phrase--active" aria-live="polite">
                Introdução
              </span>
            ) : currentTime >= SAMBA_ACK_TIME ? (
              <span className="samba-deck__phrase samba-deck__phrase--active" aria-live="polite">
                [Agradecimento]
              </span>
            ) : SAMBA_ENREDO_2027.map((line, i) => {
              const isActive = activeIndex === i;
              return (
                <span
                  key={i}
                  className={`samba-deck__phrase${
                    isActive ? ' samba-deck__phrase--active' : ''
                  }`}
                  ref={isActive ? activeLineRef : undefined}
                  aria-live={isActive ? 'polite' : 'off'}
                  aria-hidden={!isActive}
                  style={{ display: isActive ? 'inline-block' : 'none' }}
                >
                  {line.text}
                </span>
              );
            })}
            <span className="samba-deck__quote close" aria-hidden="true">”</span>
          </blockquote>

          <div className="samba-deck__credits">
            <p>
              <strong>Intérprete Oficial:</strong> {ENREDO_2027.interpreter}
            </p>
            <p>
              <strong>Compositores:</strong> {ENREDO_2027.composers}
            </p>
          </div>
        </div>

        <button
          type="button"
          className="samba-deck__disc-btn"
          onClick={togglePlay}
          aria-pressed={isPlaying}
          aria-label={
            isPlaying
              ? 'Pausar Samba-Enredo Oficial 2027'
              : 'Ouvir Samba-Enredo Oficial 2027'
          }
        >
          <span className="samba-deck__disc" aria-hidden="true">
            <span className="samba-deck__disc-grooves" />
            <span className="samba-deck__disc-label">
              <img src="/assets/brand/logo-real.png" alt="" />
            </span>
          </span>
        </button>
      </div>

      <div className="samba-deck__console">
        <audio
          ref={audioRef}
          src="/assets/audio/samba-enredo-2027.mp3"
          preload="metadata"
          aria-label="Samba-Enredo 2027"
        />

        {loadError && (
          <div className="samba-deck__error" role="alert" aria-live="polite">
            {loadError}
          </div>
        )}

        <button
          type="button"
          className="samba-deck__play-btn"
          aria-pressed={isPlaying}
          aria-label={isPlaying ? 'Pausar música' : 'Tocar música'}
          onClick={togglePlay}
        >
          {isPlaying ? (
            <>
              <Pause size={17} strokeWidth={2} aria-hidden="true" />
              <span>Pausar</span>
            </>
          ) : (
            <>
              <Play size={17} strokeWidth={2} aria-hidden="true" />
              <span>Ouvir Samba</span>
            </>
          )}
        </button>

        <div className="samba-deck__scrubber">
          <div className="samba-deck__scrubber-meta">
            <span>Letra sincronizada com o áudio</span>
            <span className="samba-deck__clock">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>
          <div className="samba-deck__track-box">
            <input
              type="range"
              className="samba-deck__range"
              min={0}
              max={duration > 0 ? duration : 100}
              step={1}
              value={currentTime}
              aria-label="Barra de progresso da música"
              onChange={seek}
            />
            <div className="samba-deck__track-rail" aria-hidden="true">
              <div
                className="samba-deck__track-fill"
                style={{
                  '--samba-progress': `${duration > 0 ? (currentTime / duration) * 100 : 0}%`,
                } as CSSProperties}
              />
            </div>
          </div>
        </div>

        {/* Volume bar expansível (substitui o botão de mudo fixo).
             Mostra apenas o ícone por padrão; expande ao passar o mouse ou tocar. */}
        <div
          className="samba-deck__volume-wrap"
          tabIndex={0}
          onMouseEnter={() => setVolumeHover(true)}
          onMouseLeave={() => setVolumeHover(false)}
          onFocus={() => setVolumeHover(true)}
          onBlur={() => setVolumeHover(false)}
          onTouchStart={() => setVolumeHover(true)}
        >
          <button
            type="button"
            className="samba-deck__volume-icon"
            aria-pressed={isMuted}
            aria-label={isMuted ? 'Ativar som' : 'Silenciar'}
            onClick={toggleMute}
          >
            {isMuted ? (
              <VolumeX size={16} strokeWidth={1.85} aria-hidden="true" />
            ) : (
              <Volume2 size={16} strokeWidth={1.85} aria-hidden="true" />
            )}
          </button>
          {volumeHover && (
            <input
              type="range"
              className="samba-deck__volume-bar"
              min={0}
              max={1}
              step={0.1}
              value={volume}
              aria-label="Volume"
              onChange={setVolumeHandler}
            />
          )}
        </div>
      </div>
    </section>
  );
}

interface Enredo2027SectionProps {
  onInspectArtwork: (item: GalleryInspectItem) => void;
  onOpenRegistration: () => void;
}

export function Enredo2027Section({
  onInspectArtwork,
  onOpenRegistration,
}: Enredo2027SectionProps) {
  const keyArtItem: GalleryInspectItem = {
    id: 'enredo-keyart-2027',
    code: 'ARTE OFICIAL · 2027',
    title: ENREDO_2027.title,
    subtitle: `Carnavalesco ${ENREDO_2027.carnavalesco} · 70 Anos de Novo Império`,
    image: '/assets/official/enredo-2027-keyart.webp',
    description: ENREDO_2027.fullSynopsis,
    detailNote: `${ENREDO_2027.paradeSlot} · ${ENREDO_2027.paradeDate} · ${ENREDO_2027.venue}.`,
  };

  return (
    <SectionShell id="enredo-2027" ariaLabelledBy="enredo-heading">
      <div className="enredo-grid">
        <ScrollReveal className="enredo-plate">
          <div className="media-frame media-frame--zoom enredo-plate__frame">
            <img
              src="/assets/official/enredo-2027-keyart.webp"
              srcSet="/assets/official/enredo-2027-keyart-sm.webp 580w, /assets/official/enredo-2027-keyart.webp 860w"
              sizes="(max-width: 1023px) 92vw, 42vw"
              alt="Arte oficial do enredo Carnaval 2027 O Império da Arte Desce o Morro da A.C.S.E.G.R.E.S. Novo Império"
              width={860}
              height={1075}
              loading="lazy"
              decoding="async"
            />
          </div>
          <ActionButton
            intent="proceed"
            size="sm"
            onClick={() => onInspectArtwork(keyArtItem)}
          >
            <Maximize2 size={16} aria-hidden="true" />
            Ampliar Arte Oficial 2027
          </ActionButton>
        </ScrollReveal>

        <ScrollReveal delay={0.08} className="enredo-body">
          <div className="enredo-body__header">
            <h2 id="enredo-heading" className="t-h2">
              A arte que nasce nos becos e coroa a avenida.
            </h2>
            <p className="t-lead muted">{ENREDO_2027.leadSynopsis}</p>
            <p>{ENREDO_2027.fullSynopsis}</p>
          </div>

          <dl className="enredo-meta-row">
            <div>
              <dt className="t-eyebrow muted">CARNAVALESCO</dt>
              <dd className="t-h3" style={{ marginTop: '4px' }}>
                {ENREDO_2027.carnavalesco}
              </dd>
            </div>
            <div>
              <dt className="t-eyebrow muted">ORDEM DE DESFILE</dt>
              <dd className="t-h3" style={{ marginTop: '4px' }}>
                {ENREDO_2027.paradeDate}
              </dd>
              <dd className="muted" style={{ fontSize: '0.875rem', margin: '2px 0 0' }}>
                {ENREDO_2027.paradeSlot} · {ENREDO_2027.venue}
              </dd>
            </div>
          </dl>

          <EnredoAudioDeck />

          <div className="media-frame enredo-cinema-frame">
            <img
              src="/assets/cinema/enredo-escadaria-cinema.webp"
              srcSet="/assets/cinema/enredo-escadaria-cinema-sm.webp 640w, /assets/cinema/enredo-escadaria-cinema.webp 1200w"
              sizes="(max-width: 1023px) 92vw, 56vw"
              alt="Escadaria noturna de morro em Vitória pintada com mural artístico e névoa azul e rosa"
              width={1200}
              height={675}
              loading="lazy"
              decoding="async"
              style={{ objectPosition: '50% 45%' }}
            />
          </div>

          <div>
            <ActionButton intent="purchase" onClick={onOpenRegistration}>
              Comprar Fantasia 2027
            </ActionButton>
          </div>
        </ScrollReveal>
      </div>
    </SectionShell>
  );
}
