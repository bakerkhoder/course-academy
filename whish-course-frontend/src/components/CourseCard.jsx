import { useRef } from 'react';
import { Link } from 'react-router';
import { Clock, PlayCircle, Users, Play } from 'lucide-react';
import { money, duration } from '../lib/format';
import { Stars } from './ui';
import { t } from '../lib/i18n';

/** Course card with a subtle 3D tilt + light that follows the pointer. */
export default function CourseCard({ course, progress, to }) {
  const ref = useRef(null);
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const onMove = (e) => {
    if (reduce || e.pointerType !== 'mouse') return;
    const el = ref.current;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.transform = `rotateX(${(0.5 - y) * 10}deg) rotateY(${(x - 0.5) * 12}deg) translateZ(0)`;
    el.style.setProperty('--mx', `${x * 100}%`);
    el.style.setProperty('--my', `${y * 100}%`);
  };
  const onLeave = () => { if (ref.current) ref.current.style.transform = ''; };
  const pct = progress != null && course.lessonCount ? Math.round((progress / course.lessonCount) * 100) : null;

  return (
    <div className="ccard-wrap">
      <Link to={to || `/courses/${course.slug}`} className="ccard" ref={ref} onPointerMove={onMove} onPointerLeave={onLeave}>
        <div className="shine" />
        <div className="thumb">
          {course.thumbnailUrl && <img src={course.thumbnailUrl} alt="" loading="lazy" />}
          <span className="play"><Play size={22} fill="#fff" /></span>
          {pct == null && <span className="price-tag">{money(course.price)}</span>}
        </div>
        <div className="body">
          <span className="badge accent" style={{ alignSelf: 'start' }} dir="auto">{course.category}</span>
          <h3 dir="auto">{course.title}</h3>
          <p className="muted small" style={{ margin: 0 }} dir="auto">{course.subtitle}</p>
          {pct != null ? (
            <div style={{ marginTop: 'auto', paddingTop: 10 }}>
              <div className="row spread small muted" style={{ marginBottom: 6 }}><span>{t('{done}/{total} lessons', { done: progress, total: course.lessonCount })}</span><b>{pct}%</b></div>
              <div className="progress"><i style={{ width: `${pct}%` }} /></div>
            </div>
          ) : (
            <div className="meta">
              {course.rating ? <span><Stars value={course.rating} size={13} /> {course.rating}</span> : null}
              <span><PlayCircle size={14} /> {course.lessonCount === 1 ? t('1 lesson') : t('{n} lessons', { n: course.lessonCount })}</span>
              {course.totalSeconds > 0 && <span><Clock size={14} /> {duration(course.totalSeconds)}</span>}
              {course.students > 0 && <span><Users size={14} /> {course.students}</span>}
            </div>
          )}
        </div>
      </Link>
    </div>
  );
}
