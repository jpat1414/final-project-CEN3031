import React, { useRef, useState } from 'react';
import { api } from './api.js';
import CitySearch from './CitySearch.jsx';

export const emptyPlan = { name: '', goal: '', location: '', latitude: '', longitude: '', description: '', scheduled_at: '', timing: 'later' };

// Adapted from Larry's Planner: forecast selection and creation share one draft.
export default function ActivityPlanner({ token, draft, setDraft, onCreated, onCancel }) {
  const [suggestions, setSuggestions] = useState(null);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const generation = useRef(0);
  function change(key, value) {
    setDraft(d => ({ ...d, [key]: value }));
    if (key === 'latitude' || key === 'longitude') {
      generation.current++; setSuggestions(null); setSelected('');
      setDraft(d => ({ ...d, scheduled_at: '' }));
    }
    if (key === 'scheduled_at') setSelected('');
  }
  function coordinates() {
    const latitude = Number(draft.latitude), longitude = Number(draft.longitude);
    if (!String(draft.latitude).trim() || !String(draft.longitude).trim() || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) throw Error('Search for a city and select a match first.');
    return { latitude, longitude };
  }
  async function find() {
    setError('');
    try {
      const { latitude, longitude } = coordinates();
      const request = ++generation.current;
      setBusy(true); setSuggestions(null);
      const data = await api(`/weather/suggestions?lat=${latitude}&lon=${longitude}`, token);
      if (request === generation.current) setSuggestions(data.suggestions || []);
    } catch (e) { setError(/internal server error/i.test(e.message) ? 'The forecast service could not retrieve weather for this city. Try again later or choose another city.' : e.message); } finally { setBusy(false); }
  }
  async function create(e) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const { timing, ...fields } = draft;
      const result = await api('/activities', token, 'POST', { ...fields, ...coordinates(), scheduled_at: timing === 'fixed' && fields.scheduled_at ? new Date(fields.scheduled_at).toISOString() : null });
      await onCreated(result.activity);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return <section className="panel create-panel" aria-label="Activity planner"><h2>Create activity</h2>
    <form onSubmit={create}><fieldset disabled={busy} className="planner-fields"><div className="form-grid">
      {[['name','Activity name','text'],['goal','Goal','text']].map(([key,label,type]) => <label key={key}>{label}<input name={key} type={type} required value={draft[key]} onChange={e => change(key,e.target.value)} step={type === 'number' ? 'any' : undefined} min={key === 'latitude' ? -90 : key === 'longitude' ? -180 : undefined} max={key === 'latitude' ? 90 : key === 'longitude' ? 180 : undefined}/></label>)}
      <div className="full"><CitySearch value={draft.location} onClear={() => { generation.current++; setSuggestions(null); setSelected(''); setDraft(d => ({ ...d, location: '', latitude: '', longitude: '', scheduled_at: '' })); }} onSelect={city => { generation.current++; setSuggestions(null); setSelected(''); setDraft(d => ({ ...d, location: city.label, latitude: city.latitude, longitude: city.longitude, scheduled_at: '' })); }}/></div>
      <label className="full">Description (optional)<textarea value={draft.description} onChange={e => change('description',e.target.value)} rows="2"/></label>
      <label className="full">When should it happen?<select value={draft.timing} onChange={e => change('timing',e.target.value)}><option value="later">Decide later</option><option value="fixed">Set a time</option><option value="vote">Let the group vote</option></select></label>
      {draft.timing === 'vote' && <p className="full">Create your activity, then propose up to three times and invite friends to vote.</p>}
      {draft.timing === 'fixed' && <label>Date and time<input type="datetime-local" required value={draft.scheduled_at} onChange={e => change('scheduled_at',e.target.value)}/></label>}
      <div className="full"><button type="button" className="secondary" onClick={find}>Find recommended times</button><p>Compare upcoming forecast windows for your selected city.</p>
        {suggestions?.length === 0 && <p>No suitable forecast periods found.</p>}
        {suggestions?.map(s => <article className="weather-slot" key={s.startTime}><h3>{new Date(s.startTime).toLocaleString()}</h3><p>{s.shortForecast} · {s.temperature ?? '—'}°{s.temperatureUnit} · Score: {s.weatherScore}/100</p><p>{s.reason}</p><button type="button" className="secondary" aria-pressed={selected === s.startTime} onClick={() => {
          const date = new Date(s.startTime);
          const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0,16);
          setSelected(s.startTime); setDraft(d => ({ ...d, scheduled_at: local, timing: 'fixed' }));
        }}>{selected === s.startTime ? 'Selected' : 'Use this time'}</button></article>)}
      </div><div className="actions full"><button>{busy ? 'Working…' : 'Save activity'}</button><button type="button" className="secondary" onClick={onCancel}>Cancel</button></div>
    </div></fieldset>{error && <p className="error" role="alert">{error}</p>}</form>
  </section>;
}
