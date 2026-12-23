export function LiveBadge({ status = 'live' }) {
  const normalized = String(status || '').toLowerCase();

  if (normalized === 'live') {
    return (
      <span className="kb-live-badge">
        <span className="kb-live-dot" />
        LIVE
      </span>
    );
  }

  if (normalized === 'paused') {
    return (
      <span
        className="kb-status-pill"
        style={{
          background: 'rgba(245, 158, 11, 0.16)',
          color: '#b45309',
          border: '1px solid rgba(245, 158, 11, 0.4)',
        }}
      >
        PAUSED
      </span>
    );
  }

  if (normalized === 'completed') {
    return (
      <span
        className="kb-status-pill"
        style={{
          background: 'rgba(100, 116, 139, 0.15)',
          color: '#475569',
          border: '1px solid rgba(100, 116, 139, 0.35)',
        }}
      >
        COMPLETED
      </span>
    );
  }

  return (
    <span
      className="kb-status-pill"
      style={{
        background: 'rgba(37, 99, 235, 0.12)',
        color: '#1d4ed8',
        border: '1px solid rgba(37, 99, 235, 0.35)',
      }}
    >
      {normalized || 'UPCOMING'}
    </span>
  );
}
