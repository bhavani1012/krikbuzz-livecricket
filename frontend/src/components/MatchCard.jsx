import { ArrowRight, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatRunRate } from '../utils/formatOvers';
import { formatScore } from '../utils/formatScore';
import { LiveBadge } from './LiveBadge';

export function MatchCard({ match }) {
  const sb = match.scoreboard || {};
  const battingTeam = sb.batting_team || match.team_a;
  const bowlingTeam = sb.bowling_team || match.team_b;
  const score = formatScore(sb.runs ?? 0, sb.wickets ?? 0);
  const overs = sb.overs || '0.0';
  const runRate = formatRunRate(sb.run_rate ?? 0);

  return (
    <Link to={`/matches/${match.id}`} className="text-decoration-none text-reset d-block h-100">
      <div className="kb-card kb-card-hover p-3 p-sm-4 h-100 d-flex flex-column">
        <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <LiveBadge status={match.status} />
            <span className="badge text-bg-light border text-secondary fw-semibold">
              {match.format || 'T20'}
            </span>
            {match.is_demo && (
              <span
                className="badge"
                style={{ background: '#e6f7ef', color: '#007a40', fontWeight: 600 }}
              >
                DEMO
              </span>
            )}
          </div>
          <span className="text-muted small fw-medium">Inn {match.current_innings || 1}</span>
        </div>

        <h5 className="kb-display-font fw-bold mb-1 text-dark">{match.title}</h5>
        {match.venue && (
          <div className="text-muted small d-flex align-items-center gap-1 mb-3">
            <MapPin size={13} className="flex-shrink-0" />
            <span className="text-truncate">{match.venue}</span>
          </div>
        )}

        <div className="rounded-3 p-3 bg-light border mb-3 mt-auto">
          <div className="d-flex align-items-baseline justify-content-between gap-2 mb-1">
            <span className="fw-bold text-dark">{battingTeam}</span>
            <span className="kb-display-font fw-bold fs-4 text-dark">
              {score}{' '}
              <span className="fs-6 fw-medium text-muted">({overs} ov)</span>
            </span>
          </div>
          <div className="d-flex align-items-center justify-content-between small text-muted">
            <span>vs {bowlingTeam}</span>
            <span>RR: {runRate}</span>
          </div>
          {sb.target && (
            <div className="mt-2 pt-2 border-top small fw-semibold" style={{ color: '#007a40' }}>
              Target: {sb.target} ({Math.max(0, sb.target - (sb.runs ?? 0))} runs needed)
            </div>
          )}
        </div>

        <div className="d-flex align-items-center justify-content-between small">
          <span className="text-muted">Seq #{match.last_seq ?? 0}</span>
          <span
            className="fw-semibold d-inline-flex align-items-center gap-1"
            style={{ color: '#00a859' }}
          >
            Open Match Centre <ArrowRight size={15} />
          </span>
        </div>
      </div>
    </Link>
  );
}
