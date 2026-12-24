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

function mergeChatMessages(existing = [], incoming = []) {
  const byId = new Map();
  for (const m of existing) {
    if (m && m.id !== undefined && m.id !== null) {
      byId.set(Number(m.id), m);
    }
  }
  for (const m of incoming) {
    if (m && m.id !== undefined && m.id !== null) {
      byId.set(Number(m.id), m);
    }
  }
  return Array.from(byId.values()).sort((a, b) => Number(a.id) - Number(b.id));
}

export default function FanChat() {
  const { user, isAuthenticated } = useAuth();
  const [messages, setMessages] = useState([]);
  const [wsSince, setWsSince] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const syncHistory = useCallback(async () => {
    try {
      const history = await getChatHistory(MATCH_ID, 50);
      setMessages((prev) => mergeChatMessages(prev, history));
      setError('');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  }, []);

  const loadChat = useCallback(async () => {
    setError('');
    // Load chat history independently so a match-details error never hides saved messages
    const [historyResult, detailResult] = await Promise.allSettled([
      getChatHistory(MATCH_ID, 50),
      getMatchDetails(MATCH_ID),
    ]);

    if (historyResult.status === 'fulfilled') {
      setMessages((prev) => mergeChatMessages(prev, historyResult.value));
    } else {
      setError(getApiErrorMessage(historyResult.reason));
    }

    if (detailResult.status === 'fulfilled') {
      setWsSince(Number(detailResult.value.last_seq ?? 0));
    } else if (wsSince === null) {
      setWsSince(0);
    }

    setLoading(false);
  }, [wsSince]);

  useEffect(() => {
    loadChat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      syncHistory();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [syncHistory]);

  const handleChatEvent = useCallback((event) => {
    const msg = event.message;
    if (!msg) return;
    setMessages((prev) => mergeChatMessages(prev, [msg]));
  }, []);

  const { status: wsStatus } = useWebSocket({
    matchId: MATCH_ID,
    initialSince: wsSince,
    enabled: wsSince !== null,
    onChat: handleChatEvent,
    onReconnect: syncHistory,
  });

  const handleSend = async (text) => {
    setSending(true);
    try {
      const created = await sendChatMessage(MATCH_ID, text);
      setMessages((prev) => mergeChatMessages(prev, [created]));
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
