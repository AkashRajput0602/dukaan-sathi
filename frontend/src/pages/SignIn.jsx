import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Mic } from 'lucide-react';
import { api } from '../services/api.js';
import { useApp } from '../context/AppContext.jsx';
import { LANGUAGES } from '../voice/languages.js';
import { Field, Notice } from '../components/ui.jsx';

export default function SignIn() {
  const { business, signIn, language, setGuestLanguage, serverDown } = useApp();
  const [creating, setCreating] = useState(false);
  const [f, setF] = useState({ login: '', password: '', shopName: '', ownerName: '' });
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  if (business) return <Navigate to={business.onboarded ? '/overview' : '/welcome'} replace />;
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { signIn(creating ? await api.register({ ...f, language }) : await api.login({ login: f.login, password: f.password })); } catch (err) { setError(err.message); setBusy(false); }
  }
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 p-4">
      <div className="flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-white"><Mic className="h-6 w-6" /></span><div><p className="text-2xl font-bold" data-no-translate>Dukaan Saathi</p><p className="text-sm text-ink-700">Run your shop by speaking.</p></div></div>
      <form onSubmit={submit} className="card space-y-4 p-5">
        <h1 className="text-lg font-bold">{creating ? 'Open a new shop account' : 'Sign in'}</h1>
        <Field label="Language" id="a-lang"><select id="a-lang" className="field" data-no-translate value={language} onChange={(e) => setGuestLanguage(e.target.value)}>{LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}</select></Field>
        {creating && <><Field label="Shop name" id="a-shop"><input id="a-shop" required maxLength={80} className="field" value={f.shopName} onChange={set('shopName')} /></Field><Field label="Your name (optional)" id="a-name"><input id="a-name" maxLength={80} autoComplete="name" className="field" value={f.ownerName} onChange={set('ownerName')} /></Field></>}
        <Field label="Phone number or email" id="a-login"><input id="a-login" required autoComplete="username" className="field" value={f.login} onChange={set('login')} /></Field>
        <Field label="Password" id="a-pass" hint={creating ? 'At least 6 characters.' : undefined}><input id="a-pass" type="password" required minLength={creating ? 6 : 1} autoComplete={creating ? 'new-password' : 'current-password'} className="field" value={f.password} onChange={set('password')} /></Field>
        {serverDown && <Notice tone="error">Can't reach the server</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
        <button className="btn-primary w-full" disabled={busy}>{creating ? 'Create account' : 'Sign in'}</button>
        <button type="button" className="btn w-full text-brand-700" onClick={() => { setCreating((c) => !c); setError(''); }}>{creating ? 'I already have an account' : 'Open a new shop account'}</button>
      </form>
      <p className="text-center text-sm text-ink-700">Use the same account in the phone app. Both show the same shop.</p>
    </main>
  );
}
