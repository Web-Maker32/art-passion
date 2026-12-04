/** Plain placeholder: the packing slip is printed, so no shimmer. */
export default function PackingSlipLoading() {
  return (
    <p aria-busy="true" className="text-muted-foreground p-8 text-sm" role="status">
      Preparing the packing slip…
    </p>
  );
}
