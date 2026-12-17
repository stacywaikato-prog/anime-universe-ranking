// Instant feedback while a server page streams in. Used per section, not site-wide: a site-wide one
// sends "200 OK" before a missing character, profile or thread can answer "404 Not Found".
export default function Loading() {
  return (
    <div className="space-y-3 py-8" aria-busy="true" aria-label="Loading">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-14 animate-pulse bg-raised" />
      ))}
    </div>
  );
}
