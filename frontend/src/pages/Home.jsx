import { Activity, Bot, MessageSquare, Radio, RefreshCw, Target, Trophy } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorMessage } from '../components/ErrorMessage';
import { Loading } from '../components/Loading';
import { MatchCard } from '../components/MatchCard';
import { getMatches } from '../services/matchService';
import { getApiErrorMessage } from '../utils/formatScore';

export default function Home() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchMatches = useCallback(async () => {
    setError('');
    try {
      const data = await getMatches();
      setMatches(data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMatches();
    const timer = setInterval(fetchMatches, 8000);
    return () => clearInterval(timer);
  }, [fetchMatches]);

  const liveMatches = matches.filter((m) => String(m.status).toLowerCase() === 'live');
  const demoMatch = matches.find((m) => m.id === 'demo') || matches[0];

  return (
    <div className="kb-fade-in">
      {/* Hero Banner */}
      <section className="kb-hero-dark p-4 p-md-5 mb-4">
        <div className="row g-4 align-items-center">
          <div className="col-12 col-lg-8">
            <div className="d-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill mb-3 small fw-semibold"
              style={{ background: 'rgba(16,185,129,0.2)', color: '#6ee7b7' }}
            >
              <Radio size={14} /> Real-Time Cricket Match Centre
            </div>
            <h1 className="kb-display-font fw-bold mb-2" style={{ fontSize: 'clamp(1.7rem, 4vw, 2.6rem)' }}>
              Every ball, every run, <span style={{ color: '#34d399' }}>live.</span>
            </h1>
            <p className="text-white-50 mb-4" style={{ maxWidth: 560 }}>
              Stream live WebSocket ball-by-ball updates, predict runs per over, compete on the
              leaderboard, chat with fans, and ask grounded AI match statistics.
            </p>
            <div className="d-flex flex-wrap gap-2">
              <Link
                to={`/matches/${demoMatch?.id || 'demo'}`}
                className="btn btn-kb-green px-4 d-inline-flex align-items-center gap-2"
              >
                <Activity size={17} /> Watch Live Demo Match
              </Link>
              <Link
                to="/predictions"
                className="btn btn-outline-light px-4 d-inline-flex align-items-center gap-2"
                style={{ minHeight: 44 }}
              >
                <Target size={17} /> Make a Prediction
              </Link>
            </div>
          </div>

          <div className="col-12 col-lg-4">
            <div className="row g-2">
              <div className="col-6">
                <div className="rounded-3 p-3 h-100" style={{ background: 'rgba(255,255,255,0.08)' }}>
                  <div className="text-white-50 small">Active Matches</div>
                  <div className="kb-display-font fw-bold fs-2 text-white">{matches.length}</div>
                </div>
              </div>
              <div className="col-6">
                <div className="rounded-3 p-3 h-100" style={{ background: 'rgba(255,255,255,0.08)' }}>
                  <div className="text-white-50 small">Live Now</div>
                  <div className="kb-display-font fw-bold fs-2" style={{ color: '#34d399' }}>
                    {liveMatches.length}
                  </div>
                </div>
              </div>
              <div className="col-12">
                <div className="rounded-3 p-3" style={{ background: 'rgba(255,255,255,0.08)' }}>
                  <div className="text-white-50 small">Featured Match</div>
                  <div className="fw-semibold text-white">
                    {demoMatch ? demoMatch.title : 'India vs Australia'}
                  </div>
                  <div className="small" style={{ color: '#34d399' }}>
                    {demoMatch?.scoreboard
                      ? `${demoMatch.scoreboard.batting_team} ${demoMatch.scoreboard.runs}/${demoMatch.scoreboard.wickets} (${demoMatch.scoreboard.overs} ov)`
                      : 'Streaming every 3s'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Matches Grid */}
      <div className="d-flex align-items-center justify-content-between mb-3">
        <div>
          <h4 className="kb-display-font fw-bold mb-0">Live & Featured Matches</h4>
          <div className="text-muted small">Click any match card to open the live match centre</div>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
          onClick={fetchMatches}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <ErrorMessage message={error} onRetry={fetchMatches} />

      {loading ? (
        <Loading label="Loading matches from backend..." />
      ) : matches.length === 0 ? (
        <div className="kb-card p-5 text-center text-muted">
          No matches are currently available. Please check that the backend is running.
        </div>
      ) : (
        <div className="row g-3 mb-4">
          {matches.map((match) => (
            <div className="col-12 col-md-6 col-xl-4" key={match.id}>
              <MatchCard match={match} />
            </div>
          ))}
        </div>
      )}

      {/* Quick Feature Links */}
      <h5 className="kb-display-font fw-bold mb-3">Explore Krikbuzz Live</h5>
      <div className="row g-3">
        {[
          { to: '/predictions', icon: Target, title: 'Over Predictions', desc: 'Predict 0-5, 6-10, or 11+ runs for upcoming overs and earn points.' },
          { to: '/leaderboard', icon: Trophy, title: 'Leaderboard', desc: 'See top fans ranked by exact and adjacent prediction hits.' },
          { to: '/chat', icon: MessageSquare, title: 'Fan Chat', desc: 'AI-moderated live fan chat with instant WebSocket updates.' },
          { to: '/ask', icon: Bot, title: 'Ask the Match', desc: 'Ask stats questions answered strictly from recorded SQLite balls.' },
        ].map(({ to, icon: Icon, title, desc }) => (
          <div className="col-12 col-sm-6 col-lg-3" key={to}>
            <Link to={to} className="text-decoration-none text-reset d-block h-100">
              <div className="kb-card kb-card-hover p-3 h-100">
                <div
                  className="rounded-3 d-inline-flex align-items-center justify-content-center mb-3"
                  style={{ width: 42, height: 42, background: '#e6f7ef', color: '#00a859' }}
                >
                  <Icon size={20} />
                </div>
                <h6 className="fw-bold mb-1 text-dark">{title}</h6>
                <p className="text-muted small mb-0">{desc}</p>
              </div>
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
