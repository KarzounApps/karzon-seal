import { useI18n } from '../i18n';
import { GITHUB_REPO_URL, KARZOUN_URL } from '../lib/config';
import { navigateToHash } from '../lib/router';
import { BrandLogoIcon, GitHubIcon, GlobeIcon, LockIcon, MoonIcon, SunIcon } from './Icons';

interface HeaderProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onGoHome: () => void;
  activeView: 'create' | 'reveal' | 'privacy';
}

export function Header({ theme, onToggleTheme, onGoHome, activeView }: HeaderProps) {
  const { t, toggleLocale } = useI18n();

  return (
    <header className="border-b border-kz-line/90 bg-white/90 backdrop-blur-sm dark:border-kz-navy-line dark:bg-kz-navy-card/90">
      <div className="kz-brand-bar h-0.5 w-full" aria-hidden="true" />
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-2.5 py-0.5">
          <a
            href="#/"
            onClick={(e) => {
              e.preventDefault();
              onGoHome();
            }}
            aria-label={t.nav.homeAriaLabel}
            className="shrink-0 rounded-lg text-kz-ink dark:text-slate-50"
          >
            <BrandLogoIcon className="h-8 w-8" />
          </a>
          <div className="flex flex-col leading-tight">
            <a
              href="#/"
              onClick={(e) => {
                e.preventDefault();
                onGoHome();
              }}
              className="flex items-center gap-1.5 rounded-lg text-kz-ink dark:text-slate-50"
            >
              <span className="text-base font-bold tracking-tight">{t.meta.brandPrimary}</span>
              <span className="inline-flex items-center gap-1 rounded-md border border-kz-blue/30 bg-kz-blue-wash px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-kz-blue-deep dark:border-kz-blue/40 dark:bg-kz-blue/15 dark:text-kz-blue-soft">
                <LockIcon className="h-2.5 w-2.5" />
                <span>{t.meta.brandBadge}</span>
              </span>
            </a>
            <a
              href={KARZOUN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-medium text-kz-slate-muted underline-offset-2 hover:text-kz-blue-deep hover:underline dark:text-slate-400 dark:hover:text-kz-blue-soft"
            >
              {t.meta.appByline}
            </a>
          </div>
        </div>

        <nav aria-label="Primary" className="flex items-center gap-1.5 sm:gap-2">
          <a
            href="#/privacy"
            onClick={(e) => {
              e.preventDefault();
              navigateToHash('#/privacy');
            }}
            aria-current={activeView === 'privacy' ? 'page' : undefined}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
              activeView === 'privacy'
                ? 'bg-kz-blue-wash text-kz-blue-deep dark:bg-kz-navy-elevated dark:text-kz-blue-soft'
                : 'text-kz-slate hover:bg-kz-surface hover:text-kz-ink dark:text-slate-300 dark:hover:bg-kz-navy-elevated dark:hover:text-white'
            }`}
          >
            {t.nav.privacyLink}
          </a>

          <button
            type="button"
            onClick={toggleLocale}
            aria-label={t.nav.languageToggleLabel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-kz-line bg-white px-2.5 py-1.5 text-xs font-medium text-kz-slate transition-colors hover:border-kz-blue/40 hover:bg-kz-blue-wash/40 hover:text-kz-ink dark:border-kz-navy-line dark:bg-kz-navy-elevated/70 dark:text-slate-200 dark:hover:border-kz-blue-bright/50 dark:hover:bg-kz-navy-elevated dark:hover:text-white"
          >
            <GlobeIcon className="h-3.5 w-3.5 text-kz-blue dark:text-kz-blue-bright" />
            <span>{t.nav.languageToggleText}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? t.nav.switchToLight : t.nav.switchToDark}
            title={theme === 'dark' ? t.nav.switchToLight : t.nav.switchToDark}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-kz-line bg-white text-kz-slate transition-colors hover:border-kz-blue/40 hover:bg-kz-blue-wash/40 hover:text-kz-ink dark:border-kz-navy-line dark:bg-kz-navy-elevated/70 dark:text-slate-200 dark:hover:border-kz-blue-bright/50 dark:hover:bg-kz-navy-elevated dark:hover:text-white"
          >
            {theme === 'dark' ? (
              <SunIcon className="h-4 w-4 text-kz-yellow-soft" />
            ) : (
              <MoonIcon className="h-4 w-4" />
            )}
          </button>

          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t.nav.githubLink}
            title={t.nav.githubLink}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-kz-line bg-white text-kz-slate transition-colors hover:border-kz-blue/40 hover:bg-kz-blue-wash/40 hover:text-kz-ink dark:border-kz-navy-line dark:bg-kz-navy-elevated/70 dark:text-slate-200 dark:hover:border-kz-blue-bright/50 dark:hover:bg-kz-navy-elevated dark:hover:text-white"
          >
            <GitHubIcon className="h-4 w-4" />
          </a>
        </nav>
      </div>
    </header>
  );
}
