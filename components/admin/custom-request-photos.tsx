"use client";

import { useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type CustomRequestPhoto = {
  id: string;
  position: number;
};

/** Opens only for the signed-in admin; see the route for how. */
const photoSrc = (id: string, size?: "large") =>
  `/admin/api/requests/images/${encodeURIComponent(id)}${size ? "?size=large" : ""}`;

/**
 * Thumbnails of the photos a customer sent with a request. Each opens a
 * large view in a dialog, with previous/next buttons when there are more.
 */
export function CustomRequestPhotos({
  photos,
  reference,
}: {
  photos: readonly CustomRequestPhoto[];
  reference: string;
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  if (!photos.length) {
    return (
      <p className="text-muted-foreground text-sm">
        The customer did not send any photos.
      </p>
    );
  }

  const current = openIndex === null ? null : photos[openIndex];

  return (
    <>
      <ul aria-label="Customer photos" className="grid grid-cols-3 gap-3">
        {photos.map((photo, index) => (
          <li key={photo.id}>
            <button
              aria-label={`Open photo ${index + 1} of ${photos.length}`}
              className="border-border bg-muted image-zoom focus-visible:outline-ring relative block aspect-square w-full overflow-hidden rounded-lg border focus-visible:outline-2 focus-visible:outline-offset-2"
              onClick={() => setOpenIndex(index)}
              type="button"
            >
              <Image
                alt=""
                className="object-cover"
                fill
                sizes="(min-width: 1024px) 12rem, 30vw"
                src={photoSrc(photo.id)}
                unoptimized
              />
            </button>
          </li>
        ))}
      </ul>

      <Dialog
        onOpenChange={(open) => {
          if (!open) setOpenIndex(null);
        }}
        open={current !== null}
      >
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              Photo {(openIndex ?? 0) + 1} of {photos.length}
            </DialogTitle>
            <DialogDescription>Sent with request {reference}.</DialogDescription>
          </DialogHeader>
          {current && (
            <div className="bg-muted relative aspect-[4/3] w-full overflow-hidden rounded-lg">
              <Image
                alt={`Customer photo ${(openIndex ?? 0) + 1} for ${reference}`}
                className="object-contain"
                fill
                sizes="(min-width: 768px) 48rem, 100vw"
                src={photoSrc(current.id, "large")}
                unoptimized
              />
            </div>
          )}
          {photos.length > 1 && openIndex !== null && (
            <div className="flex justify-between gap-2">
              <Button
                disabled={openIndex === 0}
                onClick={() => setOpenIndex(openIndex - 1)}
                type="button"
                variant="outline"
              >
                <ChevronLeft aria-hidden="true" data-icon="inline-start" />
                Previous
              </Button>
              <Button
                disabled={openIndex === photos.length - 1}
                onClick={() => setOpenIndex(openIndex + 1)}
                type="button"
                variant="outline"
              >
                Next
                <ChevronRight aria-hidden="true" data-icon="inline-end" />
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
