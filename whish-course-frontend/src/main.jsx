import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './styles/global.css';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary';
import { I18nProvider } from './components/I18n';
import { LANGS, getLang } from './lib/i18n';

// Set language and direction before the first paint so Arabic never flashes left-to-right
document.documentElement.lang = getLang();
document.documentElement.dir = LANGS[getLang()].dir;
import { AuthProvider } from './lib/auth';
import { ToastProvider } from './lib/toast';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Don't retry auth/permission/not-found errors
      retry: (n, err) => n < 2 && !(err?.status >= 400 && err?.status < 500),
    }, 
  },
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
      <BrowserRouter>
        <I18nProvider>
        <ToastProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ToastProvider>
        </I18nProvider>
      </BrowserRouter>
      </ErrorBoundary>
    </QueryClientProvider>
  </StrictMode>,
);
