import { ArrowLeft, Bot, History, MessageSquare, RefreshCw, Target, Trophy, Volume2, VolumeX, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BallFeed } from '../components/BallFeed';
import { BoundaryCelebration } from '../components/BoundaryCelebration';
import { ErrorMessage } from '../components/ErrorMessage';
import { Loading } from '../components/Loading';
import { Scoreboard } from '../components/Scoreboard';
import { useWebSocket } from '../hooks/useWebSocket';
import { getBallsSince, getMatchDetails } from '../services/matchService';
import { formatTime, getApiErrorMessage, getGenuineBoundaryType } from '../utils/formatScore';
import {
  getSavedMutePreference,
  isSpeechSupported,
  markDeliveryAnnounced,
  saveMutePreference,
  speakDeliveryCommentary,
  stopVoiceCommentary,
  unlockVoiceCommentary,
} from '../utils/voiceCommentary';

const RECENT_HISTORY_COUNT = 30;
const MAX_DISPLAY_BALLS = 60;
const MAX_CACHED_BALLS = 30;

function getCacheKey(matchId) {
  return `krikbuzz_match_cache_${matchId}`;
}

function readMatchCache(matchId) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(getCacheKey(matchId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.match ||
      typeof parsed.match !== 'object' ||
      !parsed.scoreboard ||
      typeof parsed.scoreboard !== 'object' ||
      !Array.isArray(parsed.balls) ||
      !Number.isFinite(Number(parsed.lastSeq))
    ) {
      return null;
    }
    return {
      match: parsed.match,
      scoreboard: parsed.scoreboard,
      balls: parsed.balls.filter((b) => b && Number.isFinite(Number(b.seq))).slice(0, MAX_CACHED_BALLS),
      lastSeq: Number(parsed.lastSeq),
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : null,
    };
  } catch {
    return null;
  }
}

function writeMatchCache(matchId, snapshot) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (!snapshot?.match || !snapshot?.scoreboard) return;
    // Store ONLY public match snapshot — never auth tokens, passwords, or personal info.
    const payload = {
      match: snapshot.match,
      scoreboard: snapshot.scoreboard,
      balls: Array.isArray(snapshot.balls) ? snapshot.balls.slice(0, MAX_CACHED_BALLS) : [],
      lastSeq: Math.max(0, Number(snapshot.lastSeq) || 0),
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(getCacheKey(matchId), JSON.stringify(payload));
  } catch {
    // Ignore quota or disabled-storage errors safely.
  }
}

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Merge deliveries deduplicated by numeric `seq`, preserving non-empty commentary,
 * ordered newest-first, and bounded to MAX_DISPLAY_BALLS.
 */
function mergeBalls(existing = [], incoming = []) {
  const bySeq = new Map();
  for (const ball of existing) {
    const seq = Number(ball?.seq);
    if (!Number.isFinite(seq)) continue;
    bySeq.set(seq, ball);
  }
  for (const ball of incoming) {
    const seq = Number(ball?.seq);
    if (!Number.isFinite(seq)) continue;
    const prev = bySeq.get(seq);
    if (!prev) {
      bySeq.set(seq, ball);
    } else {
      const mergedCommentary = hasText(ball.commentary)
        ? ball.commentary
        : hasText(prev.commentary)
          ? prev.commentary
          : ball.commentary ?? prev.commentary ?? null;
      bySeq.set(seq, { ...prev, ...ball, commentary: mergedCommentary });
    }
  }
  return Array.from(bySeq.values())
    .sort((a, b) => Number(b.seq) - Number(a.seq))
    .slice(0, MAX_DISPLAY_BALLS);
}

export default function MatchDetails() {
  const { id } = useParams();
  const matchId = id || 'demo';

  const [match, setMatch] = useState(null);
  const [scoreboard, setScoreboard] = useState(null);
  const [balls, setBalls] = useState([]);
  const [wsSince, setWsSince] = useState(null);
  const [activeTab, setActiveTab] = useState('commentary');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [usingCache, setUsingCache] = useState(false);
  const [cacheSavedAt, setCacheSavedAt] = useState(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [celebration, setCelebration] = useState(null);
  const [voiceMuted, setVoiceMuted] = useState(() => getSavedMutePreference());
  const [voiceNeedsUnlock, setVoiceNeedsUnlock] = useState(false);

  const latestSeqRef = useRef(0);
  const initialLoadedSeqRef = useRef(0);
  const celebratedSeqsRef = useRef(new Set());
  const voiceMutedRef = useRef(voiceMuted);
  const matchRef = useRef(null);
  const scoreboardRef = useRef(null);
  const ballsRef = useRef([]);
  const syncInFlightRef = useRef(false);

  useEffect(() => {
    voiceMutedRef.current = voiceMuted;
  }, [voiceMuted]);

  useEffect(() => () => stopVoiceCommentary(), []);

  const handleToggleVoice = () => {
    const nextMuted = !voiceMutedRef.current;
    voiceMutedRef.current = nextMuted;
    setVoiceMuted(nextMuted);
    saveMutePreference(nextMuted);
    if (nextMuted) {
      stopVoiceCommentary();
    } else {
      unlockVoiceCommentary();
      setVoiceNeedsUnlock(false);
    }
  };

  const handleEnableVoice = () => {
    voiceMutedRef.current = false;
    setVoiceMuted(false);
    saveMutePreference(false);
    unlockVoiceCommentary();
    setVoiceNeedsUnlock(false);
  };

  const handleCelebrationDone = useCallback(() => {
    setCelebration(null);
  }, []);

  useEffect(() => {
    matchRef.current = match;
  }, [match]);
  useEffect(() => {
    scoreboardRef.current = scoreboard;
  }, [scoreboard]);
  useEffect(() => {
    ballsRef.current = balls;
  }, [balls]);

  const loadMatch = useCallback(async () => {
    setError('');
    setLoading(true);
    latestSeqRef.current = 0;

    // Show offline read-only fallback snapshot immediately only if cached
    const cached = readMatchCache(matchId);
    if (cached && typeof navigator !== 'undefined' && navigator.onLine === false) {
      setMatch(cached.match);
      setScoreboard(cached.scoreboard);
      setBalls(mergeBalls([], cached.balls));
      latestSeqRef.current = cached.lastSeq;
      initialLoadedSeqRef.current = cached.lastSeq;
      cached.balls.forEach((b) => markDeliveryAnnounced(matchId, b.seq));
      setWsSince(cached.lastSeq);
      setUsingCache(true);
      setCacheSavedAt(cached.savedAt);
      setLoading(false);
      return;
    }

    try {
      const detail = await getMatchDetails(matchId);
      const lastSeq = Number(detail.last_seq ?? 0);
      const historySince = Math.max(0, lastSeq - RECENT_HISTORY_COUNT);
      const recent = await getBallsSince(matchId, historySince);
      const mergedBalls = mergeBalls([], recent);

      latestSeqRef.current = lastSeq;
      initialLoadedSeqRef.current = lastSeq;
      celebratedSeqsRef.current = new Set(mergedBalls.map((b) => Number(b.seq)));
      mergedBalls.forEach((b) => markDeliveryAnnounced(matchId, b.seq));
      setMatch(detail);
      setScoreboard(detail.scoreboard || null);
      setBalls(mergedBalls);
      setWsSince(lastSeq);
      setUsingCache(false);
      setCacheSavedAt(null);
      writeMatchCache(matchId, {
        match: detail,
        scoreboard: detail.scoreboard || null,
        balls: mergedBalls,
        lastSeq,
      });
    } catch (err) {
      if (cached) {
        setMatch(cached.match);
        setScoreboard(cached.scoreboard);
        setBalls(mergeBalls([], cached.balls));
        latestSeqRef.current = cached.lastSeq;
        setWsSince(cached.lastSeq);
        setUsingCache(true);
        setCacheSavedAt(cached.savedAt);
      }
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  const syncLatestState = useCallback(async () => {
    if (syncInFlightRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    syncInFlightRef.current = true;
    setSyncing(true);
    try {
      const detail = await getMatchDetails(matchId);
      const detailSeq = Number(detail.last_seq ?? 0);
      const historySince = Math.max(
        0,
        Math.max(latestSeqRef.current, detailSeq) - RECENT_HISTORY_COUNT
      );
      const recent = await getBallsSince(matchId, historySince);

      const nextBalls = mergeBalls(ballsRef.current, recent);
      ballsRef.current = nextBalls;
      setBalls(nextBalls);
      // Mark balls recovered via REST sync as already seen so reconnect never repeats old voice commentary
      nextBalls.forEach((b) => markDeliveryAnnounced(matchId, b.seq));

      let nextMatch = matchRef.current;
      let nextScoreboard = scoreboardRef.current;
      // Never overwrite newer WebSocket state with an older REST response.
      if (detailSeq >= latestSeqRef.current) {
        latestSeqRef.current = detailSeq;
        nextMatch = detail;
        nextScoreboard = detail.scoreboard || scoreboardRef.current;
        matchRef.current = nextMatch;
        scoreboardRef.current = nextScoreboard;
        setMatch(nextMatch);
        setScoreboard(nextScoreboard);
      }

      setUsingCache(false);
      setCacheSavedAt(null);
      setError('');
      if (nextMatch && nextScoreboard) {
        writeMatchCache(matchId, {
          match: nextMatch,
          scoreboard: nextScoreboard,
          balls: nextBalls,
          lastSeq: latestSeqRef.current,
        });
      }
    } catch {
      // Keep current/cached UI visible; next online/reconnect event will retry.
    } finally {
      syncInFlightRef.current = false;
      setSyncing(false);
    }
  }, [matchId]);

  useEffect(() => {
    loadMatch();
  }, [loadMatch]);

  useEffect(() => {
    const handleOffline = () => setIsOnline(false);
    const handleOnline = () => {
      setIsOnline(true);
      syncLatestState();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncLatestState();
      }
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [syncLatestState]);

  const handleBall = useCallback(
    (event) => {
      const eventSeq = Number(event.seq ?? event.ball?.seq ?? 0);
      const incomingBall = event.ball;
      let nextBalls = ballsRef.current;
      if (incomingBall) {
        nextBalls = mergeBalls(ballsRef.current, [incomingBall]);
        ballsRef.current = nextBalls;
        setBalls(nextBalls);

        // Resolve accurate batting/bowling teams for this ball's innings (handles innings-transition balls safely)
        const isLiveBroadcast = Boolean(event.scoreboard);
        const targetInningsNum = Number(incomingBall.innings_number);
        let battingTeam = '';
        let bowlingTeam = '';
        if (event.scoreboard && Number(event.scoreboard.innings) === targetInningsNum) {
          battingTeam = event.scoreboard.batting_team || '';
          bowlingTeam = event.scoreboard.bowling_team || '';
        } else {
          const matchedInnings = (matchRef.current?.innings || []).find(
            (inn) => Number(inn.innings_number) === targetInningsNum
          );
          if (matchedInnings) {
            battingTeam = matchedInnings.batting_team || '';
            bowlingTeam = matchedInnings.bowling_team || '';
          } else if (
            scoreboardRef.current &&
            Number(scoreboardRef.current.innings) === targetInningsNum
          ) {
            battingTeam = scoreboardRef.current.batting_team || '';
            bowlingTeam = scoreboardRef.current.bowling_team || '';
          } else if (event.scoreboard) {
            // Innings just rolled over after this ball; flip current teams back for this delivery
            battingTeam = event.scoreboard.bowling_team || '';
            bowlingTeam = event.scoreboard.batting_team || '';
          }
        }

        // Trigger celebration + TV-style voice ONLY for genuinely new live events (never replays or duplicates)
        if (isLiveBroadcast && eventSeq > initialLoadedSeqRef.current) {
          const boundaryType = getGenuineBoundaryType(incomingBall);
          if (boundaryType && !celebratedSeqsRef.current.has(eventSeq)) {
            celebratedSeqsRef.current.add(eventSeq);
            if (celebratedSeqsRef.current.size > 300) {
              const oldest = celebratedSeqsRef.current.values().next().value;
              celebratedSeqsRef.current.delete(oldest);
            }
            setCelebration({
              type: boundaryType,
              seq: eventSeq,
              batsman: incomingBall.batsman || '',
              overLabel: incomingBall.over_label || '',
            });
          }

          if (!voiceMutedRef.current) {
            speakDeliveryCommentary(
              incomingBall,
              { battingTeam, bowlingTeam },
              {
                matchId,
                onBlocked: () => setVoiceNeedsUnlock(true),
              }
            );
          } else {
            markDeliveryAnnounced(matchId, eventSeq);
          }
        }
      }

      let nextScoreboard = scoreboardRef.current;
      let nextMatch = matchRef.current;
      if (event.scoreboard && eventSeq >= latestSeqRef.current) {
        latestSeqRef.current = eventSeq;
        nextScoreboard = event.scoreboard;
        scoreboardRef.current = nextScoreboard;
        setScoreboard(nextScoreboard);
        nextMatch = matchRef.current
          ? {
              ...matchRef.current,
              last_seq: eventSeq,
              current_innings: event.scoreboard.innings || matchRef.current.current_innings,
              scoreboard: event.scoreboard,
            }
          : matchRef.current;
        matchRef.current = nextMatch;
        setMatch(nextMatch);
        setUsingCache(false);
        setCacheSavedAt(null);
      } else if (eventSeq > latestSeqRef.current) {
        latestSeqRef.current = eventSeq;
      }

      if (nextMatch && nextScoreboard) {
        writeMatchCache(matchId, {
          match: nextMatch,
          scoreboard: nextScoreboard,
          balls: nextBalls,
          lastSeq: latestSeqRef.current,
        });
      }
    },
    [matchId]
  );

  const handleCommentary = useCallback(
    (event) => {
      if (!hasText(event?.commentary)) return;
      const nextBalls = ballsRef.current.map((b) =>
        Number(b.seq) === Number(event.seq) ? { ...b, commentary: event.commentary } : b
      );
      ballsRef.current = nextBalls;
      setBalls(nextBalls);
      if (matchRef.current && scoreboardRef.current) {
        writeMatchCache(matchId, {
          match: matchRef.current,
          scoreboard: scoreboardRef.current,
          balls: nextBalls,
          lastSeq: latestSeqRef.current,
        });
      }
    },
    [matchId]
  );

  const { status: wsStatus } = useWebSocket({
    matchId,
    initialSince: wsSince,
    enabled: Boolean(match) && wsSince !== null,
    onBall: handleBall,
    onCommentary: handleCommentary,
    onReconnect: syncLatestState,
  });

  const batting = scoreboard?.batting || [];
  const bowling = scoreboard?.bowling || [];

  return (
    <div className="kb-fade-in">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <Link
          to="/"
          className="text-decoration-none text-secondary small d-inline-flex align-items-center gap-1 fw-medium"
        >
          <ArrowLeft size={15} /> All Matches
        </Link>

        <div className="d-flex flex-wrap gap-2">
          {isSpeechSupported() && (
            <>
              <button
                type="button"
                onClick={handleToggleVoice}
                className={`btn btn-sm d-inline-flex align-items-center gap-1 ${
                  voiceMuted ? 'btn-outline-secondary' : 'btn-outline-success'
                }`}
                title={voiceMuted ? 'Unmute boundary voice commentary' : 'Mute boundary voice commentary'}
                aria-label={voiceMuted ? 'Unmute Commentary' : 'Mute Commentary'}
              >
                {voiceMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                <span className="d-none d-sm-inline">{voiceMuted ? 'Muted' : 'Voice On'}</span>
              </button>
              {voiceNeedsUnlock && !voiceMuted && (
                <button
                  type="button"
                  onClick={handleEnableVoice}
                  className="btn btn-sm btn-warning d-inline-flex align-items-center gap-1"
                >
                  <Volume2 size={14} /> Enable Commentary
                </button>
              )}
            </>
          )}
          <Link to="/history" className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1">
            <History size={14} /> History
          </Link>
          <Link to="/predictions" className="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-1">
            <Target size={14} /> Predict
          </Link>
          <Link to="/leaderboard" className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1">
            <Trophy size={14} /> Ranks
          </Link>
          <Link to="/chat" className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1">
            <MessageSquare size={14} /> Chat
          </Link>
          <Link to="/ask" className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1">
            <Bot size={14} /> Ask AI
          </Link>
        </div>
      </div>

      <ErrorMessage message={error} onRetry={loadMatch} />

      {!loading && match && (!isOnline || wsStatus === 'disconnected') && (
        <div
          className="alert alert-warning d-flex flex-wrap align-items-center justify-content-between gap-2 rounded-3 py-2 mb-3 small"
          role="status"
        >
          <span className="d-inline-flex align-items-center gap-2">
            <WifiOff size={15} className="flex-shrink-0" />
            <span>
              {usingCache
                ? `Offline — showing last saved match snapshot${cacheSavedAt ? ` (${formatTime(cacheSavedAt)})` : ''}.`
                : 'Connection lost — waiting to reconnect automatically.'}
            </span>
          </span>
          <button
            type="button"
            className="btn btn-sm btn-outline-warning d-inline-flex align-items-center gap-1"
            onClick={syncLatestState}
            disabled={syncing}
          >
            <RefreshCw size={13} /> Retry Sync
          </button>
        </div>
      )}

      {!loading && match && isOnline && (wsStatus === 'reconnecting' || syncing) && (
        <div
          className="alert alert-info d-flex align-items-center gap-2 rounded-3 py-2 mb-3 small"
          role="status"
        >
          <RefreshCw size={14} className="flex-shrink-0" />
          <span>
            {syncing
              ? 'Syncing latest score, deliveries, and commentary...'
              : 'Connection interrupted — reconnecting to live updates...'}
          </span>
        </div>
      )}

      {loading ? (
        <Loading label="Loading live scoreboard..." />
      ) : match ? (
        <>
          <BoundaryCelebration celebration={celebration} onDone={handleCelebrationDone} />
          <Scoreboard match={match} scoreboard={scoreboard} wsStatus={wsStatus} />

          {/* Section Switcher */}
          <div className="d-flex gap-2 mb-3 overflow-x-auto pb-1">
            {[
              { key: 'commentary', label: 'Ball-by-Ball' },
              { key: 'scorecard', label: 'Batting & Bowling' },
              { key: 'innings', label: 'Innings Summary' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`btn btn-sm flex-shrink-0 px-3 fw-semibold ${
                  activeTab === tab.key ? 'btn-kb-navy' : 'btn-outline-secondary'
                }`}
                style={{ minHeight: 38 }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'commentary' && (
            <div className="row g-3">
              <div className="col-12 col-xl-8">
                <BallFeed balls={balls} />
              </div>
              <div className="col-12 col-xl-4">
                <div className="kb-card p-3 mb-3">
                  <h6 className="fw-bold mb-3">Current Batting</h6>
                  {batting.length === 0 ? (
                    <div className="text-muted small">No batting records yet.</div>
                  ) : (
                    <div className="table-responsive">
                      <table className="table table-sm kb-table mb-0">
                        <thead>
                          <tr>
                            <th>Batter</th>
                            <th className="text-end">R</th>
                            <th className="text-end">B</th>
                            <th className="text-end">SR</th>
                          </tr>
                        </thead>
                        <tbody>
                          {batting.slice(0, 6).map((b) => (
                            <tr key={b.name}>
                              <td>
                                <div className="fw-semibold text-dark">{b.name}</div>
                                <div className="text-muted" style={{ fontSize: '0.7rem' }}>
                                  {b.out ? b.dismissal || 'out' : 'not out'}
                                </div>
                              </td>
                              <td className="text-end fw-bold">{b.runs}</td>
                              <td className="text-end text-muted">{b.balls}</td>
                              <td className="text-end text-muted">{Number(b.strike_rate).toFixed(1)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="kb-card p-3">
                  <h6 className="fw-bold mb-3">Bowling Attack</h6>
                  {bowling.length === 0 ? (
                    <div className="text-muted small">No bowling records yet.</div>
                  ) : (
                    <div className="table-responsive">
                      <table className="table table-sm kb-table mb-0">
                        <thead>
                          <tr>
                            <th>Bowler</th>
                            <th className="text-end">O</th>
                            <th className="text-end">R</th>
                            <th className="text-end">W</th>
                          </tr>
                        </thead>
                        <tbody>
                          {bowling.map((bw) => (
                            <tr key={bw.name}>
                              <td className="fw-semibold text-dark">{bw.name}</td>
                              <td className="text-end text-muted">{bw.overs}</td>
                              <td className="text-end text-muted">{bw.runs_conceded}</td>
                              <td className="text-end fw-bold text-danger">{bw.wickets}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'scorecard' && (
            <div className="row g-3">
              <div className="col-12">
                <div className="kb-card overflow-hidden">
                  <div className="px-3 py-3 border-bottom fw-bold">
                    Batting Scorecard — {scoreboard?.batting_team}
                  </div>
                  <div className="table-responsive">
                    <table className="table kb-table mb-0">
                      <thead className="table-light">
                        <tr>
                          <th className="ps-3">Batter</th>
                          <th>Status</th>
                          <th className="text-end">R</th>
                          <th className="text-end">B</th>
                          <th className="text-end">4s</th>
                          <th className="text-end">6s</th>
                          <th className="text-end pe-3">SR</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batting.map((b) => (
                          <tr key={b.name}>
                            <td className="ps-3 fw-semibold">{b.name}</td>
                            <td className="text-muted small">{b.out ? b.dismissal || 'out' : 'not out'}</td>
                            <td className="text-end fw-bold">{b.runs}</td>
                            <td className="text-end">{b.balls}</td>
                            <td className="text-end">{b.fours}</td>
                            <td className="text-end">{b.sixes}</td>
                            <td className="text-end pe-3">{Number(b.strike_rate).toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="col-12">
                <div className="kb-card overflow-hidden">
                  <div className="px-3 py-3 border-bottom fw-bold">
                    Bowling Figures — {scoreboard?.bowling_team}
                  </div>
                  <div className="table-responsive">
                    <table className="table kb-table mb-0">
                      <thead className="table-light">
                        <tr>
                          <th className="ps-3">Bowler</th>
                          <th className="text-end">O</th>
                          <th className="text-end">R</th>
                          <th className="text-end">W</th>
                          <th className="text-end">Wd</th>
                          <th className="text-end">Nb</th>
                          <th className="text-end pe-3">Econ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bowling.map((bw) => (
                          <tr key={bw.name}>
                            <td className="ps-3 fw-semibold">{bw.name}</td>
                            <td className="text-end">{bw.overs}</td>
                            <td className="text-end">{bw.runs_conceded}</td>
                            <td className="text-end fw-bold text-danger">{bw.wickets}</td>
                            <td className="text-end">{bw.wides}</td>
                            <td className="text-end">{bw.no_balls}</td>
                            <td className="text-end pe-3">{Number(bw.economy).toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'innings' && (
            <div className="kb-card overflow-hidden">
              <div className="px-3 py-3 border-bottom fw-bold">Match Innings History</div>
              <div className="table-responsive">
                <table className="table kb-table mb-0">
                  <thead className="table-light">
                    <tr>
                      <th className="ps-3">Inn</th>
                      <th>Batting Team</th>
                      <th className="text-end">Score</th>
                      <th className="text-end">Overs</th>
                      <th className="text-end">RR</th>
                      <th className="text-end">Extras</th>
                      <th className="text-end pe-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(match.innings || []).map((inn) => (
                      <tr key={inn.innings_number}>
                        <td className="ps-3 fw-semibold">#{inn.innings_number}</td>
                        <td>{inn.batting_team}</td>
                        <td className="text-end fw-bold">
                          {inn.total_runs}/{inn.wickets}
                        </td>
                        <td className="text-end">{inn.overs}</td>
                        <td className="text-end">{Number(inn.run_rate).toFixed(2)}</td>
                        <td className="text-end">{inn.extras}</td>
                        <td className="text-end pe-3">
                          <span
                            className={`badge ${
                              inn.status === 'live' ? 'text-bg-danger' : 'text-bg-secondary'
                            }`}
                          >
                            {inn.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
