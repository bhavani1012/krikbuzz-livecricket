import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ErrorMessage } from '../components/ErrorMessage';
import { Leaderboard as LeaderboardTable } from '../components/Leaderboard';
import { Loading } from '../components/Loading';
import { useAuth } from '../hooks/useAuth';
import { getLeaderboard } from '../services/predictionService';
import { getApiErrorMessage } from '../utils/formatScore';

const MATCH_ID = 'demo';

export default function Leaderboard() {
  const { user } = useAuth();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchLeaderboard = useCallback(async () => {
    setError('');
    try {
      const data = await getLeaderboard(MATCH_ID);
      setEntries(data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLeaderboard();
    const timer = setInterval(fetchLeaderboard, 10000);
    return () => clearInterval(timer);
  }, [fetchLeaderboard]);

  return (
    <div className="kb-fade-in">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div>
          <h3 className="kb-display-font fw-bold mb-1">Leaderboard</h3>
          <div className="text-muted small">
            Live prediction rankings for India vs Australia.
          </div>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
          onClick={fetchLeaderboard}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <ErrorMessage message={error} onRetry={fetchLeaderboard} />

      {loading ? (
        <Loading label="Loading leaderboard..." />
      ) : (
        <LeaderboardTable entries={entries} currentUserId={user?.id} />
      )}
    </div>
  );
}
