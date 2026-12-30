import { t } from '../i18n';

/** How long until a time in milliseconds, rounded up so it never says zero while there is some left. */
export function left(ends: number): string {
  const hours = Math.ceil((ends - Date.now()) / 3_600_000);
  if (hours <= 1) return t('less than an hour');
  return hours < 48 ? t('{0} hours', hours) : t('{0} days', Math.ceil(hours / 24));
}
