const IMPERIAL_PALETTE = ['#1769B2', '#3196CE', '#FF69B4', '#F3F2F7'];

/**
 * Fires a lightweight, GPU-composited Canvas confetti burst in Novo Imperio's
 * locked brand colors, honoring both prefers-reduced-motion and Senior Mode.
 */
export function fireImperialConfetti(): void {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (document.documentElement.dataset.senior === 'true') return;

  // Loaded on demand: the celebration is decorative and must not weigh on page load.
  void import('canvas-confetti')
    .then(({ default: confetti }) =>
      confetti({
        particleCount: 55,
        spread: 68,
        origin: { y: 0.72 },
        colors: IMPERIAL_PALETTE,
        disableForReducedMotion: true,
      }),
    )
    .catch(() => undefined);
}
