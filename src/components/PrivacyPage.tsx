import { useI18n } from '../i18n';
import { ShieldCheckIcon } from './Icons';

interface PrivacyPageProps {
  onBack: () => void;
}

export function PrivacyPage({ onBack }: PrivacyPageProps) {
  const { t } = useI18n();
  const { sections } = t.privacy;

  return (
    <article className="space-y-6">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="text-sm font-medium text-kz-blue-deep underline-offset-4 hover:underline dark:text-kz-blue-soft"
        >
          ← {t.privacy.backToApp}
        </button>
      </div>

      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-kz-blue/25 bg-kz-blue-wash px-3 py-1 text-xs font-semibold text-kz-blue-deep dark:border-kz-blue/35 dark:bg-kz-blue/15 dark:text-kz-blue-soft">
          <ShieldCheckIcon className="h-3.5 w-3.5" />
          <span>{t.privacy.badge}</span>
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-kz-ink sm:text-3xl dark:text-slate-50">
          {t.privacy.title}
        </h1>
        <p className="text-sm leading-relaxed text-kz-slate-muted dark:text-slate-400">
          {t.privacy.subtitle}
        </p>
      </header>

      <div className="space-y-4">
        <section className="rounded-2xl border border-kz-line bg-white p-5 shadow-xs sm:p-6 dark:border-kz-navy-line dark:bg-kz-navy-card">
          <h2 className="text-base font-semibold text-kz-ink dark:text-slate-50">
            {sections.statelessTitle}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-kz-slate-muted dark:text-slate-400">
            {sections.statelessBody}
          </p>
        </section>

        <section className="rounded-2xl border border-kz-line bg-white p-5 shadow-xs sm:p-6 dark:border-kz-navy-line dark:bg-kz-navy-card">
          <h2 className="text-base font-semibold text-kz-ink dark:text-slate-50">
            {sections.howTokensWorkTitle}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-kz-slate-muted dark:text-slate-400">
            {sections.howTokensWorkBody}
          </p>
        </section>

        <section className="rounded-2xl border border-kz-yellow/60 bg-white p-5 shadow-xs sm:p-6 dark:border-kz-yellow/35 dark:bg-kz-navy-card">
          <h2 className="text-base font-semibold text-kz-ink dark:text-slate-50">
            {sections.importantLimitsTitle}
          </h2>
          <ul className="mt-3 list-disc space-y-2.5 ps-5 text-sm leading-relaxed text-kz-slate dark:text-slate-300">
            {sections.importantLimitsItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-kz-line bg-white p-5 shadow-xs sm:p-6 dark:border-kz-navy-line dark:bg-kz-navy-card">
          <h2 className="text-base font-semibold text-kz-ink dark:text-slate-50">
            {sections.bestPracticesTitle}
          </h2>
          <ul className="mt-3 list-disc space-y-2 ps-5 text-sm leading-relaxed text-kz-slate-muted dark:text-slate-400">
            {sections.bestPracticesItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </div>
    </article>
  );
}
