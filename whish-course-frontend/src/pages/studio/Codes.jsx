import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Download, Plus, MessageCircle, Ban } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { dateTime, moneyExact } from '../../lib/format';
import { Field, Modal, PageLoader } from '../../components/ui';

import { downloadCsv } from '../../lib/csv';

const copy = (t) => navigator.clipboard?.writeText(t);

function Generate({ courses, onClose, onDone }) {
  const toast = useToast();
  const [f, setF] = useState({ courseId: courses[0]?.id, count: 1, note: '', amount: '', expiresInDays: '' });
  const course = courses.find((c) => c.id === Number(f.courseId));
  const m = useMutation({
    mutationFn: () => api.post('/admin/codes', {
      courseId: Number(f.courseId), count: Number(f.count), note: f.note,
      amount: f.amount === '' ? undefined : Number(f.amount), expiresInDays: f.expiresInDays ? Number(f.expiresInDays) : null,
    }),
    onSuccess: onDone,
    onError: (e) => toast(e.message, 'bad'),
  });
  return (
    <Modal title="Create access codes" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <Field label="Course"><select className="input" value={f.courseId} onChange={(e) => setF({ ...f, courseId: e.target.value })}>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field>
        <div className="form-grid">
          <Field label="How many codes"><input className="input" type="number" min={1} max={200} value={f.count} onChange={(e) => setF({ ...f, count: e.target.value })} /></Field>
          <Field label="Amount received per code (USD)" hint={`Counts as revenue when used. Default: ${moneyExact(course?.price)}`}><input className="input" type="number" min={0} step="0.01" placeholder={course?.price} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Expires after (days)" hint="Empty = never"><input className="input" type="number" min={1} value={f.expiresInDays} onChange={(e) => setF({ ...f, expiresInDays: e.target.value })} /></Field>
        </div>
        <Field label="Note (who is it for?)" hint="e.g. “Karim, paid by Whish transfer, ref 4471”"><input className="input" maxLength={200} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        <button className="btn primary" disabled={m.isPending}>Generate</button>
      </form>
    </Modal>
  );
}

function Created({ result, onClose }) {
  const toast = useToast();
  const msg = (code) => `Your access code for "${result.courseTitle}": ${code}\nRedeem it at ${window.location.origin}/redeem (works once).`;
  return (
    <Modal title={`${result.codes.length} code(s) ready`} onClose={onClose}>
      <p className="muted">Send each code to the customer who paid. Every code unlocks <b>{result.courseTitle}</b> for one account, once.</p>
      <div className="stack" style={{ gap: 8, maxHeight: 360, overflow: 'auto' }}>
        {result.codes.map((c) => (
          <div key={c} className="row spread" style={{ padding: 10, background: 'var(--bg-2)', borderRadius: 12 }}>
            <span className="code-pill">{c}</span>
            <span className="row">
              <button className="btn sm" onClick={() => { copy(msg(c)); toast('Message copied'); }}><Copy size={14} /> Copy message</button>
              <a className="btn sm" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(msg(c))}`}><MessageCircle size={14} /> WhatsApp</a>
            </span>
          </div>
        ))}
      </div>
      <div className="row" style={{ justifyContent: 'end', marginTop: 16 }}>
        <button className="btn" onClick={() => { copy(result.codes.join('\n')); toast('All codes copied'); }}><Copy size={15} /> Copy all</button>
        <button className="btn primary" onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}

export default function Codes() {
  const qc = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState('all');
  const [gen, setGen] = useState(false);
  const [created, setCreated] = useState(null);
  const courses = useQuery({ queryKey: ['studio-courses'], queryFn: () => api.get('/studio/courses') });
  const { data, isLoading } = useQuery({ queryKey: ['codes', status], queryFn: () => api.get(`/admin/codes?status=${status}`) });
  const revoke = useMutation({ mutationFn: (id) => api.post(`/admin/codes/${id}/revoke`), onSuccess: () => { toast('Code revoked'); qc.invalidateQueries({ queryKey: ['codes'] }); }, onError: (e) => toast(e.message, 'bad') });

  return (
    <>
      <div className="page-head">
        <div><h1>Access codes</h1><span className="muted">For customers who pay by transfer or cash: create a one-time code and send it to them.</span></div>
        <div className="row">
          <button className="btn" disabled={!data?.codes.length} onClick={() => downloadCsv('access-codes.csv', [['Code', 'Course', 'Note', 'Amount', 'Created', 'Expires', 'Status', 'Used by', 'Used at'], ...data.codes.map((c) => [c.code, c.courseTitle, c.note, c.amount, c.createdAt, c.expiresAt || '', c.revoked ? 'revoked' : c.redeemedBy ? 'used' : 'unused', c.redeemedBy?.email || '', c.redeemedAt || ''])])}><Download size={16} /> Export CSV</button>
          <button className="btn primary" disabled={!courses.data?.courses.length} onClick={() => setGen(true)}><Plus size={18} /> Create codes</button>
        </div>
      </div>
      <div className="tabs" style={{ marginBottom: 16 }}>
        {['all', 'unused', 'used', 'revoked'].map((s) => <button key={s} className={status === s ? 'on' : ''} onClick={() => setStatus(s)}>{s[0].toUpperCase() + s.slice(1)}</button>)}
      </div>
      {isLoading ? <PageLoader /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Code</th><th>Course</th><th>Note</th><th className="num">Amount</th><th>Created</th><th>Status</th><th /></tr></thead>
            <tbody>
              {data.codes.length === 0 && <tr><td colSpan={7} className="muted" style={{ textAlign: 'center', padding: 40 }}>No codes here yet.</td></tr>}
              {data.codes.map((c) => {
                const expired = c.expiresAt && new Date(c.expiresAt) < new Date();
                return (
                  <tr key={c.id}>
                    <td><span className="code-pill">{c.code}</span></td>
                    <td>{c.courseTitle}</td>
                    <td className="muted small" style={{ maxWidth: 220 }}>{c.note || '—'}</td>
                    <td className="num">{moneyExact(c.amount)}</td>
                    <td className="small">{dateTime(c.createdAt)}<div className="faint">{c.createdBy}</div></td>
                    <td>
                      {c.revoked ? <span className="badge bad">revoked</span>
                        : c.redeemedBy ? <span className="badge good" title={c.redeemedBy.email}>used by {c.redeemedBy.name}</span>
                          : expired ? <span className="badge bad">expired</span> : <span className="badge warn">unused</span>}
                      {c.redeemedAt && <div className="faint small">{dateTime(c.redeemedAt)}</div>}
                    </td>
                    <td className="num">
                      {!c.redeemedBy && !c.revoked && (
                        <span className="row" style={{ justifyContent: 'end' }}>
                          <button className="btn ghost icon-btn sm" title="Copy" onClick={() => { copy(c.code); toast('Copied'); }}><Copy size={15} /></button>
                          <button className="btn ghost icon-btn sm" title="Revoke" onClick={() => confirm(`Revoke ${c.code}?`) && revoke.mutate(c.id)}><Ban size={15} /></button>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {gen && <Generate courses={courses.data.courses} onClose={() => setGen(false)} onDone={(r) => { setGen(false); setCreated(r); qc.invalidateQueries({ queryKey: ['codes'] }); }} />}
      {created && <Created result={created} onClose={() => setCreated(null)} />}
    </>
  );
}
