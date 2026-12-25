import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { t } from '../lib/i18n';
import { Field, Modal } from './ui';

/**
 * "Continue without an account": asks only for the details we need to sell and stay in touch,
 * creates a password-less account and signs the visitor in on this device. They can add a
 * password later (Account page) to watch on other devices.
 */
export default function GuestDetails({ onDone, onClose }) {
  const { setUser } = useAuth();
  const loc = useLocation();
  const [form, setForm] = useState({ name: '', email: '', phone: '', marketingOptIn: false });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const next = encodeURIComponent(loc.pathname + loc.search);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setError(null);
    try {
      const r = await api.post('/auth/guest', { ...form, phone: form.phone || undefined });
      setUser(r.user);
      onDone();
    } catch (err) {
      setErrors(err.fields || {});
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Modal title={t('Your details')} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p className="muted small" style={{ margin: 0 }}>{t('No account or password needed. We use these details for your purchase and to contact you about it.')}</p>
        <Field label={t('Full name')} error={errors.name}>
          <input className="input" required minLength={2} maxLength={80} autoComplete="name" dir="auto" value={form.name} onChange={set('name')} autoFocus />
        </Field>
        <Field label={t('Email')} error={errors.email} hint={t('Your purchase is linked to this email')}>
          <input className="input" type="email" required dir="ltr" autoComplete="email" value={form.email} onChange={set('email')} />
        </Field>
        <Field label={t('Phone (optional)')} error={errors.phone} hint={t('Helps us reach you about Whish payments')}>
          <input className="input" type="tel" dir="ltr" autoComplete="tel" maxLength={30} value={form.phone} onChange={set('phone')} />
        </Field>
        <label className="check">
          <input type="checkbox" checked={form.marketingOptIn} onChange={set('marketingOptIn')} /> {t('Send me news about new courses (optional)')}
        </label>
        {error && !Object.keys(errors).length && <p className="small" role="alert" style={{ color: 'var(--bad)', margin: 0 }}>{error}</p>}
        <button className="btn primary lg block" disabled={busy}>{busy ? t('Please wait…') : t('Continue')}</button>
        <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
          {t('Already have an account?')} <Link to={`/login?next=${next}`} className="grad-text"><b>{t('Sign in')}</b></Link>
        </p>
      </form>
    </Modal>
  );
}
