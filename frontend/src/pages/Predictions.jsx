import { useCallback, useEffect, useState } from 'react';
import { ErrorMessage } from '../components/ErrorMessage';
import { Leaderboard } from '../components/Leaderboard';
import { Loading } from '../components/Loading';
import { PredictionCard } from '../components/PredictionCard';
import { useAuth } from '../hooks/useAuth';
import { useWebSocket } from '../hooks/useWebSocket';
import { getMatchDetails } from '../services/matchService';
import { getLeaderboard, getMyPredictions, submitPrediction } from '../services/predictionService';
import { getApiErrorMessage } from '../utils/formatScore';

const MATCH_ID = 'demo';

export default function Predictions() {
  const { user, isAuthenticated } = useAuth();
  const [match, setMatch] = useState(null);
  const [wsSince, setWsSince] = useState(null);
  const [predictions, setPredictions] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [detail, lb] = await Promise.all([
        getMatchDetails(MATCH_ID),
        getLeaderboard(MATCH_ID),
      ]);
      setMatch(detail);
      setWsSince(Number(detail.last_seq ?? 0));
      setLeaderboard(lb);
      if (isAuthenticated) {
        const mine = await getMyPredictions(MATCH_ID);
        setPredictions(mine);
      } else {
        setPredictions([]);
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleBall = useCallback((event) => {
    if (event.scoreboard) {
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

  const handlePredictionScored = useCallback(async () => {
    try {
      const lb = await getLeaderboard(MATCH_ID);
      setLeaderboard(lb);
      if (isAuthenticated) {
        const mine = await getMyPredictions(MATCH_ID);
        setPredictions(mine);
      }
    } catch {
      // silent refresh error
    }
  }, [isAuthenticated]);

  useWebSocket({
    matchId: MATCH_ID,
    initialSince: wsSince,
    enabled: wsSince !== null,
    onBall: handleBall,
    onPredictionScored: handlePredictionScored,
  });

  const handleSubmit = async (payload) => {
    setSubmitting(true);
    try {
      const created = await submitPrediction(MATCH_ID, payload);
      setPredictions((prev) => [...prev, created]);
      const lb = await getLeaderboard(MATCH_ID);
      setLeaderboard(lb);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="kb-fade-in">
      <div className="mb-3">
        <h3 className="kb-display-font fw-bold mb-1">Over Predictions</h3>
        <div className="text-muted small">
          Predict runs for upcoming overs in <strong>India vs Australia</strong> (demo).
        </div>
      </div>

      <ErrorMessage message={error} onRetry={loadData} />

      {loading ? (
        <Loading label="Loading prediction arena..." />
      ) : (
        <div className="row g-3">
          <div className="col-12 col-lg-7">
            <PredictionCard
              match={match}
              predictions={predictions}
              isAuthenticated={isAuthenticated}
              onSubmit={handleSubmit}
              submitting={submitting}
            />
          </div>
          <div className="col-12 col-lg-5">
            <Leaderboard entries={leaderboard} currentUserId={user?.id} />
          </div>
        </div>
      )}
    </div>
  );
}
