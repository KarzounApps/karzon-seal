import { useId, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { useI18n } from '../i18n';
import { ClientApiError, sealSecretRequest, type SealResponse } from '../lib/api';
import { ALLOWED_TTL_SECONDS, DEFAULT_TTL_SECONDS, type AllowedTtlSeconds } from '../lib/config';
import { ACCEPTED_TEXT_FILE_EXTENSIONS, readSmallTextFile } from '../lib/fileImport';
import { formatNumber, getUtf8ByteLength } from '../lib/format';
import {
  AlertTriangleIcon,
  ClockIcon,
  FileTextIcon,
  LockIcon,
  SpinnerIcon,
  UploadIcon,
  XIcon,
} from './Icons';

interface SealFormProps {
  maxSecretBytes: number;
  onSealed: (result: SealResponse) => void;
}

export function SealForm({ maxSecretBytes, onSealed }: SealFormProps) {
  const { t, locale, dir } = useI18n();
  const textareaId = useId();
  const hintId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [secret, setSecret] = useState('');
  const [importedFilename, setImportedFilename] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [ttlSeconds, setTtlSeconds] = useState<AllowedTtlSeconds>(DEFAULT_TTL_SECONDS);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const byteLength = getUtf8ByteLength(secret);
  const isOverLimit = byteLength > maxSecretBytes;
  const isNearLimit = !isOverLimit && byteLength >= Math.floor(maxSecretBytes * 0.85);
  const canSubmit = !isSubmitting && byteLength > 0 && !isOverLimit;

  const formattedUsed = formatNumber(byteLength, locale);
  const formattedLimit = formatNumber(maxSecretBytes, locale);

  async function processFile(file: File) {
    setErrorMessage(null);
    const result = await readSmallTextFile(file, maxSecretBytes);
    if (!result.ok) {
      if (result.error === 'FILE_TOO_LARGE') {
        setErrorMessage(t.create.fileErrors.FILE_TOO_LARGE(formattedLimit));
      } else {
        setErrorMessage(t.create.fileErrors[result.error]);
      }
      return;
    }

    setSecret(result.file.content);
    setImportedFilename(result.file.filename);
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Reset file input immediately so re-selecting the same file works cleanly
    event.target.value = '';
    if (!file) return;
    await processFile(file);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!isDragging) setIsDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDragging(false);
    }
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    await processFile(file);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (byteLength === 0) {
      setErrorMessage(t.errors.SECRET_EMPTY);
      return;
    }

    if (isOverLimit) {
      setErrorMessage(t.create.limitExceeded(formattedLimit));
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await sealSecretRequest(secret, ttlSeconds, importedFilename ?? undefined);
      // Clear secret and filename from component state immediately after sealing
      setSecret('');
      setImportedFilename(null);
      onSealed(response);
    } catch (err) {
      if (err instanceof ClientApiError) {
        setErrorMessage(t.errors[err.code] ?? t.errors.INTERNAL_ERROR);
      } else {
        setErrorMessage(t.errors.INTERNAL_ERROR);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-2xl border border-kz-line bg-white p-5 shadow-xs sm:p-7 dark:border-kz-navy-line dark:bg-kz-navy-card"
    >
      <div className="space-y-5">
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={textareaId}
              className="text-sm font-semibold text-kz-ink dark:text-slate-100"
            >
              {t.create.secretLabel}
            </label>

            <div className="flex items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_TEXT_FILE_EXTENSIONS}
                onChange={handleFileChange}
                className="sr-only"
                aria-label={t.create.importFileButton}
                data-testid="secret-file-input"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title={t.create.importFileHint}
                className="inline-flex items-center gap-1.5 rounded-lg border border-kz-line bg-kz-surface/70 px-2.5 py-1 text-xs font-medium text-kz-slate transition-colors hover:border-kz-blue/40 hover:bg-kz-blue-wash/50 hover:text-kz-blue-deep dark:border-kz-navy-line dark:bg-kz-navy-elevated/70 dark:text-slate-300 dark:hover:border-kz-blue-bright/50 dark:hover:text-kz-blue-soft"
              >
                <UploadIcon className="h-3.5 w-3.5 text-kz-blue dark:text-kz-blue-bright" />
                <span>{t.create.importFileButton}</span>
              </button>

              <span
                aria-live="polite"
                className={`tabular-nums text-xs font-medium ${
                  isOverLimit
                    ? 'text-kz-red-deep dark:text-kz-red-soft'
                    : isNearLimit
                      ? 'text-kz-yellow-deep dark:text-kz-yellow-soft'
                      : 'text-kz-slate-muted dark:text-slate-400'
                }`}
              >
                {t.create.byteCounter(formattedUsed, formattedLimit)}
              </span>
            </div>
          </div>

          {importedFilename && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-kz-blue/25 bg-kz-blue-wash/70 px-3 py-1.5 text-xs text-kz-blue-deep dark:border-kz-blue/35 dark:bg-kz-blue/15 dark:text-kz-blue-soft">
              <span className="inline-flex min-w-0 items-center gap-1.5 font-mono">
                <FileTextIcon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate" dir="ltr">
                  {importedFilename}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setImportedFilename(null)}
                aria-label={t.create.removeFileLabel}
                title={t.create.removeFileLabel}
                className="rounded p-0.5 transition-colors hover:bg-kz-blue/15 dark:hover:bg-kz-blue/25"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className="relative"
          >
            <textarea
              id={textareaId}
              name="secret"
              rows={6}
              dir={secret.length > 0 ? 'auto' : dir}
              value={secret}
              onChange={(e) => {
                setSecret(e.target.value);
                if (e.target.value.length === 0) setImportedFilename(null);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder={t.create.secretPlaceholder}
              aria-describedby={hintId}
              aria-invalid={isOverLimit || errorMessage !== null}
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              className={`block w-full resize-y rounded-xl border bg-kz-surface/75 px-3.5 py-3 font-mono text-sm leading-relaxed text-kz-ink placeholder:font-sans placeholder:text-kz-slate-muted/70 transition-colors focus:bg-white dark:bg-kz-navy-deepest/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-kz-navy-deepest ${
                isDragging
                  ? 'border-kz-blue ring-2 ring-kz-blue/25'
                  : isOverLimit
                    ? 'border-kz-red focus:border-kz-red-deep'
                    : 'border-kz-line focus:border-kz-blue dark:border-kz-navy-line dark:focus:border-kz-blue-bright'
              }`}
            />

            {isDragging && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl border-2 border-dashed border-kz-blue bg-kz-blue-wash/90 text-sm font-medium text-kz-blue-deep dark:bg-kz-navy-card/95 dark:text-kz-blue-soft">
                {t.create.dropOverlayText}
              </div>
            )}
          </div>

          <p id={hintId} className="mt-2 text-xs text-kz-slate-muted dark:text-slate-400">
            {isOverLimit
              ? t.create.limitExceeded(formattedLimit)
              : t.create.secretHint(formattedLimit)}
          </p>
        </div>

        <fieldset>
          <legend className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-kz-ink dark:text-slate-100">
            <ClockIcon className="h-4 w-4 text-kz-blue dark:text-kz-blue-bright" />
            <span>{t.create.expirationLabel}</span>
          </legend>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ALLOWED_TTL_SECONDS.map((option) => {
              const selected = ttlSeconds === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setTtlSeconds(option)}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                    selected
                      ? 'border-kz-blue-btn bg-kz-blue-btn text-white shadow-xs dark:border-kz-blue dark:bg-kz-blue'
                      : 'border-kz-line bg-white text-kz-slate hover:border-kz-blue/40 hover:bg-kz-blue-wash/40 dark:border-kz-navy-line dark:bg-kz-navy-deepest/70 dark:text-slate-300 dark:hover:border-kz-blue-bright/50 dark:hover:bg-kz-navy-elevated'
                  }`}
                >
                  {t.create.ttlOptions[option]}
                </button>
              );
            })}
          </div>
        </fieldset>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-kz-red/30 bg-kz-red-wash px-3.5 py-3 text-sm text-kz-red-deep dark:border-kz-red/40 dark:bg-kz-red/15 dark:text-kz-red-soft"
          >
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-kz-red dark:text-kz-red-soft" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="space-y-3 pt-1">
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-kz-blue-btn px-5 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-kz-blue-deep disabled:cursor-not-allowed disabled:opacity-50 dark:bg-kz-blue dark:hover:bg-kz-blue-btn"
          >
            {isSubmitting ? (
              <>
                <SpinnerIcon className="h-4 w-4" />
                <span>{t.create.submittingButton}</span>
              </>
            ) : (
              <>
                <LockIcon className="h-4 w-4" />
                <span>{t.create.submitButton}</span>
              </>
            )}
          </button>

          <p className="text-center text-xs text-kz-slate-muted dark:text-slate-400">
            {t.create.defaultNote}
          </p>
        </div>
      </div>
    </form>
  );
}
