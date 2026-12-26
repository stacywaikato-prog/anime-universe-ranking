/**
 * Where to send someone after sign-in. Only a path on this site is allowed: browsers treat "//x" and
 * "/\x" as another website, so both (and any other backslash or control character) fall back to "/".
 */
export function safeNext(raw: string | null | undefined): string {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//')) return '/';
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return '/';
  return raw;
}
