import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { ClientApiError, unsealSecretRequest, type UnsealResponse } from '../lib/api';
import { downloadRevealedTextFile } from '../lib/fileImport';
import { formatDateTime } from '../lib/format';
import {
  AlertTriangleIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  DownloadIcon,
  EyeIcon,
  EyeOffIcon,
  FileTextIcon,
  LockIcon,
  ShieldCheckIcon,
  SpinnerIcon,
} from './Icons';

interface RevealViewProps {
  token: string;
  onCreateNew: () => void;
}

type RevealState =
  | { status: 'locked' }
  | { status: 'loading' }
  | { status: 'revealed'; data: UnsealResponse }
  | { status: 'expired' }
  | { status: 'invalid' }
  | { status: 'error'; message: string };

export function RevealView({ token, onCreateNew }: RevealViewProps) {
  const { t, locale } = useI18n();
  const [state, setState] = useState<RevealState>(() =>
    token.length === 0 ? { status: 'invalid' } : { status: 'locked' },
  );
  const [masked, setMasked] = useState(false);
  const [copied, setCopied] = useState(false);

  // Reset in-memory state if token changes; never auto-decrypt!
  useEffect(() => {
    setState(token.length === 0 ? { status: 'invalid' } : { status: 'locked' });
    setMasked(false);
    setCopied(false);
  }, [token]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function handleReveal() {
    if (token.length === 0) {
      setState({ status: 'invalid' });
      return;
    }

    setState({ status: 'loading' });
    try {
      const data = await unsealSecretRequest(token);
      setState({ status: 'revealed', data });
    } catch (err) {
      if (err instanceof ClientApiError) {
        if (err.code === 'TOKEN_EXPIRED') {
          setState({ status: 'expired' });
          return;
        }
        if (err.code === 'INVALID_TOKEN') {
          setState({ status: 'invalid' });
          return;
        }
        setState({
          status: 'error',
          message: t.errors[err.code] ?? t.errors.INTERNAL_ERROR,
        });
        return;
      }
      setState({ status: 'error', message: t.errors.INTERNAL_ERROR });
    }
  }

  async function handleCopySecret(secretValue: string) {
    try {
      await navigator.clipboard.writeText(secretValue);
      setCopied(true);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  }

  function handleClearAndCreate() {
    setState({ status: 'locked' });
    setMasked(false);
    onCreateNew();
  }

  if (state.status === 'expired') {
    return (
      <section
        role="status"
        className="rounded-2xl border border-kz-yellow/50 bg-white p-6 text-center shadow-xs sm:p-8 dark:border-kz-yellow/35 dark:bg-kz-navy-card"
      >
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-kz-yellow-wash text-kz-yellow-deep dark:bg-kz-yellow/15 dark:text-kz-yellow-soft">
          <ClockIcon className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-semibold text-kz-ink dark:text-slate-50">
          {t.reveal.expiredTitle}
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-kz-slate-muted dark:text-slate-400">
          {t.reveal.expiredDescription}
        </p>
        <div className="mt-6">
          <button
            type="button"
            onClick={handleClearAndCreate}
            className="inline-flex items-center justify-center rounded-xl bg-kz-blue-btn px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-kz-blue-deep dark:bg-kz-blue dark:hover:bg-kz-blue-btn"
          >
            {t.reveal.createNewButton}
          </button>
        </div>
      </section>
    );
  }

  if (state.status === 'invalid') {
    return (
      <section
        role="alert"
        className="rounded-2xl border border-kz-red/40 bg-white p-6 text-center shadow-xs sm:p-8 dark:border-kz-red/35 dark:bg-kz-navy-card"
      >
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-kz-red-wash text-kz-red-deep dark:bg-kz-red/15 dark:text-kz-red-soft">
          <AlertTriangleIcon className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-semibold text-kz-ink dark:text-slate-50">
          {t.reveal.invalidTitle}
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-kz-slate-muted dark:text-slate-400">
          {t.reveal.invalidDescription}
        </p>
        <div className="mt-6">
          <button
            type="button"
            onClick={handleClearAndCreate}
            className="inline-flex items-center justify-center rounded-xl bg-kz-blue-btn px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-kz-blue-deep dark:bg-kz-blue dark:hover:bg-kz-blue-btn"
          >
            {t.reveal.createNewButton}
          </button>
        </div>
      </section>
    );
  }

  if (state.status === 'revealed') {
    const formattedExpiry = formatDateTime(state.data.expiresAt, locale);

    return (
      <section
        aria-live="polite"
        className="rounded-2xl border border-kz-line bg-white p-5 shadow-xs sm:p-7 dark:border-kz-navy-line dark:bg-kz-navy-card"
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-kz-green-wash text-kz-green-deep dark:bg-kz-green/15 dark:text-kz-green-soft">
                <ShieldCheckIcon className="h-5 w-5" />
              </div>
              <div>
                <span className="text-xs font-semibold tracking-wide text-kz-green-deep uppercase dark:text-kz-green-soft">
                  {t.reveal.revealedBadge}
                </span>
                <h1 className="text-lg font-semibold text-kz-ink dark:text-slate-50">
                  {t.reveal.revealedTitle}
                </h1>
                {state.data.filename && (
                  <span
                    data-testid="revealed-filename"
                    dir="ltr"
                    className="mt-1 inline-flex items-center gap-1 rounded-md border border-kz-blue/25 bg-kz-blue-wash/70 px-2 py-0.5 font-mono text-xs text-kz-blue-deep dark:border-kz-blue/35 dark:bg-kz-blue/15 dark:text-kz-blue-soft"
                  >
                    <FileTextIcon className="h-3 w-3 shrink-0" />
                    <span>{state.data.filename}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMasked((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-kz-line bg-white px-3 py-2 text-xs font-medium text-kz-slate transition-colors hover:bg-kz-surface dark:border-kz-navy-line dark:bg-kz-navy-deepest dark:text-slate-300 dark:hover:bg-kz-navy-elevated"
              >
                {masked ? (
                  <EyeIcon className="h-3.5 w-3.5" />
                ) : (
                  <EyeOffIcon className="h-3.5 w-3.5" />
                )}
                <span>{masked ? t.reveal.showSecretButton : t.reveal.maskSecretButton}</span>
              </button>

              {state.data.filename && (
                <button
                  type="button"
                  onClick={() =>
                    downloadRevealedTextFile(state.data.filename ?? 'secret.txt', state.data.secret)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-kz-line bg-white px-3 py-2 text-xs font-medium text-kz-slate transition-colors hover:border-kz-blue/40 hover:bg-kz-blue-wash/40 hover:text-kz-blue-deep dark:border-kz-navy-line dark:bg-kz-navy-deepest dark:text-slate-300 dark:hover:border-kz-blue-bright/50 dark:hover:text-kz-blue-soft"
                >
                  <DownloadIcon className="h-3.5 w-3.5" />
                  <span>{t.reveal.downloadFileButton}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleCopySecret(state.data.secret)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-kz-blue-btn px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-kz-blue-deep dark:bg-kz-blue dark:hover:bg-kz-blue-btn"
              >
                {copied ? (
                  <>
                    <CheckIcon className="h-3.5 w-3.5" />
                    <span>{t.reveal.copiedSecretButton}</span>
                  </>
                ) : (
                  <>
                    <CopyIcon className="h-3.5 w-3.5" />
                    <span>{t.reveal.copySecretButton}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Strictly rendered as plaintext — never dangerouslySetInnerHTML */}
          <div aria-label={t.reveal.secretLabel}>
            <pre
              dir="auto"
              data-testid="revealed-secret"
              className="max-h-96 overflow-auto rounded-xl border border-kz-line bg-kz-surface p-4 font-mono text-sm leading-relaxed break-all whitespace-pre-wrap text-kz-ink dark:border-kz-navy-line dark:bg-kz-navy-deepest dark:text-slate-100"
            >
              <code>
                {masked
                  ? '•'.repeat(Math.min(Math.max(state.data.secret.length, 12), 48))
                  : state.data.secret}
              </code>
            </pre>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-kz-line/80 bg-kz-surface/80 px-4 py-3 text-xs text-kz-slate-muted dark:border-kz-navy-line dark:bg-kz-navy-deepest/60 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <ClockIcon className="h-4 w-4 text-kz-blue dark:text-kz-blue-bright" />
              <span>
                {t.reveal.expiresAtLabel}: {formattedExpiry}
              </span>
            </span>
          </div>

          {state.data.filename && (
            <p className="text-xs text-kz-slate-muted dark:text-slate-400">
              {t.reveal.downloadNotice}
            </p>
          )}

          <button
            type="button"
            onClick={handleClearAndCreate}
            className="w-full rounded-xl border border-kz-line bg-white px-4 py-2.5 text-sm font-medium text-kz-slate transition-colors hover:border-kz-blue/40 hover:bg-kz-surface hover:text-kz-ink dark:border-kz-navy-line dark:bg-kz-navy-elevated/60 dark:text-slate-200 dark:hover:bg-kz-navy-elevated dark:hover:text-white"
          >
            {t.reveal.clearAndNewButton}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-kz-line bg-white p-6 text-center shadow-xs sm:p-8 dark:border-kz-navy-line dark:bg-kz-navy-card">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-kz-blue-wash text-kz-blue-deep dark:bg-kz-blue/15 dark:text-kz-blue-soft">
        <LockIcon className="h-6 w-6" />
      </div>

      <span className="inline-block text-xs font-semibold tracking-wide text-kz-blue-deep uppercase dark:text-kz-blue-soft">
        {t.reveal.lockedBadge}
      </span>
      <h1 className="mt-1.5 text-xl font-semibold text-kz-ink sm:text-2xl dark:text-slate-50">
        {t.reveal.lockedTitle}
      </h1>
      <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-kz-slate-muted dark:text-slate-400">
        {t.reveal.lockedDescription}
      </p>

      {state.status === 'error' && (
        <div
          role="alert"
          className="mx-auto mt-4 flex max-w-md items-start gap-2 rounded-xl border border-kz-red/30 bg-kz-red-wash px-3.5 py-2.5 text-start text-sm text-kz-red-deep dark:border-kz-red/40 dark:bg-kz-red/15 dark:text-kz-red-soft"
        >
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-kz-red dark:text-kz-red-soft" />
          <span>{state.message}</span>
        </div>
      )}

      <div className="mt-6">
        <button
          type="button"
          onClick={handleReveal}
          disabled={state.status === 'loading'}
          className="inline-flex min-w-44 items-center justify-center gap-2 rounded-xl bg-kz-blue-btn px-6 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-kz-blue-deep disabled:cursor-not-allowed disabled:opacity-60 dark:bg-kz-blue dark:hover:bg-kz-blue-btn"
        >
          {state.status === 'loading' ? (
            <>
              <SpinnerIcon className="h-4 w-4" />
              <span>{t.reveal.revealingButton}</span>
            </>
          ) : (
            <>
              <EyeIcon className="h-4 w-4" />
              <span>{t.reveal.revealButton}</span>
            </>
          )}
        </button>
      </div>

      <p className="mt-4 text-xs text-kz-slate-muted dark:text-slate-400">
        {t.reveal.noAutoDecryptHint}
      </p>
    </section>
  );
}
