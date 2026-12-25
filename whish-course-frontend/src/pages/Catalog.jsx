import { useDeferredValue } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { Search, SearchX } from 'lucide-react';
import { api } from '../lib/api';
import CourseCard from '../components/CourseCard';
import { Empty } from '../components/ui';
import { t } from '../lib/i18n';

export default function Catalog() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const category = params.get('category') || '';
  const dq = useDeferredValue(q);
  const { data, isLoading } = useQuery({
    queryKey: ['courses', dq, category],
    queryFn: () => api.get(`/courses?${new URLSearchParams({ ...(dq && { q: dq }), ...(category && { category }) })}`),
    placeholderData: keepPreviousData,
  });
  const set = (k, v) => {
    const p = new URLSearchParams(params);
    v ? p.set(k, v) : p.delete(k);
    setParams(p, { replace: true });
  };

  return (
    <div className="container section">
      <div className="section-head"><div><h1 style={{ fontSize: '2.4rem' }}>{t('All courses')}</h1><p>{t('Learn at your own pace, on any device.')}</p></div></div>
      <div className="filters">
        <div className="search">
          <Search size={18} />
          <input className="input" placeholder={t('Search courses…')} value={q} onChange={(e) => set('q', e.target.value)} aria-label={t('Search courses')} />
        </div>
        <div className="chips">
          <button className={`chip ${!category ? 'on' : ''}`} onClick={() => set('category', '')}>{t('All')}</button>
          {(data?.categories ?? []).map((c) => (
            <button key={c} className={`chip ${category === c ? 'on' : ''}`} onClick={() => set('category', c)} dir="auto">{c}</button>
          ))}
        </div>
      </div>
      {isLoading ? (
        <div className="grid-cards">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 340 }} />)}</div>
      ) : data.courses.length ? (
        <div className="grid-cards">{data.courses.map((c) => <CourseCard key={c.id} course={c} />)}</div>
      ) : (
        <Empty icon={<SearchX />} title={t('No courses found')}><p>{t('Try a different search or category.')}</p></Empty>
      )}
    </div>
  );
}
