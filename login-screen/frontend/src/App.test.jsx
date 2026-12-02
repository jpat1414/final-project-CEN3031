import React from 'react';
import { test, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App.jsx';

async function fill() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email address'), 'adib@example.com');
  await user.type(screen.getByLabelText('Password'), 'test-password');
  return user;
}
const json = (body, ok = true) => ({ ok, json: async () => body });

test('logs in with backend contract, verifies profile, then signs out', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(json({ token: 'test-token' }))
    .mockResolvedValueOnce(json({ user: { name: 'Adib', email: 'adib@example.com' } }))
    .mockResolvedValueOnce(json({ activities: [] }))
    .mockResolvedValueOnce(json({ invitations: [] }));
  vi.stubGlobal('fetch', fetch);
  render(<App />);
  const user = await fill();
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Welcome, Adib');
  expect(screen.getByRole('heading', { name: 'Welcome, Adib' })).toBeInTheDocument();
  expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
  expect(fetch.mock.calls[0][0]).toMatch(/\/api\/auth\/login$/);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ email: 'adib@example.com', password: 'test-password' });
  expect(fetch.mock.calls[1][1].headers.Authorization).toBe('Bearer test-token');
  await user.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(screen.getByLabelText('Password')).toHaveValue('');
});
test('shows rejected credentials', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ message: 'Invalid email or password' }, false)));
  render(<App />); const user = await fill();
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
});
test('shows a helpful network failure', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
  render(<App />); const user = await fill();
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
});
test('blocks empty submissions without calling backend', async () => {
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
  render(<App />);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(fetch).not.toHaveBeenCalled();
});
test('disables submission while waiting', async () => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
  render(<App />); const user = await fill();
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(screen.getByRole('button', { name: 'Signing in…' })).toBeDisabled();
});
test('does not sign in when profile verification rejects the token', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json({ token: 'expired' }))
    .mockResolvedValueOnce(json({ message: 'Invalid or expired token' }, false)));
  render(<App />); const user = await fill();
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Invalid or expired token');
  expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
});

test('registers against the deployed API and returns to sign in', async () => {
  const fetch = vi.fn().mockResolvedValue(json({ message: 'Account created successfully' }));
  vi.stubGlobal('fetch', fetch);
  render(<App />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Create an account' }));
  await user.type(screen.getByLabelText('Name'), 'WeatherWindow User');
  await user.type(screen.getByLabelText('Email address'), 'new-user@example.com');
  await user.type(screen.getByLabelText('Password'), 'test-password');
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Account created');
  expect(fetch.mock.calls[0][0]).toBe(
    'https://nyriu61xvd.execute-api.us-east-1.amazonaws.com/api/auth/register',
  );
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
    name: 'WeatherWindow User',
    email: 'new-user@example.com',
    password: 'test-password',
  });
  expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
});

test('uses the deployed API for login and authenticated profile requests', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(json({ token: 'test-token' }))
    .mockResolvedValueOnce(json({ user: { name: 'Adib', email: 'adib@example.com' } }))
    .mockResolvedValueOnce(json({ activities: [] }))
    .mockResolvedValueOnce(json({ invitations: [] }));
  vi.stubGlobal('fetch', fetch);
  render(<App />);
  const user = await fill();
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Welcome, Adib');
  expect(fetch.mock.calls[0][0]).toBe(
    'https://nyriu61xvd.execute-api.us-east-1.amazonaws.com/api/auth/login',
  );
  expect(fetch.mock.calls[1][0]).toBe(
    'https://nyriu61xvd.execute-api.us-east-1.amazonaws.com/api/auth/me',
  );
  expect(fetch.mock.calls[1][1].headers.Authorization).toBe('Bearer test-token');
});

test('shows and hides the password without submitting the form', async () => {
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
  render(<App />); const user = await fill();
  await user.click(screen.getByRole('button', { name: 'Show password' }));
  expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');
  expect(fetch).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Hide password' }));
  expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
});

test('loads authenticated dashboard data and accepts an activity invitation', async () => {
  let accepted = false;
  const fetch = vi.fn(async (url, options) => {
    if (url.endsWith('/auth/login')) return json({ token: 'test-token' });
    if (url.endsWith('/auth/me')) return json({ user: { id: 1, name: 'Adib', email: 'adib@example.com' } });
    if (url.endsWith('/activities/invitations/9')) { expect(options.method).toBe('PATCH'); expect(JSON.parse(options.body)).toEqual({ status: 'accepted' }); accepted = true; return json({ invitation: {} }); }
    if (url.endsWith('/activities/invitations')) return json({ invitations: accepted ? [] : [{ id: 9, activity: { name: 'Park walk', location: 'Campus' }, organizer: { name: 'Larry' } }] });
    if (url.endsWith('/activities')) return json({ activities: [{ id: 2, name: 'Morning run', location: 'Trail', status: 'pending', role: 'organizer' }] });
    if (url.endsWith('/friends/requests')) return json({ requests: [] });
    if (url.endsWith('/friends')) return json({ friends: [] });
    throw new Error('Unexpected URL');
  });
  vi.stubGlobal('fetch', fetch); render(<App />); const user = await fill();
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText('Morning run')).toBeInTheDocument();
  expect(screen.getByText('Park walk')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Accept', exact: true }));
  expect(await screen.findByText('Invitation accepted.')).toBeInTheDocument();
  expect(fetch.mock.calls.find(([url]) => url.endsWith('/activities'))[1].headers.Authorization).toBe('Bearer test-token');
});
test('organizer publishes time options, changes a vote, and finalizes a time', async () => {
  const activity = { id: 42, name: 'Park walk', location: 'Gainesville', role: 'organizer', status: 'pending' };
  let options = [];
  let optionId;
  let finalized = false;
  const fetch = vi.fn(async (url, request) => {
    const path = new URL(url).pathname;
    if (path === '/api/auth/login') return json({ token: 'organizer-token' });
    if (path === '/api/auth/me') return json({ user: { name: 'Adib', email: 'adib@example.com' } });
    expect(request.headers.Authorization).toBe('Bearer organizer-token');
    if (path === '/api/friends') return json({ friends: [] });
    if (path === '/api/friends/requests') return json({ requests: [] });
    if (path === '/api/activities') return json({ activities: [activity] });
    if (path === '/api/activities/invitations') return json({ invitations: [] });
    if (path === '/api/activities/42/voting-options') {
      if (request.method === 'POST') {
        options = JSON.parse(request.body).options.map((scheduled_at, index) => ({
          id: index + 1, scheduled_at,
        }));
      }
      return json({
        options: options.map(option => ({
          ...option, vote_count: Number(option.id === optionId),
          finalized: finalized && option.id === optionId,
        })),
        current_vote: optionId ? { option_id: optionId } : null,
        finalized,
      });
    }
    if (path === '/api/activities/42/votes' && request.method === 'POST') {
      optionId = JSON.parse(request.body).option_id;
      return json({ vote: { option_id: optionId } });
    }
    if (path === '/api/activities/42/voting/finalize' && request.method === 'PATCH') {
      expect(JSON.parse(request.body).option_id).toBe(optionId);
      finalized = true;
      return json({ activity, selected_option: options.find(option => option.id === optionId) });
    }
    throw new Error(`Unexpected request: ${path}`);
  });
  vi.stubGlobal('fetch', fetch);
  render(<App />);
  const user = await fill();
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  await user.click(await screen.findByRole('button', { name: 'Open activity / voting', exact: true }));
  fireEvent.change(await screen.findByLabelText('Proposed time 1'), {
    target: { value: '2027-01-10T09:30' },
  });
  await user.click(screen.getByRole('button', { name: 'Add another time' }));
  fireEvent.change(screen.getByLabelText('Proposed time 2'), {
    target: { value: '2027-01-10T10:30' },
  });
  await user.click(screen.getByRole('button', { name: 'Publish options' }));
  expect(await screen.findAllByRole('button', { name: 'Vote', exact: true })).toHaveLength(2);
  await user.click(screen.getAllByRole('button', { name: 'Vote', exact: true })[0]);
  expect(await screen.findByText(/1 vote · Your vote/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Change vote' }));
  expect(optionId).toBe(2);
  await user.click(screen.getAllByRole('button', { name: 'Finalize time' })[1]);
  await user.click(screen.getByRole('button', { name: 'Confirm final time' }));
  expect(await screen.findByText(/Voting is closed/)).toBeInTheDocument();
  expect(screen.getByText(/Your vote · Scheduled/)).toBeInTheDocument();
});



test('new account sees the planning prompt instead of summary counters', async () => {
  vi.stubGlobal('fetch', vi.fn(async url => {
    if (url.endsWith('/auth/login')) return json({ token: 'new-token' });
    if (url.endsWith('/auth/me')) return json({ user: { name: 'Adib', email: 'adib@example.com' } });
    if (url.endsWith('/activities/invitations')) return json({ invitations: [] });
    if (url.endsWith('/activities')) return json({ activities: [] });
    if (url.endsWith('/friends/requests')) return json({ requests: [] });
    return json({ friends: [] });
  }));
  render(<App />); const user = await fill();
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText('Start your first outdoor plan')).toBeInTheDocument();
  expect(screen.queryByLabelText('Your summary')).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Activity invitations' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Create an activity', exact: true }));
  expect(screen.getByLabelText('Activity name')).toBeInTheDocument();
});
