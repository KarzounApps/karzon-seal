import { useEffect, useState } from 'react';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HowItWorks } from './components/HowItWorks';
import { PrivacyPage } from './components/PrivacyPage';
import { RevealView } from './components/RevealView';
import { SealForm } from './components/SealForm';
import { SealedResult } from './components/SealedResult';
import { useI18n } from './i18n';
import { fetchHealthConfig, type SealResponse } from './lib/api';
import { DEFAULT_MAX_SECRET_BYTES } from './lib/config';
import { navigateToHash, parseHashRoute, type AppRoute } from './lib/router';

const THEME_STORAGE_KEY = 'karzon-seal-theme';

function getInitialTheme(): 'light' | 'dark' {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
    return 'dark';
  }
  return 'light';
}

export function App() {
  const { t } = useI18n();
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute(window.location.hash));
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [maxSecretBytes, setMaxSecretBytes] = useState<number>(DEFAULT_MAX_SECRET_BYTES);
  const [sealedResult, setSealedResult] = useState<SealResponse | null>(null);

  // Sync route on URL hash changes
  useEffect(() => {
    function handleHashChange() {
      const next = parseHashRoute(window.location.hash);
      setRoute(next);
      if (next.view !== 'create') {
        setSealedResult(null);
      }
    }

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Sync configured secret size limit from /api/health
  useEffect(() => {
    let active = true;
    void fetchHealthConfig().then((health) => {
      if (active && health && Number.isFinite(health.maxSecretBytes) && health.maxSecretBytes > 0) {
        setMaxSecretBytes(health.maxSecretBytes);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Update document title and noindex meta tag for secret reveal pages
  useEffect(() => {
    if (route.view === 'reveal') {
      document.title = t.meta.pageTitleReveal;
    } else if (route.view === 'privacy') {
      document.title = t.meta.pageTitlePrivacy;
    } else {
      document.title = t.meta.pageTitleCreate;
    }

    let robotsMeta = document.querySelector('meta[name="robots"]');
    if (route.view === 'reveal') {
      if (!robotsMeta) {
        robotsMeta = document.createElement('meta');
        robotsMeta.setAttribute('name', 'robots');
        document.head.appendChild(robotsMeta);
      }
      robotsMeta.setAttribute('content', 'noindex, nofollow, noarchive');
    } else if (robotsMeta) {
      robotsMeta.remove();
    }
  }, [route.view, t.meta.pageTitleCreate, t.meta.pageTitlePrivacy, t.meta.pageTitleReveal]);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
  }

  function goHome() {
    setSealedResult(null);
    navigateToHash('#/');
  }

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main-content" className="skip-link">
        {t.nav.skipToContent}
      </a>

      <Header theme={theme} onToggleTheme={toggleTheme} onGoHome={goHome} activeView={route.view} />

      <main
        id="main-content"
        className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12"
      >
        {route.view === 'create' && (
          <>
            <header className="mb-7 space-y-2.5 text-center sm:mb-9">
              <span className="inline-flex items-center rounded-full border border-kz-blue/25 bg-kz-blue-wash px-3 py-1 text-xs font-semibold text-kz-blue-deep dark:border-kz-blue/35 dark:bg-kz-blue/15 dark:text-kz-blue-soft">
                {t.hero.badge}
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-kz-ink sm:text-3xl dark:text-slate-50">
                {t.hero.title}
              </h1>
              <p className="mx-auto max-w-xl text-sm leading-relaxed text-kz-slate-muted sm:text-base dark:text-slate-400">
                {t.hero.subtitle}
              </p>
            </header>

            {sealedResult ? (
              <SealedResult result={sealedResult} onReset={() => setSealedResult(null)} />
            ) : (
              <SealForm maxSecretBytes={maxSecretBytes} onSealed={(res) => setSealedResult(res)} />
            )}

            <HowItWorks />
          </>
        )}

        {route.view === 'reveal' && <RevealView token={route.token} onCreateNew={goHome} />}

        {route.view === 'privacy' && <PrivacyPage onBack={goHome} />}
      </main>

      <Footer />
    </div>
  );
}
