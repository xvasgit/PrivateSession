/** Also the fallback for the template list inside the page. */
export default function LoadingCatalogue() {
  return (
    <div aria-busy="true" className="min-h-screen">
      <p role="status" className="sr-only">
        Loading agenda templates…
      </p>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((n) => (
          <li key={n} className="h-72 animate-pulse rounded-2xl bg-slate-200" />
        ))}
      </ul>
    </div>
  );
}
