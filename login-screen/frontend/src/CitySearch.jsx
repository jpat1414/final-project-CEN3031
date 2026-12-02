import React, { useEffect, useId, useRef, useState } from 'react';

export default function CitySearch({ value = '', onSelect, onClear = () => {} }) {
  const id = useId();
  const [query, setQuery] = useState(value);
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  async function search() {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    setResults(null); setError('');
    if (query.trim().length < 2) { setError('Enter at least two letters of a city name.'); return; }
    setBusy(true);
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query.trim())}&count=8&language=en&format=json&countryCode=US`, { signal: controller.signal });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (request.current === controller) setResults((data.results || []).filter(city => city.country_code === 'US'));
    } catch {
      if (request.current === controller) setError('City search is unavailable. Please try again.');
    } finally { clearTimeout(timeout); if (request.current === controller) setBusy(false); }
  }
  return <div className="city-search"><label htmlFor={id}>City</label><div className="actions"><input id={id} value={query} placeholder="e.g. Gainesville, FL" onChange={e => { request.current?.abort(); request.current = null; setBusy(false); setQuery(e.target.value); setResults(null); setError(''); onClear(); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); search(); } }}/><button type="button" disabled={busy} onClick={search}>{busy ? 'Searching…' : 'Search cities'}</button></div>
    <small>Search U.S. cities, then select a match. Forecasts use the city center.</small>
    {error && <p role="alert" className="error">{error}</p>}
    {results?.length === 0 && <p role="status">No cities found. Try the city name with its state.</p>}
    {results?.length > 0 && <ul className="city-results" aria-label="Matching cities">{results.map(city => {
      const label = [city.name, city.admin1, city.country].filter(Boolean).join(', ');
      return <li key={city.id}><button type="button" className="text-button" onClick={() => { setQuery(label); setResults(null); onSelect({ label, latitude: city.latitude, longitude: city.longitude }); }}>{label}</button></li>;
    })}</ul>}
    {value && <p className="selected-city">Selected: {value}</p>}
    <small className="city-credit">City data: <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> / <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a></small>
  </div>;
}
