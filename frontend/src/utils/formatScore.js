/**
 * Format a cricket score string like "145/4".
 */
export function formatScore(runs = 0, wickets = 0) {
  return `${Number(runs ?? 0)}/${Number(wickets ?? 0)}`;
}

/**
 * Format an ISO timestamp into a short readable local time.
 */
export function formatTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * Map a ball object to its compact chip label and CSS class.
 */
export function getBallBadge(ball) {
  if (!ball) return { label: '-', className: 'kb-ball-dot' };
  const eventType = ball.event_type || '';
  const runs = Number(ball.total_runs ?? ball.runs ?? 0);

  if (ball.is_wicket || eventType === 'wicket') {
    return { label: 'W', className: 'kb-ball-wicket' };
  }
  if (ball.extra_type === 'wide' || eventType === 'wide') {
    return { label: `${runs}Wd`, className: 'kb-ball-extra' };
  }
  if (ball.extra_type === 'noball' || eventType === 'noball') {
    return { label: `${runs}Nb`, className: 'kb-ball-extra' };
  }
  if (ball.extra_type === 'bye' || eventType === 'bye') {
    return { label: `${runs}B`, className: 'kb-ball-extra' };
  }
  if (ball.extra_type === 'legbye' || eventType === 'legbye') {
    return { label: `${runs}Lb`, className: 'kb-ball-extra' };
  }
  if (runs === 6 || eventType === 'six') {
    return { label: '6', className: 'kb-ball-six' };
  }
  if (runs === 4 || eventType === 'four') {
    return { label: '4', className: 'kb-ball-four' };
  }
  if (runs === 0 || eventType === 'dot') {
    return { label: '0', className: 'kb-ball-dot' };
  }
  return { label: String(runs), className: 'kb-ball-run' };
}

/**
 * Extract a user-friendly message from an Axios/FastAPI error response.
 */
export function getApiErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback;
  const response = error.response;
  if (!response) {
    return error.message || 'Cannot reach the server. Please verify the backend is running.';
  }
  const data = response.data;
  if (data && typeof data.detail === 'string') {
    return data.detail;
  }
  if (data && Array.isArray(data.detail) && data.detail.length > 0) {
    const first = data.detail[0];
    return first?.msg || fallback;
  }
  if (response.status === 401) return 'Your session has expired. Please log in again.';
  if (response.status === 403) return 'You do not have permission to perform this action.';
  if (response.status === 404) return 'The requested resource was not found.';
  if (response.status === 409) return 'This action conflicts with the current state.';
  if (response.status === 429) {
    const retryAfter = response.headers?.['retry-after'];
    return retryAfter
      ? `Rate limit exceeded. Please wait ${retryAfter} second(s) and try again.`
      : 'Rate limit exceeded. Please slow down and try again.';
  }
  return fallback;
}
