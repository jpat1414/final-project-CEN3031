const base = (
  import.meta.env.VITE_API_URL ||
  'https://nyriu61xvd.execute-api.us-east-1.amazonaws.com'
).replace(/\/$/, '');

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${base}/api${path}`, options);
  } catch {
    throw new Error('Cannot reach the server. Please try again later.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'The request failed. Please try again.');
  return data;
}

export const login = (email, password) => request('/auth/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
});
export const register = (name, email, password) => request('/auth/register', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name, email, password }),
});
export const currentUser = token => request('/auth/me', {
  headers: { Authorization: `Bearer ${token}` },
});

function activityRequest(token, path = '', method = 'GET', body) {
  const headers = { Authorization: `Bearer ${token}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return request(`/activities${path}`, {
    method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

export const plannerRequest = (token, path, method = 'GET', body) => request(path, {
  method,
  headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export const listActivities = token => activityRequest(token);
export const createActivity = (token, activity) =>
  activityRequest(token, '', 'POST', activity);
export const listInvitations = token => activityRequest(token, '/invitations');
export const acceptInvitation = (token, id) =>
  activityRequest(token, `/invitations/${id}`, 'PATCH', { status: 'accepted' });
export const getVotingOptions = (token, id) =>
  activityRequest(token, `/${id}/voting-options`);
export const publishVotingOptions = (token, id, options) =>
  activityRequest(token, `/${id}/voting-options`, 'POST', { options });
export const castVote = (token, id, optionId) =>
  activityRequest(token, `/${id}/votes`, 'POST', { option_id: optionId });
export const finalizeVote = (token, id, optionId) =>
  activityRequest(token, `/${id}/voting/finalize`, 'PATCH', { option_id: optionId });
export const searchFriends = (token, query) => plannerRequest(
  token,
  `/friends/search?q=${encodeURIComponent(query)}`,
);
export const inviteFriend = (token, activityId, userId) => plannerRequest(
  token,
  `/activities/${activityId}/invite`,
  'POST',
  { user_id: userId },
);
