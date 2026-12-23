import { Trophy } from 'lucide-react';

export function Leaderboard({ entries = [], currentUserId = null }) {
  return (
    <div className="kb-card overflow-hidden">
      <div className="d-flex align-items-center justify-content-between px-3 px-sm-4 py-3 border-bottom bg-white">
        <div className="d-flex align-items-center gap-2">
          <Trophy size={20} style={{ color: '#f59e0b' }} />
          <h5 className="mb-0 fw-bold">Prediction Leaderboard</h5>
        </div>
        <span className="badge text-bg-light border text-secondary">
          {entries.length} {entries.length === 1 ? 'player' : 'players'}
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="text-center text-muted py-5 px-3 small">
          No predictions have been scored yet. Submit a prediction to claim the #1 spot!
        </div>
      ) : (
        <div className="table-responsive">
          <table className="table kb-table mb-0 align-middle">
            <thead className="table-light">
              <tr>
                <th className="ps-3 ps-sm-4">Rank</th>
                <th>Fan</th>
                <th className="text-center">Picks</th>
                <th className="text-center d-none d-sm-table-cell">Exact</th>
                <th className="text-center d-none d-sm-table-cell">Adjacent</th>
                <th className="text-end pe-3 pe-sm-4">Points</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                const isMe = currentUserId && entry.user_id === currentUserId;
                const rankBadgeClass =
                  entry.rank === 1
                    ? 'text-bg-warning'
                    : entry.rank === 2
                      ? 'text-bg-secondary'
                      : entry.rank === 3
                        ? 'text-bg-dark'
                        : 'text-bg-light border text-secondary';

                return (
                  <tr key={entry.user_id} className={isMe ? 'table-success' : ''}>
                    <td className="ps-3 ps-sm-4">
                      <span
                        className={`badge rounded-pill ${rankBadgeClass}`}
                        style={{ minWidth: 30 }}
                      >
                        #{entry.rank}
                      </span>
                    </td>
                    <td>
                      <span className="fw-semibold text-dark">{entry.name}</span>
                      {isMe && (
                        <span className="badge text-bg-success ms-2" style={{ fontSize: '0.68rem' }}>
                          You
                        </span>
                      )}
                    </td>
                    <td className="text-center text-muted">
                      {entry.scored_count}/{entry.predictions_count}
                    </td>
                    <td className="text-center d-none d-sm-table-cell text-success fw-semibold">
                      {entry.exact_hits}
                    </td>
                    <td className="text-center d-none d-sm-table-cell text-primary fw-semibold">
                      {entry.adjacent_hits}
                    </td>
                    <td className="text-end pe-3 pe-sm-4">
                      <span className="kb-display-font fw-bold fs-5 text-dark">
                        {entry.total_points}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
