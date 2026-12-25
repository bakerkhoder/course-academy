import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { BookOpen } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import CourseCard from '../components/CourseCard';
import { Empty, PageLoader } from '../components/ui';
import { t } from '../lib/i18n';

export default function MyLearning() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery({ queryKey: ['my-courses'], queryFn: () => api.get('/learn/my-courses') });
  if (isLoading) return <PageLoader />;
  const courses = data.courses;
  const resume = courses.find((c) => c.nextLessonId && c.completedLessons > 0) || courses.find((c) => c.nextLessonId);
  return (
    <div className="container section">
      <div className="section-head"><div><h1 style={{ fontSize: '2.2rem' }}>{t('Welcome back, {name}', { name: user.name.split(' ')[0] })} 👋</h1><p>{t('Your courses and progress.')}</p></div></div>
      {resume && (
        <Link to={`/learn/${resume.slug}/${resume.nextLessonId}`} className="card row wrap" style={{ marginBottom: 30, gap: 20, background: 'linear-gradient(120deg, rgba(139,108,255,.16), rgba(255,107,139,.1))' }}>
          {resume.thumbnailUrl && <img src={resume.thumbnailUrl} alt="" style={{ width: 200, borderRadius: 12, aspectRatio: '16/9', objectFit: 'cover' }} />}
          <div className="grow">
            <span className="faint small">{t('Continue where you left off')}</span>
            <h2 dir="auto" style={{ margin: '4px 0 10px' }}>{resume.title}</h2>
            <div className="progress" style={{ maxWidth: 400 }}><i style={{ width: `${(resume.completedLessons / resume.lessonCount) * 100}%` }} /></div>
          </div>
          <span className="btn primary">{t('Resume')}</span>
        </Link>
      )}
      {courses.length ? (
        <div className="grid-cards">
          {courses.map((c) => <CourseCard key={c.id} course={c} progress={c.completedLessons} to={`/learn/${c.slug}${c.nextLessonId ? `/${c.nextLessonId}` : ''}`} />)}
        </div>
      ) : (
        <Empty icon={<BookOpen />} title={t('No courses yet')}><p>{t('Find something you love in the catalog.')}</p><Link className="btn primary" to="/courses">{t('Browse courses')}</Link></Empty>
      )}
    </div>
  );
}
