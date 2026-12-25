import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, BookOpen } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { money, duration } from '../../lib/format';
import { Empty, Field, Modal, PageLoader, StatusBadge } from '../../components/ui';
import { t } from '../../lib/i18n';

export default function Courses() {
  const { isAdmin } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ title: '', price: 0 });
  const { data, isLoading } = useQuery({ queryKey: ['studio-courses'], queryFn: () => api.get('/studio/courses') });
  const create = useMutation({
    mutationFn: () => api.post('/studio/courses', { title: form.title, price: Number(form.price) }),
    onSuccess: (r) => nav(`/studio/courses/${r.id}`),
    onError: (e) => toast(e.message, 'bad'),
  });
  if (isLoading) return <PageLoader />;
  return (
    <>
      <div className="page-head">
        <div><h1>{isAdmin ? t('Courses') : t('My courses')}</h1><span className="muted">{isAdmin ? t('Create, edit, approve and publish courses.') : t('Create courses and send them to the admin for publishing.')}</span></div>
        <button className="btn primary" onClick={() => setCreating(true)}><Plus size={18} /> {t('New course')}</button>
      </div>
      {data.courses.length === 0 ? (
        <Empty icon={<BookOpen />} title={t('No courses yet')}><p>{t('Create your first course, then add lessons from YouTube.')}</p></Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>{t('Course')}</th><th>{t('Status')}</th><th className="num">{t('Lessons')}</th><th className="num">{t('Length')}</th><th className="num">{t('Students')}</th><th className="num">{t('Price')}</th><th /></tr></thead>
            <tbody>
              {data.courses.map((c) => (
                <tr key={c.id}>
                  <td><Link to={`/studio/courses/${c.id}`} className="row">{c.thumbnailUrl ? <img className="thumb-sm" src={c.thumbnailUrl} alt="" /> : <span className="thumb-sm" />}<b dir="auto">{c.title}</b></Link></td>
                  <td><StatusBadge status={c.status} /></td>
                  <td className="num">{c.lessonCount}</td>
                  <td className="num">{duration(c.totalSeconds) || '—'}</td>
                  <td className="num">{c.students}</td>
                  <td className="num">{money(c.price)}</td>
                  <td className="num"><Link className="btn sm" to={`/studio/courses/${c.id}`}>{t('Edit')}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {creating && (
        <Modal title={t('New course')} onClose={() => setCreating(false)}>
          <form className="stack" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
            <Field label={t('Course title')}><input className="input" dir="auto" autoFocus required minLength={3} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label={t('Price (USD)')} hint={t('0 = free course')}><input className="input" type="number" min={0} step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></Field>
            <button className="btn primary" disabled={create.isPending}>{t('Create and add lessons')}</button>
          </form>
        </Modal>
      )}
    </>
  );
}
