import { Activity, Trophy, Wifi, WifiOff } from 'lucide-react';
import { formatRunRate } from '../utils/formatOvers';
import { formatScore, getBallBadge } from '../utils/formatScore';
import { LiveBadge } from './LiveBadge';

function WsIndicator({ wsStatus }) {
  const map = {
    connected: { color: '#10b981', text: 'Live Sync', Icon: Wifi },
    connecting: { color: '#f59e0b', text: 'Connecting...', Icon: Activity },
    reconnecting: { color: '#f59e0b', text: 'Reconnecting...', Icon: Activity },
    disconnected: { color: '#ef4444', text: 'Offline', Icon: WifiOff },
    idle: { color: '#94a3b8', text: 'Standby', Icon: WifiOff },
  };
  const current = map[wsStatus] || map.idle;
  const Icon = current.Icon;
  return (
    <span
      className="d-inline-flex align-items-center gap-1 px-2 py-1 rounded-pill small fw-medium"
      style={{
        background: 'rgba(255,255,255,0.1)',
        color: current.color,
        fontSize: '0.75rem',
        whiteSpace: 'nowrap',
      }}
    >
      <Icon size={13} />
      {current.text}
    </span>
  );
}

export function Scoreboard({ match, scoreboard, wsStatus = 'idle' }) {
  if (!match) return null;
  const sb = scoreboard || match.scoreboard || {};
  const battingTeam = sb.batting_team || match.team_a;
  const bowlingTeam = sb.bowling_team || match.team_b;
  const score = formatScore(sb.runs ?? 0, sb.wickets ?? 0);
  const overs = sb.overs || '0.0';
  const runRate = formatRunRate(sb.run_rate ?? 0);
  const recentBalls = Array.isArray(sb.recent_balls) ? sb.recent_balls : [];
  const topScorer = sb.top_scorer;
  const topBowler = sb.top_bowler;

  return (
    <div className="kb-scoreboard-hero p-3 p-sm-4 mb-4">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <LiveBadge status={match.status} />
          <span className="badge bg-white bg-opacity-10 text-white fw-semibold">
            {match.format || 'T20'} • Inn {sb.innings || match.current_innings || 1}
          </span>
          {match.venue && (
            <span className="text-white-50 small d-none d-sm-inline">{match.venue}</span>
          )}
        </div>
        <WsIndicator wsStatus={wsStatus} />
      </div>

      <div className="row g-3 align-items-center">
        <div className="col-12 col-md-7">
          <div className="text-white-50 small text-uppercase fw-semibold mb-1">
            {match.title}
          </div>
          <div className="d-flex flex-wrap align-items-baseline gap-2 gap-sm-3">
            <h2 className="kb-display-font fw-bold mb-0 fs-3">{battingTeam}</h2>
            <div className="kb-score-figure text-white">{score}</div>
            <div className="text-white-50 fs-5 fw-medium">({overs} ov)</div>
          </div>
          <div className="d-flex flex-wrap align-items-center gap-3 mt-2 small text-white-50">
            <span>
              vs <strong className="text-white">{bowlingTeam}</strong>
            </span>
            <span>
              CRR: <strong style={{ color: '#34d399' }}>{runRate}</strong>
            </span>
            <span>
              Extras: <strong className="text-white">{sb.extras ?? 0}</strong> (W:{sb.wides ?? 0},
              Nb:{sb.no_balls ?? 0}, B:{sb.byes ?? 0}, Lb:{sb.leg_byes ?? 0})
            </span>
          </div>
          {sb.target && (
            <div className="mt-2 small fw-semibold" style={{ color: '#34d399' }}>
              Target {sb.target} • Need {Math.max(0, sb.target - (sb.runs ?? 0))} runs
            </div>
          )}
        </div>

        <div className="col-12 col-md-5">
          <div className="row g-2">
            <div className="col-6">
              <div
                className="rounded-3 p-2 p-sm-3 h-100"
                style={{ background: 'rgba(255,255,255,0.07)' }}
              >
                <div className="text-white-50" style={{ fontSize: '0.7rem' }}>
                  TOP BATTER
                </div>
                {topScorer ? (
                  <>
                    <div className="fw-semibold text-white text-truncate small mt-1">
                      {topScorer.name}
                    </div>
                    <div className="fw-bold" style={{ color: '#34d399', fontSize: '0.95rem' }}>
                      {topScorer.runs} ({topScorer.balls})
                    </div>
                  </>
                ) : (
                  <div className="text-white-50 small mt-1">—</div>
                )}
              </div>
            </div>
            <div className="col-6">
              <div
                className="rounded-3 p-2 p-sm-3 h-100"
                style={{ background: 'rgba(255,255,255,0.07)' }}
              >
                <div className="text-white-50" style={{ fontSize: '0.7rem' }}>
                  <Trophy size={11} className="me-1" />
                  TOP BOWLER
                </div>
                {topBowler ? (
                  <>
                    <div className="fw-semibold text-white text-truncate small mt-1">
                      {topBowler.name}
                    </div>
                    <div className="fw-bold" style={{ color: '#fbbf24', fontSize: '0.95rem' }}>
                      {topBowler.wickets}/{topBowler.runs_conceded} ({topBowler.overs})
                    </div>
                  </>
                ) : (
                  <div className="text-white-50 small mt-1">—</div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {recentBalls.length > 0 && (
        <div className="mt-3 pt-3 border-top border-white border-opacity-10">
          <div className="text-white-50 mb-2" style={{ fontSize: '0.72rem', letterSpacing: '0.05em' }}>
            RECENT DELIVERIES
          </div>
          <div className="kb-recent-strip">
            {recentBalls.map((b, idx) => {
              const badge = getBallBadge(b);
              return (
                <span
                  key={b.seq ?? `${b.over_label}-${idx}`}
                  className={`kb-ball-chip ${badge.className}`}
                  title={`Over ${b.over_label || ''}`}
                >
                  {badge.label}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
