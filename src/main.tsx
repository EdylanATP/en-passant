import { createRoot } from 'react-dom/client';
import App from './App';
import { AppProvider } from './state/AppContext';
import { BillingProvider } from './state/BillingContext';
import { AuthProvider } from './state/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import './styles.css';
import './theme.css';
import './prod.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <AppProvider>
      <BillingProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BillingProvider>
    </AppProvider>
  </ErrorBoundary>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const swBase = import.meta.env.BASE_URL || '/';
    navigator.serviceWorker.register(`${swBase}sw.js`).catch(() => {
      // The app still works without offline support.
    });
  });
}
