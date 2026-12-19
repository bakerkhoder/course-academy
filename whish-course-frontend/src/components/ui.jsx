import { useEffect } from 'react';
import { Star, X } from 'lucide-react';

export const Spinner = () => <div className="spinner" role="status" aria-label="Loading" />;
export const PageLoader = () => <div className="center-pad"><Spinner /></div>;

export function Empty({ icon, title, children }) {
  return (
    <div className="empty">
      {icon && <div className="ic">{icon}</div>}
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export function Field({ label, error, hint, children, className = '' }) {
  return (
    <div className={`field ${className}`}>
      {label && <label>{label}</label>}
      {children}
      {error ? <span className="err">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="row spread" style={{ marginBottom: 18 }}>
          <h2 style={{ margin: 0, fontSize: '1.3rem' }}>{title}</h2>
          <button className="btn ghost icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Stars({ value = 0, size = 15, onChange }) {
  return (
    <span className="stars" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const icon = <Star size={size} className={i <= Math.round(value) ? '' : 'off'} fill="currentColor" />;
        return onChange ? <button key={i} type="button" onClick={() => onChange(i)} aria-label={`${i} stars`}>{icon}</button> : <span key={i}>{icon}</span>;
      })}
    </span>
  );
}

export function StatusBadge({ status }) {
  const map = { published: 'good', success: 'good', review: 'warn', pending: 'warn', draft: '', failed: 'bad', archived: 'bad' };
  return <span className={`badge ${map[status] ?? ''}`}>{status}</span>;
}
