import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CreditCard, MonitorPlay, Copy } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { dateTime } from '../../lib/format';
import { PageLoader } from '../../components/ui';
import { t } from '../../lib/i18n';

export function Settings() {
  const qc = useQueryClient();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const { data, isLoading } = useQuery({ queryKey: ['system'], queryFn: () => api.get('/admin/system') });
  useEffect(() => {
    const r = params.get('youtube');
    if (r) { toast(r === 'connected' ? t('YouTube channel connected') : t('Could not connect YouTube. Try again.'), r === 'connected' ? 'good' : 'bad'); setParams({}, { replace: true }); }
  }, [params, setParams, toast]);
  const connect = useMutation({ mutationFn: () => api.get('/admin/youtube/connect'), onSuccess: (r) => { window.location.href = r.url; }, onError: (e) => toast(e.message, 'bad') });
  const disconnect = useMutation({ mutationFn: () => api.post('/admin/youtube/disconnect'), onSuccess: () => qc.invalidateQueries({ queryKey: ['system'] }) });
  if (isLoading) return <PageLoader />;
  const yt = data.youtube;
  const modeText = { mock: ['warn', t('Test simulator: no real money is collected. Set WHISH_MODE=sandbox or production on the server when your Whish merchant account is ready.')], sandbox: ['warn', t('Whish sandbox: test credentials, no real money.')], production: ['good', t('Live: real payments are being collected.')] }[data.whishMode];
  return (
    <>
      <div className="page-head"><div><h1>{t('Settings')}</h1><span className="muted">{t('Integrations and system status.')}</span></div></div>
      <div className="stack" style={{ maxWidth: 760 }}>
        <div className="card stack">
          <div className="row"><CreditCard /><h3 style={{ margin: 0 }}>{t('Whish payments')}</h3><span className={`badge ${modeText[0]}`}>{t(data.whishMode)}</span></div>
          <p className="muted" style={{ margin: 0 }}>{modeText[1]}</p>
          <p className="small faint" style={{ margin: 0 }}>{t('Currency: {currency}. Credentials live only in the server\'s environment file, never in the browser.', { currency: data.currency })}</p>
        </div>
        <div className="card stack">
          <div className="row"><MonitorPlay /><h3 style={{ margin: 0 }}>{t('YouTube: upload from the website')}</h3>{yt.connected && <span className="badge good"><CheckCircle2 size={13} /> {t('connected')}</span>}</div>
          {!yt.configured ? (
            <p className="muted" style={{ margin: 0 }}>{t('Optional. Pasting YouTube links always works. To upload video files directly from the Studio, add')} <code dir="ltr">YOUTUBE_CLIENT_ID</code> {t('and')} <code dir="ltr">YOUTUBE_CLIENT_SECRET</code> {t('to the server (see the guide), with this redirect URI:')} <code className="mono small" dir="ltr">{yt.redirectUri}</code></p>
          ) : yt.connected ? (
            <>
              <p className="muted" style={{ margin: 0 }}>{t('Uploads go to')} <b style={{ color: 'var(--text)' }} dir="auto">{yt.channelTitle || t('your channel')}</b> {t('as')} <b>{t('Unlisted')}</b> {t('videos.')}</p>
              <button className="btn danger" style={{ alignSelf: 'start' }} onClick={() => confirm(t('Disconnect YouTube?')) && disconnect.mutate()}>{t('Disconnect')}</button>
            </>
          ) : (
            <>
              <p className="muted" style={{ margin: 0 }}>{t('Sign in with the Google account that owns your YouTube channel.')}</p>
              <div className="field">
                <label>{t('Authorized redirect URI (must be in your Google OAuth client exactly like this)')}</label>
                <div className="row">
                  <code className="code-pill grow" style={{ overflowX: 'auto' }} dir="ltr">{yt.redirectUri}</code>
                  <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(yt.redirectUri); toast(t('Copied')); }}><Copy size={14} /> {t('Copy')}</button>
                </div>
                <span className="hint">{t('Google Cloud Console → APIs & Services → Credentials → your OAuth client (type “Web application”) → Authorized redirect URIs.')}</span>
              </div>
              <button className="btn primary" style={{ alignSelf: 'start' }} onClick={() => connect.mutate()}>{t('Connect YouTube channel')}</button>
            </>
          )}
        </div>
      </div>
    </>
  );
}

export function Audit() {
  const { data, isLoading } = useQuery({ queryKey: ['audit'], queryFn: () => api.get('/admin/audit') });
  if (isLoading) return <PageLoader />;
  return (
    <>
      <div className="page-head"><div><h1>{t('Activity log')}</h1><span className="muted">{t('Who changed what. The last 300 staff actions.')}</span></div></div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>{t('When')}</th><th>{t('Who')}</th><th>{t('Action')}</th><th>{t('Details')}</th></tr></thead>
          <tbody>
            {data.entries.map((a) => (
              <tr key={a.id}>
                <td className="small">{dateTime(a.createdAt)}</td>
                <td dir="auto">{a.user?.name || t('system')}</td>
                <td><span className="badge" title={a.action}>{t(a.action)}</span></td>
                <td className="small muted" dir="auto">{a.meta ? Object.entries(a.meta).map(([k, v]) => `${k}: ${v}`).join(' · ') : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
