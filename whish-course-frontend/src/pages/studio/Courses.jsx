import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, BookOpen } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { money, duration } from '../../lib/format';
import { Empty, Field, Modal, PageLoader, StatusBadge } from '../../components/ui';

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
        <div><h1>{isAdmin ? 'Courses' : 'My courses'}</h1><span className="muted">{isAdmin ? 'Create, edit, approve and publish courses.' : 'Create courses and send them to the admin for publishing.'}</span></div>
        <button className="btn primary" onClick={() => setCreating(true)}><Plus size={18} /> New course</button>
      </div>
      {data.courses.length === 0 ? (
        <Empty icon={<BookOpen />} title="No courses yet"><p>Create your first course, then add lessons from YouTube.</p></Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Course</th><th>Status</th><th className="num">Lessons</th><th className="num">Length</th><th className="num">Students</th><th className="num">Price</th><th /></tr></thead>
            <tbody>
              {data.courses.map((c) => (
                <tr key={c.id}>
                  <td><Link to={`/studio/courses/${c.id}`} className="row">{c.thumbnailUrl ? <img className="thumb-sm" src={c.thumbnailUrl} alt="" /> : <span className="thumb-sm" />}<b>{c.title}</b></Link></td>
                  <td><StatusBadge status={c.status} /></td>
                  <td className="num">{c.lessonCount}</td>
                  <td className="num">{duration(c.totalSeconds) || '—'}</td>
                  <td className="num">{c.students}</td>
                  <td className="num">{money(c.price)}</td>
                  <td className="num"><Link className="btn sm" to={`/studio/courses/${c.id}`}>Edit</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {creating && (
        <Modal title="New course" onClose={() => setCreating(false)}>
          <form className="stack" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
            <Field label="Course title"><input className="input" autoFocus required minLength={3} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="Price (USD)" hint="0 = free course"><input className="input" type="number" min={0} step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></Field>
            <button className="btn primary" disabled={create.isPending}>Create and add lessons</button>
          </form>
        </Modal>
      )}
    </>
  );
}
