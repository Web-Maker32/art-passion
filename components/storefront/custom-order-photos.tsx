"use client";

import { useId } from "react";
import { CircleAlert, ImagePlus, X } from "lucide-react";
import { ALLOWED_MIME_TYPES } from "@/lib/image-upload";
import {
  CUSTOM_REQUEST_IMAGE_NOTE,
  MAX_CUSTOM_REQUEST_IMAGES,
  validatePickedImage,
} from "@/lib/custom-request-images";

export type PickedPhoto = {
  key: string;
  file: File;
  previewUrl: string;
};

let nextKey = 0;

/**
 * Turns the files a customer picked into photos to preview, keeping at most
 * 3 in all. Returns the photos to add and a plain-language problem, if any.
 */
export function pickPhotos(
  files: readonly File[],
  alreadyPicked: number,
  createUrl: (file: File) => string = (file) => URL.createObjectURL(file),
): { added: PickedPhoto[]; problem: string | null } {
  const added: PickedPhoto[] = [];
  let problem: string | null = null;
  for (const file of files) {
    if (alreadyPicked + added.length >= MAX_CUSTOM_REQUEST_IMAGES) {
      problem = "You can add up to 3 photos.";
      break;
    }
    const reason = validatePickedImage(file.type, file.size);
    if (reason) {
      problem = `${file.name || "That file"}: ${reason}`;
      continue;
    }
    nextKey += 1;
    added.push({ key: `photo-${nextKey}`, file, previewUrl: createUrl(file) });
  }
  return { added, problem };
}

export function CustomOrderPhotos({
  photos,
  problem,
  disabled,
  onAdd,
  onRemove,
}: {
  photos: readonly PickedPhoto[];
  problem: string | null;
  disabled?: boolean;
  onAdd: (files: File[]) => void;
  onRemove: (key: string) => void;
}) {
  const inputId = useId();
  const helpId = `${inputId}-help`;
  const errorId = `${inputId}-error`;
  const full = photos.length >= MAX_CUSTOM_REQUEST_IMAGES;

  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-medium" id={`${inputId}-label`}>
          Photos <span className="text-muted-foreground">(optional)</span>
        </p>
        <p className="text-muted-foreground mt-1 text-xs leading-5" id={helpId}>
          Up to 3 photos of an idea or example, JPEG, PNG or WebP, 5 MB each.
          Large photos are made smaller before sending. {CUSTOM_REQUEST_IMAGE_NOTE}
        </p>
      </div>

      {photos.length > 0 && (
        <ul aria-label="Chosen photos" className="grid grid-cols-3 gap-3">
          {photos.map((photo, index) => (
            <li
              className="border-silver bg-muted relative aspect-square overflow-hidden rounded-xl border"
              key={photo.key}
            >
              {/* A local preview (blob: URL); next/image cannot load it. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt={`Photo ${index + 1} of ${photos.length}`}
                className="size-full object-cover"
                src={photo.previewUrl}
              />
              <button
                aria-label={`Remove photo ${index + 1}`}
                className="bg-background/90 text-foreground press focus-visible:outline-ring hover-fine:hover:bg-background absolute top-1.5 right-1.5 inline-flex size-11 items-center justify-center rounded-full border shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60"
                disabled={disabled}
                onClick={() => onRemove(photo.key)}
                type="button"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
              <span className="bg-background/90 absolute bottom-1.5 left-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium">
                Photo {index + 1}
              </span>
            </li>
          ))}
        </ul>
      )}

      {!full && (
        <label className="border-brand/60 text-foreground press hover-fine:hover:bg-brand/5 has-[:focus-visible]:outline-ring inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-dashed px-4 text-sm font-semibold has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2">
          <input
            accept={ALLOWED_MIME_TYPES.join(",")}
            aria-describedby={problem ? `${helpId} ${errorId}` : helpId}
            className="sr-only"
            disabled={disabled}
            multiple
            onChange={(event) => {
              const files = Array.from(event.currentTarget.files ?? []);
              // Clear it so the same file can be picked again after removal.
              event.currentTarget.value = "";
              if (files.length) onAdd(files);
            }}
            type="file"
          />
          <ImagePlus
            aria-hidden="true"
            className="text-brand dark:text-gold-light size-4"
          />
          {photos.length ? "Add another photo" : "Add photos"}
        </label>
      )}

      {problem && (
        <p
          className="text-destructive flex items-start gap-1.5 text-sm"
          id={errorId}
          role="alert"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>{problem}</span>
        </p>
      )}
    </div>
  );
}
