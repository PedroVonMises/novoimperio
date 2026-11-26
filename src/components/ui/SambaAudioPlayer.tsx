import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { ENREDO_2027 } from '../../data/heritage';
import '../../styles/samba-player.css';

interface SambaAudioPlayerProps {
  interpreter?: string;
  composers?: string;
}

const CYCLE_SECONDS = 24;
const TEMPO_BPM = 140;
const STEPS_PER_BEAT = 4; // 16th-note resolution
const STEP_DURATION_SEC = 60 / TEMPO_BPM / STEPS_PER_BEAT;
const PATTERN_STEPS = 16;

// Classic 2/4 samba cadence layers across a 16-step pattern
const CAIXA_ACCENTS = new Set([0, 3, 6, 8, 11, 14]);
const CAIXA_GHOSTS = new Set([2, 5, 7, 10, 13, 15]);
const TAMBORIM_STEPS = new Set([0, 2, 4, 7, 9, 11, 13, 14]);

const REFRAIN_DISPLAY = ['Ser Imperiano', 'é minha', 'religião!'] as const;

const CADENCE_CUES = [
  'Surdo de marcação O.C.P.',
  'Repique e caixa na avenida',
  'Virada de tamborim',
  'Refrão da Família Imperiana',
] as const;

function formatClock(seconds: number): string {
  const clamped = Math.max(0, Math.min(CYCLE_SECONDS, Math.floor(seconds)));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function createNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const bufferSize = Math.floor(ctx.sampleRate * 0.12);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function triggerSurdo(
  ctx: AudioContext,
  masterGain: GainNode,
  time: number,
  openBoom: boolean,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';

  if (openBoom) {
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(52, time + 0.16);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.85, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);
  } else {
    osc.frequency.setValueAtTime(104, time);
    osc.frequency.exponentialRampToValueAtTime(64, time + 0.09);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.48, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
  }

  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(time);
  osc.stop(time + 0.26);
}

function triggerCaixa(
  ctx: AudioContext,
  masterGain: GainNode,
  noiseBuffer: AudioBuffer,
  time: number,
  accent: boolean,
): void {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(accent ? 2400 : 2000, time);
  filter.Q.setValueAtTime(1.4, time);

  const gain = ctx.createGain();
  const peak = accent ? 0.32 : 0.12;
  const decay = accent ? 0.085 : 0.045;
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(peak, time + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  source.start(time);
  source.stop(time + decay + 0.01);
}

function triggerTamborim(
  ctx: AudioContext,
  masterGain: GainNode,
  time: number,
  accent: boolean,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(accent ? 920 : 810, time);
  osc.frequency.exponentialRampToValueAtTime(620, time + 0.045);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(accent ? 0.24 : 0.15, time + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.055);

  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(time);
  osc.stop(time + 0.065);
}

export function SambaAudioPlayer({
  interpreter = ENREDO_2027.interpreter,
  composers = ENREDO_2027.composers,
}: SambaAudioPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const noiseBufferRef = useRef<AudioBuffer | null>(null);
  const schedulerIdRef = useRef<number | null>(null);
  const uiTimerIdRef = useRef<number | null>(null);
  const nextNoteTimeRef = useRef<number>(0);
  const currentStepRef = useRef<number>(0);
  const elapsedRef = useRef<number>(0);
  const lastTickMsRef = useRef<number>(0);
  const mutedRef = useRef<boolean>(false);

  const stopTimers = useCallback(() => {
    if (schedulerIdRef.current !== null) {
      window.clearInterval(schedulerIdRef.current);
      schedulerIdRef.current = null;
    }
    if (uiTimerIdRef.current !== null) {
      window.clearInterval(uiTimerIdRef.current);
      uiTimerIdRef.current = null;
    }
  }, []);

  const ensureAudioGraph = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;

    const win = window as Window & { webkitAudioContext?: typeof AudioContext };
    const AudioCtx = window.AudioContext ?? win.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!audioCtxRef.current) {
      try {
        const ctx = new AudioCtx();
        const master = ctx.createGain();
        master.gain.value = mutedRef.current ? 0 : 0.55;
        master.connect(ctx.destination);

        audioCtxRef.current = ctx;
        masterGainRef.current = master;
        noiseBufferRef.current = createNoiseBuffer(ctx);
      } catch {
        return null;
      }
    }

    return audioCtxRef.current;
  }, []);

  const scheduleStep = useCallback((step: number, time: number) => {
    const ctx = audioCtxRef.current;
    const master = masterGainRef.current;
    const noiseBuffer = noiseBufferRef.current;
    if (!ctx || !master || !noiseBuffer) return;

    // Surdo 1 (beat 1 / beat 3 muted) and Surdo 2 (beat 2 / beat 4 deep open boom)
    if (step === 0 || step === 8) {
      triggerSurdo(ctx, master, time, false);
    } else if (step === 4 || step === 12) {
      triggerSurdo(ctx, master, time, true);
    }

    if (CAIXA_ACCENTS.has(step)) {
      triggerCaixa(ctx, master, noiseBuffer, time, true);
    } else if (CAIXA_GHOSTS.has(step)) {
      triggerCaixa(ctx, master, noiseBuffer, time, false);
    }

    if (TAMBORIM_STEPS.has(step)) {
      triggerTamborim(ctx, master, time, step === 0 || step === 7 || step === 14);
    }
  }, []);

  const pausePlayback = useCallback(() => {
    stopTimers();
    setIsPlaying(false);

    const ctx = audioCtxRef.current;
    const master = masterGainRef.current;
    if (ctx && master && ctx.state === 'running') {
      try {
        master.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
        void ctx.suspend();
      } catch {
        // Ignore browser audio state errors on pause
      }
    }
  }, [stopTimers]);

  const startPlayback = useCallback(() => {
    const ctx = ensureAudioGraph();
    if (ctx) {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      if (masterGainRef.current) {
        masterGainRef.current.gain.setTargetAtTime(
          mutedRef.current ? 0 : 0.55,
          ctx.currentTime,
          0.02,
        );
      }
      nextNoteTimeRef.current = ctx.currentTime + 0.03;

      schedulerIdRef.current = window.setInterval(() => {
        const activeCtx = audioCtxRef.current;
        if (!activeCtx || activeCtx.state !== 'running') return;

        while (nextNoteTimeRef.current < activeCtx.currentTime + 0.12) {
          const step = currentStepRef.current;
          scheduleStep(step, nextNoteTimeRef.current);
          nextNoteTimeRef.current += STEP_DURATION_SEC;
          currentStepRef.current = (step + 1) % PATTERN_STEPS;
          setStepIndex(currentStepRef.current);
        }
      }, 25);
    }

    lastTickMsRef.current = performance.now();
    uiTimerIdRef.current = window.setInterval(() => {
      const now = performance.now();
      const deltaSec = (now - lastTickMsRef.current) / 1000;
      lastTickMsRef.current = now;

      const nextElapsed = (elapsedRef.current + deltaSec) % CYCLE_SECONDS;
      elapsedRef.current = nextElapsed;
      setElapsed(nextElapsed);

      if (!audioCtxRef.current) {
        const fallbackStep = Math.floor(nextElapsed / STEP_DURATION_SEC) % PATTERN_STEPS;
        currentStepRef.current = fallbackStep;
        setStepIndex(fallbackStep);
      }
    }, 80);

    setIsPlaying(true);
  }, [ensureAudioGraph, scheduleStep]);

  const handleTogglePlay = () => {
    if (isPlaying) {
      pausePlayback();
    } else {
      startPlayback();
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    mutedRef.current = nextMuted;
    setIsMuted(nextMuted);

    const ctx = audioCtxRef.current;
    const master = masterGainRef.current;
    if (ctx && master) {
      master.gain.setTargetAtTime(nextMuted || !isPlaying ? 0 : 0.55, ctx.currentTime, 0.02);
    }
  };

  const handleSeek = (value: number) => {
    const clamped = Math.max(0, Math.min(CYCLE_SECONDS, value));
    elapsedRef.current = clamped;
    setElapsed(clamped);
    const nextStep = Math.floor(clamped / STEP_DURATION_SEC) % PATTERN_STEPS;
    currentStepRef.current = nextStep;
    setStepIndex(nextStep);
  };

  useEffect(() => {
    return () => {
      stopTimers();
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      masterGainRef.current = null;
      noiseBufferRef.current = null;
      if (ctx) {
        void ctx.close().catch(() => {});
      }
    };
  }, [stopTimers]);

  const progressPct = (elapsed / CYCLE_SECONDS) * 100;
  const activePhraseIndex = isPlaying ? Math.floor((elapsed % 6) / 2) % REFRAIN_DISPLAY.length : -1;
  const activeCueIndex = isPlaying ? Math.floor(elapsed / 6) % CADENCE_CUES.length : 0;
  const isBeatAccent = isPlaying && stepIndex % 4 === 0;

  return (
    <section
      className={[
        'samba-deck',
        isPlaying ? 'samba-deck--playing' : '',
        isBeatAccent ? 'samba-deck--beat' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label="Samba-Enredo Oficial 2027 e prévia da Orquestra Capixaba de Percussão"
    >
      <div className="samba-deck__topbar">
        <span className="samba-deck__kicker">SAMBA-ENREDO OFICIAL 2027</span>

        <span
          className={`samba-deck__tempo ${
            isPlaying ? 'samba-deck__tempo--live' : ''
          }`}
        >
          <span className="samba-deck__meter" aria-hidden="true">
            <span className="samba-deck__meter-bar" />
            <span className="samba-deck__meter-bar" />
            <span className="samba-deck__meter-bar" />
            <span className="samba-deck__meter-bar" />
          </span>
          {TEMPO_BPM} BPM · {isPlaying ? 'Ao vivo' : 'Pronto'}
        </span>
      </div>

      <div className="samba-deck__stage">
        <div className="samba-deck__editorial">
          <blockquote className="samba-deck__refrain" aria-live="off">
            <span aria-hidden="true">“</span>
            {REFRAIN_DISPLAY.map((phrase, index) => (
              <span
                key={phrase}
                className={`samba-deck__phrase ${
                  activePhraseIndex === index ? 'samba-deck__phrase--active' : ''
                }`}
              >
                {phrase}
              </span>
            ))}
            <span aria-hidden="true">”</span>
          </blockquote>

          <div className="samba-deck__credits">
            <p>
              <strong>Intérprete Oficial:</strong> {interpreter}
            </p>
            <p>
              <strong>Compositores:</strong> {composers}
            </p>
          </div>
        </div>

        <button
          type="button"
          className="samba-deck__disc-btn"
          onClick={handleTogglePlay}
          aria-pressed={isPlaying}
          aria-label={
            isPlaying
              ? 'Pausar cadência do Samba-Enredo 2027'
              : 'Ouvir cadência do Samba-Enredo 2027'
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
        <button
          type="button"
          className="samba-deck__play-btn"
          aria-pressed={isPlaying}
          aria-label={
            isPlaying
              ? 'Pausar prévia da bateria O.C.P.'
              : 'Ouvir prévia da bateria O.C.P.'
          }
          onClick={handleTogglePlay}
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
            <span>
              {isPlaying ? CADENCE_CUES[activeCueIndex] : 'Cadência O.C.P. · Prévia Interativa'}
            </span>
            <span className="samba-deck__clock">
              {formatClock(elapsed)} / {formatClock(CYCLE_SECONDS)}
            </span>
          </div>
          <div className="samba-deck__track-box">
            <input
              type="range"
              className="samba-deck__range"
              min={0}
              max={CYCLE_SECONDS}
              step={0.1}
              value={Number(elapsed.toFixed(1))}
              aria-label="Progresso da prévia de cadência do samba"
              aria-valuetext={`${formatClock(elapsed)} de ${formatClock(CYCLE_SECONDS)}`}
              onChange={(event) => handleSeek(Number(event.target.value))}
            />
            <div className="samba-deck__track-rail" aria-hidden="true">
              <div
                className="samba-deck__track-fill"
                style={{ '--samba-progress': `${progressPct}%` } as CSSProperties}
              />
            </div>
          </div>
        </div>

        <button
          type="button"
          className="samba-deck__mute-btn"
          aria-pressed={isMuted}
          aria-label={isMuted ? 'Ativar som da bateria' : 'Silenciar som da bateria'}
          onClick={handleToggleMute}
        >
          {isMuted ? (
            <>
              <VolumeX size={16} strokeWidth={1.85} aria-hidden="true" />
              <span>Mudo</span>
            </>
          ) : (
            <>
              <Volume2 size={16} strokeWidth={1.85} aria-hidden="true" />
              <span>Som</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
