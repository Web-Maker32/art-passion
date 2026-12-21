/**
 * Generic storefront skeleton for request-time pages (account, checkout,
 * custom order, order confirmation, track order). Each of those routes has
 * its own loading.tsx that renders this, so the fallback sits inside <main>
 * under the header and announcement bar.
 *
 * Do not add an app/loading.tsx or app/(shop)/loading.tsx: a boundary there
 * wraps the storefront layout (or the static home page), and React streams a
 * large finished boundary as hidden HTML that is swapped in after the
 * skeleton has painted. The header, gold bar and page then pop in and push
 * everything down (the CLS reported by Vercel's toolbar).
 */
export function StorefrontPageLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading Art Passion"
      role="status"
      className="skeleton-shimmer mx-auto min-h-96 w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8"
    >
      <div className="h-10 max-w-xl rounded bg-muted" />
      <div className="mt-4 h-5 max-w-2xl rounded bg-muted" />
      <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <div className="space-y-3" key={index}>
            <div className="aspect-square rounded-xl bg-muted" />
            <div className="h-4 w-3/4 rounded bg-muted" />
            <div className="h-4 w-1/2 rounded bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}
