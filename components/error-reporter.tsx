'use client';
import { useEffect } from 'react';

const IGNORE = /ResizeObserver loop|Script error\.?$|extension:\/\/|Non-Error promise rejection|Load failed|NetworkError|Failed to fetch/i;
let sent = 0;

/** Send a browser error to our server (at most 5 per page view, noise filtered). */
export function sendError(message: string, detail?: string) {
  if (sent >= 5 || !message || IGNORE.test(message) || IGNORE.test(detail ?? '')) return;
  sent++;
  const body = JSON.stringify({ message: message.slice(0, 500), detail: detail?.slice(0, 3000), url: location.pathname });
  if (!navigator.sendBeacon?.('/api/report-error', new Blob([body], { type: 'application/json' }))) {
    fetch('/api/report-error', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {});
  }
}

/** Catches errors anywhere in the page that nothing else handled. */
export function ErrorReporter() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => {
      if (e.filename && !e.filename.startsWith(location.origin)) return;  // other sites' scripts, extensions
      sendError(e.message, e.error?.stack);
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason;
      sendError(r instanceof Error ? r.message : String(r), r instanceof Error ? r.stack : undefined);
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => { window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onRejection); };
  }, []);
  return null;
}
