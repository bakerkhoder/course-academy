import { useCallback } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { PageLoader } from '../components/ui';
import VideoPlayer from '../components/VideoPlayer';
import { LessonList } from './CourseDetail';
import { t } from '../lib/i18n';

export default function Learn() {
  const { slug, lessonId } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const course = useQuery({ queryKey: ['course', slug], queryFn: () => api.get(`/courses/${slug}`) });
  const lessons = course.data?.lessons ?? [];
  // Default: first unlocked lesson not yet completed
  const current = lessonId ? Number(lessonId) : (lessons.find((l) => !l.locked && !l.completed) || lessons.find((l) => !l.locked))?.id;
  const lesson = useQuery({ queryKey: ['lesson', current], queryFn: () => api.get(`/learn/lessons/${current}`), enabled: Boolean(current), retry: false });

  const onProgress = useCallback(
    (p) => {
      if (!user || !course.data?.canWatch) return;
      api.post(`/learn/lessons/${current}/progress`, p).then(() => {
        if (p.completed) {
          qc.invalidateQueries({ queryKey: ['course', slug] });
          qc.invalidateQueries({ queryKey: ['my-courses'] });
        }
      }).catch(() => {});
    },
    [user, course.data?.canWatch, current, qc, slug],
  );

  if (course.isLoading) return <PageLoader />;
  if (course.error) return <Navigate to="/courses" replace />;
  if (!current) return <Navigate to={`/courses/${slug}`} replace />;
  const idx = lessons.findIndex((l) => l.id === current);
  const prev = lessons.slice(0, idx).reverse().find((l) => !l.locked);
  const next = lessons.slice(idx + 1).find((l) => !l.locked);
  const c = course.data.course;

  return (
    <div className="container">
      <div className="learn-grid">
        <div className="stack">
          <Link to={`/courses/${slug}`} className="row muted small"><ArrowLeft size={16} className="flip-rtl" /> <span dir="auto">{c.title}</span></Link>
          {lesson.isLoading ? (
            <div className="skeleton" style={{ aspectRatio: '16/9' }} />
          ) : lesson.error ? (
            <div className="card locked-stage">
              <div className="stack" style={{ alignItems: 'center' }}>
                <Lock size={36} className="muted" />
                <h2>{lesson.error.status === 401 ? t('Sign in to keep watching') : t('This lesson is locked')}</h2>
                <p className="muted">{lesson.error.message}</p>
                {lesson.error.status === 401 ? <Link className="btn primary" to={`/login?next=/learn/${slug}/${current}`}>{t('Sign in')}</Link> : <Link className="btn primary" to={`/courses/${slug}`}>{t('Get this course')}</Link>}
              </div>
            </div>
          ) : (
            <VideoPlayer key={lesson.data.lesson.id} lesson={lesson.data.lesson} watermark={user?.email} onProgress={onProgress} />
          )}
          <div className="row spread wrap">
            <div>
              <h2 style={{ margin: 0 }} dir="auto">{lessons[idx]?.title}</h2>
              <span className="muted small">{t('Lesson {i} of {n}', { i: idx + 1, n: lessons.length })}</span>
            </div>
            <div className="row wrap">
              <button className="btn" disabled={!prev} onClick={() => nav(`/learn/${slug}/${prev.id}`)}><ChevronLeft size={16} className="flip-rtl" /> {t('Previous')}</button>
              {course.data.canWatch && !lesson.data?.lesson.completed && lesson.data && (
                <button className="btn" onClick={() => onProgress({ positionSeconds: 0, completed: true })}>{t('Mark complete')}</button>
              )}
              <button className="btn primary" disabled={!next} onClick={() => nav(`/learn/${slug}/${next.id}`)}>{t('Next')} <ChevronRight size={16} className="flip-rtl" /></button>
            </div>
          </div>
          {lesson.data?.lesson.description && <p className="prose" dir="auto">{lesson.data.lesson.description}</p>}
          {!course.data.canWatch && (
            <div className="card row wrap spread">
              <span>{t('You are watching a free preview. Unlock all {n} lessons.', { n: lessons.length })}</span>
              <Link className="btn primary" to={`/courses/${slug}`}>{t('Get full course')}</Link>
            </div>
          )}
        </div>
        <aside className="learn-side">
          <h3 style={{ margin: '28px 0 12px' }}>{t('Course content')}</h3>
          <LessonList slug={slug} lessons={lessons} activeId={current} />
        </aside>
      </div>
    </div>
  );
}
