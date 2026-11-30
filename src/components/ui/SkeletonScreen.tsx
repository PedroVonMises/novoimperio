import { useEffect, useState } from 'react';
import { m } from 'motion/react';

// Tempo máximo que o skeleton fica visível. Em aparelhos mais fracos a UI pode
// demorar a carregar todos os assets: o skeleton mantém a percepção de
// carregamento fluido e, depois desse limite, o conteúdo real é exibido de
// qualquer forma para não travar o visitante.
const SKELETON_TIMEOUT_MS = 3000;

const STYLE_ID = 'ni-skeleton-screen';

const skeletonStyles = `
#${STYLE_ID} {
  position: fixed;
  inset: 0;
  z-index: 99999;
  display: flex;
  flex-direction: column;
  align-items: center;
  background-color: var(--ni-alabaster);
  color: var(--ni-obsidian);
  transition: opacity 400ms ease;
}
[data-theme='dark'] #${STYLE_ID} {
  background-color: var(--ni-obsidian);
  color: var(--ni-alabaster);
}
#${STYLE_ID}.ni-skeleton--hidden {
  opacity: 0;
  pointer-events: none;
}
#${STYLE_ID}__wrap {
  width: min(1024px, 92vw);
  margin: 0 auto;
  padding: 48px 24px;
  display: flex;
  flex-direction: column;
  gap: 48px;
}
.skeleton__block {
  border-radius: var(--radius-sm, 4px);
  background: linear-gradient(
    90deg,
    rgba(18, 18, 18, 0.08) 25%,
    rgba(18, 18, 18, 0.16) 50%,
    rgba(18, 18, 18, 0.08) 75%
  );
  background-size: 200% 100%;
  animation: niSkeletonShimmer 1.6s ease infinite;
  animation-play-state: var(--ni-skeleton-play, running);
}
[data-theme='dark'] .skeleton__block {
  background: linear-gradient(
    90deg,
    rgba(243, 242, 247, 0.10) 25%,
    rgba(243, 242, 247, 0.22) 50%,
    rgba(243, 242, 247, 0.10) 75%
  );
  background-size: 200% 100%;
}
.skeleton__block--hero { height: 320px; width: 100%; border-radius: 12px; }
.skeleton__block--section { height: 150px; width: 100%; border-radius: 12px; }
.skeleton__block--line {
  height: 18px;
  border-radius: 9999px;
  margin-top: 14px;
}
.skeleton__block--line--short { width: 42%; }
.skeleton__block--line--medium { width: 68%; }
.skeleton__block--line--long { width: 92%; }
.skeleton__block--title { height: 40px; width: 56%; border-radius: 6px; }
@keyframes niSkeletonShimmer {
  to { background-position: 200% 0; }
}
@media (prefers-reduced-motion: reduce) {
  .skeleton__block { animation: none !important; background-color: rgba(18, 18, 18, 0.08); }
  [data-theme='dark'] .skeleton__block { background-color: rgba(243, 242, 247, 0.12); }
}
`;

(() => {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = skeletonStyles;
  document.head.appendChild(style);
})();

export function SkeletonScreen() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      setReady(true);
    };

    const fallback = setTimeout(finish, SKELETON_TIMEOUT_MS);

    const whenLoaded =
      document.readyState === 'complete'
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            window.addEventListener('load', () => resolve(), { once: true });
          });

    Promise.all([document.fonts?.ready ?? Promise.resolve(), whenLoaded]).then(
      () => {
        if (!settled) finish();
      },
    );

    return () => clearTimeout(fallback);
  }, []);

  if (ready) return null;

  return (
    <m.div
      id={STYLE_ID}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
    >
      <div className="ni-skeleton__wrap">
        {/* Hero */}
        <div className="skeleton__block skeleton__block--hero" />
        <div className="skeleton__block skeleton__block--line skeleton__block--line--long" />
        <div className="skeleton__block skeleton__block--title" />
        <div className="skeleton__block skeleton__block--line skeleton__block--line--medium" />

        {[
          'Fantasias',
          'Enredo 2027',
          'História',
          'Quadra',
          'Perguntas Frequentes',
          'Destaque',
        ].map((section) => (
          <div key={section} className="skeleton__group">
            <div className="skeleton__block skeleton__block--line skeleton__block--line--short" />
            <div className="skeleton__block skeleton__block--section" />
            <div className="skeleton__block skeleton__block--line skeleton__block--line--long" />
            <div className="skeleton__block skeleton__block--line skeleton__block--line--medium" />
          </div>
        ))}
      </div>
    </m.div>
  );
}
