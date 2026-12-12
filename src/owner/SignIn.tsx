import { useState, type FormEvent } from 'react';
import { isDemoMode } from '../config/env';
import { href } from '../lib/router';
import { ownerService, toFriendlyError } from '../services';
import { ArrowLeft, StarIcon } from '../components/icons';

export function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'password' | 'link' | null>(null);
  const [message, setMessage] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('password');
    setMessage(null);
    try {
      await ownerService.signInWithPassword(email.trim(), password);
    } catch (error) {
      setMessage({ tone: 'error', text: toFriendlyError(error).message });
    } finally {
      setBusy(null);
    }
  };

  const sendLink = async () => {
    if (!email.trim()) {
      setMessage({ tone: 'error', text: 'Enter your email first.' });
      return;
    }
    setBusy('link');
    setMessage(null);
    try {
      await ownerService.sendMagicLink(email.trim());
      setMessage({ tone: 'info', text: 'Check your inbox — the sign-in link opens this dashboard.' });
    } catch (error) {
      setMessage({ tone: 'error', text: toFriendlyError(error).message });
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="owner signin">
      <div className="signin__card">
        <a className="btn btn--ghost btn--small" href={href('/')} style={{ justifySelf: 'start' }}>
          <ArrowLeft width={15} height={15} /> Back to the tree
        </a>
        <div>
          <p className="eyebrow">
            <StarIcon width={12} height={12} /> Dear December
          </p>
          <h1>For the tree’s keeper</h1>
          <p className="owner__lede">Sign in to see who has visited, look after the tree and, on Christmas Day, open your letters.</p>
        </div>

        {isDemoMode ? (
          <>
            <div className="notice">
              <strong>Demo mode.</strong> No database is connected, so there’s nothing to sign in to. You can explore the dashboard with the sample
              ornaments; changes vanish when you reload.
            </div>
            <button type="button" className="btn btn--primary" onClick={() => ownerService.signInWithPassword('', '')}>
              Enter the demo dashboard
            </button>
          </>
        ) : (
          <>
            <form onSubmit={submit} noValidate>
              <label className="field">
                <span>Email</span>
                <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <label className="field">
                <span>Password</span>
                <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </label>
              <button type="submit" className="btn btn--primary" disabled={busy !== null || !email || !password}>
                {busy === 'password' ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
            <div className="divider">or</div>
            <button type="button" className="btn btn--ghost" onClick={sendLink} disabled={busy !== null}>
              {busy === 'link' ? 'Sending…' : 'Email me a sign-in link'}
            </button>
            <p className="muted" style={{ margin: 0, fontSize: 13, color: 'var(--text-faint)' }}>
              Only the tree’s owner can sign in — there are no sign-ups. Permissions are checked by the database on every request.
            </p>
          </>
        )}
        {message && (
          <p className={message.tone === 'error' ? 'placebar__error' : 'notice'} role={message.tone === 'error' ? 'alert' : 'status'}>
            {message.text}
          </p>
        )}
      </div>
    </main>
  );
}

export function NotOwner({ email }: { email: string | null }) {
  return (
    <main className="owner signin">
      <div className="signin__card">
        <h1>Not this tree</h1>
        <p className="owner__lede">
          You’re signed in{email ? ` as ${email}` : ''}, but this account isn’t the owner of this tree, so the dashboard stays closed.
        </p>
        <div className="row">
          <button type="button" className="btn btn--ghost" onClick={() => ownerService.signOut()}>
            Sign out
          </button>
          <a className="btn btn--primary" href={href('/')}>
            Back to the tree
          </a>
        </div>
      </div>
    </main>
  );
}
