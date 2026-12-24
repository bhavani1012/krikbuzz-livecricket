import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  History,
  MapPin,
  RefreshCw,
  Trophy,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BallFeed } from '../components/BallFeed';
import { ErrorMessage } from '../components/ErrorMessage';
import { Loading } from '../components/Loading';
import { getCompletedMatchDetail, getCompletedMatches } from '../services/matchService';
import { formatRunRate } from '../utils/formatOvers';
import { formatScore } from '../utils/formatScore';

function formatMatchDate(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function CompletedMatchDetailView({ historyId }) {
  const [detail, setDetail] = useState(null);
  const [selectedInningsIdx, setSelectedInningsIdx] = useState(0);
  const [activeTab, setActiveTab] = useState('scorecard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDetail = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const data = await getCompletedMatchDetail(historyId);
      setDetail(data);
      setSelectedInningsIdx(0);
    } catch (err) {
      setError(
        err?.response?.data?.detail ||
          err?.message ||
          'Failed to load completed match details.'
      );
    } finally {
      setLoading(false);
    }
  }, [historyId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const inningsList = detail?.innings || [];
  const activeInnings = inningsList[selectedInningsIdx] || inningsList[0] || null;
  const batting = activeInnings?.batting || [];
  const bowling = activeInnings?.bowling || [];

  return (
    <div className="kb-fade-in">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <Link
          to="/history"
          className="text-decoration-none text-secondary small d-inline-flex align-items-center gap-1 fw-medium"
        >
          <ArrowLeft size={15} /> Back to Match History
        </Link>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
          onClick={loadDetail}
          disabled={loading}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <ErrorMessage message={error} onRetry={loadDetail} />

      {loading ? (
        <Loading label="Loading completed match scorecard..." />
      ) : detail ? (
        <>
          <div className="kb-scoreboard-hero p-3 p-sm-4 mb-4">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
              <div className="d-flex flex-wrap align-items-center gap-2">
                <span className="badge bg-success text-white">COMPLETED</span>
                <span className="badge bg-white bg-opacity-10 text-white fw-semibold">
                  {detail.format || 'T20'}
                  {detail.match_number ? ` • Match #${detail.match_number}` : ''}
                </span>
              </div>
              <span className="text-white-50 small d-inline-flex align-items-center gap-1">
                <Calendar size={13} /> {formatMatchDate(detail.completed_at)}
              </span>
            </div>

            <h2 className="kb-display-font fw-bold mb-1 text-white">{detail.title}</h2>
            {detail.venue && (
              <div className="text-white-50 small d-flex align-items-center gap-1 mb-3">
                <MapPin size={13} /> {detail.venue}
              </div>
            )}

            <div className="row g-2 mb-3">
              {inningsList.map((inn) => (
                <div className="col-12 col-sm-6" key={inn.innings_number}>
                  <div
                    className="rounded-3 p-3 h-100"
                    style={{ background: 'rgba(255,255,255,0.08)' }}
                  >
                    <div className="text-white-50 small mb-1">
                      Innings {inn.innings_number} • {inn.batting_team}
                    </div>
                    <div className="d-flex align-items-baseline justify-content-between gap-2">
                      <span className="kb-display-font fw-bold fs-3 text-white">
                        {formatScore(inn.total_runs, inn.wickets)}
                      </span>
                      <span className="text-white-50 small">
                        {inn.overs} ov • RR {formatRunRate(inn.run_rate)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div
              className="rounded-3 px-3 py-2 d-inline-flex align-items-center gap-2 fw-semibold small"
              style={{
                background: 'rgba(16, 185, 129, 0.2)',
                color: '#6ee7b7',
                border: '1px solid rgba(16, 185, 129, 0.35)',
              }}
            >
              <Trophy size={15} /> {detail.result}
            </div>
          </div>

          {detail.data_warning && (
            <div className="alert alert-warning d-flex align-items-start gap-2 rounded-3 small mb-3">
              <AlertTriangle size={17} className="flex-shrink-0 mt-1" />
              <div>
                <strong>Data consistency notice:</strong> {detail.data_warning}
              </div>
            </div>
          )}

          {/* Innings Selector */}
          <div className="d-flex flex-wrap gap-2 mb-3">
            {inningsList.map((inn, idx) => (
              <button
                key={inn.innings_number}
                type="button"
                onClick={() => setSelectedInningsIdx(idx)}
                className={`btn btn-sm px-3 fw-semibold ${
                  selectedInningsIdx === idx ? 'btn-kb-green' : 'btn-outline-secondary'
                }`}
                style={{ minHeight: 38 }}
              >
                Innings {inn.innings_number}: {inn.batting_team} (
                {formatScore(inn.total_runs, inn.wickets)})
              </button>
            ))}
          </div>

          {/* View Switcher */}
          <div className="d-flex gap-2 mb-3 overflow-x-auto pb-1">
            {[
              { key: 'scorecard', label: 'Full Scorecard' },
              { key: 'balls', label: `Ball-by-Ball (${activeInnings?.balls?.length || 0})` },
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

          {activeInnings && activeTab === 'scorecard' && (
            <div className="row g-3">
              <div className="col-12">
                <div className="kb-card overflow-hidden">
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 py-3 border-bottom bg-white">
                    <span className="fw-bold">
                      Batting Scorecard — {activeInnings.batting_team}
                    </span>
                    <span className="text-muted small">
                      Extras: {activeInnings.extras} (W:{activeInnings.wides}, Nb:
                      {activeInnings.no_balls}, B:{activeInnings.byes}, Lb:
                      {activeInnings.leg_byes})
                    </span>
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
                        {batting.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="text-center text-muted py-4 small">
                              No batting records available.
                            </td>
                          </tr>
                        ) : (
                          batting.map((b) => (
                            <tr key={b.name}>
                              <td className="ps-3 fw-semibold">{b.name}</td>
                              <td className="text-muted small">
                                {b.out ? b.dismissal || 'out' : 'not out'}
                              </td>
                              <td className="text-end fw-bold">{b.runs}</td>
                              <td className="text-end">{b.balls}</td>
                              <td className="text-end">{b.fours}</td>
                              <td className="text-end">{b.sixes}</td>
                              <td className="text-end pe-3">
                                {Number(b.strike_rate).toFixed(2)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="col-12">
                <div className="kb-card overflow-hidden">
                  <div className="px-3 py-3 border-bottom fw-bold bg-white">
                    Bowling Figures — {activeInnings.bowling_team}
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
                        {bowling.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="text-center text-muted py-4 small">
                              No bowling records available.
                            </td>
                          </tr>
                        ) : (
                          bowling.map((bw) => (
                            <tr key={bw.name}>
                              <td className="ps-3 fw-semibold">{bw.name}</td>
                              <td className="text-end">{bw.overs}</td>
                              <td className="text-end">{bw.runs_conceded}</td>
                              <td className="text-end fw-bold text-danger">{bw.wickets}</td>
                              <td className="text-end">{bw.wides}</td>
                              <td className="text-end">{bw.no_balls}</td>
                              <td className="text-end pe-3">
                                {Number(bw.economy).toFixed(2)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeInnings && activeTab === 'balls' && (
            <BallFeed balls={activeInnings.balls || []} />
          )}
        </>
      ) : null}
    </div>
  );
}

export default function MatchHistory() {
  const { historyId } = useParams();
  const [matches, setMatches] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchHistory = useCallback(async () => {
    if (historyId) return;
    setError('');
    setLoading(true);
    try {
      const data = await getCompletedMatches();
      setMatches(Array.isArray(data?.matches) ? data.matches : []);
      setTotal(Number(data?.total ?? 0));
    } catch (err) {
      setError(
        err?.response?.data?.detail ||
          err?.message ||
          'Failed to load completed match history.'
      );
    } finally {
      setLoading(false);
    }
  }, [historyId]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  if (historyId) {
    return <CompletedMatchDetailView historyId={historyId} />;
  }

  return (
    <div className="kb-fade-in">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div>
          <h3 className="kb-display-font fw-bold mb-1 d-flex align-items-center gap-2">
            <History size={24} style={{ color: '#00a859' }} /> Completed Match History
          </h3>
          <div className="text-muted small">
            Browse completed matches ({total} recorded) with full scorecards, results, and
            ball-by-ball commentary.
          </div>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
          onClick={fetchHistory}
          disabled={loading}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <ErrorMessage message={error} onRetry={fetchHistory} />

      {loading ? (
        <Loading label="Loading completed matches..." />
      ) : matches.length === 0 ? (
        <div className="kb-card p-5 text-center text-muted">
          No completed matches are available yet. Completed matches will appear here automatically
          once both innings finish.
        </div>
      ) : (
        <div className="row g-3">
          {matches.map((m) => (
            <div className="col-12 col-md-6 col-xl-4" key={m.history_id}>
              <Link
                to={`/history/${encodeURIComponent(m.history_id)}`}
                className="text-decoration-none text-reset d-block h-100"
              >
                <div className="kb-card kb-card-hover p-3 p-sm-4 h-100 d-flex flex-column">
                  <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      <span className="badge text-bg-secondary">COMPLETED</span>
                      <span className="badge text-bg-light border text-secondary fw-semibold">
                        {m.format || 'T20'}
                      </span>
                      {m.match_number && (
                        <span
                          className="badge"
                          style={{ background: '#e6f7ef', color: '#007a40', fontWeight: 600 }}
                        >
                          Match #{m.match_number}
                        </span>
                      )}
                    </div>
                    {m.has_data_warning && (
                      <span
                        className="text-warning d-inline-flex align-items-center"
                        title="Stored innings totals differ slightly from recomputed ball sums"
                      >
                        <AlertTriangle size={16} />
                      </span>
                    )}
                  </div>

                  <h5 className="kb-display-font fw-bold mb-1 text-dark">{m.title}</h5>
                  <div className="text-muted small d-flex align-items-center gap-1 mb-3">
                    <Calendar size={12} /> {formatMatchDate(m.completed_at)}
                  </div>

                  <div className="rounded-3 p-3 bg-light border mb-3 mt-auto">
                    <div className="d-flex align-items-baseline justify-content-between gap-2 mb-2">
                      <span className="fw-semibold text-dark">{m.innings_1.batting_team}</span>
                      <span className="fw-bold text-dark">
                        {formatScore(m.innings_1.total_runs, m.innings_1.wickets)}{' '}
                        <span className="small fw-normal text-muted">
                          ({m.innings_1.overs} ov)
                        </span>
                      </span>
                    </div>
                    <div className="d-flex align-items-baseline justify-content-between gap-2">
                      <span className="fw-semibold text-dark">{m.innings_2.batting_team}</span>
                      <span className="fw-bold text-dark">
                        {formatScore(m.innings_2.total_runs, m.innings_2.wickets)}{' '}
                        <span className="small fw-normal text-muted">
                          ({m.innings_2.overs} ov)
                        </span>
                      </span>
                    </div>
                    <div
                      className="mt-2 pt-2 border-top small fw-semibold d-flex align-items-center gap-1"
                      style={{ color: '#007a40' }}
                    >
                      <Trophy size={13} className="flex-shrink-0" />
                      <span>{m.result}</span>
                    </div>
                  </div>

                  <div className="d-flex align-items-center justify-content-end small">
                    <span
                      className="fw-semibold d-inline-flex align-items-center gap-1"
                      style={{ color: '#00a859' }}
                    >
                      View Full Scorecard <ArrowRight size={15} />
                    </span>
                  </div>
                </div>
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
