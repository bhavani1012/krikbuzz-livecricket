import api from './api';

export async function askMatch(matchId = 'demo', question) {
  const { data } = await api.post(
    `/api/matches/${encodeURIComponent(matchId)}/ask`,
    { question }
  );
  return data;
}
