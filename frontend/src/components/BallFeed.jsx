import { Radio } from 'lucide-react';
import { BallItem } from './BallItem';

export function BallFeed({ balls = [] }) {
  return (
    <div className="kb-card overflow-hidden">
      <div className="d-flex align-items-center justify-content-between px-3 py-3 border-bottom bg-white">
        <div className="d-flex align-items-center gap-2">
          <Radio size={17} style={{ color: '#00a859' }} />
          <h6 className="mb-0 fw-bold">Ball-by-Ball Commentary</h6>
        </div>
        <span className="badge text-bg-light border text-secondary">{balls.length} recent</span>
      </div>

      {balls.length === 0 ? (
        <div className="text-center text-muted py-5 px-3 small">
          Waiting for the next delivery from the live simulator...
        </div>
      ) : (
        <div className="kb-ball-feed-scroll">
          {balls.map((ball) => (
            <BallItem key={ball.seq} ball={ball} />
          ))}
        </div>
      )}
    </div>
  );
}
