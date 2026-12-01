import React, { useState } from 'react';
import VotingDashboard from './VotingDashboard.jsx';
import Planner from './Planner.jsx';
import { login, register, currentUser } from './api.js';

export default function App() {
  const [session, setSession] = useState(null);
  const user = session?.user;
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError('');
    setNotice('');
    if ((mode === 'register' && !name.trim()) || !email.trim() || !password) {
      setError(mode === 'register'
        ? 'Enter your name, email, and password.'
        : 'Enter your email and password.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'register') {
        await register(name.trim(), email.trim(), password);
        setPassword('');
        setMode('login');
        setNotice('Account created. Sign in with your new account.');
        return;
      }

      const result = await login(email.trim(), password);
      if (!result.token) throw new Error('The server did not return a login token.');
      const profile = await currentUser(result.token);
      if (!profile.user) throw new Error('The server did not return your profile.');
      setPassword('');
      setSession({ user: profile.user, token: result.token });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    setSession(null);
    setName('');
    setEmail('');
    setPassword('');
    setError('');
    setNotice('');
    setMode('login');
  }

  if (user) {
    return <>
      <header className="site-header dashboard-header">
        <span>WeatherWindow</span>
        <div className="header-account">
          <span className="account-email">{user.email}</span>
          <button className="sign-out" onClick={signOut}>Sign out</button>
        </div>
      </header>
      <main className="dashboard" aria-labelledby="dashboard-title">
        <div className="dashboard-heading">
          <h1 id="dashboard-title">Dashboard</h1>
          <p role="status">Welcome, {user.name}.</p>
        </div>
        <VotingDashboard token={session.token} />
        <Planner token={session.token} />
      </main>
    </>;
  }

  return <><header className="site-header">WeatherWindow</header><main>
    <section aria-label="Account access" className="account-form">
      <h1>{mode === 'login' ? 'Sign in' : 'Create account'}</h1><p className="form-description">{mode === 'login' ? 'Enter your account details to continue.' : 'Create an account to get started.'}</p>
      <form onSubmit={submit}>
        {mode === 'register' && <>
          <label htmlFor="name">Name</label><input id="name" type="text" autoComplete="name" placeholder="Your name" value={name} onChange={e => setName(e.target.value)} disabled={busy} required/>
        </>}
        <label htmlFor="email">Email address</label><input id="email" type="email" autoComplete="username" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} disabled={busy} required/>
        <label htmlFor="password">Password</label><input id="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="Enter your password" value={password} onChange={e => setPassword(e.target.value)} disabled={busy} required/>
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <button type="submit" disabled={busy}>{busy ? (mode === 'login' ? 'Signing in…' : 'Creating account…') : (mode === 'login' ? 'Sign in' : 'Create account')}</button>
      </form>
      <button type="button" onClick={() => {
        setMode(mode === 'login' ? 'register' : 'login');
        setName('');
        setPassword('');
        setError('');
        setNotice('');
      }} disabled={busy}>
        {mode === 'login' ? 'Create an account' : 'Back to sign in'}
      </button>
    </section>
  </main></>;
}
