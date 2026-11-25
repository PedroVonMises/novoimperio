interface BrandCrestProps {
  compact?: boolean;
  polarity?: 'dark' | 'light';
}

export function BrandCrest({ compact = false, polarity = 'dark' }: BrandCrestProps) {
  const primaryText = polarity === 'dark' ? '#F3F2F7' : '#121212';
  const accentBlue = polarity === 'dark' ? '#3196CE' : '#1769B2';

  return (
    <span className="brand-lockup" style={{ display: 'inline-flex', alignItems: 'center', gap: compact ? '10px' : '14px' }}>
      <svg
        width={compact ? 46 : 64}
        height={compact ? 36 : 48}
        viewBox="0 0 120 92"
        fill="none"
        aria-hidden="true"
      >
        {/* Mirrored rampant heraldic lions (ref1.jpg geometry) */}
        <path
          d="M36 30 C30 22, 20 21, 14 27 C10 31, 13 38, 19 40 C13 43, 10 51, 13 58 C6 56, 3 50, 5 45 C1 48, 0 56, 7 62 C13 66, 11 73, 7 79 L15 80 C21 74, 24 68, 27 63 C31 68, 29 75, 24 80 L32 80 C36 73, 39 65, 37 56 C42 54, 45 50, 45 44 L38 41 C42 38, 42 33, 36 30 Z"
          fill={accentBlue}
        />
        <g transform="translate(120 0) scale(-1 1)">
          <path
            d="M36 30 C30 22, 20 21, 14 27 C10 31, 13 38, 19 40 C13 43, 10 51, 13 58 C6 56, 3 50, 5 45 C1 48, 0 56, 7 62 C13 66, 11 73, 7 79 L15 80 C21 74, 24 68, 27 63 C31 68, 29 75, 24 80 L32 80 C36 73, 39 65, 37 56 C42 54, 45 50, 45 44 L38 41 C42 38, 42 33, 36 30 Z"
            fill={accentBlue}
          />
        </g>

        {/* Imperial Cross */}
        <rect x="58.5" y="5" width="3" height="10" rx="1" fill={accentBlue} />
        <rect x="55" y="8" width="10" height="2.8" rx="1" fill={accentBlue} />

        {/* Central Royal Crown */}
        <path
          d="M39 55 C35 35, 44 19, 60 19 C76 19, 85 35, 81 55 Z"
          fill="#1769B2"
          stroke={accentBlue}
          strokeWidth="1.5"
        />
        <path d="M47 52 C45 39, 49 26, 56 24 C53 33, 53 42, 54 52 Z" fill="#F3F2F7" />
        <path d="M73 52 C75 39, 71 26, 64 24 C67 33, 67 42, 66 52 Z" fill="#F3F2F7" />

        {/* Jeweled Crown Base Band */}
        <rect x="38" y="55" width="44" height="9" rx="2" fill="#1769B2" stroke={accentBlue} strokeWidth="1.2" />
        <circle cx="46" cy="59.5" r="1.8" fill="#F3F2F7" />
        <circle cx="53" cy="59.5" r="1.9" fill="#FF69B4" />
        <circle cx="60" cy="59.5" r="2.2" fill="#F3F2F7" />
        <circle cx="67" cy="59.5" r="1.9" fill="#FF69B4" />
        <circle cx="74" cy="59.5" r="1.8" fill="#F3F2F7" />

        {/* 1956 Foundation Stamp */}
        <text
          x="60"
          y="78"
          textAnchor="middle"
          fill={accentBlue}
          fontFamily="JetBrains Mono, monospace"
          fontSize="10.5"
          fontWeight="600"
          letterSpacing="1.4"
        >
          1956
        </text>
      </svg>

      <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.05 }}>
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: compact ? '0.625rem' : '0.6875rem',
            letterSpacing: '0.12em',
            color: accentBlue,
            fontWeight: 600,
          }}
        >
          A.C.S.E.G.R.E.S.
        </span>
        <span
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: compact ? '1rem' : '1.25rem',
            fontWeight: 900,
            letterSpacing: '0.02em',
            color: primaryText,
          }}
        >
          NOVO IMPÉRIO
        </span>
      </span>
    </span>
  );
}
