import { getGenuineBoundaryType } from './formatScore.js';

const MUTE_SESSION_KEY = 'krikbuzz_voice_muted';
const MAX_TRACKED_SEQS = 400;
const announcedDeliveryKeys = new Set();

export const BOUNDARY_PHRASES = {
  six: "SIX! That's a massive hit! Six runs!",
  four: "FOUR! Beautiful shot! That's a boundary!",
};

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function trackAnnouncedKey(key) {
  announcedDeliveryKeys.add(key);
  if (announcedDeliveryKeys.size > MAX_TRACKED_SEQS) {
    const oldest = announcedDeliveryKeys.values().next().value;
    announcedDeliveryKeys.delete(oldest);
  }
}

export function resetAnnouncedDeliveries() {
  announcedDeliveryKeys.clear();
}

export function markDeliveryAnnounced(matchId, seq) {
  const numSeq = Number(seq);
  if (!Number.isFinite(numSeq) || numSeq <= 0) return;
  trackAnnouncedKey(`${cleanText(matchId) || 'default'}:${numSeq}`);
}

export function hasDeliveryBeenAnnounced(matchId, seq) {
  const numSeq = Number(seq);
  if (!Number.isFinite(numSeq) || numSeq <= 0) return false;
  return announcedDeliveryKeys.has(`${cleanText(matchId) || 'default'}:${numSeq}`);
}

export function isSpeechSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

export function getSavedMutePreference() {
  try {
    return sessionStorage.getItem(MUTE_SESSION_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveMutePreference(muted) {
  try {
    sessionStorage.setItem(MUTE_SESSION_KEY, muted ? 'true' : 'false');
  } catch {
    // Ignore restricted sessionStorage safely
  }
}

function selectPreferredVoice(voices) {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  return (
    voices.find((v) => v.lang && v.lang.toLowerCase() === 'en-in') ||
    voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en-in')) ||
    voices.find((v) => v.name && /india|rishi|veena|heera|neerja/i.test(v.name)) ||
    voices.find((v) => v.lang && v.lang.toLowerCase() === 'en-gb') ||
    voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en')) ||
    voices[0]
  );
}

/**
 * Build natural TV-style cricket commentary strictly from actual match/delivery data.
 * Never hardcodes or invents player, fielder, or team names.
 * Returns { category: 'wicket'|'six'|'four'|'runs', text: string } or null.
 */
export function buildVoiceCommentary(ball, matchContext = {}) {
  if (!ball || typeof ball !== 'object') return null;

  const batter = cleanText(ball.batsman);
  const bowler = cleanText(ball.bowler);
  const dismissed = cleanText(ball.dismissed_player) || batter;
  const fielder = cleanText(ball.fielder);
  const battingTeam = cleanText(matchContext.battingTeam || ball.batting_team);
  const bowlingTeam = cleanText(matchContext.bowlingTeam || ball.bowling_team);

  const fromTeam = battingTeam ? ` from ${battingTeam}` : '';
  const againstTeam = bowlingTeam ? ` against ${bowlingTeam}` : '';
  const forBowlingTeam = bowlingTeam ? ` for ${bowlingTeam}` : '';

  const eventType = cleanText(ball.event_type).toLowerCase();
  const extraType = cleanText(ball.extra_type).toLowerCase();
  const extraRuns = Number(ball.extra_runs ?? 0);
  const runsOffBat = Number(ball.runs_off_bat ?? 0);

  // 1. Wickets (checked first; never credit bowler for a run-out)
  if (ball.is_wicket || eventType === 'wicket') {
    const wicketType = cleanText(ball.wicket_type).toLowerCase();
    const subject = dismissed || 'A batter';

    if (wicketType === 'run out' || wicketType === 'runout') {
      if (fielder) {
        return {
          category: 'wicket',
          text: `WICKET! Run out! ${subject}${fromTeam} is run out by ${fielder}${forBowlingTeam}!`,
        };
      }
      return {
        category: 'wicket',
        text: `WICKET! Run out! ${subject}${fromTeam} is run out${forBowlingTeam ? ` by ${bowlingTeam}` : ''}!`,
      };
    }

    if (wicketType.includes('caught')) {
      const catchLabel = wicketType === 'caught behind' ? 'caught behind' : 'caught';
      const byFielder = fielder ? ` by ${fielder}` : '';
      const offBowler = bowler ? ` off ${bowler}` : '';
      return {
        category: 'wicket',
        text: `WICKET! ${subject}${fromTeam} is ${catchLabel}${byFielder}${offBowler}${forBowlingTeam}!`,
      };
    }

    if (wicketType === 'bowled') {
      const byBowler = bowler ? ` is bowled by ${bowler}` : ' is bowled';
      return {
        category: 'wicket',
        text: `WICKET! Clean bowled! ${subject}${fromTeam}${byBowler}${forBowlingTeam}!`,
      };
    }

    if (wicketType === 'lbw') {
      const byBowler = bowler ? ` off ${bowler}` : '';
      return {
        category: 'wicket',
        text: `WICKET! Out L B W! ${subject}${fromTeam} is trapped in front${byBowler}${forBowlingTeam}!`,
      };
    }

    if (wicketType === 'stumped') {
      const byFielder = fielder ? ` by ${fielder}` : '';
      const offBowler = bowler ? ` off ${bowler}` : '';
      return {
        category: 'wicket',
        text: `WICKET! Stumped! ${subject}${fromTeam} is stumped${byFielder}${offBowler}${forBowlingTeam}!`,
      };
    }

    const typeClause = wicketType ? `, ${wicketType}` : '';
    const offBowler = bowler ? ` off ${bowler}` : '';
    return {
      category: 'wicket',
      text: `WICKET! ${subject}${fromTeam} is out${typeClause}${offBowler}${forBowlingTeam}!`,
    };
  }

  // 2. Genuine FOUR / SIX off the bat (strictly excludes extras)
  const boundaryType = getGenuineBoundaryType(ball);
  if (boundaryType === 'six') {
    if (batter) {
      return {
        category: 'six',
        text: `SIX! What a massive hit! ${batter}${fromTeam} smashes it over the boundary${againstTeam}!`,
      };
    }
    return {
      category: 'six',
      text: `SIX! What a massive hit${fromTeam}! Smashed right over the boundary${againstTeam}!`,
    };
  }

  if (boundaryType === 'four') {
    if (batter) {
      return {
        category: 'four',
        text: `FOUR! ${batter}${fromTeam} hits a beautiful boundary${againstTeam}!`,
      };
    }
    return {
      category: 'four',
      text: `FOUR! Beautiful boundary${fromTeam}${againstTeam}!`,
    };
  }

  // 3. Normal runs (1, 2, 3) off the bat without extras
  if (
    !extraType &&
    extraRuns === 0 &&
    (runsOffBat === 1 || runsOffBat === 2 || runsOffBat === 3)
  ) {
    const actor = batter || 'The batter';
    const offBowler = bowler ? ` off ${bowler}` : '';
    if (runsOffBat === 1) {
      return {
        category: 'runs',
        text: `${actor}${fromTeam} takes a quick single${offBowler}.`,
      };
    }
    if (runsOffBat === 2) {
      return {
        category: 'runs',
        text: `Good running! ${actor}${fromTeam} picks up two runs${offBowler}.`,
      };
    }
    return {
      category: 'runs',
      text: `Well run! ${actor}${fromTeam} completes three runs${offBowler}.`,
    };
  }

  return null;
}

export function stopVoiceCommentary() {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Never let TTS errors disrupt live match updates
  }
}

/**
 * Unlock browser SpeechSynthesis after an explicit user click (needed on mobile/strict autoplay browsers).
 */
export function unlockVoiceCommentary() {
  if (!isSpeechSupported()) return false;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new window.SpeechSynthesisUtterance('');
    utterance.volume = 0;
    synth.speak(utterance);
    if (typeof synth.resume === 'function') {
      synth.resume();
    }
    return true;
  } catch {
    return false;
  }
}

function speakText(text, category, { onBlocked } = {}) {
  if (!text || !isSpeechSupported()) {
    return { spoken: false, blocked: false };
  }

  try {
    const synth = window.speechSynthesis;
    // Cancel any previous announcement so voices never overlap
    synth.cancel();

    const utterance = new window.SpeechSynthesisUtterance(text);
    const voice = selectPreferredVoice(synth.getVoices());
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang || 'en-IN';
    } else {
      utterance.lang = 'en-IN';
    }
    // Moderate, clear TV-style cadence
    utterance.rate = category === 'six' || category === 'wicket' ? 1.04 : 1.0;
    utterance.pitch = category === 'six' || category === 'wicket' ? 1.08 : 1.02;
    utterance.volume = 1.0;

    utterance.onerror = (event) => {
      if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
        onBlocked?.();
      }
    };

    synth.speak(utterance);
    if (typeof synth.resume === 'function') {
      synth.resume();
    }
    return { spoken: true, blocked: false };
  } catch {
    onBlocked?.();
    return { spoken: false, blocked: true };
  }
}

/**
 * Speak dynamic commentary for a live delivery once per unique match+seq.
 */
export function speakDeliveryCommentary(
  ball,
  matchContext = {},
  { matchId = 'demo', onBlocked } = {}
) {
  const seq = Number(ball?.seq);
  if (Number.isFinite(seq) && seq > 0 && hasDeliveryBeenAnnounced(matchId, seq)) {
    return { spoken: false, blocked: false, duplicate: true };
  }

  const built = buildVoiceCommentary(ball, matchContext);
  if (!built) {
    return { spoken: false, blocked: false, duplicate: false };
  }

  if (Number.isFinite(seq) && seq > 0) {
    markDeliveryAnnounced(matchId, seq);
  }
  const result = speakText(built.text, built.category, { onBlocked });
  return { ...result, duplicate: false, text: built.text, category: built.category };
}

/**
 * Backwards-compatible boundary helper.
 */
export function speakBoundaryCommentary(boundaryType, { onBlocked } = {}) {
  const phrase = BOUNDARY_PHRASES[boundaryType];
  return speakText(phrase, boundaryType, { onBlocked });
}
