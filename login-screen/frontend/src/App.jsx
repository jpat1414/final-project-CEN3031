import React, { useState } from 'react';
import { login, register, currentUser } from './api.js';
import Dashboard from './Dashboard.jsx';
import Wordmark from './Wordmark.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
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
      setToken(result.token);
      setUser(profile.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    setUser(null);
    setToken(null);
    setShowPassword(false);
    setName('');
    setEmail('');
    setPassword('');
    setError('');
    setNotice('');
    setMode('login');
  }

  if (user) return <Dashboard user={user} token={token} onSignOut={signOut} />;

  return <div className="auth-page">
    <div className="sky-art" aria-hidden="true">
      <span className="cloud cloud-one" />
      <span className="cloud cloud-two" />
      <span className="cloud cloud-three" />
      <span className="sky-line" />
    </div>
    <header className="site-header"><Wordmark /></header>
    <main className="auth-main">
      <section aria-label="Account access" className="account-form">
        <h1>{mode === 'login' ? 'Sign in' : 'Create account'}</h1>
        <p className="form-description">
          {mode === 'login' ? 'Enter your account details to continue.' : 'Create an account to get started.'}
        </p>
        <form onSubmit={submit}>
          {mode === 'register' && <>
            <label htmlFor="name">Name</label>
            <input id="name" type="text" autoComplete="name" placeholder="Your name" value={name} onChange={event => setName(event.target.value)} disabled={busy} required />
          </>}
          <label htmlFor="email">Email address</label>
          <input id="email" type="email" autoComplete="username" placeholder="you@example.com" value={email} onChange={event => setEmail(event.target.value)} disabled={busy} required />
          <label htmlFor="password">Password</label>
          <div className="password-field">
            <input id="password" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="Enter your password" value={password} onChange={event => setPassword(event.target.value)} disabled={busy} required />
            <button type="button" className="password-toggle" aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>
              {showPassword ? 'Hide password' : 'Show password'}
            </button>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          {notice && <p role="status">{notice}</p>}
          <button type="submit" disabled={busy}>
            {busy ? (mode === 'login' ? 'Signing in…' : 'Creating account…') : (mode === 'login' ? 'Sign in' : 'Create account')}
          </button>
        </form>
        <button type="button" onClick={() => {
          setMode(mode === 'login' ? 'register' : 'login');
          setShowPassword(false);
          setName('');
          setPassword('');
          setError('');
          setNotice('');
        }} disabled={busy}>
          {mode === 'login' ? 'Create an account' : 'Back to sign in'}
        </button>
      </section>
    </main>
  </div>;
}
