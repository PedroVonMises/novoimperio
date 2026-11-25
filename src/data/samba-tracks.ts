import { ENREDO_2027 } from './heritage';

/**
 * Metadados de faixas para o SambaAudioPlayer (Onda 2B).
 * Fonte: C:\Users\HP\OpenBot\Shared\novoimperio-wave2-dados.md, seção 4 (Ana, 2026-11).
 *
 * Regras de conteúdo:
 * - Nunca inventar BPM oficial, letra ou compositores.
 * - Campos não confirmados pela diretoria ficam explícitos (bpm: undefined, refrain '[PENDENTE LETRA OFICIAL]' etc.).
 * - O player exibe essas lacunas como tal, sem preenchê-las com sugestões apresentadas como fato.
 */

export type SambaTrackKind = 'oficial-2027' | 'campeao' | 'historico';

export interface SambaTrack {
  readonly id: string;
  readonly year: number;
  readonly title: string;
  readonly kind: SambaTrackKind;
  readonly interpreter: string;
  readonly carnavalesco: string;
  readonly composers: string;
  readonly refrain: string;
  readonly bpm: number | undefined;
  readonly bpmStatus: 'oficial' | 'sugestao-editorial' | 'pendente';
  readonly bpmDisplay: string;
  readonly sources: string;
  readonly note?: string;
}

export const SAMBA_TRACKS: readonly SambaTrack[] = [
  {
    id: 'samba-2027',
    year: 2027,
    title: ENREDO_2027.title,
    kind: 'oficial-2027',
    interpreter: ENREDO_2027.interpreter,
    carnavalesco: ENREDO_2027.carnavalesco,
    composers:
      'Danilo Cezar, Nando do Cavaco, André Filosofia, Daniel Covo, Xandinho Nocera, Ronny Podolsky, Guilherme Kauã, Matheus Rosenthal, Gabriel Nicolau',
    refrain: ENREDO_2027.signatureRefrain,
    bpm: undefined,
    bpmStatus: 'sugestao-editorial',
    bpmDisplay: '~148–156 BPM',
    sources: 'F1, F4',
    note: 'BPM oficial [PENDENTE DIRETORIA].',
  },
  {
    id: 'samba-2022',
    year: 2022,
    title: 'Santo Antônio, Olhai por Nós!',
    kind: 'campeao',
    interpreter: 'Kleber Simpatia',
    carnavalesco: 'Paulo Balbino',
    composers: 'Gabriel Nicolau, Arthur Nicolau, Rogério Barbosa (Só Filé), Vitor Fracalossi, Thieter Ebani, Douglas Azevedo',
    refrain: '[PENDENTE LETRA OFICIAL]',
    bpm: undefined,
    bpmStatus: 'pendente',
    bpmDisplay: '—',
    sources: 'F1 (ref. G1 ES, F7)',
    note: '7º título; jejum de 33 anos encerrado. Faixa histórica/disputa.',
  },
  {
    id: 'samba-1989',
    year: 1989,
    title: 'Acorda, Brasil',
    kind: 'historico',
    interpreter: 'Jack Cintra',
    carnavalesco: 'Carlito Carlos',
    composers: '[PENDENTE DIRETORIA]',
    refrain: '[PENDENTE LETRA OFICIAL]',
    bpm: undefined,
    bpmStatus: 'pendente',
    bpmDisplay: '—',
    sources: 'F1',
    note: 'Tricampeonato 1987–1988–1989. Faixa histórica/disputa.',
  },
] as const;

export function sambaTrackById(id: string): SambaTrack | undefined {
  return SAMBA_TRACKS.find((track) => track.id === id);
}

export function defaultSambaTrack(interpreter: string, composers: string): SambaTrack {
  const track = SAMBA_TRACKS[0];
  return {
    ...track,
    interpreter,
    composers,
  };
}
