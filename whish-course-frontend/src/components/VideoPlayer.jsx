import { useEffect, useRef, useState } from 'react';
import { loadYouTubeApi } from '../lib/youtube';
import { Spinner } from './ui';
import { t } from '../lib/i18n';

/**
 * YouTube player that:
 *  - keeps the video's recorded shape (portrait phone videos stay portrait, never letterboxed into 16:9)
 *  - resumes where the student stopped and reports progress
 *  - shows a moving watermark with the viewer's email to discourage screen-recording and sharing
 */
export default function VideoPlayer({ lesson, watermark, onProgress }) {
  const host = useRef(null);
  const player = useRef(null);
  const [mark, setMark] = useState({ top: '12%', left: '8%' });
  const [error, setError] = useState(null);
  const [readyFor, setReadyFor] = useState(null); // lesson id whose player has loaded
  const ar = lesson.aspectRatio || 16 / 9;
  const report = useRef(onProgress);
  useEffect(() => { report.current = onProgress; }, [onProgress]);

  useEffect(() => {
    let timer;
    let done = false;
    let cancelled = false;
    const send = (completed = false) => {
      const p = player.current;
      if (!p?.getCurrentTime) return;
      const pos = p.getCurrentTime();
      const d = p.getDuration();
      // count as complete once 90% has been watched
      const c = completed || (d > 0 && pos / d >= 0.9);
      if (c && done) return;
      if (c) done = true;
      report.current?.({ positionSeconds: Math.floor(pos), durationSeconds: d || undefined, completed: c });
    };
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !host.current) return;
        const el = document.createElement('div');
        host.current.replaceChildren(el);
        player.current = new YT.Player(el, {
          host: 'https://www.youtube-nocookie.com',
          videoId: lesson.youtubeId,
          playerVars: {
            rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3, color: 'white',
            start: lesson.completed ? 0 : Math.max(0, (lesson.positionSeconds || 0) - 3),
          },
          events: {
            onReady: () => setReadyFor(lesson.id),
            onStateChange: (e) => {
              clearInterval(timer);
              if (e.data === YT.PlayerState.PLAYING) timer = setInterval(() => send(), 10_000);
              if (e.data === YT.PlayerState.PAUSED) send();
              if (e.data === YT.PlayerState.ENDED) send(true);
            },
            onError: () => setError(t('This video could not be played. Please tell us so we can fix it.')),
          },
        });
      })
      .catch((e) => setError(e.message));
    return () => {
      cancelled = true;
      clearInterval(timer);
      send();
      player.current?.destroy?.();
      player.current = null;
    };
  }, [lesson.id, lesson.youtubeId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!watermark) return;
    const iv = setInterval(() => setMark({ top: `${8 + Math.random() * 78}%`, left: `${5 + Math.random() * 60}%` }), 15_000);
    return () => clearInterval(iv);
  }, [watermark]);

  return (
    <div className={`stage ${ar < 1 ? 'portrait' : ''}`}>
      <div className="backdrop" style={{ backgroundImage: `url(https://i.ytimg.com/vi/${lesson.youtubeId}/hqdefault.jpg)` }} />
      <div className="frame" style={{ '--ar': ar, '--ar-num': ar, backgroundImage: `url(https://i.ytimg.com/vi/${lesson.youtubeId}/hqdefault.jpg)` }}>
        <div ref={host} />
        <div className={`poster ${readyFor === lesson.id ? 'hide' : ''}`}><Spinner /></div>
        {watermark && <span className="watermark" style={mark}>{watermark}</span>}
        {error && <div className="center-pad" style={{ position: 'absolute', inset: 0, background: '#000' }}><p>{error}</p></div>}
      </div>
    </div>
  );
}

/** Simple preview embed (Studio) — same shape rules, no tracking. */
export function VideoPreview({ youtubeId, aspectRatio = 16 / 9, maxH = '50vh' }) {
  return (
    <div className={`stage ${aspectRatio < 1 ? 'portrait' : ''}`} style={{ '--maxh': maxH }}>
      <div className="backdrop" style={{ backgroundImage: `url(https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg)` }} />
      <div className="frame" style={{ '--ar': aspectRatio, '--ar-num': aspectRatio, backgroundImage: `url(https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg)` }}>
        <iframe src={`https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0&playsinline=1`} title={t('Preview')} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
      </div>
    </div>
  );
}
