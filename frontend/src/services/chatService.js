import api from './api';

export async function getChatHistory(matchId = 'demo', limit = 50) {
  const { data } = await api.get(
    `/api/matches/${encodeURIComponent(matchId)}/chat?limit=${limit}`
  );
  return data.messages || [];
}

export async function sendChatMessage(matchId = 'demo', text) {
  const { data } = await api.post(
    `/api/matches/${encodeURIComponent(matchId)}/chat`,
    { text }
  );
  return data;
}
