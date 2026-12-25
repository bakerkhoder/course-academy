import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, LogOut, MonitorSmartphone } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { api } from '../lib/api';
import { dateTime } from '../lib/format';
import { Field } from '../components/ui';
import { t } from '../lib/i18n';

/** Signed-in devices, with the per-account limit and a way to sign others out. */
function Devices() {
  const qc = useQueryClient();
  const toast = useToast();
  const { data } = useQuery({ queryKey: ['my-sessions'], queryFn: () => api.get('/auth/sessions') });
  const signOut = useMutation({
    mutationFn: (id) => api.del(`/auth/sessions/${id}`),
    onSuccess: () => { toast(t('Device signed out')); qc.invalidateQueries({ queryKey: ['my-sessions'] }); },
    onError: (e) => toast(e.message, 'bad'),
  });
  if (!data) return null;
  return (
    <div className="card stack">
      <div className="row" style={{ gap: 10 }}><MonitorSmartphone size={18} /><b>{t('Your devices')}</b></div>
      {data.maxDevices && (
        <p className="small muted" style={{ margin: 0 }}>
          {t('Your account can be signed in on {n} devices at the same time. Signing in on another device signs out the one used least recently.', { n: data.maxDevices })}
        </p>
      )}
      <div className="stack" style={{ gap: 8 }}>
        {data.sessions.map((s) => (
          <div key={s.id} className="lesson-item" style={{ justifyContent: 'space-between' }}>
            <div className="info">
              <b>{s.device === 'Unknown device' ? t('Unknown device') : s.device}</b>
              <div className="small faint">{s.current ? t('This device') : t('Last active {when}', { when: dateTime(s.lastSeenAt) })}</div>
            </div>
            {!s.current && (
              <button className="btn ghost sm" disabled={signOut.isPending} onClick={() => signOut.mutate(s.id)}><LogOut size={15} /> {t('Sign out')}</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Account() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: user.name, phone: user.phone || '', marketingOptIn: user.marketingOptIn, currentPassword: '', newPassword: '' });
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setErrors({});
    try {
      const body = { name: form.name, phone: form.phone, marketingOptIn: form.marketingOptIn };
      if (form.newPassword) Object.assign(body, { newPassword: form.newPassword }, user.hasPassword && { currentPassword: form.currentPassword });
      const r = await api.patch('/auth/me', body);
      setUser(r.user);
      setForm((f) => ({ ...f, currentPassword: '', newPassword: '' }));
      qc.invalidateQueries({ queryKey: ['my-sessions'] });
      toast(!form.newPassword ? t('Profile saved') : user.hasPassword ? t('Saved. Other devices were signed out.') : t('Password set. You can now sign in on other devices.'));
    } catch (err) {
      setErrors(err.fields || {});
      toast(err.message, 'bad');
    }
  };
  return (
    <div className="container section stack" style={{ maxWidth: 640 }}>
      <h1 style={{ fontSize: '2rem', margin: 0 }}>{t('Account')}</h1>
      {!user.hasPassword && (
        <div className="card row" style={{ gap: 12, alignItems: 'start', borderColor: 'var(--warn)' }}>
          <KeyRound size={20} style={{ flexShrink: 0, color: 'var(--warn)' }} />
          <div className="small">
            <b>{t('Add a password to keep your courses safe')}</b>
            <div className="muted">{t('Right now you can only watch on this device. With a password you can sign in on your phone or computer, even if this browser is cleared.')}</div>
          </div>
        </div>
      )}
      <form className="card stack" onSubmit={submit}>
        <Field label={t('Email')} hint={t('Contact the admin to change your email')}><input className="input" dir="ltr" value={user.email} disabled /></Field>
        <Field label={t('Name')} error={errors.name}><input className="input" dir="auto" value={form.name} onChange={set('name')} /></Field>
        <Field label={t('Phone')} error={errors.phone}><input className="input" dir="ltr" type="tel" value={form.phone} onChange={set('phone')} /></Field>
        <label className="check"><input type="checkbox" checked={form.marketingOptIn} onChange={set('marketingOptIn')} /> {t('Send me news about new courses (optional)')}</label>
        <hr className="divider" />
        <b>{user.hasPassword ? t('Change password') : t('Set a password')}</b>
        {user.hasPassword && (
          <Field label={t('Current password')} error={errors.currentPassword}><input className="input" dir="ltr" type="password" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} /></Field>
        )}
        <Field label={t('New password')} error={errors.newPassword} hint={user.hasPassword ? t('Leave empty to keep your current password') : t('At least 8 characters')}>
          <input className="input" dir="ltr" type="password" autoComplete="new-password" minLength={8} value={form.newPassword} onChange={set('newPassword')} />
        </Field>
        <button className="btn primary" style={{ alignSelf: 'start' }}>{t('Save changes')}</button>
      </form>
      <Devices />
    </div>
  );
}
