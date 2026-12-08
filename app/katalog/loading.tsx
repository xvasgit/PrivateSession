export default function LoadingCatalogue() {
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        Loading agenda templates…
      </p>
      <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
      <div className="mt-4 h-10 w-64 animate-pulse rounded bg-slate-200" />
      <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((n) => (
          <li key={n} className="h-44 animate-pulse rounded-2xl bg-slate-200" />
        ))}
      </ul>
    </div>
  );
}
