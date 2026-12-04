import type { Locale } from '../i18n/types';

const utf8Encoder = new TextEncoder();

export function getUtf8ByteLength(value: string): number {
  return utf8Encoder.encode(value).byteLength;
}

export function formatNumber(value: number, locale: Locale): string {
  const intlLocale = locale === 'ar' ? 'ar-SA' : 'en-US';
  return new Intl.NumberFormat(intlLocale).format(value);
}

export function formatDateTime(isoString: string, locale: Locale): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }

  const intlLocale = locale === 'ar' ? 'ar-SA' : 'en-US';
  return new Intl.DateTimeFormat(intlLocale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}
