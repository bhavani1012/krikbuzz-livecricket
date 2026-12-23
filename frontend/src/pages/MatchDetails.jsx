import { ArrowLeft, Bot, MessageSquare, Target, Trophy } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BallFeed } from '../components/BallFeed';
import { ErrorMessage } from '../components/ErrorMessage';
import { Loading } from '../components/Loading';
import { Scoreboard } from '../components/Scoreboard';
import { useWebSocket } from '../hooks/useWebSocket';
import { getBallsSince, getMatchDetails } from '../services/matchService';
import { getApiErrorMessage } from '../utils/formatScore';

const RECENT_HISTORY_COUNT = 30;

export default function MatchDetails() {
  const { id } = useParams();
  const matchId = id || 'demo';

  const [match, setMatch] = useState(null);
  const [scoreboard, setScoreboard] = useState(null);
  const [balls, setBalls] = useState([]);
  const [wsSince, setWsSince] = useState(null);
  const [activeTab, setActiveTab] = useState('commentary');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadMatch = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const detail = await getMatchDetails(matchId);
      setMatch(detail);
      setScoreboard(detail.scoreboard || null);
      const lastSeq = Number(detail.last_seq ?? 0);
      const historySince = Math.max(0, lastSeq - RECENT_HISTORY_COUNT);
      const recent = await getBallsSince(matchId, historySince);
      // Display newest deliveries first
      setBalls([...recent].reverse());
      // Subscribe strictly from the latest known sequence to avoid replaying 1,000+ historical balls
      setWsSince(lastSeq);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    loadMatch();
  }, [loadMatch]);

  const handleBall = useCallback((event) => {
    const incomingBall = event.ball;
    if (incomingBall) {
      setBalls((prev) => {
        if (prev.some((b) => b.seq === incomingBall.seq)) return prev;
        return [incomingBall, ...prev].slice(0, 60);
      });
    }
    if (event.scoreboard) {
      setScoreboard(event.scoreboard);
      setMatch((prev) =>
        prev
          ? {
              ...prev,
              last_seq: event.seq,
              current_innings: event.scoreboard.innings || prev.current_innings,
              scoreboard: event.scoreboard,
            }
          : prev
      );
    }
  }, []);

  const handleCommentary = useCallback((event) => {
    setBalls((prev) =>
      prev.map((b) => (b.seq === event.seq ? { ...b, commentary: event.commentary } : b))
    );
  }, []);

  const { status: wsStatus } = useWebSocket({
    matchId,
    initialSince: wsSince,
    enabled: Boolean(match) && wsSince !== null,
    onBall: handleBall,
    onCommentary: handleCommentary,
  });

  const batting = scoreboard?.batting || [];
  const bowling = scoreboard?.bowling || [];

  return (
    <div className="kb-fade-in">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <Link
          to="/"
          className="text-decoration-none text-secondary small d-inline-flex align-items-center gap-1 fw-medium"
        >
          <ArrowLeft size={15} /> All Matches
        </Link>

        <div className="d-flex flex-wrap gap-2">
          <Link to="/predictions" className="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-1">
            <Target size={14} /> Predict
          </Link>
          <Link to="/leaderboard" className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1">
            <Trophy size={14} /> Ranks
          </Link>
          <Link to="/chat" className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1">
            <MessageSquare size={14} /> Chat
          </Link>
          <Link to="/ask" className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1">
            <Bot size={14} /> Ask AI
          </Link>
        </div>
      </div>

      <ErrorMessage message={error} onRetry={loadMatch} />

      {loading ? (
        <Loading label="Loading live scoreboard..." />
      ) : match ? (
        <>
          <Scoreboard match={match} scoreboard={scoreboard} wsStatus={wsStatus} />

          {/* Section Switcher */}
          <div className="d-flex gap-2 mb-3 overflow-x-auto pb-1">
            {[
              { key: 'commentary', label: 'Ball-by-Ball' },
              { key: 'scorecard', label: 'Batting & Bowling' },
              { key: 'innings', label: 'Innings Summary' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`btn btn-sm flex-shrink-0 px-3 fw-semibold ${
                  activeTab === tab.key ? 'btn-kb-navy' : 'btn-outline-secondary'
                }`}
                style={{ minHeight: 38 }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'commentary' && (
            <div className="row g-3">
              <div className="col-12 col-xl-8">
                <BallFeed balls={balls} />
              </div>
              <div className="col-12 col-xl-4">
                <div className="kb-card p-3 mb-3">
                  <h6 className="fw-bold mb-3">Current Batting</h6>
                  {batting.length === 0 ? (
                    <div className="text-muted small">No batting records yet.</div>
                  ) : (
                    <div className="table-responsive">
                      <table className="table table-sm kb-table mb-0">
                        <thead>
                          <tr>
                            <th>Batter</th>
                            <th className="text-end">R</th>
                            <th className="text-end">B</th>
                            <th className="text-end">SR</th>
                          </tr>
                        </thead>
                        <tbody>
                          {batting.slice(0, 6).map((b) => (
                            <tr key={b.name}>
                              <td>
                                <div className="fw-semibold text-dark">{b.name}</div>
                                <div className="text-muted" style={{ fontSize: '0.7rem' }}>
                                  {b.out ? b.dismissal || 'out' : 'not out'}
                                </div>
                              </td>
                              <td className="text-end fw-bold">{b.runs}</td>
                              <td className="text-end text-muted">{b.balls}</td>
                              <td className="text-end text-muted">{Number(b.strike_rate).toFixed(1)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="kb-card p-3">
                  <h6 className="fw-bold mb-3">Bowling Attack</h6>
                  {bowling.length === 0 ? (
                    <div className="text-muted small">No bowling records yet.</div>
                  ) : (
                    <div className="table-responsive">
                      <table className="table table-sm kb-table mb-0">
                        <thead>
                          <tr>
                            <th>Bowler</th>
                            <th className="text-end">O</th>
                            <th className="text-end">R</th>
                            <th className="text-end">W</th>
                          </tr>
                        </thead>
                        <tbody>
                          {bowling.map((bw) => (
                            <tr key={bw.name}>
                              <td className="fw-semibold text-dark">{bw.name}</td>
                              <td className="text-end text-muted">{bw.overs}</td>
                              <td className="text-end text-muted">{bw.runs_conceded}</td>
                              <td className="text-end fw-bold text-danger">{bw.wickets}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'scorecard' && (
            <div className="row g-3">
              <div className="col-12">
                <div className="kb-card overflow-hidden">
                  <div className="px-3 py-3 border-bottom fw-bold">
                    Batting Scorecard — {scoreboard?.batting_team}
                  </div>
                  <div className="table-responsive">
                    <table className="table kb-table mb-0">
                      <thead className="table-light">
                        <tr>
                          <th className="ps-3">Batter</th>
                          <th>Status</th>
                          <th className="text-end">R</th>
                          <th className="text-end">B</th>
                          <th className="text-end">4s</th>
                          <th className="text-end">6s</th>
                          <th className="text-end pe-3">SR</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batting.map((b) => (
                          <tr key={b.name}>
                            <td className="ps-3 fw-semibold">{b.name}</td>
                            <td className="text-muted small">{b.out ? b.dismissal || 'out' : 'not out'}</td>
                            <td className="text-end fw-bold">{b.runs}</td>
                            <td className="text-end">{b.balls}</td>
                            <td className="text-end">{b.fours}</td>
                            <td className="text-end">{b.sixes}</td>
                            <td className="text-end pe-3">{Number(b.strike_rate).toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="col-12">
                <div className="kb-card overflow-hidden">
                  <div className="px-3 py-3 border-bottom fw-bold">
                    Bowling Figures — {scoreboard?.bowling_team}
                  </div>
                  <div className="table-responsive">
                    <table className="table kb-table mb-0">
                      <thead className="table-light">
                        <tr>
                          <th className="ps-3">Bowler</th>
                          <th className="text-end">O</th>
                          <th className="text-end">R</th>
                          <th className="text-end">W</th>
                          <th className="text-end">Wd</th>
                          <th className="text-end">Nb</th>
                          <th className="text-end pe-3">Econ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bowling.map((bw) => (
                          <tr key={bw.name}>
                            <td className="ps-3 fw-semibold">{bw.name}</td>
                            <td className="text-end">{bw.overs}</td>
                            <td className="text-end">{bw.runs_conceded}</td>
                            <td className="text-end fw-bold text-danger">{bw.wickets}</td>
                            <td className="text-end">{bw.wides}</td>
                            <td className="text-end">{bw.no_balls}</td>
                            <td className="text-end pe-3">{Number(bw.economy).toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'innings' && (
            <div className="kb-card overflow-hidden">
              <div className="px-3 py-3 border-bottom fw-bold">Match Innings History</div>
              <div className="table-responsive">
                <table className="table kb-table mb-0">
                  <thead className="table-light">
                    <tr>
                      <th className="ps-3">Inn</th>
                      <th>Batting Team</th>
                      <th className="text-end">Score</th>
                      <th className="text-end">Overs</th>
                      <th className="text-end">RR</th>
                      <th className="text-end">Extras</th>
                      <th className="text-end pe-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(match.innings || []).map((inn) => (
                      <tr key={inn.innings_number}>
                        <td className="ps-3 fw-semibold">#{inn.innings_number}</td>
                        <td>{inn.batting_team}</td>
                        <td className="text-end fw-bold">
                          {inn.total_runs}/{inn.wickets}
                        </td>
                        <td className="text-end">{inn.overs}</td>
                        <td className="text-end">{Number(inn.run_rate).toFixed(2)}</td>
                        <td className="text-end">{inn.extras}</td>
                        <td className="text-end pe-3">
                          <span
                            className={`badge ${
                              inn.status === 'live' ? 'text-bg-danger' : 'text-bg-secondary'
                            }`}
                          >
                            {inn.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
