import { useI18n } from '../i18n';
import { navigateToHash } from '../lib/router';

const STEP_ACCENTS = [
  'bg-kz-blue dark:bg-kz-blue-bright',
  'bg-kz-green dark:bg-kz-green-soft',
  'bg-kz-yellow dark:bg-kz-yellow-soft',
] as const;

export function HowItWorks() {
  const { t } = useI18n();

  return (
    <section aria-labelledby="how-it-works-heading" className="mt-10 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="how-it-works-heading"
          className="text-sm font-semibold tracking-tight text-kz-ink dark:text-slate-100"
        >
          {t.howItWorks.title}
        </h2>
        <a
          href="#/privacy"
          onClick={(e) => {
            e.preventDefault();
            navigateToHash('#/privacy');
          }}
          className="text-xs font-medium text-kz-blue-deep underline-offset-4 hover:underline dark:text-kz-blue-soft"
        >
          {t.howItWorks.privacyCta}
        </a>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {t.howItWorks.steps.map((step, index) => (
          <div
            key={step.title}
            className="rounded-xl border border-kz-line/90 bg-white/85 p-4 dark:border-kz-navy-line dark:bg-kz-navy-card/80"
          >
            <div className="mb-2.5 flex items-center gap-2">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${STEP_ACCENTS[index] ?? STEP_ACCENTS[0]}`}
                aria-hidden="true"
              />
              <h3 className="text-sm font-semibold text-kz-ink dark:text-slate-100">
                {step.title}
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-kz-slate-muted dark:text-slate-400">
              {step.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
