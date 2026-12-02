import React from 'react';
import { test, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Dashboard from './Dashboard.jsx';

function setup() {
  const activities = [];
  const fetch = vi.fn(async (url, options) => {
    const path = new URL(url).pathname;
    let body;
    if (url.includes('geocoding-api.open-meteo.com')) body = { results: [{ id: 1, name: 'Gainesville', admin1: 'Florida', country: 'United States', country_code: 'US', latitude: 29.6516, longitude: -82.3248 }] };
    else if (path.endsWith('/weather/suggestions')) body = { suggestions: [{ startTime: '2027-01-10T15:00:00Z', shortForecast: 'Sunny', temperature: 70, temperatureUnit: 'F', weatherScore: 90, reason: 'Low rain chance' }] };
    else if (path.endsWith('/activities/invitations')) body = { invitations: [] };
    else if (path.endsWith('/friends/requests')) body = { requests: [] };
    else if (path.endsWith('/friends')) body = { friends: [{ id: 8, name: 'Larry', email: 'larry@example.com' }] };
    else if (path.endsWith('/activities')) {
      if (options.method === 'POST') {
        const activity = { ...JSON.parse(options.body), id: 42, role: 'organizer', status: 'pending' };
        activities.push(activity); body = { activity };
      } else body = { activities };
    } else if (path.endsWith('/voting-options')) body = { options: [], finalized: false, current_vote: null };
    else if (path.endsWith('/42/invite')) body = { invitation: { id: 1 } };
    else throw Error(`Unexpected request: ${path}`);
    return { ok: true, json: async () => body };
  });
  vi.stubGlobal('fetch', fetch);
  render(<Dashboard user={{ name: 'Adib', email: 'adib@example.com' }} token="token" onSignOut={() => {}}/>);
  return { user: userEvent.setup(), fetch };
}

test('switching tabs closes the planner, preserves the draft, and Cancel clears it', async () => {
  const { user } = setup();
  await user.click(await screen.findByRole('button', { name: 'Create an activity', exact: true }));
  await user.type(screen.getByLabelText('Activity name'), 'Trail walk');
  await user.click(screen.getByRole('button', { name: 'Friends', exact: true }));
  expect(screen.queryByLabelText('Activity name')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '+ Create activity' }));
  expect(screen.getByLabelText('Activity name')).toHaveValue('Trail walk');
  await user.click(screen.getByRole('button', { name: 'Activities', exact: true }));
  expect(screen.queryByLabelText('Activity name')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '+ Create activity' }));
  await user.click(screen.getByRole('button', { name: 'Cancel', exact: true }));
  await user.click(screen.getByRole('button', { name: '+ Create activity' }));
  expect(screen.getByLabelText('Activity name')).toHaveValue('');
  expect(screen.queryByRole('button', { name: 'Time voting', exact: true })).not.toBeInTheDocument();
});

test('selects a forecast, creates the activity, and invites a friend through the existing API', async () => {
  const { user, fetch } = setup();
  await user.click(await screen.findByRole('button', { name: 'Create an activity', exact: true }));
  for (const [label, value] of [['Activity name','Trail walk'],['Goal','Get outdoors']]) {
    fireEvent.change(within(screen.getByRole('region', { name: 'Activity planner' })).getByLabelText(label), { target: { value } });
  }
  const planner = within(screen.getByRole('region', { name: 'Activity planner' }));
  await user.type(planner.getByLabelText('City'), 'Gainesville');
  await user.click(planner.getByRole('button', { name: 'Search cities' }));
  await user.click(await planner.findByRole('button', { name: 'Gainesville, Florida, United States' }));
  expect(planner.queryByLabelText('Latitude')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Find recommended times' }));
  await user.click(await screen.findByRole('button', { name: 'Use this time' }));
  expect(screen.getByLabelText('When should it happen?')).toHaveValue('fixed');
  await user.click(screen.getByRole('button', { name: 'Save activity' }));
  await screen.findByRole('heading', { name: 'Invite friends' });
  const creation = fetch.mock.calls.find(([url, req]) => url.endsWith('/activities') && req.method === 'POST');
  expect(JSON.parse(creation[1].body)).toMatchObject({ name: 'Trail walk', scheduled_at: '2027-01-10T15:00:00.000Z', latitude: 29.6516, longitude: -82.3248 });
  expect(screen.queryByLabelText('Activity name')).not.toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Friend'), '8');
  await user.click(screen.getByRole('button', { name: 'Send invitation' }));
  expect(await screen.findByText('Invitation sent.')).toBeInTheDocument();
  const invitation = fetch.mock.calls.find(([url]) => url.endsWith('/activities/42/invite'));
  expect(JSON.parse(invitation[1].body)).toEqual({ user_id: 8 });
  expect(invitation[1].headers.Authorization).toBe('Bearer token');
});
