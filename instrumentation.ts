import type { Instrumentation } from 'next';

// Every unhandled server-side error (pages, API routes) is logged and can raise a Discord alert.
export const onRequestError: Instrumentation.onRequestError = async (err, request) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const e = err as Error & { digest?: string };
  const { reportError } = await import('./lib/errors');
  await reportError({ source: 'server', message: e.message || String(err), detail: e.stack ?? e.digest ?? null, url: request.path });
};
