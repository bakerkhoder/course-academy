import { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize, Minimize, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { loadYouTubeApi } from '../lib/youtube';
import { clock } from '../lib/format';
import { Spinner } from './ui';
import { t } from '../lib/i18n';

const SPEEDS = [1, 1.25, 1.5, 2, 0.75];
// YouTube draws its title, logo and link buttons for a few seconds after playback starts or resumes
const YT_CHROME_MS = 5500;

/**
 * Lesson player: the video plays from YouTube, but students only ever see and touch OUR player.
 *  - A shield over the YouTube frame takes every click, hover and right-click, so YouTube's share,
 *    copy-link, "Watch on YouTube" and channel links can never be used.
 *  - Our own controls (play, seek, time, volume, speed, full screen) and our own cover screens
 *    before start, when paused and at the end, where YouTube would show its title and "More videos".
 *  - Top and bottom edges are covered for the few seconds YouTube shows its title after (re)starting.
 *  - Keeps the recorded shape (vertical phone videos stay vertical), resumes where the student
 *    stopped, reports progress, and shows a moving watermark with the viewer's email.
 */
export default function VideoPlayer({ lesson, watermark, onProgress }) {
  const stage = useRef(null);
  const host = useRef(null);
  const player = useRef(null);
  const [mark, setMark] = useState({ top: '12%', left: '8%' });
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);
  const [phase, setPhase] = useState('idle'); // idle | playing | buffering | paused | ended
  const [edgesCovered, setEdgesCovered] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(lesson.durationSeconds || 0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(100);
  const [speed, setSpeed] = useState(1);
  const [fs, setFs] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const hideTimer = useRef(null);
  const ar = lesson.aspectRatio || 16 / 9;
  const report = useRef(onProgress);
  useEffect(() => { report.current = onProgress; }, [onProgress]);

  // ---- create the YouTube player (no YouTube controls; we draw our own) ----
  useEffect(() => {
    let progressTimer, chromeTimer, tick;
    let done = false;
    let cancelled = false;
    const send = (completed = false) => {
      const p = player.current;
      if (!p?.getCurrentTime) return;
      const pos = p.getCurrentTime();
      const d = p.getDuration();
      const c = completed || (d > 0 && pos / d >= 0.9); // complete once 90% is watched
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
            controls: 0, disablekb: 1, fs: 0, rel: 0, iv_load_policy: 3, playsinline: 1, cc_load_policy: 0, modestbranding: 1,
            start: lesson.completed ? 0 : Math.max(0, (lesson.positionSeconds || 0) - 3),
          },
          events: {
            onReady: (e) => {
              const iframe = e.target.getIframe();
              iframe.setAttribute('tabindex', '-1'); // keyboard focus stays on our player
              iframe.title = lesson.title;
              setDuration(e.target.getDuration() || lesson.durationSeconds || 0);
              setTime(e.target.getCurrentTime() || 0);
              setReady(true);
            },
            onStateChange: (e) => {
              const S = YT.PlayerState;
              clearInterval(progressTimer);
              clearInterval(tick);
              if (e.data === S.PLAYING) {
                setPhase('playing');
                setDuration(e.target.getDuration());
                // cover the edges while YouTube shows its title after (re)starting
                setEdgesCovered(true);
                clearTimeout(chromeTimer);
                chromeTimer = setTimeout(() => setEdgesCovered(false), YT_CHROME_MS);
                progressTimer = setInterval(() => send(), 10_000);
                tick = setInterval(() => setTime(e.target.getCurrentTime()), 250);
              } else if (e.data === S.BUFFERING) {
                setPhase((p) => (p === 'idle' ? 'idle' : 'buffering'));
              } else if (e.data === S.PAUSED) {
                setPhase('paused');
                setTime(e.target.getCurrentTime());
                send();
              } else if (e.data === S.ENDED) {
                setPhase('ended');
                setTime(e.target.getDuration());
                send(true);
              }
            },
            onError: () => setError(t('This video could not be played. Please tell us so we can fix it.')),
          },
        });
      })
      .catch((e) => setError(e.message));
    return () => {
      cancelled = true;
      clearInterval(progressTimer);
      clearInterval(tick);
      clearTimeout(chromeTimer);
      send();
      player.current?.destroy?.();
      player.current = null;
    };
  }, [lesson.id, lesson.youtubeId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- moving watermark ----
  useEffect(() => {
    if (!watermark) return;
    const iv = setInterval(() => setMark({ top: `${8 + Math.random() * 78}%`, left: `${5 + Math.random() * 60}%` }), 15_000);
    return () => clearInterval(iv);
  }, [watermark]);

  // ---- full screen (the whole stage, so our controls and watermark stay on top) ----
  useEffect(() => {
    const on = () => setFs(document.fullscreenElement === stage.current);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const toggleFs = useCallback(() => {
    const el = stage.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else if (el.requestFullscreen) el.requestFullscreen().catch(() => setFs((v) => !v));
    else setFs((v) => !v); // iPhone: no element full screen, fill the window instead
  }, []);

  // ---- actions ----
  const p = () => player.current;
  const playing = phase === 'playing' || phase === 'buffering';
  const toggle = () => {
    if (!ready || !p()) return;
    if (phase === 'ended') { p().seekTo(0, true); p().playVideo(); return; }
    if (playing) p().pauseVideo(); else p().playVideo();
  };
  const seek = (s) => {
    if (!p()) return;
    const to = Math.max(0, Math.min(duration || 0, s));
    p().seekTo(to, true);
    setTime(to);
    if (phase === 'ended') setPhase('paused');
  };
  const setVol = (v) => {
    setVolume(v);
    p()?.setVolume(v);
    if (v > 0 && muted) { p()?.unMute(); setMuted(false); }
  };
  const toggleMute = () => {
    if (muted) { p()?.unMute(); setMuted(false); } else { p()?.mute(); setMuted(true); }
  };
  const nextSpeed = () => {
    const s = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    p()?.setPlaybackRate(s);
    setSpeed(s);
  };
  const poke = () => {
    setControlsVisible(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControlsVisible(false), 2500);
  };
  const onKey = (e) => {
    const k = e.key.toLowerCase();
    const handled = { ' ': toggle, k: toggle, f: toggleFs, m: toggleMute, arrowright: () => seek(time + 5), arrowleft: () => seek(time - 5) }[k];
    if (handled) { e.preventDefault(); handled(); poke(); }
  };

  const showCover = phase === 'idle' || phase === 'paused' || phase === 'ended';
  const thumb = `https://i.ytimg.com/vi/${lesson.youtubeId}/hqdefault.jpg`;
  return (
    <div
      ref={stage}
      className={`stage player ${ar < 1 ? 'portrait' : ''} ${fs ? 'is-fs' : ''} ${playing && !controlsVisible ? 'idle-ui' : ''}`}
      tabIndex={0}
      onKeyDown={onKey}
      onMouseMove={poke}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={t('Video player')}
    >
      <div className="backdrop" style={{ backgroundImage: `url(${thumb})` }} />
      <div className="frame" style={{ '--ar': ar, '--ar-num': ar }}>
        <div ref={host} className="yt-host" aria-hidden="true" />
        {/* Takes every pointer event: nothing inside YouTube's frame can be clicked */}
        <div className="shield" onClick={() => { toggle(); poke(); }} onDoubleClick={toggleFs} />
        {playing && edgesCovered && <><div className="edge top" /><div className="edge bottom" /></>}
        {phase === 'buffering' && <div className="buffering"><Spinner /></div>}
        {showCover && (
          <button type="button" className="cover" style={{ backgroundImage: `url(${thumb})` }} onClick={toggle} disabled={!ready} aria-label={phase === 'ended' ? t('Replay') : t('Play')}>
            <span className="big-play">{!ready ? <Spinner /> : phase === 'ended' ? <RotateCcw size={30} /> : <Play size={32} fill="currentColor" />}</span>
            {phase === 'idle' && <span className="cover-title" dir="auto">{lesson.title}</span>}
          </button>
        )}
        {watermark && <span className="watermark" style={mark}>{watermark}</span>}

        <div className="controls" dir="ltr" onClick={(e) => e.stopPropagation()}>
          <input
            className="seek" type="range" min={0} max={duration || 0} step={0.1} value={Math.min(time, duration || 0)}
            onChange={(e) => seek(Number(e.target.value))} aria-label={t('Seek')} disabled={!ready}
            style={{ '--pct': `${duration ? (time / duration) * 100 : 0}%` }}
          />
          <div className="bar">
            <button type="button" className="ctl" onClick={toggle} disabled={!ready} aria-label={playing ? t('Pause') : t('Play')}>
              {playing ? <Pause size={18} fill="currentColor" /> : phase === 'ended' ? <RotateCcw size={18} /> : <Play size={18} fill="currentColor" />}
            </button>
            <button type="button" className="ctl" onClick={toggleMute} aria-label={muted ? t('Unmute') : t('Mute')}>
              {muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <input className="vol" type="range" min={0} max={100} value={muted ? 0 : volume} onChange={(e) => setVol(Number(e.target.value))} aria-label={t('Volume')} />
            <span className="time">{clock(Math.floor(time)) || '0:00'} / {clock(Math.floor(duration)) || '0:00'}</span>
            <span className="grow" />
            <button type="button" className="ctl speed" onClick={nextSpeed} aria-label={t('Playback speed')} title={t('Playback speed')}>{speed}×</button>
            <button type="button" className="ctl" onClick={toggleFs} aria-label={fs ? t('Exit full screen') : t('Full screen')}>
              {fs ? <Minimize size={18} /> : <Maximize size={18} />}
            </button>
          </div>
        </div>
        {error && <div className="center-pad" style={{ position: 'absolute', inset: 0, zIndex: 9, background: '#000' }}><p>{error}</p></div>}
      </div>
    </div>
  );
}

/** Simple preview embed (Studio, staff only) — same shape rules, no tracking. */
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
