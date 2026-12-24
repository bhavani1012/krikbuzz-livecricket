import api from './api';

export async function checkHealth() {
  const { data } = await api.get('/api/health');
  return data;
}

export async function getMatches() {
  const { data } = await api.get('/api/matches');
  return data.matches || [];
}

export async function getMatchDetails(matchId = 'demo') {
  const { data } = await api.get(`/api/matches/${encodeURIComponent(matchId)}`);
  return data;
}

export async function getBallsSince(matchId = 'demo', since = 0) {
  const safeSince = Math.max(0, Number(since) || 0);
  const { data } = await api.get(
    `/api/matches/${encodeURIComponent(matchId)}/balls?since=${safeSince}`
  );
  return data.balls || [];
}

export async function controlSimulator(matchId = 'demo', action = 'status') {
  const { data } = await api.post(
    `/api/matches/${encodeURIComponent(matchId)}/simulate`,
    { action }
  );
  return data;
}

export async function getCompletedMatches() {
  const { data } = await api.get('/api/matches/history');
  return data;
}

export async function getCompletedMatchDetail(historyId) {
  const { data } = await api.get(
    `/api/matches/history/${encodeURIComponent(historyId)}`
  );
  return data;
}
