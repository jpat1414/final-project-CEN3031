const base = (
  import.meta.env.VITE_API_URL ||
  'https://nyriu61xvd.execute-api.us-east-1.amazonaws.com'
).replace(/\/$/, '');

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${base}/api/auth${path}`, options);
  } catch {
    throw new Error('Cannot reach the server. Please try again later.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'The request failed. Please try again.');
  return data;
}

export const login = (email, password) => request('/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
});
export const register = (name, email, password) => request('/register', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name, email, password }),
});
export const currentUser = token => request('/me', {
  headers: { Authorization: `Bearer ${token}` },
});
