import { useDeferredValue, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Trash2, KeyRound, Copy } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { date, dateTime, moneyExact, initials } from '../../lib/format';
import { Field, Modal, PageLoader } from '../../components/ui';

function UserDetail({ id, onClose }) {
  const qc = useQueryClient();
  const toast = useToast();
  const { user: me } = useAuth();
  const { data } = useQuery({ queryKey: ['user', id], queryFn: () => api.get(`/admin/users/${id}`) });
  const courses = useQuery({ queryKey: ['studio-courses'], queryFn: () => api.get('/studio/courses') });
  const [grant, setGrant] = useState('');
  const [temp, setTemp] = useState(null);
  const done = (msg) => { toast(msg); qc.invalidateQueries({ queryKey: ['user', id] }); qc.invalidateQueries({ queryKey: ['users'] }); };
  const update = useMutation({ mutationFn: (b) => api.patch(`/admin/users/${id}`, b), onSuccess: () => done('User updated'), onError: (e) => toast(e.message, 'bad') });
  const give = useMutation({ mutationFn: () => api.post('/admin/enrollments', { userId: id, courseId: Number(grant) }), onSuccess: () => { setGrant(''); done('Course granted'); }, onError: (e) => toast(e.message, 'bad') });
  const reset = useMutation({ mutationFn: () => api.post(`/admin/users/${id}/reset-password`), onSuccess: (r) => setTemp(r.password), onError: (e) => toast(e.message, 'bad') });
  const remove = useMutation({ mutationFn: (eid) => api.del(`/admin/enrollments/${eid}`), onSuccess: () => done('Access removed'), onError: (e) => toast(e.message, 'bad') });
  if (!data) return <Modal title="User" onClose={onClose}><PageLoader /></Modal>;
  const u = data.user;
  const owned = new Set(data.enrollments.map((e) => e.course_id));
  return (
    <Modal title={u.name} onClose={onClose} wide>
      <div className="row wrap" style={{ gap: 18, marginBottom: 18 }}>
        <span className="avatar" style={{ width: 54, height: 54, fontSize: '1.1rem' }}>{initials(u.name)}</span>
        <div className="grow"><b>{u.email}</b><div className="muted small">{u.phone || 'No phone'} · joined {date(u.createdAt)} · last login {dateTime(u.lastLoginAt)}</div></div>
        {!u.isActive && <span className="badge bad">disabled</span>}
      </div>
      <div className="form-grid">
        <Field label="Role" hint="Employees can create courses; admins manage everything">
          <select className="input" value={u.role} disabled={u.id === me.id} onChange={(e) => update.mutate({ role: e.target.value })}>
            <option value="customer">Customer</option><option value="employee">Employee</option><option value="admin">Admin</option>
          </select>
        </Field>
        <Field label="Account" hint="Disabling signs the user out everywhere">
          <button className={`btn ${u.isActive ? 'danger' : ''}`} disabled={u.id === me.id} onClick={() => update.mutate({ isActive: !u.isActive })}>{u.isActive ? 'Disable account' : 'Enable account'}</button>
        </Field>
        <Field label="Forgot password?" hint="Creates a temporary password and signs them out everywhere">
          {temp ? (
            <div className="row"><span className="code-pill">{temp}</span><button className="btn sm" onClick={() => { navigator.clipboard?.writeText(`Your temporary password: ${temp}\nSign in at ${window.location.origin}/login and change it in Account.`); toast('Message copied'); }}><Copy size={14} /> Copy message</button></div>
          ) : (
            <button className="btn" disabled={u.id === me.id || reset.isPending} onClick={() => confirm(`Reset ${u.name}'s password?`) && reset.mutate()}><KeyRound size={16} /> Reset password</button>
          )}
        </Field>
      </div>
      <hr className="divider" />
      <h3>Courses ({data.enrollments.length})</h3>
      <div className="stack" style={{ gap: 8 }}>
        {data.enrollments.map((e) => (
          <div key={e.id} className="row" style={{ padding: 12, background: 'var(--bg-2)', borderRadius: 12 }}>
            <div className="grow">
              <b>{e.title}</b>
              <div className="faint small">via {e.source} · {date(e.created_at)} · {e.done}/{e.total} lessons done</div>
            </div>
            <div className="progress" style={{ width: 120 }}><i style={{ width: `${e.total ? (e.done / e.total) * 100 : 0}%` }} /></div>
            <button className="btn ghost icon-btn sm" title="Remove access" onClick={() => confirm(`Remove access to ${e.title}?`) && remove.mutate(e.id)}><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
      <div className="row" style={{ marginTop: 14 }}>
        <select className="input" value={grant} onChange={(e) => setGrant(e.target.value)} aria-label="Course to grant">
          <option value="">Give a course for free (gift, refund replacement…)</option>
          {courses.data?.courses.filter((c) => !owned.has(c.id)).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <button className="btn primary" disabled={!grant || give.isPending} onClick={() => give.mutate()}>Grant</button>
      </div>
    </Modal>
  );
}

export default function Users() {
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [open, setOpen] = useState(null);
  const dq = useDeferredValue(q);
  const { data, isLoading } = useQuery({ queryKey: ['users', dq, role], queryFn: () => api.get(`/admin/users?${new URLSearchParams({ ...(dq && { q: dq }), ...(role && { role }) })}`) });
  return (
    <>
      <div className="page-head"><div><h1>Users</h1><span className="muted">Customers, employees and admins. Click someone to manage them.</span></div></div>
      <div className="filters">
        <div className="search"><Search size={18} /><input className="input" placeholder="Search name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="tabs">{[['', 'All'], ['customer', 'Customers'], ['employee', 'Employees'], ['admin', 'Admins']].map(([v, l]) => <button key={v} className={role === v ? 'on' : ''} onClick={() => setRole(v)}>{l}</button>)}</div>
      </div>
      {isLoading ? <PageLoader /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>User</th><th>Role</th><th>Phone</th><th className="num">Courses</th><th className="num">Spent</th><th>Joined</th><th>Last login</th></tr></thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u.id} onClick={() => setOpen(u.id)} style={{ cursor: 'pointer' }}>
                  <td><span className="row"><span className="avatar" style={{ width: 32, height: 32, fontSize: '0.75rem' }}>{initials(u.name)}</span><span><b>{u.name}</b>{!u.isActive && <span className="badge bad" style={{ marginLeft: 6 }}>disabled</span>}<div className="faint small">{u.email}</div></span></span></td>
                  <td><span className={`badge ${u.role === 'admin' ? 'accent' : u.role === 'employee' ? 'warn' : ''}`}>{u.role}</span></td>
                  <td className="small muted">{u.phone || '—'}</td>
                  <td className="num">{u.courses}</td>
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
