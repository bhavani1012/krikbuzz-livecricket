import api from './api';

export async function submitPrediction(matchId = 'demo', { innings, over, bucket }) {
  const { data } = await api.post(
    `/api/matches/${encodeURIComponent(matchId)}/predictions`,
    {
      innings: Number(innings),
      over: Number(over),
      bucket,
    }
  );
  return data;
}

export async function getMyPredictions(matchId = 'demo') {
  const { data } = await api.get(
    `/api/matches/${encodeURIComponent(matchId)}/predictions/me`
  );
  return Array.isArray(data) ? data : [];
}

export async function getLeaderboard(matchId = 'demo') {
  const { data } = await api.get(
    `/api/matches/${encodeURIComponent(matchId)}/leaderboard`
  );
  return data.leaderboard || [];
}
