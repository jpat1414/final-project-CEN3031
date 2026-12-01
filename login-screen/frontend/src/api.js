const base = (import.meta.env.VITE_API_URL || 'https://nyriu61xvd.execute-api.us-east-1.amazonaws.com').replace(/\/$/, '');
export async function api(path, token, method = 'GET', body) {
  let response;
  try {
    response = await fetch(`${base}/api${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(20000) });
  } catch { throw new Error('Cannot reach the server. Please try again later.'); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'The request failed. Please try again.');
  return data;
}
export const login = (email, password) => api('/auth/login', null, 'POST', { email, password });
export const register = (name, email, password) => api('/auth/register', null, 'POST', { name, email, password });
export const currentUser = token => api('/auth/me', token);

// Shared activity helpers used by Sebastian's voting component.
export const listActivities = token => api('/activities', token);
export const createActivity = (token, body) => api('/activities', token, 'POST', body);
export const listInvitations = token => api('/activities/invitations', token);
export const acceptInvitation = (token, id) => api(`/activities/invitations/${id}`, token, 'PATCH', { status: 'accepted' });
export const getVotingOptions = (token, id) => api(`/activities/${id}/voting-options`, token);
export const publishVotingOptions = (token, id, options) => api(`/activities/${id}/voting-options`, token, 'POST', { options });
export const castVote = (token, id, optionId) => api(`/activities/${id}/votes`, token, 'POST', { option_id: optionId });
export const finalizeVote = (token, id, optionId) => api(`/activities/${id}/voting/finalize`, token, 'PATCH', { option_id: optionId });
