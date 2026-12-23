import { getBallBadge } from '../utils/formatScore';

export function BallItem({ ball }) {
  const badge = getBallBadge(ball);
  const labelText = ball.is_wicket
    ? `WICKET (${ball.wicket_type || 'out'})`
    : ball.extra_type
      ? `${ball.extra_type.toUpperCase()} • ${ball.total_runs} run${ball.total_runs === 1 ? '' : 's'}`
      : `${ball.event_type?.toUpperCase() || 'BALL'} • ${ball.total_runs} run${ball.total_runs === 1 ? '' : 's'}`;

  return (
    <div className="d-flex align-items-start gap-3 p-3 border-bottom kb-fade-in">
      <div className="d-flex flex-column align-items-center flex-shrink-0" style={{ width: 46 }}>
        <span className={`kb-ball-chip ${badge.className}`}>{badge.label}</span>
        <span className="text-muted mt-1" style={{ fontSize: '0.7rem', fontWeight: 600 }}>
          {ball.over_label}
        </span>
      </div>

      <div className="flex-grow-1 min-w-0">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-1 mb-1">
          <div className="fw-semibold text-dark small">
            {ball.bowler} <span className="text-muted fw-normal">to</span> {ball.batsman}
          </div>
          <div className="d-flex align-items-center gap-2">
            <span
              className={`badge rounded-pill ${
                ball.is_wicket ? 'text-bg-danger' : 'text-bg-light border text-secondary'
              }`}
              style={{ fontSize: '0.68rem' }}
            >
              {labelText}
            </span>
            <span className="text-muted" style={{ fontSize: '0.68rem' }}>
              #{ball.seq}
            </span>
          </div>
        </div>
        <div className="text-secondary small" style={{ lineHeight: 1.45 }}>
          {ball.commentary || 'Live commentary updating...'}
        </div>
      </div>
    </div>
  );
}
