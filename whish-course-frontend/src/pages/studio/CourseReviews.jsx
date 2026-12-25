import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquarePlus, Pencil, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { date } from '../../lib/format';
import { Field, Modal, Stars } from '../../components/ui';
import { t } from '../../lib/i18n';

// Local calendar date (toISOString would give yesterday/tomorrow near midnight in Lebanon)
const today = () => new Date().toLocaleDateString('en-CA');

/** Add or edit a review written on behalf of someone (feedback received by WhatsApp, in person, …). */
function ReviewModal({ courseId, review, onClose }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState({
    authorName: review?.name || '',
    rating: review?.rating || 5,
    comment: review?.comment || '',
    date: review?.createdAt ? review.createdAt.slice(0, 10) : today(),
  });
  const [errors, setErrors] = useState({});
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = useMutation({
    mutationFn: () => (review ? api.put(`/studio/reviews/${review.id}`, form) : api.post(`/studio/courses/${courseId}/reviews`, form)),
    onSuccess: () => {
      toast(review ? t('Review updated') : t('Review added'));
      qc.invalidateQueries({ queryKey: ['studio-reviews', courseId] });
      qc.invalidateQueries({ predicate: (q) => ['course', 'courses'].includes(q.queryKey[0]) });
      onClose();
    },
    onError: (e) => { setErrors(e.fields || {}); toast(e.message, 'bad'); },
  });

  return (
    <Modal title={review ? t('Edit review') : t('Add a review for someone')} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <p className="muted small" style={{ margin: 0 }}>
          {t('For feedback a student sent you another way. It appears on the course page with this name, like any other review.')}
        </p>
        <div className="form-grid">
          <Field label={t('Name shown')} className="full" error={errors.authorName} hint={t('e.g. Rami K. — first name and initial is common')}>
            <input className="input" dir="auto" required minLength={2} maxLength={80} value={form.authorName} onChange={(e) => set('authorName', e.target.value)} autoFocus />
          </Field>
          <Field label={t('Rating')}>
            <div style={{ paddingTop: 6 }}><Stars value={form.rating} size={22} onChange={(v) => set('rating', v)} /></div>
          </Field>
          <Field label={t('Date')} error={errors.date}>
            <input className="input" type="date" max={today()} value={form.date} onChange={(e) => set('date', e.target.value)} />
          </Field>
          <Field label={t('Comment')} className="full" error={errors.comment}>
            <textarea className="input" dir="auto" maxLength={2000} value={form.comment} onChange={(e) => set('comment', e.target.value)} placeholder={t('What they said about the course')} />
          </Field>
        </div>
        <div className="row" style={{ justifyContent: 'end' }}>
          <button type="button" className="btn ghost" onClick={onClose}>{t('Cancel')}</button>
          <button className="btn primary" disabled={save.isPending}>{save.isPending ? t('Saving…') : review ? t('Save review') : t('Add review')}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function CourseReviews({ courseId }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [modal, setModal] = useState(null);
  const { data } = useQuery({ queryKey: ['studio-reviews', courseId], queryFn: () => api.get(`/studio/courses/${courseId}/reviews`) });
  const reviews = data?.reviews || [];

  const del = useMutation({
    mutationFn: (id) => api.del(`/studio/reviews/${id}`),
    onSuccess: () => {
      toast(t('Review removed'));
      qc.invalidateQueries({ queryKey: ['studio-reviews', courseId] });
      qc.invalidateQueries({ predicate: (q) => ['course', 'courses'].includes(q.queryKey[0]) });
    },
    onError: (e) => toast(e.message, 'bad'),
  });

  return (
    <div className="card stack">
      <div className="row spread">
        <h3 style={{ margin: 0 }}>{t('Reviews ({n})', { n: reviews.length })}</h3>
        <button className="btn primary sm" onClick={() => setModal({})}><MessageSquarePlus size={16} /> {t('Add review')}</button>
      </div>
      {reviews.length === 0 && <p className="muted small" style={{ margin: 0 }}>{t('No reviews yet. Students review after enrolling, or you can add feedback someone sent you.')}</p>}
      <div className="stack" style={{ gap: 8 }}>
        {reviews.map((rv) => (
          <div key={rv.id} className="lesson-item" style={{ alignItems: 'start' }}>
            <div className="info">
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <b style={{ display: 'inline' }} dir="auto">{rv.name}</b>
                <Stars value={rv.rating} size={13} />
                <span className={`badge ${rv.source === 'staff' ? '' : 'accent'}`} style={{ height: 18 }}>
                  {rv.source === 'staff' ? t('added by {name}', { name: rv.addedBy || t('staff') }) : t('customer')}
                </span>
                <span className="small faint">{date(rv.createdAt)}</span>
              </div>
              {rv.comment && <p className="small muted" dir="auto" style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap' }}>{rv.comment}</p>}
            </div>
            <span className="acts" style={{ display: 'flex' }}>
              {rv.source === 'staff' && (
                <button className="btn ghost icon-btn sm" style={{ width: 30, height: 30 }} onClick={() => setModal({ review: rv })} aria-label={t('Edit review')}><Pencil size={15} /></button>
              )}
              <button className="btn ghost icon-btn sm" style={{ width: 30, height: 30 }} onClick={() => confirm(t('Remove the review by “{name}”?', { name: rv.name })) && del.mutate(rv.id)} aria-label={t('Remove review')}><Trash2 size={15} /></button>
            </span>
          </div>
        ))}
      </div>
      {modal && <ReviewModal courseId={courseId} review={modal.review} onClose={() => setModal(null)} />}
    </div>
  );
}
