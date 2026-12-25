import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useQueryClient } from '@tanstack/react-query';
import { Ticket, PartyPopper } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { t } from '../lib/i18n';
import GuestDetails from '../components/GuestDetails';

export default function Redeem() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [code, setCode] = useState('');
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);
  const [askDetails, setAskDetails] = useState(false);
  const [params] = useSearchParams();
  const slug = params.get('course');
  const course = useQuery({ queryKey: ['course', slug], queryFn: () => api.get(`/courses/${slug}`), enabled: Boolean(slug), retry: false });

  // Auto-format as XXXX-XXXX-XXXX while typing
  const onChange = (v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12).replace(/(.{4})(?=.)/g, '$1-'));

  const submit = async (e) => {
    e.preventDefault();
    if (!user) return setAskDetails(true);
    redeem();
  };

  const redeem = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.post('/codes/redeem', { code });
      setDone(r.course);
      qc.invalidateQueries();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="hero-glow" />
      <div className="auth-card glass" style={{ textAlign: 'center' }}>
        {done ? (
          <div className="stack" style={{ alignItems: 'center' }}>
            <div className="logo-mark" style={{ width: 64, height: 64, borderRadius: 20 }}><PartyPopper color="#fff" /></div>
            <h1 style={{ fontSize: '1.7rem' }}>{t('Course unlocked!')}</h1>
            <p className="muted">{t('You now have full access to:')} <b dir="auto" style={{ color: 'var(--text)' }}>{done.title}</b></p>
            <Link to={`/learn/${done.slug}`} className="btn primary lg block">{t('Start learning')}</Link>
          </div>
        ) : (
          <form className="stack" onSubmit={submit}>
            <div className="logo-mark" style={{ width: 64, height: 64, borderRadius: 20, margin: '0 auto' }}><Ticket color="#fff" /></div>
            <h1 style={{ fontSize: '1.7rem', margin: 0 }}>{t('Redeem an access code')}</h1>
            {course.data && (course.data.enrolled ? (
              <div className="badge good" style={{ alignSelf: 'center', height: 'auto', padding: '6px 12px' }}>
                {t('You already own this course:')}&nbsp;<bdi>{course.data.course.title}</bdi>&nbsp;<Link to={`/learn/${slug}`}><u>{t('Open it')}</u></Link>
              </div>
            ) : (
              <div className="badge accent" style={{ alignSelf: 'center', height: 'auto', padding: '6px 12px' }}>{t('For:')}&nbsp;<bdi>{course.data.course.title}</bdi></div>
            ))}
            <p className="muted" style={{ margin: 0 }}>{t('Enter the code you received after your payment. Each code works once.')}</p>
            <input className="input mono" style={{ height: 58, fontSize: '1.4rem', textAlign: 'center', letterSpacing: '0.15em' }} dir="ltr" placeholder="XXXX-XXXX-XXXX" value={code} onChange={(e) => onChange(e.target.value)} aria-label={t('Access code')} autoComplete="off" />
            {error && <div className="badge bad" style={{ height: 'auto', padding: '8px 12px', justifyContent: 'center' }}>{error}</div>}
            <button className="btn primary lg block" disabled={busy || code.length < 14}>{busy ? t('Checking…') : t('Unlock course')}</button>
            <p className="small faint" style={{ margin: 0 }}>{t('No code yet? Send your payment (Whish transfer, cash…) to the academy and you will receive a code for your course.')}</p>
            {!user && <p className="small muted" style={{ margin: 0 }}>{t('Already have an account?')} <Link to={`/login?next=${encodeURIComponent('/redeem' + (slug ? `?course=${slug}` : ''))}`} className="grad-text"><b>{t('Sign in')}</b></Link></p>}
          </form>
        )}
      </div>
      {askDetails && <GuestDetails onClose={() => setAskDetails(false)} onDone={() => { setAskDetails(false); redeem(); }} />}
    </div>
  );
}
