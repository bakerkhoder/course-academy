import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../lib/auth';
import { Field } from '../components/ui';
import { Logo } from '../components/Layout';
import { t } from '../lib/i18n';

// Only allow redirects within this site
const safeNext = (n) => (n && n.startsWith('/') && !n.startsWith('//') ? n : null);

function AuthShell({ title, subtitle, children }) {
  return (
    <div className="auth-wrap">
      <div className="hero-glow" />
      <div className="hero-glow two" />
      <div className="auth-card glass">
        <div style={{ marginBottom: 22 }}><Logo /></div>
        <h1 style={{ fontSize: '1.7rem', marginBottom: 6 }}>{title}</h1>
        <p className="muted">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(form.email, form.password);
      nav(safeNext(params.get('next')) || '/my-courses', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell title={t('Welcome back')} subtitle={t('Sign in to continue learning.')}>
      <form className="stack" onSubmit={submit}>
        <Field label={t('Email')}><input className="input" dir="ltr" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label={t('Password')}><input className="input" dir="ltr" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        {error && <div className="badge bad" style={{ height: 'auto', padding: '8px 12px' }}>{error}</div>}
        <button className="btn primary lg block" disabled={busy}>{busy ? t('Signing in…') : t('Sign in')}</button>
        <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>{t('New here?')} <Link to={`/register${params.get('next') ? `?next=${encodeURIComponent(params.get('next'))}` : ''}`} className="grad-text"><b>{t('Create an account')}</b></Link></p>
      </form>
    </AuthShell>
  );
}

export function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', marketingOptIn: false });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      await register({ ...form, phone: form.phone || undefined });
      nav(safeNext(params.get('next')) || '/courses', { replace: true });
    } catch (err) {
      setErrors(err.fields || {});
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell title={t('Create your account')} subtitle={t('Free to join. Pay only for the courses you want.')}>
      <form className="stack" onSubmit={submit}>
        <Field label={t('Full name')} error={errors.name}><input className="input" autoComplete="name" required value={form.name} onChange={set('name')} /></Field>
        <Field label={t('Email')} error={errors.email}><input className="input" dir="ltr" type="email" autoComplete="email" required value={form.email} onChange={set('email')} /></Field>
        <Field label={t('Phone (optional)')} hint={t('Helps us reach you about Whish payments')} error={errors.phone}><input className="input" dir="ltr" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} /></Field>
        <Field label={t('Password')} hint={t('At least 8 characters')} error={errors.password}><input className="input" dir="ltr" type="password" autoComplete="new-password" required minLength={8} value={form.password} onChange={set('password')} /></Field>
        <label className="check"><input type="checkbox" checked={form.marketingOptIn} onChange={set('marketingOptIn')} /> {t('Send me news about new courses (optional)')}</label>
        {error && !Object.keys(errors).length && <div className="badge bad" style={{ height: 'auto', padding: '8px 12px' }}>{error}</div>}
        <button className="btn primary lg block" disabled={busy}>{busy ? t('Creating…') : t('Create account')}</button>
        <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>{t('Already have an account?')} <Link to="/login" className="grad-text"><b>{t('Sign in')}</b></Link></p>
      </form>
    </AuthShell>
  );
}
