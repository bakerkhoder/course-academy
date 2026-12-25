import { useState } from 'react';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { api } from '../lib/api';
import { Field } from '../components/ui';
import { t } from '../lib/i18n';

export default function Account() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ name: user.name, phone: user.phone || '', currentPassword: '', newPassword: '' });
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setErrors({});
    try {
      const body = { name: form.name, phone: form.phone };
      if (form.newPassword) Object.assign(body, { currentPassword: form.currentPassword, newPassword: form.newPassword });
      const r = await api.patch('/auth/me', body);
      setUser(r.user);
      setForm((f) => ({ ...f, currentPassword: '', newPassword: '' }));
      toast(form.newPassword ? t('Saved. Other devices were signed out.') : t('Profile saved'));
    } catch (err) {
      setErrors(err.fields || {});
      toast(err.message, 'bad');
    }
  };
  return (
    <div className="container section" style={{ maxWidth: 640 }}>
      <h1 style={{ fontSize: '2rem' }}>{t('Account')}</h1>
      <form className="card stack" onSubmit={submit}>
        <Field label={t('Email')} hint={t('Contact the admin to change your email')}><input className="input" dir="ltr" value={user.email} disabled /></Field>
        <Field label={t('Name')} error={errors.name}><input className="input" dir="auto" value={form.name} onChange={set('name')} /></Field>
        <Field label={t('Phone')} error={errors.phone}><input className="input" dir="ltr" type="tel" value={form.phone} onChange={set('phone')} /></Field>
        <hr className="divider" />
        <b>{t('Change password')}</b>
        <Field label={t('Current password')} error={errors.currentPassword}><input className="input" dir="ltr" type="password" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} /></Field>
        <Field label={t('New password')} error={errors.newPassword} hint={t('Leave empty to keep your current password')}><input className="input" dir="ltr" type="password" autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} /></Field>
        <button className="btn primary" style={{ alignSelf: 'start' }}>{t('Save changes')}</button>
      </form>
    </div>
  );
}
