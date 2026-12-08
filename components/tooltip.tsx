import type { ReactNode } from 'react';

/**
 * A small accessible tooltip: shows on hover, on keyboard focus, and on tap (tapping focuses it).
 * Pure CSS, so it works in server components and adds no JavaScript.
 */
export function Tip({ label, tip, id, align = 'center' }: { label: ReactNode; tip: string; id: string; align?: 'center' | 'right' | 'left' }) {
  const pos = align === 'right' ? 'right-0' : align === 'left' ? 'left-0' : 'left-1/2 -translate-x-1/2';
  return (
    <span className="group relative inline-flex items-center gap-1">
      <span tabIndex={0} aria-describedby={id}
        className="cursor-help underline decoration-dotted underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-accent">
        {label}
      </span>
      <span id={id} role="tooltip"
        className={`pointer-events-none absolute ${pos} top-full z-30 mt-2 w-56 border-2 border-ink bg-bg p-2 text-left font-sans text-xs font-normal normal-case tracking-normal text-ink opacity-0 shadow-[3px_3px_0_var(--color-ink)] transition-opacity duration-100 group-hover:opacity-100 group-focus-within:opacity-100`}>
        {tip}
      </span>
    </span>
  );
}

export const CONFIDENCE_TIP = 'Based on how much evidence and how many consistent community votes back this score.';
export const DISPUTE_TIP = "Reflects how much the community debates this character's ranking.";
