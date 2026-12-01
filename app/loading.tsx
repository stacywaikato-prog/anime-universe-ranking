// Instant feedback while a server page streams in.
export default function Loading() {
  return (
    <div className="space-y-3 py-8" aria-busy="true" aria-label="Loading">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-lg bg-raised" />
      ))}
    </div>
  );
}
