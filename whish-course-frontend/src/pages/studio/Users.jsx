import { useDeferredValue, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Trash2, KeyRound, Copy, Download, LogOut, Mail } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { date, dateTime, moneyExact, initials } from '../../lib/format';
import { Field, Modal, PageLoader } from '../../components/ui';
import { t } from '../../lib/i18n';
import { downloadCsv } from '../../lib/csv';

const sourceLabel = (s) => ({ payment: t('Whish payment'), code: t('Access code'), admin: t('Granted by staff'), free: t('Free course') })[s] ?? s;

function UserDetail({ id, onClose }) {
  const qc = useQueryClient();
  const toast = useToast();
  const { user: me } = useAuth();
  const { data } = useQuery({ queryKey: ['user', id], queryFn: () => api.get(`/admin/users/${id}`) });
  const courses = useQuery({ queryKey: ['studio-courses'], queryFn: () => api.get('/studio/courses') });
  const [grant, setGrant] = useState('');
  const [temp, setTemp] = useState(null);
  const done = (msg) => { toast(msg); qc.invalidateQueries({ queryKey: ['user', id] }); qc.invalidateQueries({ queryKey: ['users'] }); };
  const update = useMutation({ mutationFn: (b) => api.patch(`/admin/users/${id}`, b), onSuccess: () => done(t('User updated')), onError: (e) => toast(e.message, 'bad') });
  const give = useMutation({ mutationFn: () => api.post('/admin/enrollments', { userId: id, courseId: Number(grant) }), onSuccess: () => { setGrant(''); done(t('Course granted')); }, onError: (e) => toast(e.message, 'bad') });
  const reset = useMutation({ mutationFn: () => api.post(`/admin/users/${id}/reset-password`), onSuccess: (r) => setTemp(r.password), onError: (e) => toast(e.message, 'bad') });
  const signOutAll = useMutation({ mutationFn: () => api.post(`/admin/users/${id}/sessions/reset`), onSuccess: () => done(t('Signed out on all devices')), onError: (e) => toast(e.message, 'bad') });
  const remove = useMutation({ mutationFn: (eid) => api.del(`/admin/enrollments/${eid}`), onSuccess: () => done(t('Access removed')), onError: (e) => toast(e.message, 'bad') });
  if (!data) return <Modal title={t('User')} onClose={onClose}><PageLoader /></Modal>;
  const u = data.user;
  const owned = new Set(data.enrollments.map((e) => e.course_id));
  return (
    <Modal title={u.name} onClose={onClose} wide>
      <div className="row wrap" style={{ gap: 18, marginBottom: 18 }}>
        <span className="avatar" style={{ width: 54, height: 54, fontSize: '1.1rem' }}>{initials(u.name)}</span>
        <div className="grow"><b dir="ltr">{u.email}</b><div className="muted small">{u.phone ? <span dir="ltr">{u.phone}</span> : t('No phone')} · {t('joined {date}', { date: date(u.createdAt) })} · {t('last login {date}', { date: dateTime(u.lastLoginAt) })}</div></div>
        {!u.isActive && <span className="badge bad">{t('disabled')}</span>}
        {!u.hasPassword && <span className="badge warn" title={t('Bought with name and email only; can add a password in Account')}>{t('No password yet')}</span>}
        {u.marketingOptIn && <span className="badge good" title={u.marketingOptInAt ? t('since {date}', { date: date(u.marketingOptInAt) }) : undefined}><Mail size={13} /> {t('Agreed to news')}</span>}
      </div>
      <div className="form-grid">
        <Field label={t('Role')} hint={t('Employees can create courses; admins manage everything')}>
          <select className="input" value={u.role} disabled={u.id === me.id} onChange={(e) => update.mutate({ role: e.target.value })}>
            <option value="customer">{t('Customer')}</option><option value="employee">{t('Employee')}</option><option value="admin">{t('Admin')}</option>
          </select>
        </Field>
        <Field label={t('Account')} hint={t('Disabling signs the user out everywhere')}>
          <button className={`btn ${u.isActive ? 'danger' : ''}`} disabled={u.id === me.id} onClick={() => update.mutate({ isActive: !u.isActive })}>{u.isActive ? t('Disable account') : t('Enable account')}</button>
        </Field>
        <Field label={t('Forgot password?')} hint={t('Creates a temporary password and signs them out everywhere')}>
          {temp ? (
            <div className="row"><span className="code-pill" dir="ltr">{temp}</span><button className="btn sm" onClick={() => { navigator.clipboard?.writeText(t('Your temporary password: {password}\nSign in at {url} and change it in Account.', { password: temp, url: `${window.location.origin}/login` })); toast(t('Message copied')); }}><Copy size={14} /> {t('Copy message')}</button></div>
          ) : (
            <button className="btn" disabled={u.id === me.id || reset.isPending} onClick={() => confirm(t('Reset {name}\'s password?', { name: u.name })) && reset.mutate()}><KeyRound size={16} /> {t('Reset password')}</button>
          )}
        </Field>
      </div>
      <hr className="divider" />
      <div className="row spread">
        <h3 style={{ margin: 0 }}>{data.maxDevices ? t('Devices ({n} of {max})', { n: data.sessions.length, max: data.maxDevices }) : t('Devices ({n})', { n: data.sessions.length })}</h3>
        <button className="btn sm" disabled={!data.sessions.length || signOutAll.isPending} onClick={() => confirm(t('Sign {name} out on all devices?', { name: u.name })) && signOutAll.mutate()}><LogOut size={15} /> {t('Sign out everywhere')}</button>
      </div>
      <div className="stack small" style={{ gap: 6, margin: '10px 0 4px' }}>
        {data.sessions.length === 0 && <span className="muted">{t('Not signed in anywhere')}</span>}
        {data.sessions.map((x) => <div key={x.id} className="row spread"><span>{x.device === 'Unknown device' ? t('Unknown device') : x.device}</span><span className="faint">{t('Last active {when}', { when: dateTime(x.lastSeenAt) })}</span></div>)}
      </div>
      <hr className="divider" />
      <h3>{t('Courses ({n})', { n: data.enrollments.length })}</h3>
      <div className="stack" style={{ gap: 8 }}>
        {data.enrollments.map((e) => (
          <div key={e.id} className="row" style={{ padding: 12, background: 'var(--bg-2)', borderRadius: 12 }}>
            <div className="grow">
              <b dir="auto">{e.title}</b>
              <div className="faint small">{t('via {source}', { source: sourceLabel(e.source) })} · {date(e.created_at)} · {t('{done}/{total} lessons done', { done: e.done, total: e.total })}</div>
            </div>
            <div className="progress" style={{ width: 120 }}><i style={{ width: `${e.total ? (e.done / e.total) * 100 : 0}%` }} /></div>
            <button className="btn ghost icon-btn sm" title={t('Remove access')} aria-label={t('Remove access')} onClick={() => confirm(t('Remove access to {course}?', { course: e.title })) && remove.mutate(e.id)}><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
      <div className="row" style={{ marginTop: 14 }}>
        <select className="input" value={grant} onChange={(e) => setGrant(e.target.value)} aria-label={t('Course to grant')}>
          <option value="">{t('Give a course for free (gift, refund replacement…)')}</option>
          {courses.data?.courses.filter((c) => !owned.has(c.id)).map((c) => <option key={c.id} value={c.id} dir="auto">{c.title}</option>)}
        </select>
        <button className="btn primary" disabled={!grant || give.isPending} onClick={() => give.mutate()}>{t('Grant')}</button>
      </div>
    </Modal>
  );
}

export default function Users() {
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [optIn, setOptIn] = useState(false);
  const [open, setOpen] = useState(null);
  const dq = useDeferredValue(q);
  const { data, isLoading } = useQuery({ queryKey: ['users', dq, role, optIn], queryFn: () => api.get(`/admin/users?${new URLSearchParams({ ...(dq && { q: dq }), ...(role && { role }), ...(optIn && { optIn: '1' }) })}`) });
  return (
    <>
      <div className="page-head">
        <div><h1>{t('Users')}</h1><span className="muted">{t('Customers, employees and admins. Click someone to manage them.')}</span></div>
        <button className="btn" disabled={!data?.users.length} onClick={() => downloadCsv('contacts.csv', [[t('Name'), t('Email'), t('Phone'), t('Role'), t('Agreed to news'), t('Courses'), t('Joined')], ...data.users.map((u) => [u.name, u.email, u.phone || '', u.role, u.marketingOptIn ? t('Yes') : t('No'), u.courses, u.createdAt])])}><Download size={16} /> {t('Export CSV')}</button>
      </div>
      <div className="filters">
        <div className="search"><Search size={18} /><input className="input" placeholder={t('Search name, email or phone')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="tabs">{[['', 'All'], ['customer', 'Customers'], ['employee', 'Employees'], ['admin', 'Admins']].map(([v, l]) => <button key={v} className={role === v ? 'on' : ''} onClick={() => setRole(v)}>{t(l)}</button>)}</div>
        <label className="check small"><input type="checkbox" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} /> {t('Only people who agreed to news')}</label>
      </div>
      {isLoading ? <PageLoader /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>{t('User')}</th><th>{t('Role')}</th><th>{t('Phone')}</th><th className="num">{t('Courses')}</th><th className="num">{t('Devices')}</th><th className="num">{t('Spent')}</th><th>{t('Joined')}</th><th>{t('Last login')}</th></tr></thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u.id} onClick={() => setOpen(u.id)} style={{ cursor: 'pointer' }}>
                  <td><span className="row"><span className="avatar" style={{ width: 32, height: 32, fontSize: '0.75rem' }}>{initials(u.name)}</span><span><b dir="auto">{u.name}</b>{!u.isActive && <span className="badge bad" style={{ marginInlineStart: 6 }}>{t('disabled')}</span>}{!u.hasPassword && <span className="badge warn" style={{ marginInlineStart: 6 }}>{t('No password yet')}</span>}{u.marketingOptIn && <span className="badge good" style={{ marginInlineStart: 6 }} title={t('Agreed to news')}><Mail size={12} /></span>}<div className="faint small"><span dir="ltr">{u.email}</span></div></span></span></td>
                  <td><span className={`badge ${u.role === 'admin' ? 'accent' : u.role === 'employee' ? 'warn' : ''}`}>{t(u.role)}</span></td>
                  <td className="small muted"><span dir="ltr">{u.phone || '—'}</span></td>
                  <td className="num">{u.courses}</td>
                  <td className="num">{u.devices}</td>
                  <td className="num">{moneyExact(u.spent)}</td>
                  <td className="small">{date(u.createdAt)}</td>
                  <td className="small">{dateTime(u.lastLoginAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && <UserDetail id={open} onClose={() => setOpen(null)} />}
    </>
  );
}
