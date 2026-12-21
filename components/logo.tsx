import Image from "next/image";

const logoSources = {
  gold: "/logo-gold.png",
  badge: "/logo-badge.png",
} as const;

export function Logo({
  variant,
  size,
  priority,
  className,
  alt = "Art Passion",
  highPriority = false,
}: {
  variant: "gold" | "badge";
  size: number;
  /** Above the fold: load straight away instead of lazily. */
  priority: boolean;
  /** The page's main (LCP) image. Only one image per page should set it. */
  highPriority?: boolean;
  className?: string;
  /** Pass "" when visible text next to the logo already names it. */
  alt?: string;
}) {
  return (
    <Image
      alt={alt}
      className={className}
      height={size}
      // No <link rel="preload">: the header and hero logos would compete for
      // the first requests. Eager loading plus fetchPriority is what Next 16
      // recommends instead.
      fetchPriority={highPriority ? "high" : undefined}
      loading={priority ? "eager" : "lazy"}
      src={logoSources[variant]}
      unoptimized
      width={Math.round((size * 1318) / 1394)}
    />
  );
}
