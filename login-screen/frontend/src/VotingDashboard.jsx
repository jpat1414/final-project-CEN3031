import React, { useEffect, useState } from 'react';
import {
  acceptInvitation, castVote, createActivity, finalizeVote, getVotingOptions,
  listActivities, listInvitations, publishVotingOptions,
} from './api.js';

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium', timeStyle: 'short',
});

function formatTime(value) {
  // The API also accepts and stores UTC timestamps as MySQL DATETIME values.
  const utc = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(value)
    ? value.replace(' ', 'T') + 'Z'
    : value;
  return dateFormat.format(new Date(utc));
}

function CreateActivity({ token, onCreated }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError('');
    try {
      const { activity } = await createActivity(token, {
        ...fields, goal: fields.name, latitude: Number(fields.latitude), longitude: Number(fields.longitude),
      });
      form.reset();
      onCreated(activity);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="activity-create">
      <summary>Create an activity</summary>
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <label>Activity name<input name="name" required /></label>
          <label>Location<input name="location" required /></label>
          <div className="coordinate-fields">
            <label>Latitude<input name="latitude" type="number" min="-90" max="90" step="any" required /></label>
            <label>Longitude<input name="longitude" type="number" min="-180" max="180" step="any" required /></label>
          </div>
          <button>{busy ? 'Creating…' : 'Create activity'}</button>
        </fieldset>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
    </details>
  );
}

function ActivityPoll({ token, activity }) {
  const [poll, setPoll] = useState(null);
  const [dates, setDates] = useState(['']);
  const [confirmId, setConfirmId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(true);
  const id = activity.id;

  useEffect(() => {
    let active = true;
    getVotingOptions(token, id)
      .then(data => { if (active) setPoll(data); })
      .catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [token, id]);

  async function run(action, message = '') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    setPoll(await getVotingOptions(token, id));
  }

  function publish(event) {
    event.preventDefault();
    run(async () => {
      const options = dates.map(date => new Date(date).toISOString());
      if (new Set(options).size !== options.length) {
        throw new Error('Choose a different date and time for each option.');
      }
      setPoll(await publishVotingOptions(token, id, options));
      setDates(['']);
    }, 'Time options published.');
  }

  const organizer = activity.role === 'organizer';
  const open = poll && !poll.finalized && activity.status !== 'completed';
  const slots = 3 - (poll?.options.length ?? 0);
  const currentVote = poll?.current_vote?.option_id;

  return (
    <section className="voting-card" aria-label="Activity voting" aria-busy={busy}>
      <div className="voting-heading">
        <div>
          <h3>{activity.name}</h3>
          <p className="muted">{activity.location} · {organizer ? 'Organizer' : 'Participant'}</p>
        </div>
        <button type="button" className="sign-out" disabled={busy} onClick={() => run(refresh)}>
          Refresh results
        </button>
      </div>
      {!poll && busy && <p role="status">Loading voting options…</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {poll && <>
        <h4>Time options</h4>
        {poll.finalized && <p>Voting is closed. The scheduled time is marked below.</p>}
        {!poll.finalized && activity.status === 'completed' && <p>This activity is completed.</p>}
        {poll.options.length === 0 && <p className="muted">No voting options have been published yet.</p>}
        {poll.options.length > 0 && <ul className="voting-options">
          {poll.options.map(option => {
            const voted = Number(currentVote) === Number(option.id);
            return (
              <li key={option.id}>
                <div>
                  <strong>{formatTime(option.scheduled_at)}</strong>
                  <p className="muted">
                    {option.vote_count} {option.vote_count === 1 ? 'vote' : 'votes'}
                    {voted && ' · Your vote'}
                    {option.finalized && ' · Scheduled'}
                  </p>
                </div>
                {open && <div className="voting-actions">
                  {!voted && <button type="button" disabled={busy} onClick={() => run(async () => {
                    await castVote(token, id, option.id);
                    await refresh();
                  }, 'Vote saved.')}>{currentVote ? 'Change vote' : 'Vote'}</button>}
                  {organizer && <button type="button" className="sign-out" disabled={busy} onClick={() => setConfirmId(option.id)}>
                    Finalize time
                  </button>}
                </div>}
                {open && confirmId === option.id && <div className="voting-confirm">
                  <p>Schedule this time and close voting?</p>
                  <div className="voting-actions">
                    <button type="button" disabled={busy} onClick={() => run(async () => {
                      await finalizeVote(token, id, option.id);
                      setConfirmId(null);
                      await refresh();
                    }, 'Activity time finalized.')}>Confirm final time</button>
                    <button type="button" className="sign-out" disabled={busy} onClick={() => setConfirmId(null)}>Cancel</button>
                  </div>
                </div>}
              </li>
            );
          })}
        </ul>}
        {open && organizer && slots > 0 && (
          <form className="publish-options" onSubmit={publish}>
            <fieldset disabled={busy}>
              <legend>Propose times</legend>
              {dates.slice(0, slots).map((date, index) => (
                <label key={index}>Proposed time {poll.options.length + index + 1}
                  <input type="datetime-local" value={date} required onChange={event =>
                    setDates(dates.map((value, i) => i === index ? event.target.value : value))
                  } />
                </label>
              ))}
              <div className="voting-actions">
                <button type="submit">Publish options</button>
                {dates.length < slots && <button type="button" className="sign-out" onClick={() => setDates([...dates, ''])}>Add another time</button>}
                {dates.length > 1 && <button type="button" className="sign-out" onClick={() => setDates(dates.slice(0, -1))}>Remove last time</button>}
              </div>
            </fieldset>
          </form>
        )}
      </>}
    </section>
  );
}

export default function VotingDashboard({ token }) {
  const [activities, setActivities] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [activityError, setActivityError] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    let active = true;
    listActivities(token)
      .then(data => { if (active) setActivities(data.activities); })
      .catch(err => { if (active) setActivityError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    listInvitations(token)
      .then(data => { if (active) setInvitations(data.invitations); })
      .catch(err => { if (active) setInviteError(err.message); });
    return () => { active = false; };
  }, [token]);

  async function accept(invitation) {
    setAccepting(true);
    setInviteError('');
    try {
      await acceptInvitation(token, invitation.id);
      setInvitations(items => items.filter(item => item.id !== invitation.id));
      setActivities(items => [...items.filter(item => item.id !== invitation.activity.id), {
        ...invitation.activity, role: 'participant',
      }]);
      setSelectedId(String(invitation.activity.id));
    } catch (err) {
      setInviteError(err.message);
    } finally {
      setAccepting(false);
    }
  }

  const activity = activities.find(item => String(item.id) === selectedId) ?? activities[0];
  return (
    <section className="voting-dashboard" aria-labelledby="voting-title">
      <h2 id="voting-title">Activity time voting</h2>
      {inviteError && <p className="error" role="alert">Invitations: {inviteError}</p>}
      {invitations.length > 0 && <section className="voting-card">
        <h3>Activity invitations</h3>
        <ul className="voting-options">
          {invitations.map(invitation => <li key={invitation.id}>
            <span>{invitation.activity.name} · {invitation.organizer.name}</span>
            <button type="button" disabled={accepting || loading} onClick={() => accept(invitation)}>Accept invitation</button>
          </li>)}
        </ul>
      </section>}
      {activityError && <p className="error" role="alert">Activities: {activityError}</p>}
      {loading && <p className="muted">Loading activities…</p>}
      {activity && <>
        <label htmlFor="voting-activity">Activity</label>
        <select id="voting-activity" value={activity.id} onChange={event => setSelectedId(event.target.value)}>
          {activities.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <ActivityPoll key={activity.id} activity={activity} token={token} />
      </>}
      {!loading && <CreateActivity token={token} onCreated={created => {
        setActivities(items => [{ ...created, role: 'organizer' }, ...items]);
        setSelectedId(String(created.id));
      }} />}
    </section>
  );
}
