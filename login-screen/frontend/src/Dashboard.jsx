import React, { useEffect, useState } from 'react';
import { api } from './api.js';
import ActivityPoll from './ActivityPoll.jsx';
import WeatherMark from './WeatherMark.jsx';
import Wordmark from './Wordmark.jsx';
import CitySearch from './CitySearch.jsx';
import ActivityPlanner, { emptyPlan } from './ActivityPlanner.jsx';
const date = value => value ? new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Time to be decided';
export default function Dashboard({ user, token, onSignOut }) {
  const [tab, setTab] = useState('Overview');
  const [selectedId, setSelectedId] = useState('');
  const [data, setData] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [weather, setWeather] = useState(null);
  const [weatherError, setWeatherError] = useState('');
  const [weatherBusy, setWeatherBusy] = useState(false);
  const [weatherCity, setWeatherCity] = useState('');
  const [weatherPlace, setWeatherPlace] = useState('');
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(emptyPlan);
  function navigate(name) { setTab(name); setCreating(false); setSelectedId(''); setMessage(''); }
  function openActivity(id) { setCreating(false); setSelectedId(String(id)); setTab('Activities'); setMessage(''); }
  async function created(activity) {
    setDraft(emptyPlan); setCreating(false);
    setMessage('Activity created. Invite friends or propose times below.');
    setTab('Activities'); setSelectedId(activity?.id ? String(activity.id) : '');
    await refresh();
  }
  async function refresh() {
    setLoading(true);
    const resources = [['activities', '/activities'], ['invitations', '/activities/invitations'], ['friends', '/friends'], ['requests', '/friends/requests']];
    const responses = await Promise.allSettled(resources.map(([, path]) => api(path, token)));
    const next = {}, failures = {};
    responses.forEach((r, i) => { const key = resources[i][0]; if (r.status === 'fulfilled' && Array.isArray(r.value[key])) next[key] = r.value[key]; else failures[key] = r.reason?.message || 'Unexpected server response'; });
    setData(next); setErrors(failures); setLoading(false);
  }
  useEffect(() => { refresh(); }, [token]);
  async function act(path, method, body, success) {
    if (busy) return false;
    setBusy(true); setMessage('');
    try { await api(path, token, method, body); setMessage(success); await refresh(); return true; }
    catch (e) { setMessage(e.message); return false; }
    finally { setBusy(false); }
  }
  async function loadWeather(lat, lon, label) {
    setWeatherBusy(true); setWeatherError(''); setWeather(null); setWeatherPlace(label);
    try { const result = await api(`/weather/suggestions?lat=${lat}&lon=${lon}`); if (!Array.isArray(result.suggestions)) throw new Error('Unexpected forecast response'); setWeather(result.suggestions); }
    catch (e) { setWeatherError(/internal server error/i.test(e.message) ? 'The forecast service could not retrieve weather for this location. Try a U.S. city or try again later.' : e.message); } finally { setWeatherBusy(false); }
  }
  function locate() {
    if (!navigator.geolocation) { setWeatherError('Location is unavailable. Search for a city below.'); return; }
    setWeatherBusy(true); setWeatherError('');
    navigator.geolocation.getCurrentPosition(p => { setWeatherCity(''); loadWeather(p.coords.latitude, p.coords.longitude, 'Your current location'); }, () => { setWeatherBusy(false); setWeatherError('Location access was unavailable. Search for a city below.'); }, { timeout: 10000 });
  }
  async function search(e) {
    e.preventDefault(); setBusy(true); setMessage(''); setResults(null);
    try { const r = await api(`/friends/search?q=${encodeURIComponent(query.trim())}`, token); setResults(r.users || []); } catch (e) { setMessage(e.message); } finally { setBusy(false); }
  }
  const activities = data.activities || [];
  const selectedActivity = activities.find(a => String(a.id) === selectedId);
  const upcoming = activities.filter(a => a.status !== 'completed' && a.scheduled_at && new Date(a.scheduled_at).getTime() >= Date.now()).sort((a,b) => new Date(a.scheduled_at) - new Date(b.scheduled_at));
  const pending = activities.filter(a => a.status === 'pending' && !a.scheduled_at);
  const nextPlan = upcoming[0] || pending[0];
  const visible = tab === 'Overview' ? (nextPlan ? [nextPlan] : []) : activities.filter(a => filter === 'all' || a.status === filter);
  function state(key, empty) { return loading ? <p className="muted">Loading…</p> : errors[key] ? <p className="error" role="alert">{errors[key]} <button className="text-button" onClick={refresh}>Retry</button></p> : !data[key]?.length ? <p className="empty">{empty}</p> : null; }
  return <div className="app-shell">
    <header className="site-header dashboard-header"><Wordmark/><div className="header-account"><span className="account-email">{user.email}</span><button className="sign-out" onClick={onSignOut}>Sign out</button></div></header>
    <main className="dashboard"><header className="page-top"><div><h1>{tab === 'Overview' ? "Welcome, " + user.name : tab}</h1><p role="status"><span className="sr-only">Welcome, {user.name}. </span>Your outdoor plans, all in one place.</p></div><button onClick={() => { setCreating(!creating); setMessage(''); }}>{creating ? 'Close form' : '+ Create activity'}</button></header>
    <nav className="dashboard-nav" aria-label="Main navigation">{["Overview", "Activities", "Friends"].map(name => <button key={name} aria-current={tab === name ? "page" : undefined} onClick={() => navigate(name)}>{name}</button>)}</nav>{message && <p className="notice" aria-live="polite">{message}</p>}
    {creating && <ActivityPlanner token={token} draft={draft} setDraft={setDraft} onCreated={created} onCancel={() => { setCreating(false); setDraft(emptyPlan); }}/>}
    {(tab === 'Overview' || tab === 'Activities') && !selectedId && <div className={tab === 'Overview' ? "dashboard-grid" : "activity-list-layout"}><div><section className="panel"><div className="section-heading"><h2>{tab === 'Overview' ? 'Your next plan' : 'Activity list'}</h2><button className="text-button" disabled={loading} onClick={refresh}>Refresh</button></div>{tab === 'Activities' && activities.length > 0 && <div className="filters" aria-label="Filter activities">{['all','pending','scheduled','completed'].map(s => <button key={s} aria-pressed={filter === s} onClick={() => setFilter(s)}>{s}</button>)}</div>}{(loading || errors.activities) && state('activities', '')}{!loading && !errors.activities && (tab === 'Overview' ? !nextPlan : activities.length === 0) && <div className="first-plan"><WeatherMark className="plan-weather-mark"/><div><h3>{activities.length ? 'Make your next outdoor plan' : 'Start your first outdoor plan'}</h3><p>Choose a place, check the forecast, and bring your friends.</p><button className="text-button" onClick={() => setCreating(true)}>Create an activity</button></div></div>}{!loading && !errors.activities && tab === 'Activities' && activities.length > 0 && !visible.length && <p className="empty">No {filter} activities.</p>}{!loading && !errors.activities && visible.map(a => <article className="activity-row" key={a.id}><div className="activity-icon" aria-hidden="true">◷</div><div className="activity-copy"><span className="badge">{a.status}</span><h3>{a.name}</h3><p>{a.location} · {date(a.scheduled_at)}</p><small>{a.goal} · {a.role}</small>{a.description && <p>{a.description}</p>}<button className="text-button" onClick={() => { if (tab === 'Activities') navigate('Overview'); loadWeather(a.latitude, a.longitude, a.location); }}>Check weather here</button><button className="text-button vote-link" onClick={() => openActivity(a.id)}>Open activity / voting</button></div></article>)}{tab === 'Overview' && activities.length > 0 && <button className="text-button" onClick={() => navigate('Activities')}>View all activities</button>}</section>{tab === 'Overview' && <section className="plan-together"><div><h3>Plan together</h3><p>Invite friends and vote on a time that works.</p></div><button className="text-button" onClick={() => navigate("Friends")}>Find friends</button></section>}{tab === 'Overview' && (errors.invitations || data.invitations?.length > 0) && <section className="panel"><h2>Activity invitations</h2>{state('invitations', 'You’re all caught up. New activity invitations will appear here.')}{!loading && !errors.invitations && data.invitations?.map(i => <article className="invite-row" key={i.id}><div><h3>{i.activity.name}</h3><p>{i.organizer.name} invited you · {i.activity.location}</p></div><div className="actions">{['accepted','declined'].map(status => <button className={status === 'declined' ? 'secondary' : ''} disabled={busy} key={status} onClick={() => act(`/activities/invitations/${i.id}`, 'PATCH', { status }, `Invitation ${status}.`)}>{status === 'accepted' ? 'Accept' : 'Decline'}</button>)}</div></article>)}</section>}</div>{tab === 'Overview' && <section className="panel weather-panel" id="weather-panel"><div className="weather-masthead"><span className="eyebrow">THE OUTLOOK</span><span className="weather-sun" aria-hidden="true"/></div><h2>Find a good time</h2><p>Compare suggested hours from the NOAA forecast.</p><button disabled={weatherBusy} onClick={locate}>{weatherBusy ? 'Finding your forecast…' : 'Use my location'}</button><CitySearch value={weatherCity} onClear={() => { setWeatherCity(''); setWeather(null); setWeatherError(''); }} onSelect={city => { setWeatherCity(city.label); loadWeather(city.latitude, city.longitude, city.label); }}/><small>Forecast coverage is limited to locations served by the U.S. National Weather Service.</small>{weatherError && <p role="alert" className="error">{weatherError}</p>}{weather && <><p className="weather-place">{weatherPlace}</p>{weather.length ? weather.map((w,i) => <article className="weather-slot" key={w.startTime}><span className="badge">{i === 0 ? 'Top recommendation' : 'Another good window'}</span><h3>{date(w.startTime)}</h3><strong>{w.temperature ?? '—'}°{w.temperatureUnit}</strong><p>{w.shortForecast}</p><small>{w.reason}</small><p>Rain: {w.probabilityOfPrecipitation == null ? 'Unknown' : `${w.probabilityOfPrecipitation}%`} · Wind: {w.windSpeed || 'Unknown'}</p></article>) : <p className="empty">No suitable time windows were found in this forecast.</p>}</>}</section>}</div>}
    {tab === 'Activities' && selectedId && <section className="panel activity-details">
      <button className="text-button" onClick={() => navigate('Activities')}>Back to activities</button>
      {loading ? <p>Loading activity…</p> : errors.activities ? state('activities', '') : selectedActivity ? <>
        <h2>{selectedActivity.name}</h2><p>{selectedActivity.location} · {date(selectedActivity.scheduled_at)}</p>
        {selectedActivity.role === 'organizer' && <section className="activity-invite"><h3>Invite friends</h3><p>Choose an accepted friend to join this activity.</p>
          {errors.friends ? state('friends', '') : data.friends?.length ? <form onSubmit={e => { e.preventDefault(); const user_id = Number(new FormData(e.currentTarget).get('user_id')); act(`/activities/${selectedActivity.id}/invite`, 'POST', { user_id }, 'Invitation sent.'); }}>
            <label>Friend<select name="user_id" required defaultValue=""><option value="" disabled>Select a friend</option>{data.friends.map(friend => <option key={friend.id} value={friend.id}>{friend.name} ({friend.email})</option>)}</select></label>
            <button disabled={busy}>Send invitation</button>
          </form> : <button className="text-button" onClick={() => navigate('Friends')}>Find friends to invite</button>}
        </section>}
        <h3>Choose a time together</h3><ActivityPoll key={selectedActivity.id} token={token} activity={selectedActivity} onFinalized={refresh}/>
      </> : <p>This activity is no longer available.</p>}
    </section>}
    {tab === 'Friends' && <div className="dashboard-grid"><section className="panel"><h2>Your friends</h2><form className="search-form" onSubmit={search}><label htmlFor="friend-search">Find someone by name or email</label><div className="actions"><input id="friend-search" required value={query} onChange={e => setQuery(e.target.value)}/><button disabled={busy}>Search</button></div></form>{results && <div><h3>Search results</h3>{!results.length && <p>No matching users.</p>}{results.map(f => <div className="invite-row" key={f.id}><div><strong>{f.name}</strong><p>{f.email}</p></div><button disabled={busy} onClick={() => act('/friends/request','POST',{ receiver_id: f.id },'Friend request sent.')}>Add friend</button></div>)}</div>}{state('friends', 'Your friend list is empty. Search for someone to get started.')}{!loading && data.friends?.map(f => <div className="invite-row" key={f.id}><span className="avatar">{f.name?.[0]}</span><div><h3>{f.name}</h3><p>{f.email}</p></div></div>)}</section><section className="panel"><h2>Friend requests</h2>{state('requests', 'No pending friend requests.')}{!loading && data.requests?.map(r => <div className="invite-row" key={r.id}><div><h3>{r.sender.name}</h3><p>{r.sender.email}</p><div className="actions">{['accepted','declined'].map(status => <button key={status} disabled={busy} className={status === 'declined' ? 'secondary' : ''} onClick={() => act(`/friends/requests/${r.id}`,'PATCH',{status},`Friend request ${status}.`)}>{status === 'accepted' ? 'Accept' : 'Decline'}</button>)}</div></div></div>)}</section></div>}
    </main></div>;
}




