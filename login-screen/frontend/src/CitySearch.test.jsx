import React from 'react';
import { test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CitySearch from './CitySearch.jsx';
import Dashboard from './Dashboard.jsx';

test('city search distinguishes empty results from a service failure', async () => {
  const fetch = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({}) }).mockRejectedValueOnce(Error('offline'));
  vi.stubGlobal('fetch', fetch);
  const select = vi.fn();
  render(<CitySearch onSelect={select}/>);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('City'), 'Unknown');
  await user.click(screen.getByRole('button', { name: 'Search cities' }));
  expect(await screen.findByRole('status')).toHaveTextContent('No cities found');
  expect(fetch.mock.calls[0][0]).toContain('countryCode=US');
  await user.click(screen.getByRole('button', { name: 'Search cities' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('City search is unavailable');
  expect(select).not.toHaveBeenCalled();
});

test('overview picks the nearest upcoming plan while Activities shows the full filterable list', async () => {
  const activities = [
    { id: 1, name: 'Later hike', scheduled_at: '2099-08-03T12:00:00Z', status: 'scheduled' },
    { id: 2, name: 'Next walk', scheduled_at: '2099-08-01T12:00:00Z', status: 'scheduled' },
    { id: 3, name: 'Finished run', status: 'completed' },
  ];
  vi.stubGlobal('fetch', vi.fn(async url => ({ ok: true, json: async () => url.endsWith('/activities') ? { activities } : url.endsWith('/activities/invitations') ? { invitations: [] } : url.endsWith('/friends/requests') ? { requests: [] } : { friends: [] } })));
  render(<Dashboard user={{ name: 'Adib' }} token="token" onSignOut={() => {}}/>);
  const user = userEvent.setup();
  expect(await screen.findByText('Next walk')).toBeInTheDocument();
  expect(screen.queryByText('Later hike')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Filter activities')).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Find a good time' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Activities', exact: true }));
  expect(screen.getByText('Later hike')).toBeInTheDocument();
  expect(screen.getByText('Finished run')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Find a good time' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'completed', exact: true }));
  expect(screen.queryByText('Next walk')).not.toBeInTheDocument();
  expect(screen.getByText('Finished run')).toBeInTheDocument();
});
