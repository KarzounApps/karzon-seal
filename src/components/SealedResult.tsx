import { useEffect, useId, useState } from 'react';
import { useI18n } from '../i18n';
import type { SealResponse } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { buildShareableSecretUrl } from '../lib/router';
import { CheckIcon, ClockIcon, CopyIcon, ShieldCheckIcon } from './Icons';

interface SealedResultProps {
  result: SealResponse;
  onReset: () => void;
}

export function SealedResult({ result, onReset }: SealedResultProps) {
  const { t, locale } = useI18n();
  const inputId = useId();
  const [copied, setCopied] = useState(false);

  const shareUrl = buildShareableSecretUrl(result.token);
  const formattedExpiry = formatDateTime(result.expiresAt, locale);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
    } catch {
      const input = document.getElementById(inputId) as HTMLInputElement | null;
      if (input) {
        input.focus();
        input.select();
      }
    }
  }

  return (
    <section
      aria-live="polite"
      className="rounded-2xl border border-kz-line bg-white p-5 shadow-xs sm:p-7 dark:border-kz-navy-line dark:bg-kz-navy-card"
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-kz-green-wash text-kz-green-deep dark:bg-kz-green/15 dark:text-kz-green-soft">
            <ShieldCheckIcon className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <span className="inline-block text-xs font-semibold tracking-wide text-kz-green-deep uppercase dark:text-kz-green-soft">
              {t.result.badge}
            </span>
            <h2 className="text-lg font-semibold text-kz-ink dark:text-slate-50">
              {t.result.title}
            </h2>
            <p className="text-sm text-kz-slate-muted dark:text-slate-400">{t.result.subtitle}</p>
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor={inputId}
            className="block text-xs font-semibold text-kz-slate dark:text-slate-300"
          >
            {t.result.linkLabel}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id={inputId}
              type="text"
              readOnly
              dir="ltr"
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-xl border border-kz-line bg-kz-surface px-3.5 py-2.5 font-mono text-xs text-kz-ink select-all dark:border-kz-navy-line dark:bg-kz-navy-deepest dark:text-slate-100"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-kz-blue-btn px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-kz-blue-deep dark:bg-kz-blue dark:hover:bg-kz-blue-btn"
            >
              {copied ? (
                <>
                  <CheckIcon className="h-4 w-4" />
                  <span>{t.result.copiedLinkButton}</span>
                </>
              ) : (
                <>
                  <CopyIcon className="h-4 w-4" />
                  <span>{t.result.copyLinkButton}</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-kz-line/80 bg-kz-surface/80 px-4 py-3 text-xs text-kz-slate-muted dark:border-kz-navy-line dark:bg-kz-navy-deepest/60 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5 font-medium text-kz-ink dark:text-slate-200">
            <ClockIcon className="h-4 w-4 text-kz-blue dark:text-kz-blue-bright" />
            <span>
              {t.result.expiresLabel}: {formattedExpiry}
            </span>
          </span>
          <span className="font-mono text-[11px] text-kz-slate-muted dark:text-slate-400">
            AES-256-GCM
          </span>
        </div>

        <p className="text-xs leading-relaxed text-kz-slate-muted dark:text-slate-400">
          {t.result.multiUseNotice}
        </p>

        <div className="pt-1">
          <button
            type="button"
            onClick={onReset}
            className="w-full rounded-xl border border-kz-line bg-white px-4 py-2.5 text-sm font-medium text-kz-slate transition-colors hover:border-kz-blue/40 hover:bg-kz-surface hover:text-kz-ink dark:border-kz-navy-line dark:bg-kz-navy-elevated/60 dark:text-slate-200 dark:hover:bg-kz-navy-elevated dark:hover:text-white"
          >
            {t.result.createAnotherButton}
          </button>
        </div>
      </div>
    </section>
  );
}
