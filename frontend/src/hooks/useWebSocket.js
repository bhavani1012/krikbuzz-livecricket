import { useEffect, useRef, useState } from 'react';
import { getWebSocketUrl } from '../services/api';

/**
 * Reliable WebSocket hook for Krikbuzz Live.
 * - Starts from the provided `initialSince` (e.g. match.last_seq) so it does not replay old history.
 * - Tracks the highest received ball `seq` and resumes with `since=<lastSeq>` on reconnect.
 * - Deduplicates ball events by sequence number.
 * - Reacts immediately to browser online/offline transitions.
 * - Invokes optional `onReconnect(lastSeq)` when a dropped connection re-establishes.
 * - Supports ping keepalive and clean unmount teardown.
 */
export function useWebSocket({
  matchId = 'demo',
  initialSince = null,
  enabled = true,
  onBall,
  onCommentary,
  onChat,
  onPredictionScored,
  onReconnect,
}) {
  const [status, setStatus] = useState('idle'); // idle | connecting | connected | reconnecting | disconnected
  const [lastSeq, setLastSeq] = useState(0);

  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const pingTimerRef = useRef(null);
  const lastSeqRef = useRef(0);
  const seenSeqsRef = useRef(new Set());
  const attemptRef = useRef(0);
  const hasConnectedOnceRef = useRef(false);
  const needsReconnectSyncRef = useRef(false);
  const unmountedRef = useRef(false);

  const callbacksRef = useRef({
    onBall,
    onCommentary,
    onChat,
    onPredictionScored,
    onReconnect,
  });
  useEffect(() => {
    callbacksRef.current = {
      onBall,
      onCommentary,
      onChat,
      onPredictionScored,
      onReconnect,
    };
  }, [onBall, onCommentary, onChat, onPredictionScored, onReconnect]);

  useEffect(() => {
    unmountedRef.current = false;
    if (!enabled || !matchId || initialSince === null || initialSince === undefined) {
      return undefined;
    }

    lastSeqRef.current = Math.max(0, Number(initialSince) || 0);
    setLastSeq(lastSeqRef.current);
    seenSeqsRef.current = new Set();
    attemptRef.current = 0;
    hasConnectedOnceRef.current = false;
    needsReconnectSyncRef.current = false;

    function clearTimers() {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (pingTimerRef.current) {
        clearInterval(pingTimerRef.current);
        pingTimerRef.current = null;
      }
    }

    function connect() {
      if (unmountedRef.current) return;
      clearTimers();

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        needsReconnectSyncRef.current = hasConnectedOnceRef.current;
        setStatus('disconnected');
        return;
      }

      setStatus(attemptRef.current === 0 && !hasConnectedOnceRef.current ? 'connecting' : 'reconnecting');
      const wsUrl = getWebSocketUrl(matchId, lastSeqRef.current);

      let socket;
      try {
        socket = new WebSocket(wsUrl);
      } catch {
        scheduleReconnect();
        return;
      }
      wsRef.current = socket;

      socket.onopen = () => {
        if (unmountedRef.current || wsRef.current !== socket) return;
        const shouldNotifyReconnect = hasConnectedOnceRef.current && needsReconnectSyncRef.current;
        hasConnectedOnceRef.current = true;
        needsReconnectSyncRef.current = false;
        attemptRef.current = 0;
        setStatus('connected');

        if (shouldNotifyReconnect) {
          callbacksRef.current.onReconnect?.(lastSeqRef.current);
        }

        pingTimerRef.current = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send('ping');
          }
        }, 25000);
      };

      socket.onmessage = (event) => {
        if (unmountedRef.current) return;
        let payload;
        try {
          payload = JSON.parse(event.data);
        } catch {
          return;
        }
        if (!payload || typeof payload !== 'object') return;

        if (payload.type === 'ball') {
          const seq = Number(payload.seq);
          if (!Number.isFinite(seq)) return;
          if (seenSeqsRef.current.has(seq)) return;
          seenSeqsRef.current.add(seq);
          // Bound memory on long-running sessions
          if (seenSeqsRef.current.size > 500) {
            const oldest = seenSeqsRef.current.values().next().value;
            seenSeqsRef.current.delete(oldest);
          }
          if (seq > lastSeqRef.current) {
            lastSeqRef.current = seq;
            setLastSeq(seq);
          }
          callbacksRef.current.onBall?.(payload);
        } else if (payload.type === 'commentary') {
          callbacksRef.current.onCommentary?.(payload);
        } else if (payload.type === 'chat') {
          callbacksRef.current.onChat?.(payload);
        } else if (payload.type === 'prediction_scored') {
          callbacksRef.current.onPredictionScored?.(payload);
        }
      };

      socket.onerror = () => {
        // onclose will trigger reconnection cleanly
      };

      socket.onclose = () => {
        if (pingTimerRef.current) {
          clearInterval(pingTimerRef.current);
          pingTimerRef.current = null;
        }
        if (unmountedRef.current || wsRef.current !== socket) return;
        wsRef.current = null;
        if (hasConnectedOnceRef.current) {
          needsReconnectSyncRef.current = true;
        }
        scheduleReconnect();
      };
    }

    function scheduleReconnect() {
      if (unmountedRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setStatus('disconnected');
        return;
      }
      attemptRef.current += 1;
      const delayMs = Math.min(15000, 1000 * Math.pow(1.6, attemptRef.current - 1));
      setStatus('reconnecting');
      reconnectTimerRef.current = setTimeout(connect, delayMs);
    }

    function handleOffline() {
      if (unmountedRef.current) return;
      clearTimers();
      if (hasConnectedOnceRef.current) {
        needsReconnectSyncRef.current = true;
      }
      if (wsRef.current) {
        const closing = wsRef.current;
        wsRef.current = null;
        closing.onclose = null;
        closing.close();
      }
      setStatus('disconnected');
    }

    function handleOnline() {
      if (unmountedRef.current) return;
      clearTimers();
      attemptRef.current = 0;
      if (hasConnectedOnceRef.current) {
        needsReconnectSyncRef.current = true;
      }
      if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED) {
        connect();
      }
    }

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    connect();

    return () => {
      unmountedRef.current = true;
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      clearTimers();
      if (wsRef.current) {
        const closing = wsRef.current;
        wsRef.current = null;
        closing.onclose = null;
        closing.close();
      }
      setStatus('disconnected');
    };
  }, [matchId, initialSince, enabled]);

  return { status, lastSeq };
}
