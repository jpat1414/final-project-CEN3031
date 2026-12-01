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

export default function ActivityPoll({ token, activity, onFinalized }) {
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
                      onFinalized?.();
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


