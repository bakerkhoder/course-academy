import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CreditCard, PlayCircle, Smartphone, Ticket, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import CourseCard from '../components/CourseCard';
import { t } from '../lib/i18n';

import Hero3D from '../components/Hero3D';

export default function Home() {
  const { user } = useAuth();
  const { data } = useQuery({ queryKey: ['courses', '', ''], queryFn: () => api.get('/courses') });
  const courses = data?.courses ?? [];
  const students = courses.reduce((s, c) => s + c.students, 0);
  const lessons = courses.reduce((s, c) => s + c.lessonCount, 0);

  return (
    <>
      <section className="hero">
        <div className="hero-glow" />
        <div className="hero-glow two" />
        <div className="hero-bg">
          <Hero3D thumbnails={courses.map((c) => c.thumbnailUrl).filter(Boolean)} />
        </div>
        <div className="container">
          <div className="hero-content">
            <span className="eyebrow glass fade-up"><b>{t('NEW')}</b> {t('Learn anywhere, on any screen')}</span>
            <h1 className="fade-up d1">{t('Skills that move you')} <span className="grad-text">{t('forward.')}</span></h1>
            <p className="lead fade-up d2">{t('Hand-crafted video courses you can watch on your phone or laptop. Pay securely with Whish or unlock instantly with an access code.')}</p>
            <div className="row wrap fade-up d3">
              <Link to="/courses" className="btn primary lg">{t('Browse courses')} <ArrowRight size={18} className="flip-rtl" /></Link>
              {!user && <Link to="/register" className="btn lg">{t('Create free account')}</Link>}
              {user && <Link to="/my-courses" className="btn lg">{t('Continue learning')}</Link>}
            </div>
            <div className="hero-stats fade-up d3">
              <div><strong>{courses.length || '—'}</strong><span>{t('Courses')}</span></div>
              <div><strong>{lessons || '—'}</strong><span>{t('Video lessons')}</span></div>
              <div><strong>{students || '—'}</strong><span>{t('Enrollments')}</span></div>
            </div>
          </div>
        </div>
      </section>

      <section className="section container">
        <div className="section-head">
          <div><h2>{t('Featured courses')}</h2><p>{t('Start with a free preview lesson. No commitment.')}</p></div>
          <Link to="/courses" className="btn ghost">{t('See all')} <ArrowRight size={16} className="flip-rtl" /></Link>
        </div>
        <div className="grid-cards">
          {courses.slice(0, 6).map((c) => <CourseCard key={c.id} course={c} />)}
          {!data && [0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 340 }} />)}
        </div>
      </section>

      <section className="section container">
        <div className="section-head"><div><h2>{t('How it works')}</h2><p>{t('Three simple steps from curious to skilled.')}</p></div></div>
        <div className="steps">
          {[
            [<Sparkles key="i" size={22} />, t('Pick a course'), t('Browse the catalog and watch free preview lessons before you decide.')],
            [<CreditCard key="i" size={22} />, t('Pay your way'), t('Checkout with Whish in seconds — or send payment and receive a one-time access code.')],
            [<Smartphone key="i" size={22} />, t('Learn on any screen'), t('Videos keep their original shape, phone-recorded lessons look perfect on mobile.')],
            [<PlayCircle key="i" size={22} />, t('Track progress'), t('Pick up exactly where you stopped. Your progress is saved automatically.')],
          ].map(([icon, title, d], i) => (
            <div className="step" key={title}>
              <span className="num">0{i + 1}</span>
              <div className="ic">{icon}</div>
              <h3>{title}</h3>
              <p className="muted" style={{ margin: 0 }}>{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section container">
        <div className="card row wrap spread" style={{ padding: 34, background: 'linear-gradient(120deg, rgba(139,108,255,.18), rgba(255,107,139,.12))' }}>
          <div>
            <h2 style={{ marginBottom: 6 }}>{t('Got an access code?')}</h2>
            <p className="muted" style={{ margin: 0 }}>{t('Paid by transfer? Enter the code we sent you to unlock your course instantly.')}</p>
          </div>
          <Link to="/redeem" className="btn primary lg"><Ticket size={18} /> {t('Redeem code')}</Link>
        </div>
      </section>
    </>
  );
}
