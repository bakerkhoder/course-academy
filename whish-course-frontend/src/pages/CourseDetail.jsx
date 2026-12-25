import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, Lock, PlayCircle, ShieldCheck, Ticket, Users, Eye, Smartphone, Infinity as InfinityIcon } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { clock, date, duration, money } from '../lib/format';
import { PageLoader, Stars, Empty } from '../components/ui';
import { t } from '../lib/i18n';
import GuestDetails from '../components/GuestDetails';

export function LessonList({ slug, lessons, activeId }) {
  const nav = useNavigate();
  return (
    <div className="lesson-list">
      {lessons.map((l, i) => (
        <button key={l.id} className={`lesson-row ${l.locked ? 'locked' : ''} ${activeId === l.id ? 'active' : ''}`} disabled={l.locked} onClick={() => nav(`/learn/${slug}/${l.id}`)}>
          <span className={`idx ${l.completed ? 'done' : ''}`}>{l.completed ? <CheckCircle2 size={16} /> : i + 1}</span>
          <span className="t">
            <b dir="auto">{l.title}</b>
            <span className="small faint row" style={{ gap: 8 }}>
              {l.durationSeconds ? clock(l.durationSeconds) : t('Video')}
              {l.aspectRatio < 1 && <span className="row" style={{ gap: 3 }}><Smartphone size={12} /> {t('vertical')}</span>}
            </span>
          </span>
          {l.locked ? <Lock size={16} className="faint" /> : l.isPreview ? <span className="badge accent">{t('Preview')}</span> : <PlayCircle size={18} className="muted" />}
        </button>
      ))}
    </div>
  );
}

function ReviewForm({ courseId, mine }) {
  const [rating, setRating] = useState(mine?.rating || 5);
  const [comment, setComment] = useState(mine?.comment || '');
  const qc = useQueryClient();
  const toast = useToast();
  const m = useMutation({
    mutationFn: () => api.post(`/courses/${courseId}/reviews`, { rating, comment }),
    onSuccess: () => { toast(t('Thanks for your review!')); qc.invalidateQueries({ queryKey: ['course'] }); },
    onError: (e) => toast(e.message, 'bad'),
  });
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <b>{mine ? t('Update your review') : t('Rate this course')}</b>
      <Stars value={rating} size={24} onChange={setRating} />
      <textarea className="input" placeholder={t('What did you like? What could be better?')} dir="auto" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} />
      <button className="btn primary" style={{ alignSelf: 'start' }} disabled={m.isPending}>{t('Submit review')}</button>
    </form>
  );
}

export default function CourseDetail() {
  const { slug } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ['course', slug], queryFn: () => api.get(`/courses/${slug}`) });
  const site = useQuery({ queryKey: ['site-config'], queryFn: () => api.get('/config'), staleTime: Infinity });
  const checkoutEnabled = site.data?.checkoutEnabled !== false;

  useEffect(() => {
    if (data?.course.id) api.post(`/courses/${data.course.id}/view`).catch(() => {});
  }, [data?.course.id]);

  // Not signed in: ask for name/email (no password) instead of sending people to a sign-up page
  const [guestFor, setGuestFor] = useState(null);
  const requireLogin = (action) => {
    if (user) return false;
    setGuestFor(() => action);
    return true;
  };
  const checkout = useMutation({
    mutationFn: () => api.post('/payments/checkout', { courseId: data.course.id }),
    onSuccess: (r) => { window.location.href = r.collectUrl; },
    onError: (e) => toast(e.message, 'bad'),
  });
  const enrollFree = useMutation({
    mutationFn: () => api.post(`/courses/${data.course.id}/enroll-free`),
    onSuccess: () => { toast(t('You are enrolled — enjoy!')); qc.invalidateQueries({ queryKey: ['course', slug] }); nav(`/learn/${slug}`); },
    onError: (e) => toast(e.message, 'bad'),
  });

  if (isLoading) return <PageLoader />;
  if (error) return <Empty title={t('Course not found')}><Link className="btn" to="/courses">{t('Back to courses')}</Link></Empty>;
  const { course, lessons, canWatch, enrolled, reviews, myReview } = data;
  const firstPreview = lessons.find((l) => l.isPreview);

  return (
    <>
      <section className="detail-hero">
        {course.thumbnailUrl && <div className="bgimg" style={{ backgroundImage: `url(${course.thumbnailUrl})` }} />}
        <div className="container">
          <div className="detail-grid">
            <div>
              <div className="row wrap" style={{ marginBottom: 14 }}>
                <span className="badge accent" dir="auto">{course.category}</span>
                <span className="badge">{t(course.level)}</span>
                {course.status !== 'published' && <span className="badge warn">{t('{status} — only staff can see this', { status: t(course.status) })}</span>}
              </div>
              <h1 style={{ fontSize: 'clamp(1.9rem, 3vw + 1rem, 3rem)' }} dir="auto">{course.title}</h1>
              <p className="muted" style={{ fontSize: '1.15rem', maxWidth: 680 }} dir="auto">{course.subtitle}</p>
              <div className="row wrap muted small" style={{ gap: 20 }}>
                {course.rating && <span className="row" style={{ gap: 6 }}><b style={{ color: '#ffc94d' }}>{course.rating}</b><Stars value={course.rating} /> ({course.reviewCount})</span>}
                <span className="row" style={{ gap: 6 }}><Users size={15} /> {course.students === 1 ? t('1 student') : t('{n} students', { n: course.students })}</span>
                <span className="row" style={{ gap: 6 }}><PlayCircle size={15} /> {course.lessonCount === 1 ? t('1 lesson') : t('{n} lessons', { n: course.lessonCount })}</span>
                {course.totalSeconds > 0 && <span className="row" style={{ gap: 6 }}><Clock size={15} /> {duration(course.totalSeconds)}</span>}
                {course.instructor && <span>{t('By')} <b style={{ color: 'var(--text)' }} dir="auto">{course.instructor}</b></span>}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="container" style={{ paddingTop: 36 }}>
        <div className="detail-grid">
          <div className="stack" style={{ gap: 36 }}>
            {course.description && (<div><h2>{t('About this course')}</h2><div className="prose" dir="auto">{course.description}</div></div>)}
            <div>
              <div className="row spread"><h2>{t('Course content')}</h2><span className="muted small">{lessons.length === 1 ? t('1 lesson') : t('{n} lessons', { n: lessons.length })} · {duration(course.totalSeconds)}</span></div>
              <LessonList slug={slug} lessons={lessons} />
            </div>
            <div>
              <h2>{t('Student reviews')}</h2>
              <div className="stack">
                {enrolled && <ReviewForm courseId={course.id} mine={myReview} />}
                {reviews.length === 0 && <p className="muted">{t('No reviews yet.')}</p>}
                {reviews.map((r) => (
                  <div key={r.id} className="card" style={{ padding: 18 }}>
                    <div className="row spread"><b dir="auto">{r.name}</b><span className="faint small">{date(r.createdAt)}</span></div>
                    <Stars value={r.rating} />
                    {r.comment && <p className="muted" style={{ margin: '8px 0 0' }} dir="auto">{r.comment}</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <aside className="card buy-card">
            <div className="thumb" style={{ backgroundImage: course.thumbnailUrl ? `url(${course.thumbnailUrl})` : undefined }} />
            <div className="inner">
              {canWatch ? (
                <>
                  <span className="badge good" style={{ alignSelf: 'start' }}><CheckCircle2 size={14} /> {enrolled ? t('You own this course') : t('Staff access')}</span>
                  <Link to={`/learn/${slug}`} className="btn primary lg block">{t('Continue learning')}</Link>
                </>
              ) : (
                <>
                  <div className="price">{money(course.price)}</div>
                  {course.price === 0 ? (
                    <button className="btn primary lg block" disabled={enrollFree.isPending} onClick={() => !requireLogin(() => enrollFree.mutate()) && enrollFree.mutate()}>{t('Enroll for free')}</button>
                  ) : (
                    checkoutEnabled ? (
                      <>
                        <button className="btn primary lg block" disabled={checkout.isPending} onClick={() => !requireLogin(() => checkout.mutate()) && checkout.mutate()}>
                          {checkout.isPending ? t('Opening Whish…') : t('Pay with Whish')}
                        </button>
                        <Link to={`/redeem?course=${slug}`} className="btn block"><Ticket size={16} /> {t('I have an access code')}</Link>
                      </>
                    ) : (
                      <>
                        <p className="small muted" style={{ margin: 0 }}>{t('Send the payment by Whish transfer or cash. You will receive an access code that unlocks this course.')}</p>
                        <Link to={`/redeem?course=${slug}`} className="btn primary lg block"><Ticket size={16} /> {t('I have an access code')}</Link>
                      </>
                    )
                  )}
                  {firstPreview && <Link to={`/learn/${slug}/${firstPreview.id}`} className="btn ghost block"><Eye size={16} /> {t('Watch free preview')}</Link>}
                </>
              )}
              <hr className="divider" style={{ margin: '6px 0' }} />
              <div className="stack small muted" style={{ gap: 8 }}>
                <span className="row"><InfinityIcon size={16} /> {t('Lifetime access')}</span>
                <span className="row"><Smartphone size={16} /> {t('Watch on phone, tablet or computer')}</span>
                <span className="row"><ShieldCheck size={16} /> {t('Secure payment, verified by the server')}</span>
              </div>
            </div>
          </aside>
        </div>
      </div>
      {guestFor && <GuestDetails onClose={() => setGuestFor(null)} onDone={() => { const run = guestFor; setGuestFor(null); run(); }} />}
    </>
  );
}
