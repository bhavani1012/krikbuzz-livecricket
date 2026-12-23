import { MessageSquare, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../utils/formatScore';
import { ChatMessage } from './ChatMessage';
import { ErrorMessage } from './ErrorMessage';

export function ChatBox({
  messages = [],
  currentUserId = null,
  isAuthenticated = false,
  onSend,
  sending = false,
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) {
      setError('Please enter a message before sending.');
      return;
    }
    setError('');
    try {
      await onSend(trimmed);
      setText('');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="kb-card p-3 p-sm-4">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div className="d-flex align-items-center gap-2">
          <MessageSquare size={20} style={{ color: '#00a859' }} />
          <h5 className="mb-0 fw-bold">Live Fan Chat</h5>
        </div>
        <span className="badge text-bg-light border text-secondary">
          AI Moderated • Max 5 msgs / 10s
        </span>
      </div>

      <div className="kb-chat-scroll p-3 mb-3">
        {messages.length === 0 ? (
          <div className="h-100 d-flex align-items-center justify-content-center text-muted small text-center">
            No messages yet. Start cheering for your team!
          </div>
        ) : (
          messages.map((msg) => (
            <ChatMessage
              key={msg.id}
              message={msg}
              isOwn={Boolean(currentUserId && msg.user_id === currentUserId)}
            />
          ))
        )}
        <div ref={endRef} />
      </div>

      <ErrorMessage message={error} />

      {isAuthenticated ? (
        <form onSubmit={handleSubmit} className="d-flex gap-2">
          <input
            type="text"
            className="form-control"
            style={{ minHeight: 44 }}
            placeholder="Share your reaction to the match..."
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={sending}
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            className="btn btn-kb-green px-3 d-inline-flex align-items-center gap-2 flex-shrink-0"
          >
            <Send size={16} />
            <span className="d-none d-sm-inline">{sending ? 'Sending...' : 'Send'}</span>
          </button>
        </form>
      ) : (
        <div className="rounded-3 bg-light border p-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
          <span className="small text-muted">Login to join the live fan conversation.</span>
          <Link to="/login" className="btn btn-sm btn-kb-green px-3" style={{ minHeight: 36 }}>
            Login to Chat
          </Link>
        </div>
      )}
    </div>
  );
}
