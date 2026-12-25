import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { dateTime, moneyExact } from '../../lib/format';
import { PageLoader, StatusBadge } from '../../components/ui';
import { downloadCsv } from '../../lib/csv';
import { t } from '../../lib/i18n';

export default function Payments() {
  const [status, setStatus] = useState('all');
  const qc = useQueryClient();
  const toast = useToast();
  const { data, isLoading } = useQuery({ queryKey: ['payments', status], queryFn: () => api.get(`/admin/payments?status=${status}`) });
  const recheck = useMutation({
    mutationFn: (id) => api.post(`/admin/payments/${id}/recheck`),
    onSuccess: (r) => { toast(t('Whish says: {status}', { status: t(r.status) }), r.status === 'success' ? 'good' : 'info'); qc.invalidateQueries({ queryKey: ['payments'] }); },
    onError: (e) => toast(e.message, 'bad'),
  });
  const total = data?.payments.filter((p) => p.status === 'success').reduce((s, p) => s + p.amount, 0) ?? 0;
  return (
    <>
      <div className="page-head">
        <div><h1>{t('Payments')}</h1><span className="muted">{t('Every Whish checkout. Access is granted only after Whish confirms on the server.')}</span></div>
        <button className="btn" disabled={!data?.payments.length} onClick={() => downloadCsv('payments.csv', [[t('Reference'), t('Date'), t('Customer'), t('Email'), t('Course'), t('Amount'), t('Currency'), t('Status'), t('Provider')], ...data.payments.map((p) => [p.externalId, p.createdAt, p.user.name, p.user.email, p.course.title, p.amount, p.currency, p.status, p.provider])])}><Download size={16} /> {t('Export CSV')}</button>
      </div>
      <div className="row spread wrap" style={{ marginBottom: 16 }}>
        <div className="tabs">{[['all', 'All'], ['success', 'Success'], ['pending', 'Pending'], ['failed', 'Failed']].map(([s, l]) => <button key={s} className={status === s ? 'on' : ''} onClick={() => setStatus(s)}>{t(l)}</button>)}</div>
        <span className="muted">{t('Successful in this list:')} <b style={{ color: 'var(--text)' }}>{moneyExact(total)}</b></span>
      </div>
      {isLoading ? <PageLoader /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>{t('Date')}</th><th>{t('Customer')}</th><th>{t('Course')}</th><th className="num">{t('Amount')}</th><th>{t('Status')}</th><th>{t('Reference')}</th><th /></tr></thead>
            <tbody>
              {data.payments.length === 0 && <tr><td colSpan={7} className="muted" style={{ textAlign: 'center', padding: 40 }}>{t('No payments.')}</td></tr>}
              {data.payments.map((p) => (
                <tr key={p.id}>
                  <td className="small">{dateTime(p.createdAt)}</td>
                  <td><b dir="auto">{p.user.name}</b><div className="faint small"><span dir="ltr">{p.user.email}</span></div></td>
                  <td dir="auto">{p.course.title}</td>
                  <td className="num">{moneyExact(p.amount, p.currency)}</td>
                  <td><StatusBadge status={p.status} /></td>
                  <td className="mono small faint">{p.externalId}<div>{p.provider}</div></td>
                  <td className="num">{p.status === 'pending' && <button className="btn sm" disabled={recheck.isPending} onClick={() => recheck.mutate(p.id)}><RefreshCw size={14} /> {t('Re-check')}</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
