import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ArrowDown, ArrowUp, ExternalLink, Pencil, Plus, Trash2, Upload, MonitorPlay, Smartphone, ImagePlus, Eye } from 'lucide-react';
import { api, uploadWithProgress } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { clock, ratioLabel } from '../../lib/format';
import { probeVideoFile } from '../../lib/youtube';
import { Field, Modal, PageLoader, StatusBadge } from '../../components/ui';
import { VideoPreview } from '../../components/VideoPlayer';
import CourseReviews from './CourseReviews';
import { t } from '../../lib/i18n';

const RATIOS = [['16:9', 16 / 9], ['9:16 (phone, vertical)', 9 / 16], ['4:3', 4 / 3], ['1:1 (square)', 1], ['4:5', 4 / 5], ['3:4', 3 / 4]];
const toSec = (s) => {
  if (!s) return null;
  const p = String(s).split(':').map(Number);
  if (p.some(Number.isNaN)) return null;
  return p.reduce((a, b) => a * 60 + b, 0);
};

function RatioSelect({ value, detected, onChange }) {
  return (
    <Field label={t('Video shape')} hint={detected ? t('Detected {ratio} from the video', { ratio: ratioLabel(detected) }) : t('Keeps phone videos vertical on the site')}>
      <select className="input" value={value ?? ''} onChange={(e) => onChange(Number(e.target.value))}>
        {detected && !RATIOS.some(([, r]) => Math.abs(r - detected) < 0.02) && <option value={detected}>{t('Detected ({ratio})', { ratio: ratioLabel(detected) })}</option>}
        {RATIOS.map(([l, r]) => <option key={l} value={r}>{t(l)}{detected && Math.abs(r - detected) < 0.02 ? t(' — detected') : ''}</option>)}
      </select>
    </Field>
  );
}

function LessonModal({ courseId, lesson, ytStatus, onClose }) {
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState('link');
  const [form, setForm] = useState({
    title: lesson?.title || '', description: lesson?.description || '', youtubeUrl: lesson ? `https://youtu.be/${lesson.youtubeId}` : '',
    isPreview: lesson?.isPreview || false, aspectRatio: lesson?.aspectRatio || 16 / 9, duration: lesson?.durationSeconds ? clock(lesson.durationSeconds) : '',
  });
  const [info, setInfo] = useState(lesson ? { youtubeId: lesson.youtubeId, aspectRatio: lesson.aspectRatio } : null);
  const [lookErr, setLookErr] = useState(null);
  const [lookWarn, setLookWarn] = useState(null);
  const [file, setFile] = useState(null);
  const [probe, setProbe] = useState(null);
  const [progress, setProgress] = useState(null);
  const [over, setOver] = useState(false);
  const fileInput = useRef(null);
  const lastLookup = useRef(lesson?.youtubeId);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  // Look the link up as soon as it is pasted: title, thumbnail and real shape
  useEffect(() => {
    if (tab !== 'link' || form.youtubeUrl.length < 8) return;
    const timer = setTimeout(async () => {
      try {
        const r = await api.get(`/studio/youtube/lookup?url=${encodeURIComponent(form.youtubeUrl)}`);
        // Problems that stop the video playing on the site (errors) vs. ones that only expose it (warnings)
        setLookErr(
          r.privacyStatus === 'private' ? t('This video is Private on YouTube, so it cannot play on your site. In YouTube Studio set its visibility to Unlisted.')
          : !r.embeddable ? t('Embedding is turned off for this video. In YouTube Studio → video → Show more → tick "Allow embedding".')
          : !r.readable ? t('Cannot read this video. It may be Private, deleted, or have embedding turned off. Check it in YouTube Studio.')
          : null,
        );
        setLookWarn(r.privacyStatus === 'public' ? t('This video is Public: anyone can find it on YouTube for free. For paid lessons, set it to Unlisted in YouTube Studio.') : null);
        // Only auto-fill when the link points to a different video than before
        if (lastLookup.current !== r.youtubeId) {
          lastLookup.current = r.youtubeId;
          setForm((f) => ({ ...f, title: f.title || r.title || '', aspectRatio: r.aspectRatio, duration: r.durationSeconds ? clock(r.durationSeconds) : f.duration }));
        }
        setInfo(r);
      } catch (e) {
        setLookErr(e.message);
        setInfo(null);
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [form.youtubeUrl, tab]);

  const pickFile = async (f) => {
    if (!f) return;
    if (!f.type.startsWith('video/')) return toast(t('Choose a video file'), 'bad');
    setFile(f);
    const p = await probeVideoFile(f);
    setProbe(p);
    setForm((x) => ({ ...x, title: x.title || f.name.replace(/\.[^.]+$/, ''), aspectRatio: p.aspectRatio || x.aspectRatio, duration: p.duration ? clock(p.duration) : x.duration }));
  };

  const save = useMutation({
    mutationFn: async () => {
      if (tab === 'upload') {
        const fd = new FormData();
        fd.append('title', form.title);
        fd.append('description', form.description);
        fd.append('isPreview', String(form.isPreview));
        fd.append('aspectRatio', String(form.aspectRatio));
        if (toSec(form.duration)) fd.append('durationSeconds', String(toSec(form.duration)));
        fd.append('video', file);
        return uploadWithProgress(`/studio/courses/${courseId}/lessons/upload`, fd, setProgress);
      }
      const body = { title: form.title, description: form.description, youtubeUrl: form.youtubeUrl, isPreview: form.isPreview, aspectRatio: Number(form.aspectRatio), durationSeconds: toSec(form.duration) };
      return lesson ? api.put(`/studio/lessons/${lesson.id}`, body) : api.post(`/studio/courses/${courseId}/lessons`, body);
    },
    onSuccess: (r) => {
      toast(lesson ? t('Lesson updated') : t('Lesson added'));
      if (r?.privacyStatus === 'private')
        toast(t('YouTube saved this upload as Private (your Google project is not audited yet), so it will not play on the site. Change it to Unlisted in YouTube Studio.'), 'bad');
      qc.invalidateQueries({ queryKey: ['studio-course', String(courseId)] });
      onClose();
    },
    onError: (e) => { setProgress(null); toast(e.message, 'bad'); },
  });

  const uploading = save.isPending && tab === 'upload';
  return (
    <Modal title={lesson ? t('Edit lesson') : t('Add a lesson')} onClose={() => !uploading && onClose()} wide>
      {!lesson && (
        <div className="tabs" style={{ marginBottom: 18 }}>
          <button className={tab === 'link' ? 'on' : ''} onClick={() => setTab('link')}><MonitorPlay size={15} style={{ verticalAlign: -3 }} /> {t('YouTube link')}</button>
          <button className={tab === 'upload' ? 'on' : ''} onClick={() => setTab('upload')}><Upload size={15} style={{ verticalAlign: -3 }} /> {t('Upload video file')}</button>
        </div>
      )}
      <form className="stack" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        {tab === 'link' ? (
          <>
            <Field label={t('YouTube link')} hint={t('Upload the video to YouTube as Unlisted, then paste its link (watch, youtu.be or Shorts).')} error={lookErr}>
              <input className="input" dir="ltr" required placeholder="https://youtu.be/…" value={form.youtubeUrl} onChange={(e) => set('youtubeUrl', e.target.value)} />
            </Field>
            {lookWarn && !lookErr && <div className="badge warn" style={{ height: 'auto', padding: '8px 12px', whiteSpace: 'normal' }}>{lookWarn}</div>}
            {info?.privacyStatus === 'unlisted' && <span className="badge good" style={{ alignSelf: 'start' }}>{t('Unlisted on YouTube ✓')}</span>}
            {info?.youtubeId && <VideoPreview youtubeId={info.youtubeId} aspectRatio={Number(form.aspectRatio)} maxH="40vh" />}
          </>
        ) : !ytStatus?.configured || !ytStatus?.connected ? (
          <div className="card" style={{ background: 'var(--bg-2)' }}>
            <b>{t('Direct upload is not set up yet')}</b>
            <p className="muted small" style={{ margin: '6px 0 0' }}>
              {ytStatus?.configured
                ? t('The API keys are set. One last step: sign in once with the Google account that owns your YouTube channel.')
                : t('The server needs YouTube API credentials (see the deployment guide).')}{' '}
              {t('Meanwhile, upload on YouTube as')} <b>{t('Unlisted')}</b> {t('and use the “YouTube link” tab.')}
            </p>
            {ytStatus?.configured && (isAdmin
              ? <Link className="btn primary sm" style={{ marginTop: 12 }} to="/studio/settings" onClick={onClose}>{t('Connect YouTube channel')}</Link>
              : <p className="small faint" style={{ margin: '8px 0 0' }}>{t('Ask an admin to connect it in Studio → Settings.')}</p>)}
          </div>
        ) : (
          <>
            <div
              className={`dropzone ${over ? 'over' : ''}`}
              onClick={() => fileInput.current.click()}
              onDragOver={(e) => { e.preventDefault(); setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); pickFile(e.dataTransfer.files[0]); }}
            >
              <input ref={fileInput} type="file" accept="video/*" hidden onChange={(e) => pickFile(e.target.files[0])} />
              <Upload size={28} className="muted" />
              <p style={{ margin: '8px 0 0' }}>{file ? <b dir="auto">{file.name}</b> : t('Drop a video here or click to choose')}</p>
              {probe?.width && <p className="small muted" style={{ margin: 0 }}>{probe.width}×{probe.height} · {ratioLabel(probe.aspectRatio)} {probe.aspectRatio < 1 && t('· vertical phone video')} · {t('{n} MB', { n: (file.size / 1048576).toFixed(0) })}</p>}
              <p className="small faint" style={{ margin: '4px 0 0' }}>{t('It is sent to your YouTube channel as Unlisted. Channel: {channel}', { channel: ytStatus.channelTitle || t('connected') })}</p>
            </div>
            {progress != null && (
              <div>
                <div className="row spread small muted" style={{ marginBottom: 6 }}><span>{progress < 1 ? t('Uploading to server…') : t('Sending to YouTube… (large videos take a few minutes)')}</span><b>{Math.round(progress * 100)}%</b></div>
                <div className="progress"><i style={{ width: `${progress * 100}%` }} /></div>
              </div>
            )}
          </>
        )}
        <div className="form-grid">
          <Field label={t('Lesson title')} className="full"><input className="input" dir="auto" required maxLength={100} value={form.title} onChange={(e) => set('title', e.target.value)} /></Field>
          <RatioSelect value={form.aspectRatio} detected={tab === 'upload' ? probe?.aspectRatio : info?.aspectRatio} onChange={(v) => set('aspectRatio', v)} />
          <Field label={t('Duration (mm:ss)')} hint={t('Filled in automatically when possible')}><input className="input" dir="ltr" placeholder="12:30" value={form.duration} onChange={(e) => set('duration', e.target.value)} /></Field>
          <Field label={t('Description (optional)')} className="full"><textarea className="input" dir="auto" value={form.description} onChange={(e) => set('description', e.target.value)} /></Field>
        </div>
        <label className="check"><input type="checkbox" checked={form.isPreview} onChange={(e) => set('isPreview', e.target.checked)} /> {t('Free preview: anyone can watch this lesson before buying')}</label>
        <div className="row" style={{ justifyContent: 'end' }}>
          <button type="button" className="btn ghost" onClick={onClose} disabled={uploading}>{t('Cancel')}</button>
          <button className="btn primary" disabled={save.isPending || (tab === 'upload' && (!file || !ytStatus?.connected))}>{save.isPending ? t('Saving…') : lesson ? t('Save lesson') : t('Add lesson')}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function CourseEditor() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const { data, isLoading, error } = useQuery({ queryKey: ['studio-course', id], queryFn: () => api.get(`/studio/courses/${id}`) });
  const yt = useQuery({ queryKey: ['yt-status'], queryFn: () => api.get('/studio/youtube/status') });
  // Local edits override the saved course until they are saved (then we re-read from the server)
  const [edits, setForm] = useState(null);
  const form = edits ?? data?.course;
  const [errors, setErrors] = useState({});
  const [modal, setModal] = useState(null);
  const imgInput = useRef(null);
  // "Dirty" = the form differs from what is saved on the server
  const dirty = Boolean(edits && data && Object.keys(edits).some((k) => String(edits[k] ?? '') !== String(data.course[k] ?? '')));

  // Warn before closing/reloading the tab with unsaved edits
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const refresh = () => qc.invalidateQueries({ queryKey: ['studio-course', id] });

  const save = useMutation({
    mutationFn: (override = {}) => api.put(`/studio/courses/${id}`, { ...form, ...override, price: Number(form.price), thumbnailUrl: form.thumbnailUrl || null }),
    onSuccess: (_r, override) => {
      const status = override?.status ?? form.status;
      toast(override?.status ? t('Course is now “{status}”', { status: t(override.status) }) : status === 'published' ? t('Changes saved. Customers see them now.') : t('Changes saved')); setErrors({}); setForm(null); refresh(); qc.invalidateQueries({ queryKey: ['studio-courses'] }); },
    onError: (e) => { setErrors(e.fields || {}); toast(e.message, 'bad'); },
  });
  const del = useMutation({ mutationFn: () => api.del(`/studio/courses/${id}`), onSuccess: () => { toast(t('Course deleted')); nav('/studio/courses'); }, onError: (e) => toast(e.message, 'bad') });
  const delLesson = useMutation({ mutationFn: (lid) => api.del(`/studio/lessons/${lid}`), onSuccess: refresh, onError: (e) => toast(e.message, 'bad') });
  const reorder = useMutation({ mutationFn: (ids) => api.put(`/studio/courses/${id}/lessons/order`, { ids }), onSuccess: refresh });

  if (isLoading || !form) return error ? <p className="muted">{error.message}</p> : <PageLoader />;
  const lessons = data.lessons;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const move = (i, d) => {
    const ids = lessons.map((l) => l.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    reorder.mutate(ids);
  };
  const uploadImage = async (f) => {
    if (!f) return;
    const fd = new FormData();
    fd.append('image', f);
    try {
      const r = await uploadWithProgress('/studio/uploads/image', fd);
      setForm((x) => ({ ...(x ?? data.course), thumbnailUrl: r.url }));
      toast(t('Image uploaded. Remember to save.'));
    } catch (e) { toast(e.message, 'bad'); }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <Link to={isAdmin ? '/studio/courses' : '/studio'} className="muted small" onClick={(e) => dirty && !confirm(t('You have unsaved changes. Leave without saving?')) && e.preventDefault()}>{t('← All courses')}</Link>
          <h1 className="row" style={{ marginTop: 6 }}><span dir="auto">{data.course.title}</span> <StatusBadge status={data.course.status} /></h1>
        </div>
        <div className="row wrap">
          <Link className="btn" to={`/courses/${data.course.slug}`} target="_blank"><Eye size={16} /> {t('View as customer')}</Link>
          {isAdmin ? (
            data.course.status !== 'published'
              ? <button className="btn primary" onClick={() => save.mutate({ status: 'published' })} disabled={!lessons.length}>{t('Publish')}</button>
              : <button className="btn" onClick={() => save.mutate({ status: 'draft' })}>{t('Unpublish')}</button>
          ) : data.course.status === 'draft' ? (
            <button className="btn primary" onClick={() => save.mutate({ status: 'review' })} disabled={!lessons.length}>{t('Send for review')}</button>
          ) : null}
        </div>
      </div>

      <div className="charts" style={{ gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr)' }}>
        <form className="card stack" onSubmit={(e) => { e.preventDefault(); save.mutate({}); }}>
          <h3 style={{ margin: 0 }}>{t('Course details')}</h3>
          <div className="form-grid">
            <Field label={t('Title')} className="full" error={errors.title}><input className="input" dir="auto" value={form.title} onChange={set('title')} /></Field>
            <Field label={t('Subtitle')} className="full" error={errors.subtitle}><input className="input" dir="auto" value={form.subtitle} onChange={set('subtitle')} placeholder={t('One line that sells the course')} /></Field>
            <Field label={t('Category')}><input className="input" dir="auto" value={form.category} onChange={set('category')} list="cats" /><datalist id="cats"><option>Video</option><option>3D &amp; Animation</option><option>Storytelling</option><option>Business</option><option>Design</option></datalist></Field>
            <Field label={t('Level')}><select className="input" value={form.level} onChange={set('level')}>{['Beginner', 'Intermediate', 'Advanced', 'All levels'].map((l) => <option key={l} value={l}>{t(l)}</option>)}</select></Field>
            <Field label={t('Price (USD)')} hint={t('0 = free')} error={errors.price}><input className="input" type="number" min={0} step="0.01" value={form.price} onChange={set('price')} /></Field>
            <Field label={t('Status')} hint={isAdmin ? undefined : t('Only an admin can publish')}>
              <select className="input" value={form.status} onChange={set('status')}>
                {(isAdmin ? ['draft', 'review', 'published', 'archived'] : ['draft', 'review', ...(['published', 'archived'].includes(data.course.status) ? [data.course.status] : [])]).map((s) => <option key={s} value={s}>{t(s)}</option>)}
              </select>
            </Field>
            <Field label={t('Cover image')} className="full" hint={t("Leave empty to use the first lesson's YouTube thumbnail")}>
              <div className="row">
                <input className="input" dir="ltr" value={form.thumbnailUrl || ''} onChange={set('thumbnailUrl')} placeholder={t('https://… or upload')} />
                <input ref={imgInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => uploadImage(e.target.files[0])} />
                <button type="button" className="btn" onClick={() => imgInput.current.click()}><ImagePlus size={16} /> {t('Upload')}</button>
              </div>
            </Field>
            <Field label={t('Description')} className="full"><textarea className="input" dir="auto" style={{ minHeight: 160 }} value={form.description} onChange={set('description')} placeholder={t('What will students learn? Who is it for?')} /></Field>
          </div>
          <div className="row spread">
            <button type="button" className="btn danger sm" onClick={() => confirm(t('Delete this course permanently?')) && del.mutate()}><Trash2 size={15} /> {t('Delete')}</button>
            <div className="row">
              {dirty && !save.isPending && <span className="small" style={{ color: 'var(--warn)' }}>{t('Unsaved changes')}</span>}
              {dirty && <button type="button" className="btn ghost sm" onClick={() => { setForm(null); setErrors({}); }}>{t('Discard')}</button>}
              <button className="btn primary" disabled={!dirty || save.isPending}>
                {save.isPending ? t('Saving…') : dirty ? t('Save changes') : <><CheckCircle2 size={16} /> {t('All changes saved')}</>}
              </button>
            </div>
          </div>
        </form>

        <div className="card stack" style={{ alignSelf: 'start' }}>
          <div className="row spread">
            <h3 style={{ margin: 0 }}>{t('Lessons ({n})', { n: lessons.length })}</h3>
            <button className="btn primary sm" onClick={() => setModal({})}><Plus size={16} /> {t('Add lesson')}</button>
          </div>
          {lessons.length === 0 && <p className="muted small">{t('No lessons yet. Add a YouTube link or upload a video.')}</p>}
          <div className="stack" style={{ gap: 8 }}>
            {lessons.map((l, i) => (
              <div key={l.id} className="lesson-item">
                <img className={`thumb-sm ${l.aspectRatio < 1 ? 'portrait' : ''}`} src={`https://i.ytimg.com/vi/${l.youtubeId}/mqdefault.jpg`} alt="" />
                <div className="info">
                  <b title={l.title} dir="auto">{i + 1}. {l.title}</b>
                  <div className="foot">
                  <span className="small faint row" style={{ gap: 8 }}>
                    {l.durationSeconds ? clock(l.durationSeconds) : t('length unknown')} · {ratioLabel(l.aspectRatio)}
                    {l.aspectRatio < 1 && <Smartphone size={12} />}
                    {l.isPreview && <span className="badge accent" style={{ height: 18 }}>{t('preview')}</span>}
                  </span>
                  <span className="acts">
                <button className="btn ghost icon-btn sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('Move up')}><ArrowUp size={15} /></button>
                <button className="btn ghost icon-btn sm" disabled={i === lessons.length - 1} onClick={() => move(i, 1)} aria-label={t('Move down')}><ArrowDown size={15} /></button>
                <a className="btn ghost icon-btn sm" href={`https://youtu.be/${l.youtubeId}`} target="_blank" rel="noreferrer" aria-label={t('Open on YouTube')}><ExternalLink size={15} /></a>
                <button className="btn ghost icon-btn sm" onClick={() => setModal({ lesson: l })} aria-label={t('Edit')}><Pencil size={15} /></button>
                <button className="btn ghost icon-btn sm" onClick={() => confirm(t('Delete “{title}”?', { title: l.title })) && delLesson.mutate(l.id)} aria-label={t('Delete')}><Trash2 size={15} /></button>
                  </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div style={{ marginTop: 16 }}><CourseReviews courseId={id} /></div>
      {modal && <LessonModal courseId={id} lesson={modal.lesson} ytStatus={yt.data} onClose={() => setModal(null)} />}
    </>
  );
}
