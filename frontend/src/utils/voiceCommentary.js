const MUTE_SESSION_KEY = 'krikbuzz_voice_muted';

export const BOUNDARY_PHRASES = {
  six: "SIX! That's a massive hit! Six runs!",
  four: "FOUR! Beautiful shot! That's a boundary!",
};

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
    const utterance = new SpeechSynthesisUtterance('');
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

/**
 * Speak an energetic cricket boundary announcement safely.
 * Returns { spoken: boolean, blocked: boolean }.
 */
export function speakBoundaryCommentary(boundaryType, { onBlocked } = {}) {
  const phrase = BOUNDARY_PHRASES[boundaryType];
  if (!phrase || !isSpeechSupported()) {
    return { spoken: false, blocked: false };
  }

  try {
    const synth = window.speechSynthesis;
    // Prevent overlapping announcements
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(phrase);
    const voice = selectPreferredVoice(synth.getVoices());
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang || 'en-IN';
    } else {
      utterance.lang = 'en-IN';
    }
    utterance.rate = boundaryType === 'six' ? 1.12 : 1.08;
    utterance.pitch = boundaryType === 'six' ? 1.18 : 1.12;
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
