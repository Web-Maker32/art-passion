export default function AdminLoginLoading() {
  return (
    <main
      aria-busy="true"
      className="bg-cta-band flex min-h-dvh items-center justify-center px-4 py-10"
    >
      <div className="bg-card w-full max-w-md space-y-4 rounded-2xl border p-6 sm:p-8">
        <span className="sr-only" role="status">
          Loading sign-in
        </span>
        <div className="skeleton-shimmer bg-muted mx-auto size-16 rounded-full" />
        <div className="skeleton-shimmer bg-muted mx-auto h-6 w-40 rounded" />
        <div className="skeleton-shimmer bg-muted h-12 rounded-[8px]" />
        <div className="skeleton-shimmer bg-muted h-12 rounded-[8px]" />
        <div className="skeleton-shimmer bg-muted h-12 rounded-[8px]" />
      </div>
    </main>
  );
}
