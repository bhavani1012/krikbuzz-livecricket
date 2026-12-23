import { AskMatch } from '../components/AskMatch';
import { askMatch } from '../services/aiService';

const MATCH_ID = 'demo';

export default function AskTheMatch() {
  const handleAsk = async (question) => {
    return askMatch(MATCH_ID, question);
  };

  return (
    <div className="kb-fade-in">
      <div className="mb-3">
        <h3 className="kb-display-font fw-bold mb-1">Ask the Match</h3>
        <div className="text-muted small">
          AI-powered Q&amp;A strictly grounded in live SQLite statistics for India vs Australia.
        </div>
      </div>

      <AskMatch onAsk={handleAsk} />
    </div>
  );
}
