import { useI18n } from '../i18n';
import { GITHUB_REPO_URL } from '../lib/config';
import { navigateToHash } from '../lib/router';

export function Footer() {
  const { t } = useI18n();

  return (
    <footer className="mt-auto border-t border-kz-line/90 py-6 dark:border-kz-navy-line">
      <div className="mx-auto flex max-w-3xl flex-col items-center justify-between gap-3 px-4 text-xs text-kz-slate-muted sm:flex-row sm:px-6 dark:text-slate-400">
        <p>{t.footer.tagline}</p>
        <div className="flex shrink-0 items-center gap-4 whitespace-nowrap">
          <span>{t.footer.openSource}</span>
          <a
            href="#/privacy"
            onClick={(e) => {
              e.preventDefault();
              navigateToHash('#/privacy');
            }}
            className="hover:text-kz-blue-deep dark:hover:text-kz-blue-soft"
          >
            {t.footer.privacy}
          </a>
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-kz-blue-deep dark:hover:text-kz-blue-soft"
          >
            {t.footer.github}
          </a>
        </div>
      </div>
    </footer>
  );
}
