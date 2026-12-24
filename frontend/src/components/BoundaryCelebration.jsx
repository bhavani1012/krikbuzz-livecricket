import { useEffect } from 'react';

function IndianFlag({ className = '' }) {
  return (
    <svg
      viewBox="0 0 90 60"
      className={`kb-flag-svg ${className}`}
      aria-hidden="true"
    >
      <rect width="90" height="20" y="0" fill="#FF9933" />
      <rect width="90" height="20" y="20" fill="#FFFFFF" />
      <rect width="90" height="20" y="40" fill="#138808" />
      <circle cx="45" cy="30" r="7" fill="none" stroke="#000080" strokeWidth="1.6" />
      <circle cx="45" cy="30" r="1.4" fill="#000080" />
    </svg>
  );
}

const CONFETTI_PIECES = [
  { left: '10%', delay: '0s', color: '#FF9933' },
  { left: '22%', delay: '0.12s', color: '#FFFFFF' },
  { left: '36%', delay: '0.06s', color: '#138808' },
  { left: '50%', delay: '0.18s', color: '#F59E0B' },
  { left: '64%', delay: '0.04s', color: '#FF9933' },
  { left: '78%', delay: '0.15s', color: '#10B981' },
  { left: '90%', delay: '0.09s', color: '#FFFFFF' },
];

export function BoundaryCelebration({ celebration, onDone }) {
  useEffect(() => {
    if (!celebration) return undefined;
    const duration = celebration.type === 'six' ? 3400 : 2800;
    const timer = setTimeout(() => {
      onDone?.();
    }, duration);
    return () => clearTimeout(timer);
  }, [celebration, onDone]);

  if (!celebration) return null;

  const isSix = celebration.type === 'six';

  return (
    <div
      key={celebration.seq}
      className={`kb-celebration-overlay ${isSix ? 'kb-celebration-six' : 'kb-celebration-four'}`}
      role="status"
      aria-live="polite"
    >
      <div className="kb-celebration-confetti" aria-hidden="true">
        {CONFETTI_PIECES.map((piece, idx) => (
          <span
            key={idx}
            className="kb-confetti-dot"
            style={{
              left: piece.left,
              animationDelay: piece.delay,
              backgroundColor: isSix ? piece.color : idx % 2 === 0 ? '#60A5FA' : '#34D399',
            }}
          />
        ))}
      </div>

      <div className="kb-celebration-card">
        {isSix && (
          <div className="kb-flag-row">
            <IndianFlag className="kb-flag-left" />
            <IndianFlag className="kb-flag-right" />
          </div>
        )}

        <div className="kb-celebration-number">{isSix ? 'SIX!' : 'FOUR!'}</div>
        <div className="kb-celebration-subtitle">
          {isSix ? 'MASSIVE HIT • 6 RUNS' : 'BEAUTIFUL BOUNDARY • 4 RUNS'}
        </div>
        {celebration.batsman && (
          <div className="kb-celebration-batsman">
            {celebration.batsman}
            {celebration.overLabel ? ` • Over ${celebration.overLabel}` : ''}
          </div>
        )}
      </div>
    </div>
  );
}
