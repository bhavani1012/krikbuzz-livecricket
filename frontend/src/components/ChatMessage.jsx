import { formatTime } from '../utils/formatScore';

export function ChatMessage({ message, isOwn = false }) {
  return (
    <div className={`d-flex flex-column mb-3 ${isOwn ? 'align-items-end' : 'align-items-start'}`}>
      <div className="d-flex align-items-center gap-2 mb-1 px-1">
        <span className="fw-semibold text-secondary" style={{ fontSize: '0.75rem' }}>
          {isOwn ? 'You' : message.user_name}
        </span>
        <span className="text-muted" style={{ fontSize: '0.68rem' }}>
          {formatTime(message.created_at)}
        </span>
      </div>
      <div
        className={`kb-chat-bubble small ${isOwn ? 'kb-chat-bubble-own' : 'kb-chat-bubble-other'}`}
      >
        {message.text}
      </div>
    </div>
  );
}
