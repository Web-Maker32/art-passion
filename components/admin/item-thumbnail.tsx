import Image from "next/image";
import { Image as ImageIcon } from "lucide-react";
import { cn } from "cn";
import { isUnoptimizedImageSrc } from "@/lib/image-src";

/** A real product image, or null for missing and sample placeholders. */
export function usableImageUrl(url: string | null | undefined): string | null {
  if (!url || url.startsWith("https://placehold.co/")) return null;
  return url;
}

/**
 * Square product thumbnail for admin lists. Without a real image it shows
 * a neutral picture icon instead, so rows keep the same shape.
 */
export function ItemThumbnail({
  url,
  alt,
  size = 48,
  className,
}: {
  url: string | null | undefined;
  alt: string;
  size?: 40 | 48;
  className?: string;
}) {
  const src = usableImageUrl(url);
  const box = size === 40 ? "size-10" : "size-12";
  if (!src) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "bg-muted text-muted-foreground flex shrink-0 items-center justify-center rounded-[8px] border",
          box,
          className,
        )}
        data-testid="thumbnail-placeholder"
      >
        <ImageIcon className="size-5" />
      </span>
    );
  }
  return (
    <Image
      alt={alt}
      className={cn("shrink-0 rounded-[8px] border object-cover", box, className)}
      height={size}
      src={src}
      unoptimized={isUnoptimizedImageSrc(src)}
      width={size}
    />
  );
}
