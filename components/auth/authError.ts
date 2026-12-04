import { ApiClientError } from '@/lib/client';
import type { T } from '@/lib/i18n';

/** True when the API says a reset token is unusable (expired, used, unknown). */
export function isResetInvalid(e: unknown): boolean {
  return e instanceof ApiClientError && (e.status === 410 || e.code === 'reset_invalid' || e.message === 'errors.resetInvalid');
}

/** Friendly text for auth form failures: 429 gets its own message, validation keys (which need field params) get a generic one. */
export function isWrongPassword(e: unknown): boolean {
  return e instanceof ApiClientError && (e.code === 'invalid_password' || e.message === 'errors.wrongPassword');
}

export function authErrorText(t: T, e: unknown, fallbackValidation = 'auth.reset.invalidInput'): string {
  if (!(e instanceof ApiClientError)) return t('errors.internal');
  if (e.status === 429) return t('errors.rateLimited');
  if (e.message.startsWith('errors.validation.')) return t(fallbackValidation);
  return t(e.message);
}
