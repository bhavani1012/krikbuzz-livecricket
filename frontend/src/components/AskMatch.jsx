import { Bot, Send, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { getApiErrorMessage } from '../utils/formatScore';
import { ErrorMessage } from './ErrorMessage';

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'What are the total runs?',
  'Who is the top bowler?',
  'How many wickets have fallen?',
  'What is the current run rate?',
  'How many extras have been bowled?',
];

export function AskMatch({ onAsk }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState([]);

  const submitQuestion = async (qText) => {
    const trimmed = qText.trim();
    if (trimmed.length < 2) {
      setError('Please enter at least 2 characters for your question.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const data = await onAsk(trimmed);
      setHistory((prev) => [
        { id: Date.now(), question: trimmed, answer: data.answer },
        ...prev,
      ]);
      setQuestion('');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitQuestion(question);
  };

  return (
    <div className="kb-card p-3 p-sm-4">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div className="d-flex align-items-center gap-2">
          <Bot size={22} style={{ color: '#00a859' }} />
          <h5 className="mb-0 fw-bold">Ask the Match</h5>
        </div>
        <span className="badge text-bg-light border text-secondary d-inline-flex align-items-center gap-1">
          <Sparkles size={12} /> Grounded in Live SQLite Stats
        </span>
      </div>

      <p className="text-muted small mb-3">
        Ask questions about scores, top scorers, wickets, bowlers, extras, or run rate. Answers are
        computed strictly from real recorded deliveries.
      </p>

      <div className="d-flex flex-wrap gap-2 mb-3">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => submitQuestion(q)}
            className="btn btn-sm btn-outline-secondary rounded-pill"
          >
            {q}
          </button>
        ))}
      </div>

      <ErrorMessage message={error} />

      <form onSubmit={handleSubmit} className="d-flex gap-2 mb-4">
        <input
          type="text"
          className="form-control"
          style={{ minHeight: 46 }}
          placeholder="Ask anything about India vs Australia..."
          maxLength={500}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={loading}
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="btn btn-kb-green px-3 px-sm-4 d-inline-flex align-items-center gap-2 flex-shrink-0"
        >
          <Send size={16} />
          <span className="d-none d-sm-inline">{loading ? 'Asking...' : 'Ask'}</span>
        </button>
      </form>

      {history.length === 0 ? (
        <div className="rounded-3 bg-light border text-center text-muted py-4 px-3 small">
          Tap a suggested question above or type your own to get instant match insights.
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {history.map((item) => (
            <div key={item.id} className="rounded-3 border bg-light p-3 kb-fade-in">
              <div className="fw-semibold text-dark small mb-2">Q: {item.question}</div>
              <div className="bg-white rounded-2 border p-3 small text-secondary" style={{ lineHeight: 1.55 }}>
                {item.answer}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
