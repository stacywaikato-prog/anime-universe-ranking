'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { castVote, NeedsSignIn } from '@/lib/client';

export function CompareVote({ a, b }: { a: { id: number; name: string }; b: { id: number; name: string } }) {
  const [msg, setMsg] = useState<React.ReactNode>(null);
  const shown = useRef(typeof performance !== 'undefined' ? performance.now() : 0);
  const vote = async (winner: number | null) => {
    try {
      await castVote(a.id, b.id, winner, { servedBy: 'compare', decidedMs: Math.round(performance.now() - shown.current) });
      setMsg('Vote saved. It counts from the next refit.');
    } catch (e) {
      setMsg(e instanceof NeedsSignIn ? <><Link className="link" href="/signin">Sign in</Link> to vote.</> : String((e as Error).message));
    }
  };
  return (
    <div className="mt-4 space-y-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary flex-1" onClick={() => vote(a.id)}>{a.name} wins</button>
        <button type="button" className="btn-ghost flex-1" onClick={() => vote(null)}>Too close</button>
        <button type="button" className="btn flex-1 bg-ink text-bg shadow-[3px_3px_0_var(--color-accent)] hover:shadow-[1px_1px_0_var(--color-accent)] hover:translate-x-[2px] hover:translate-y-[2px]" onClick={() => vote(b.id)}>{b.name} wins</button>
      </div>
      {msg && <p className="text-sm text-muted" role="status">{msg}</p>}
    </div>
  );
}
