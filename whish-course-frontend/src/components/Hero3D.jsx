import { useEffect, useRef } from 'react';
import { Play } from 'lucide-react';

/**
 * Pure-CSS 3D scene: a ring of video cards (real course thumbnails) orbiting a glass play emblem.
 * No WebGL library: ~3 KB instead of ~600 KB, runs smoothly on phones, and respects reduced-motion.
 */
export default function Hero3D({ thumbnails = [] }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf;
    const onMove = (e) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const x = e.clientX / window.innerWidth - 0.5;
        const y = e.clientY / window.innerHeight - 0.5;
        el.style.setProperty('--tilt-x', `${-y * 14}deg`);
        el.style.setProperty('--tilt-y', `${x * 20}deg`);
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => { window.removeEventListener('pointermove', onMove); cancelAnimationFrame(raf); };
  }, []);

  const count = 10;
  const cards = Array.from({ length: count }, (_, i) => ({
    img: thumbnails.length ? thumbnails[i % thumbnails.length] : null,
    portrait: i % 4 === 1,
    hue: ['#8b6cff', '#c56cf0', '#ff6b8b', '#338ced'][i % 4],
    progress: 25 + ((i * 37) % 70),
  }));

  return (
    <div className="scene3d" ref={ref} aria-hidden="true">
      <div className="tilt3d">
        <div className="emblem3d">
          <div className="ring3d r1" />
          <div className="ring3d r2" />
          <div className="ring3d r3" />
          <div className="core3d"><Play size={54} fill="#fff" color="#fff" /></div>
        </div>
        <div className="orbit3d">
          {cards.map((c, i) => (
            <div key={i} className={`card3d ${c.portrait ? 'portrait' : ''}`} style={{ '--i': i, '--n': count, '--hue': c.hue, '--y': `${Math.round(Math.sin(i * 1.7) * 110)}px` }}>
              <div className="face" style={c.img ? { backgroundImage: `url(${c.img})` } : undefined}>
                <span className="mini-play"><Play size={12} fill="#fff" color="#fff" /></span>
                <span className="bar"><i style={{ width: `${c.progress}%` }} /></span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
