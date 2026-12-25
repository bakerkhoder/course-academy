import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, XCircle, FlaskConical } from 'lucide-react';
import { api } from '../lib/api';
import { moneyExact } from '../lib/format';
import { Spinner } from '../components/ui';
import { t } from '../lib/i18n';

/** Customer lands here after Whish. We ask *our* server, which asks Whish — the URL itself proves nothing. */
export function PaymentReturn() {
  const [params] = useSearchParams();
  const externalId = params.get('externalId');
  const qc = useQueryClient();
  // Poll every 3 s for up to ~2 minutes
  const { data, error, dataUpdateCount: tries } = useQuery({
    queryKey: ['payment', externalId],
    queryFn: () => api.get(`/payments/${externalId}/status`),
    refetchInterval: (q) => (q.state.data?.status === 'pending' && q.state.dataUpdateCount < 40 ? 3000 : false),
    enabled: Boolean(externalId),
  });
  useEffect(() => {
    if (data?.status === 'success') qc.invalidateQueries({ queryKey: ['course'] });
  }, [data?.status, qc]);

  let body;
  if (error) body = <><XCircle size={56} color="var(--bad)" /><h1>{t('We could not find this payment')}</h1><p className="muted">{error.message}</p><Link className="btn" to="/courses">{t('Back to courses')}</Link></>;
  else if (!data || data.status === 'pending')
    body = <><Spinner /><h1 style={{ fontSize: '1.6rem' }}>{t('Confirming your payment…')}</h1><p className="muted">{t('This usually takes a few seconds. Keep this page open.')}</p>{tries >= 40 && <p className="muted small">{t('Still pending. If you completed the payment, it will unlock automatically. Check this page in a few minutes:')} <Link to="/my-courses">{t('My learning')}</Link></p>}</>;
  else if (data.status === 'success')
    body = <><CheckCircle2 size={60} color="var(--good)" /><h1 style={{ fontSize: '1.7rem' }}>{t('Payment confirmed!')}</h1><p className="muted">{t('You now own:')} <b dir="auto" style={{ color: 'var(--text)' }}>{data.course.title}</b></p><Link className="btn primary lg block" to={`/learn/${data.course.slug}`}>{t('Start learning')}</Link></>;
  else body = <><XCircle size={60} color="var(--bad)" /><h1 style={{ fontSize: '1.7rem' }}>{t('Payment not completed')}</h1><p className="muted">{t('No money was taken. You can try again or use an access code.')}</p><Link className="btn primary block" to={`/courses/${data.course.slug}`}>{t('Try again')}</Link></>;

  return <div className="auth-wrap"><div className="hero-glow" /><div className="auth-card glass stack" style={{ alignItems: 'center', textAlign: 'center' }}>{body}</div></div>;
}

/** Development-only stand-in for the Whish checkout page (WHISH_MODE=mock). */
export function PaymentMock() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const externalId = params.get('externalId');
  const [busy, setBusy] = useState(false);
  const decide = async (result) => {
    setBusy(true);
    await api.post(`/payments/mock/${externalId}`, { result }).catch(() => {});
    nav(`/payment/return?externalId=${externalId}`, { replace: true });
  };
  return (
    <div className="auth-wrap">
      <div className="auth-card glass stack" style={{ textAlign: 'center', alignItems: 'center' }}>
        <span className="badge warn"><FlaskConical size={14} /> {t('Test mode: no real money')}</span>
        <h1 style={{ fontSize: '1.6rem', margin: 0 }}>{t('Payment simulator')}</h1>
        <p className="muted" style={{ margin: 0 }}>{t('In production this step happens on the Whish checkout page. Choose an outcome to test the flow.')}</p>
        <div className="price" dir="ltr" style={{ fontSize: '2.4rem', fontWeight: 800 }}>{moneyExact(Number(params.get('amount')), params.get('currency') || 'USD')}</div>
        <button className="btn primary lg block" disabled={busy} onClick={() => decide('success')}>{t('Approve payment')}</button>
        <button className="btn block danger" disabled={busy} onClick={() => decide('failed')}>{t('Decline')}</button>
      </div>
    </div>
  );
}
