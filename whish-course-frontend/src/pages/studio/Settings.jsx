import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CreditCard, MonitorPlay, Copy } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { dateTime } from '../../lib/format';
import { PageLoader } from '../../components/ui';

export function Settings() {
  const qc = useQueryClient();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const { data, isLoading } = useQuery({ queryKey: ['system'], queryFn: () => api.get('/admin/system') });
  useEffect(() => {
    const r = params.get('youtube');
    if (r) { toast(r === 'connected' ? 'YouTube channel connected' : 'Could not connect YouTube. Try again.', r === 'connected' ? 'good' : 'bad'); setParams({}, { replace: true }); }
  }, [params, setParams, toast]);
  const connect = useMutation({ mutationFn: () => api.get('/admin/youtube/connect'), onSuccess: (r) => { window.location.href = r.url; }, onError: (e) => toast(e.message, 'bad') });
  const disconnect = useMutation({ mutationFn: () => api.post('/admin/youtube/disconnect'), onSuccess: () => qc.invalidateQueries({ queryKey: ['system'] }) });
  if (isLoading) return <PageLoader />;
  const yt = data.youtube;
  const modeText = { mock: ['warn', 'Test simulator: no real money is collected. Set WHISH_MODE=sandbox or production on the server when your Whish merchant account is ready.'], sandbox: ['warn', 'Whish sandbox: test credentials, no real money.'], production: ['good', 'Live: real payments are being collected.'] }[data.whishMode];
  return (
    <>
      <div className="page-head"><div><h1>Settings</h1><span className="muted">Integrations and system status.</span></div></div>
      <div className="stack" style={{ maxWidth: 760 }}>
        <div className="card stack">
          <div className="row"><CreditCard /><h3 style={{ margin: 0 }}>Whish payments</h3><span className={`badge ${modeText[0]}`}>{data.whishMode}</span></div>
          <p className="muted" style={{ margin: 0 }}>{modeText[1]}</p>
          <p className="small faint" style={{ margin: 0 }}>Currency: {data.currency}. Credentials live only in the server's environment file, never in the browser.</p>
        </div>
        <div className="card stack">
          <div className="row"><MonitorPlay /><h3 style={{ margin: 0 }}>YouTube: upload from the website</h3>{yt.connected && <span className="badge good"><CheckCircle2 size={13} /> connected</span>}</div>
          {!yt.configured ? (
            <p className="muted" style={{ margin: 0 }}>Optional. Pasting YouTube links always works. To upload video files directly from the Studio, add <code>YOUTUBE_CLIENT_ID</code> and <code>YOUTUBE_CLIENT_SECRET</code> to the server (see the guide), with this redirect URI: <code className="mono small">{yt.redirectUri}</code></p>
          ) : yt.connected ? (
            <>
              <p className="muted" style={{ margin: 0 }}>Uploads go to <b style={{ color: 'var(--text)' }}>{yt.channelTitle || 'your channel'}</b> as <b>Unlisted</b> videos.</p>
              <button className="btn danger" style={{ alignSelf: 'start' }} onClick={() => confirm('Disconnect YouTube?') && disconnect.mutate()}>Disconnect</button>
            </>
          ) : (
            <>
              <p className="muted" style={{ margin: 0 }}>Sign in with the Google account that owns your YouTube channel.</p>
              <div className="field">
                <label>Authorized redirect URI (must be in your Google OAuth client exactly like this)</label>
                <div className="row">
                  <code className="code-pill grow" style={{ overflowX: 'auto' }}>{yt.redirectUri}</code>
                  <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(yt.redirectUri); toast('Copied'); }}><Copy size={14} /> Copy</button>
                </div>
                <span className="hint">Google Cloud Console → APIs &amp; Services → Credentials → your OAuth client (type “Web application”) → Authorized redirect URIs.</span>
              </div>
              <button className="btn primary" style={{ alignSelf: 'start' }} onClick={() => connect.mutate()}>Connect YouTube channel</button>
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
      <div className="page-head"><div><h1>Activity log</h1><span className="muted">Who changed what. The last 300 staff actions.</span></div></div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Details</th></tr></thead>
          <tbody>
            {data.entries.map((a) => (
              <tr key={a.id}>
                <td className="small">{dateTime(a.createdAt)}</td>
                <td>{a.user?.name || 'system'}</td>
                <td><span className="badge">{a.action}</span></td>
                <td className="small muted">{a.meta ? Object.entries(a.meta).map(([k, v]) => `${k}: ${v}`).join(' · ') : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
