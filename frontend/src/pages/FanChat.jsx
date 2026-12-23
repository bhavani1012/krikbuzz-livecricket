import { useCallback, useEffect, useState } from 'react';
import { ChatBox } from '../components/ChatBox';
import { ErrorMessage } from '../components/ErrorMessage';
import { Loading } from '../components/Loading';
import { useAuth } from '../hooks/useAuth';
import { useWebSocket } from '../hooks/useWebSocket';
import { getChatHistory, sendChatMessage } from '../services/chatService';
import { getMatchDetails } from '../services/matchService';
import { getApiErrorMessage } from '../utils/formatScore';

const MATCH_ID = 'demo';

export default function FanChat() {
  const { user, isAuthenticated } = useAuth();
  const [messages, setMessages] = useState([]);
  const [wsSince, setWsSince] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const loadChat = useCallback(async () => {
    setError('');
    try {
      const [history, detail] = await Promise.all([
        getChatHistory(MATCH_ID, 50),
        getMatchDetails(MATCH_ID),
      ]);
      setMessages(history);
      setWsSince(Number(detail.last_seq ?? 0));
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChat();
  }, [loadChat]);

  const handleChatEvent = useCallback((event) => {
    const msg = event.message;
    if (!msg) return;
    setMessages((prev) => {
      if (prev.some((m) => m.id === msg.id)) return prev;
      return [...prev, msg];
    });
  }, []);

  const { status: wsStatus } = useWebSocket({
    matchId: MATCH_ID,
    initialSince: wsSince,
    enabled: wsSince !== null,
    onChat: handleChatEvent,
  });

  const handleSend = async (text) => {
    setSending(true);
    try {
      const created = await sendChatMessage(MATCH_ID, text);
      setMessages((prev) => {
        if (prev.some((m) => m.id === created.id)) return prev;
        return [...prev, created];
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="kb-fade-in">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div>
          <h3 className="kb-display-font fw-bold mb-1">Fan Chat</h3>
          <div className="text-muted small">
            Cheer live with other fans watching India vs Australia.
          </div>
        </div>
        <span className="badge text-bg-light border text-secondary">
          WebSocket: {wsStatus === 'connected' ? 'Connected' : wsStatus}
        </span>
      </div>

      <ErrorMessage message={error} onRetry={loadChat} />

      {loading ? (
        <Loading label="Loading fan chat..." />
      ) : (
        <ChatBox
          messages={messages}
          currentUserId={user?.id}
          isAuthenticated={isAuthenticated}
          onSend={handleSend}
          sending={sending}
        />
      )}
    </div>
  );
}
