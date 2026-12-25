import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Download, Plus, MessageCircle, Ban } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { dateTime, moneyExact } from '../../lib/format';
import { Field, Modal, PageLoader } from '../../components/ui';

import { downloadCsv } from '../../lib/csv';
import { t } from '../../lib/i18n';

const copy = (text) => navigator.clipboard?.writeText(text);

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
    <Modal title={t('Create access codes')} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <Field label={t('Course')}><select className="input" value={f.courseId} onChange={(e) => setF({ ...f, courseId: e.target.value })}>{courses.map((c) => <option key={c.id} value={c.id} dir="auto">{c.title}</option>)}</select></Field>
        <div className="form-grid">
          <Field label={t('How many codes')}><input className="input" type="number" min={1} max={200} value={f.count} onChange={(e) => setF({ ...f, count: e.target.value })} /></Field>
          <Field label={t('Amount received per code (USD)')} hint={t('Counts as revenue when used. Default: {price}', { price: moneyExact(course?.price) })}><input className="input" type="number" min={0} step="0.01" placeholder={course?.price} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label={t('Expires after (days)')} hint={t('Empty = never')}><input className="input" type="number" min={1} value={f.expiresInDays} onChange={(e) => setF({ ...f, expiresInDays: e.target.value })} /></Field>
        </div>
        <Field label={t('Note (who is it for?)')} hint={t('e.g. “Karim, paid by Whish transfer, ref 4471”')}><input className="input" dir="auto" maxLength={200} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        <button className="btn primary" disabled={m.isPending}>{t('Generate')}</button>
      </form>
    </Modal>
  );
}

function Created({ result, onClose }) {
  const toast = useToast();
  const msg = (code) => t('Your access code for "{course}": {code}\nRedeem it at {url} (works once).', { course: result.courseTitle, code, url: `${window.location.origin}/redeem` });
  return (
    <Modal title={t('{n} code(s) ready', { n: result.codes.length })} onClose={onClose}>
      <p className="muted">{t('Send each code to the customer who paid. Every code unlocks')} <b dir="auto">{result.courseTitle}</b> {t('for one account, once.')}</p>
      <div className="stack" style={{ gap: 8, maxHeight: 360, overflow: 'auto' }}>
        {result.codes.map((c) => (
          <div key={c} className="row spread" style={{ padding: 10, background: 'var(--bg-2)', borderRadius: 12 }}>
            <span className="code-pill" dir="ltr">{c}</span>
            <span className="row">
              <button className="btn sm" onClick={() => { copy(msg(c)); toast(t('Message copied')); }}><Copy size={14} /> {t('Copy message')}</button>
              <a className="btn sm" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(msg(c))}`}><MessageCircle size={14} /> WhatsApp</a>
            </span>
          </div>
        ))}
      </div>
      <div className="row" style={{ justifyContent: 'end', marginTop: 16 }}>
        <button className="btn" onClick={() => { copy(result.codes.join('\n')); toast(t('All codes copied')); }}><Copy size={15} /> {t('Copy all')}</button>
        <button className="btn primary" onClick={onClose}>{t('Done')}</button>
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
  const revoke = useMutation({ mutationFn: (id) => api.post(`/admin/codes/${id}/revoke`), onSuccess: () => { toast(t('Code revoked')); qc.invalidateQueries({ queryKey: ['codes'] }); }, onError: (e) => toast(e.message, 'bad') });

  return (
    <>
      <div className="page-head">
        <div><h1>{t('Access codes')}</h1><span className="muted">{t('For customers who pay by transfer or cash: create a one-time code and send it to them.')}</span></div>
        <div className="row">
          <button className="btn" disabled={!data?.codes.length} onClick={() => downloadCsv('access-codes.csv', [[t('Code'), t('Course'), t('Note'), t('Amount'), t('Created'), t('Expires'), t('Status'), t('Used by'), t('Used at')], ...data.codes.map((c) => [c.code, c.courseTitle, c.note, c.amount, c.createdAt, c.expiresAt || '', c.revoked ? 'revoked' : c.redeemedBy ? 'used' : 'unused', c.redeemedBy?.email || '', c.redeemedAt || ''])])}><Download size={16} /> {t('Export CSV')}</button>
          <button className="btn primary" disabled={!courses.data?.courses.length} onClick={() => setGen(true)}><Plus size={18} /> {t('Create codes')}</button>
        </div>
      </div>
      <div className="tabs" style={{ marginBottom: 16 }}>
        {[['all', 'All'], ['unused', 'Unused'], ['used', 'Used'], ['revoked', 'Revoked']].map(([s, l]) => <button key={s} className={status === s ? 'on' : ''} onClick={() => setStatus(s)}>{t(l)}</button>)}
      </div>
      {isLoading ? <PageLoader /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>{t('Code')}</th><th>{t('Course')}</th><th>{t('Note')}</th><th className="num">{t('Amount')}</th><th>{t('Created')}</th><th>{t('Status')}</th><th /></tr></thead>
            <tbody>
              {data.codes.length === 0 && <tr><td colSpan={7} className="muted" style={{ textAlign: 'center', padding: 40 }}>{t('No codes here yet.')}</td></tr>}
              {data.codes.map((c) => {
                const expired = c.expiresAt && new Date(c.expiresAt) < new Date();
                return (
                  <tr key={c.id}>
                    <td><span className="code-pill" dir="ltr">{c.code}</span></td>
                    <td dir="auto">{c.courseTitle}</td>
                    <td className="muted small" style={{ maxWidth: 220 }} dir="auto">{c.note || '—'}</td>
                    <td className="num">{moneyExact(c.amount)}</td>
                    <td className="small">{dateTime(c.createdAt)}<div className="faint" dir="auto">{c.createdBy}</div></td>
                    <td>
                      {c.revoked ? <span className="badge bad">{t('revoked')}</span>
                        : c.redeemedBy ? <span className="badge good" title={c.redeemedBy.email}>{t('used by {name}', { name: c.redeemedBy.name })}</span>
                          : expired ? <span className="badge bad">{t('expired')}</span> : <span className="badge warn">{t('unused')}</span>}
                      {c.redeemedAt && <div className="faint small">{dateTime(c.redeemedAt)}</div>}
                    </td>
                    <td className="num">
                      {!c.redeemedBy && !c.revoked && (
                        <span className="row" style={{ justifyContent: 'end' }}>
                          <button className="btn ghost icon-btn sm" title={t('Copy')} aria-label={t('Copy')} onClick={() => { copy(c.code); toast(t('Copied')); }}><Copy size={15} /></button>
                          <button className="btn ghost icon-btn sm" title={t('Revoke')} aria-label={t('Revoke')} onClick={() => confirm(t('Revoke {code}?', { code: c.code })) && revoke.mutate(c.id)}><Ban size={15} /></button>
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
