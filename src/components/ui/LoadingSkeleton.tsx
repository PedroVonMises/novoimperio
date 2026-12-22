interface LoadingSkeletonProps {
  label: string;
  /** Cobre a tela, para modais cujo código ainda está sendo baixado. */
  overlay?: boolean;
}

export function LoadingSkeleton({ label, overlay = false }: LoadingSkeletonProps) {
  return (
    <div
      className={overlay ? 'ni-skel ni-skel--overlay' : 'ni-skel'}
      role="status"
      aria-busy="true"
      aria-label={label}
    >
      <div className="ni-skel__block ni-skel__block--bar" />
      {overlay ? (
        <div className="ni-skel__block ni-skel__block--hero" />
      ) : (
        <div className="ni-skel__grid">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="ni-skel__block" />
          ))}
        </div>
      )}
    </div>
  );
}
