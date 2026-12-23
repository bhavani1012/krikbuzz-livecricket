import { CheckCircle2, Clock, Lock, Target } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../utils/formatScore';
import { ErrorMessage } from './ErrorMessage';

const BUCKETS = [
  { value: '0-5', label: '0 – 5 Runs', hint: 'Quiet over' },
  { value: '6-10', label: '6 – 10 Runs', hint: 'Balanced over' },
  { value: '11+', label: '11+ Runs', hint: 'Big over' },
];

export function PredictionCard({
  match,
  predictions = [],
  isAuthenticated,
  onSubmit,
  submitting = false,
}) {
  const currentInnings = match?.current_innings || 1;
  const currentOver = match?.scoreboard?.current_over || 1;
  const oversLimit = match?.overs_limit || 20;
  const suggestedOver = Math.min(oversLimit, currentOver + 1);

  const [over, setOver] = useState(suggestedOver);
  const [bucket, setBucket] = useState('6-10');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await onSubmit({ innings: currentInnings, over: Number(over), bucket });
      setSuccess(`Prediction locked in: Innings ${currentInnings}, Over ${over} → ${bucket} runs.`);
      if (Number(over) < oversLimit) {
        setOver(Math.min(oversLimit, Number(over) + 1));
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="kb-card p-3 p-sm-4">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div className="d-flex align-items-center gap-2">
          <Target size={20} style={{ color: '#00a859' }} />
          <h5 className="mb-0 fw-bold">Predict Runs in an Over</h5>
        </div>
        <span className="badge text-bg-light border text-secondary">
          Inn {currentInnings} • Live Over {currentOver}
        </span>
      </div>

      <div className="rounded-3 bg-light border p-3 mb-3 small text-muted">
        <strong className="text-dark">Scoring rules:</strong> Exact bucket ={' '}
        <strong className="text-success">10 pts</strong> • Adjacent bucket ={' '}
        <strong className="text-primary">3 pts</strong> • Opposite = <strong>0 pts</strong>.
        Predictions lock as soon as the first ball (including extras) of the over is bowled.
      </div>

      {!isAuthenticated ? (
        <div className="text-center py-4">
          <Lock size={28} className="text-muted mb-2" />
          <p className="text-muted small mb-3">Log in to submit predictions and climb the leaderboard.</p>
          <div className="d-flex justify-content-center gap-2">
            <Link to="/login" className="btn btn-kb-green px-4">
              Login to Predict
            </Link>
            <Link to="/signup" className="btn btn-outline-secondary px-4 d-inline-flex align-items-center">
              Sign Up
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          <ErrorMessage message={error} />
          {success && (
            <div className="alert alert-success small d-flex align-items-center gap-2 py-2 rounded-3">
              <CheckCircle2 size={16} />
              <span>{success}</span>
            </div>
          )}

          <div className="row g-3 mb-3">
            <div className="col-6 col-sm-4">
              <label className="form-label small fw-semibold text-secondary mb-1">Innings</label>
              <input
                type="number"
                className="form-control"
                value={currentInnings}
                disabled
                readOnly
              />
            </div>
            <div className="col-6 col-sm-8">
              <label htmlFor="pred-over" className="form-label small fw-semibold text-secondary mb-1">
                Target Over (upcoming: {suggestedOver}–{oversLimit})
              </label>
              <input
                id="pred-over"
                type="number"
                className="form-control"
                min={1}
                max={oversLimit}
                value={over}
                onChange={(e) => setOver(e.target.value)}
                required
              />
            </div>
          </div>

          <label className="form-label small fw-semibold text-secondary mb-2">
            Choose Run Bucket
          </label>
          <div className="row g-2 mb-3">
            {BUCKETS.map((item) => (
              <div className="col-12 col-sm-4" key={item.value}>
                <button
                  type="button"
                  onClick={() => setBucket(item.value)}
                  className={`kb-bucket-btn w-100 p-2 ${bucket === item.value ? 'selected' : ''}`}
                >
                  <div>{item.label}</div>
                  <div
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 500,
                      opacity: bucket === item.value ? 0.9 : 0.65,
                    }}
                  >
                    {item.hint}
                  </div>
                </button>
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={submitting || currentOver >= oversLimit}
            className="btn btn-kb-green w-100"
          >
            {submitting ? 'Submitting Prediction...' : `Submit Prediction (${bucket})`}
          </button>
          {currentOver >= oversLimit && (
            <div className="small text-warning mt-2">
              Current innings is on its final over. Predictions will reopen when the next innings begins.
            </div>
          )}
        </form>
      )}

      {isAuthenticated && (
        <div className="mt-4 pt-3 border-top">
          <h6 className="fw-bold mb-3">My Predictions ({predictions.length})</h6>
          {predictions.length === 0 ? (
            <div className="text-muted small py-2">No predictions submitted yet for this match.</div>
          ) : (
            <div className="table-responsive">
              <table className="table table-sm kb-table mb-0">
                <thead>
                  <tr>
                    <th>Inn</th>
                    <th>Over</th>
                    <th>Pick</th>
                    <th>Actual</th>
                    <th>Status</th>
                    <th className="text-end">Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {predictions.map((p) => {
                    const isLockedPending =
                      p.status === 'pending' &&
                      (p.innings < currentInnings ||
                        (p.innings === currentInnings && p.over <= currentOver));
                    return (
                      <tr key={p.id}>
                        <td>{p.innings}</td>
                        <td className="fw-semibold">Over {p.over}</td>
                        <td>
                          <span className="badge text-bg-light border text-dark">{p.bucket}</span>
                        </td>
                        <td>
                          {p.actual_runs !== null && p.actual_runs !== undefined
                            ? `${p.actual_runs} (${p.actual_bucket})`
                            : '—'}
                        </td>
                        <td>
                          {p.status === 'scored' ? (
                            <span className="badge text-bg-success">Scored</span>
                          ) : isLockedPending ? (
                            <span className="badge text-bg-warning d-inline-flex align-items-center gap-1">
                              <Lock size={10} /> Locked
                            </span>
                          ) : (
                            <span className="badge text-bg-secondary d-inline-flex align-items-center gap-1">
                              <Clock size={10} /> Pending
                            </span>
                          )}
                        </td>
                        <td className="text-end fw-bold">
                          {p.points_awarded !== null && p.points_awarded !== undefined
                            ? p.points_awarded
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
