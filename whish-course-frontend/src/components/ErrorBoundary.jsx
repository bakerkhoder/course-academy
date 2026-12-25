import { Component } from 'react';
import { t } from '../lib/i18n';

/** Last line of defence: a friendly message instead of a blank page if something unexpected breaks. */
export default class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error('UI error', error, info?.componentStack);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="center-pad" style={{ minHeight: '60vh', textAlign: 'center' }}>
        <div>
          <h2>{t('Something went wrong')}</h2>
          <p className="muted">{t('Please reload the page. If it keeps happening, contact support.')}</p>
          <button className="btn primary" onClick={() => window.location.reload()}>{t('Reload')}</button>
        </div>
      </div>
    );
  }
}
