import type { ReactElement } from 'react';

type BrandCrestVariant = 'default' | 'header' | 'compact';

interface BrandCrestProps {
  variant?: BrandCrestVariant;
  compact?: boolean;
  polarity?: 'dark' | 'light';
}

const VARIANT_DIMENSIONS: Record<BrandCrestVariant, { width: number; height: number }> = {
  header: { width: 85, height: 68 },
  compact: { width: 70, height: 56 },
  default: { width: 100, height: 80 },
};

export function BrandCrest({
  variant,
  compact = false,
  polarity = 'dark',
}: BrandCrestProps): ReactElement {
  const resolvedVariant: BrandCrestVariant = variant ?? (compact ? 'compact' : 'default');
  const { width, height } = VARIANT_DIMENSIONS[resolvedVariant];
  const imgClassName = [
    'brand-crest-img',
    `brand-crest-img--${resolvedVariant}`,
    polarity === 'dark' ? 'brand-crest-img--dark' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span className="brand-lockup">
      <img
        src="/assets/brand/logo-real.png"
        alt="A.C.S.E.G.R.E.S. Novo Império"
        width={width}
        height={height}
        className={imgClassName}
      />
    </span>
  );
}
