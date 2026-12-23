import { Pause, Play, RefreshCw, ShieldAlert, ShieldCheck, SkipForward, Square } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorMessage } from '../components/ErrorMessage';
import { LiveBadge } from '../components/LiveBadge';
import { Loading } from '../components/Loading';
import { useAuth } from '../hooks/useAuth';
import { controlSimulator } from '../services/matchService';
import { getApiErrorMessage } from '../utils/formatScore';

const MATCH_ID = 'demo';

export default function AdminDashboard() {
  const { loading: authLoading, isAuthenticated, isAdmin } = useAuth();
  const [simState, setSimState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const fetchStatus = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setError('');
    try {
      const data = await controlSimulator(MATCH_ID, 'status');
      setSimState(data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!authLoading) {
      fetchStatus();
    }
  }, [authLoading, fetchStatus]);

  const runAction = async (action) => {
    setError('');
    setNotice('');
    setActing(action);
    try {
      const data = await controlSimulator(MATCH_ID, action);
      setSimState(data);
      if (action === 'step' && data.ball) {
        setNotice(
          `Generated Ball #${data.ball.seq} (Over ${data.ball.over_label}): ${data.ball.event_type.toUpperCase()} — ${data.ball.total_runs} run(s).`
        );
      } else {
        setNotice(`Simulator action "${action}" completed successfully.`);
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setActing('');
    }
  };

  if (authLoading || loading) {
    return <Loading label="Verifying admin access..." />;
  }

  if (!isAuthenticated || !isAdmin) {
    return (
      <div className="kb-card p-5 text-center kb-fade-in" style={{ maxWidth: 560 }}>
        <ShieldAlert size={44} className="text-danger mb-3" />
        <h4 className="fw-bold mb-2">Admin Access Required</h4>
        <p className="text-muted small mb-4">
          This dashboard is restricted to authenticated administrators. Fan accounts cannot control
          the live match simulator.
        </p>
        <div className="d-flex justify-content-center gap-2">
          {!isAuthenticated ? (
            <Link to="/login" state={{ from: '/admin' }} className="btn btn-kb-green px-4">
              Sign In as Admin
            </Link>
          ) : (
            <Link to="/matches/demo" className="btn btn-kb-navy px-4">
              Back to Live Match
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="kb-fade-in">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div>
          <h3 className="kb-display-font fw-bold mb-1 d-flex align-items-center gap-2">
            <ShieldCheck size={24} style={{ color: '#00a859' }} /> Admin Dashboard
          </h3>
          <div className="text-muted small">
            Control the live delivery simulator for match <code>{MATCH_ID}</code>.
          </div>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
          onClick={() => runAction('status')}
          disabled={Boolean(acting)}
        >
          <RefreshCw size={14} /> Refresh Status
        </button>
      </div>

      <ErrorMessage message={error} onRetry={fetchStatus} />
      {notice && <div className="alert alert-success small rounded-3 py-2">{notice}</div>}

      <div className="row g-3 mb-4">
        <div className="col-6 col-md-3">
          <div className="kb-card p-3 h-100">
            <div className="text-muted small">Match Status</div>
            <div className="mt-2">
              <LiveBadge status={simState?.status || 'unknown'} />
            </div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="kb-card p-3 h-100">
            <div className="text-muted small">Simulator Loop</div>
            <div
              className={`kb-display-font fw-bold fs-4 mt-1 ${
                simState?.running ? 'text-success' : 'text-warning'
              }`}
            >
              {simState?.running ? 'RUNNING' : 'IDLE / PAUSED'}
            </div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="kb-card p-3 h-100">
            <div className="text-muted small">Last Ball Seq</div>
            <div className="kb-display-font fw-bold fs-3 text-dark mt-1">
              #{simState?.last_seq ?? 0}
            </div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="kb-card p-3 h-100">
            <div className="text-muted small">Target Match</div>
            <div className="kb-display-font fw-bold fs-4 text-dark mt-1">{MATCH_ID}</div>
          </div>
        </div>
      </div>

      <div className="kb-card p-4">
        <h5 className="fw-bold mb-3">Simulator Controls</h5>
        <div className="row g-2">
          <div className="col-6 col-md-4 col-lg">
            <button
              type="button"
              onClick={() => runAction('start')}
              disabled={Boolean(acting)}
              className="btn btn-kb-green w-100 d-inline-flex align-items-center justify-content-center gap-2"
            >
              <Play size={16} /> {acting === 'start' ? 'Starting...' : 'Start'}
            </button>
          </div>
          <div className="col-6 col-md-4 col-lg">
            <button
              type="button"
              onClick={() => runAction('resume')}
              disabled={Boolean(acting)}
              className="btn btn-primary w-100 d-inline-flex align-items-center justify-content-center gap-2"
              style={{ minHeight: 44 }}
            >
              <Play size={16} /> {acting === 'resume' ? 'Resuming...' : 'Resume'}
            </button>
          </div>
          <div className="col-6 col-md-4 col-lg">
            <button
              type="button"
              onClick={() => runAction('pause')}
              disabled={Boolean(acting)}
              className="btn btn-warning w-100 d-inline-flex align-items-center justify-content-center gap-2"
              style={{ minHeight: 44 }}
            >
              <Pause size={16} /> {acting === 'pause' ? 'Pausing...' : 'Pause'}
            </button>
          </div>
          <div className="col-6 col-md-6 col-lg">
            <button
              type="button"
              onClick={() => runAction('stop')}
              disabled={Boolean(acting)}
              className="btn btn-danger w-100 d-inline-flex align-items-center justify-content-center gap-2"
              style={{ minHeight: 44 }}
            >
              <Square size={16} /> {acting === 'stop' ? 'Stopping...' : 'Stop'}
            </button>
          </div>
          <div className="col-12 col-md-6 col-lg">
            <button
              type="button"
              onClick={() => runAction('step')}
              disabled={Boolean(acting)}
              className="btn btn-kb-navy w-100 d-inline-flex align-items-center justify-content-center gap-2"
            >
              <SkipForward size={16} /> {acting === 'step' ? 'Stepping...' : 'Step 1 Ball'}
            </button>
          </div>
        </div>

        {simState?.scoreboard && (
          <div className="mt-4 pt-3 border-top">
            <div className="small text-muted mb-1">Latest Scoreboard Snapshot (from Step)</div>
            <div className="fw-bold fs-5 text-dark">
              {simState.scoreboard.batting_team} {simState.scoreboard.runs}/
              {simState.scoreboard.wickets} ({simState.scoreboard.overs} ov, RR{' '}
              {Number(simState.scoreboard.run_rate).toFixed(2)})
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
