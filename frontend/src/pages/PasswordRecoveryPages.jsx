import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { authApi } from '../services/api';
import { Spinner } from '../components/Feedback';

const heading = { fontFamily: 'Outfit, sans-serif' };
const MIN_PASSWORD = 8;
const inputClass =
  'w-full h-11 px-4 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm placeholder-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-50';
const buttonClass =
  'w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm disabled:opacity-50';
const linkClass = 'text-sm font-semibold text-blue-600 hover:underline';

function Shell({ title, children }) {
  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-100 shadow-sm p-8 space-y-5">
        <h1 className="text-slate-900 text-2xl font-bold" style={heading}>
          {title}
        </h1>
        {children}
      </div>
    </main>
  );
}

function Field({ id, label, ...props }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700 mb-1.5">
        {label}
      </label>
      <input id={id} className={inputClass} {...props} />
    </div>
  );
}

function Problem({ children }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-xs text-red-500">
      {children}
    </p>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!email.trim().toLowerCase().endsWith('@kbtu.kz')) {
      setError('Please use your official @kbtu.kz email address');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      setSent((await authApi.forgotPassword(email.trim())).message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Shell title={sent ? 'Check your email' : 'Forgot password?'}>
      {sent ? (
        <p role="status" className="text-sm text-slate-600">
          {sent}
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          <p className="text-sm text-slate-500">Enter your KBTU email and we will send you a reset link.</p>
          <Field
            id="email"
            label="University Email"
            type="email"
            autoComplete="email"
            placeholder="yourname@kbtu.kz"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Problem>{error}</Problem>
          <button type="submit" disabled={submitting} className={buttonClass}>
            {submitting ? 'Please wait...' : 'Send reset link'}
          </button>
        </form>
      )}
      <Link to="/login" className={linkClass}>
        Back to sign in
      </Link>
    </Shell>
  );
}

export function ResetPasswordPage() {
  // The token travels after "#", so it never reaches server logs.
  const token = new URLSearchParams(useLocation().hash.slice(1)).get('token') ?? '';
  // Keyed by token so opening another link starts over.
  return <ResetPassword key={token} token={token} />;
}

function ResetPassword({ token }) {
  const [status, setStatus] = useState('checking'); // checking | ready | invalid | done
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // The server answers 400 for a bad link; anything else is worth showing as-is.
  const fail = (err) => {
    setError(err.message);
    if (err.status === 400) setStatus('invalid');
  };

  useEffect(() => {
    authApi.checkResetLink(token).then(() => setStatus('ready')).catch(fail);
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) return setError(`Password must be at least ${MIN_PASSWORD} characters`);
    if (password !== confirm) return setError('Passwords do not match');
    setSubmitting(true);
    setError('');
    try {
      await authApi.resetPassword(token, password);
      setStatus('done');
    } catch (err) {
      fail(err);
    } finally {
      setSubmitting(false);
    }
  };

  if (status === 'done') {
    return (
      <Shell title="Password changed">
        <p role="status" className="text-sm text-slate-600">
          You can now sign in with your new password.
        </p>
        <Link to="/login" className={linkClass}>
          Back to sign in
        </Link>
      </Shell>
    );
  }

  if (status === 'invalid') {
    return (
      <Shell title="Link not valid">
        <Problem>{error}</Problem>
        <Link to="/forgot-password" className={linkClass}>
          Request a new link
        </Link>
      </Shell>
    );
  }

  return (
    <Shell title="Set a new password">
      {status === 'checking' ? (
        error ? <Problem>{error}</Problem> : <Spinner />
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          <Field
            id="password"
            label="New password"
            type="password"
            autoComplete="new-password"
            placeholder={`At least ${MIN_PASSWORD} characters`}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Field
            id="confirm"
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
          <Problem>{error}</Problem>
          <button type="submit" disabled={submitting} className={buttonClass}>
            {submitting ? 'Please wait...' : 'Save new password'}
          </button>
        </form>
      )}
    </Shell>
  );
}
