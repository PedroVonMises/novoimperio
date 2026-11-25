interface BrandCrestProps {
  compact?: boolean;
  polarity?: 'dark' | 'light';
}

export function BrandCrest({ compact = false, polarity = 'dark' }: BrandCrestProps) {
  return (
    <span className="brand-lockup" style={{ display: 'inline-flex', alignItems: 'center' }}>
      <img
        src="/assets/brand/logo-real.png"
        alt="A.C.S.E.G.R.E.S. Novo Império"
        className="brand-crest-img"
        style={{
          height: compact ? 48 : 80,
          width: 'auto',
          objectFit: 'contain',
          display: 'block',
          filter: polarity === 'dark' ? 'drop-shadow(0 2px 10px rgba(0, 0, 0, 0.4))' : 'none',
        }}
      />
    </span>
  );
}
