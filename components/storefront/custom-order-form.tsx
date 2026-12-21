"use client";

import type { ReactNode } from "react";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CircleAlert,
  CircleCheck,
  Gift,
  MessageCircle,
  ImageIcon,
  Palette,
  Send,
  User,
  type LucideIcon,
} from "lucide-react";
import { submitCustomRequest } from "@/actions/custom-request";
import {
  CustomOrderPhotos,
  pickPhotos,
  type PickedPhoto,
} from "@/components/storefront/custom-order-photos";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  preparePhoto,
  uploadCustomRequestPhoto,
} from "@/lib/custom-request-photo-upload";
import {
  buildCustomRequestWhatsAppMessage,
  customRequestFieldsSchema,
  customRequestSchema,
  todayInPakistan,
  type CustomRequestFormInput,
  type CustomRequestFormOutput,
} from "@/lib/custom-request-schema";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import { formatPrice } from "@/lib/format";

type FieldName = Exclude<
  keyof CustomRequestFormInput,
  "idempotencyKey" | "honeypot"
>;

type FieldConfig = {
  name: FieldName;
  label: string;
  type?: string;
  autoComplete?: string;
  inputMode?: "tel" | "numeric" | "email";
  placeholder?: string;
  required?: boolean;
  helper?: string;
  multiline?: boolean;
  maxLength?: number;
  wide?: boolean;
};

const detailFields: FieldConfig[] = [
  {
    name: "customerName",
    label: "Name",
    autoComplete: "name",
    required: true,
    maxLength: 100,
  },
  {
    name: "customerPhone",
    label: "Mobile number",
    type: "tel",
    autoComplete: "tel",
    inputMode: "tel",
    placeholder: "03XX XXXXXXX",
    required: true,
    helper: "We'll contact you on this number.",
    maxLength: 40,
  },
  {
    name: "customerEmail",
    label: "Email address",
    type: "email",
    autoComplete: "email",
    inputMode: "email",
    wide: true,
    maxLength: 254,
  },
];

const itemFields: FieldConfig[] = [
  {
    name: "itemIdea",
    label: "Item idea",
    required: true,
    multiline: true,
    helper: "What would you like made? Include names or words to add.",
    maxLength: 1000,
    wide: true,
  },
  {
    name: "quantity",
    label: "Quantity",
    type: "number",
    inputMode: "numeric",
    required: true,
  },
  {
    name: "coloursSize",
    label: "Colours / size",
    maxLength: 200,
  },
  {
    name: "neededBy",
    label: "Needed by",
    type: "date",
  },
  {
    name: "budget",
    label: "Budget (Rs)",
    inputMode: "numeric",
    placeholder: "e.g. 2500",
    helper: "Whole rupees. This helps us suggest options; it is not a price.",
    maxLength: 20,
  },
  {
    name: "notes",
    label: "Notes",
    multiline: true,
    maxLength: 1000,
    wide: true,
  },
];

const whatsappSchema = customRequestFieldsSchema.pick({
  customerName: true,
  itemIdea: true,
  quantity: true,
  coloursSize: true,
  neededBy: true,
  budget: true,
  notes: true,
  giftWrap: true,
  giftNote: true,
});

const fieldClass =
  "border-input placeholder:text-muted-foreground dark:bg-input/30 w-full rounded-lg border bg-transparent px-3 text-base transition-colors outline-none";

export function CustomOrderForm({
  idempotencyKey,
  whatsappNumber,
  giftWrapFee,
}: {
  idempotencyKey: string;
  whatsappNumber?: string;
  /** Whole rupees, from GIFT_WRAP_FEE (the same setting checkout uses). */
  giftWrapFee: number;
}) {
  // Unique ids: checkout uses some of the same field names (giftWrap,
  // giftNote), and Next can keep both pages mounted (hidden) at once.
  const uid = useId();
  const fid = (name: string) => `custom-${name}-${uid}`;
  const [isPending, startTransition] = useTransition();
  const [reference, setReference] = useState<string | null>(null);
  const [whatsappHref, setWhatsappHref] = useState<string | null>(null);
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [photoProblem, setPhotoProblem] = useState<string | null>(null);
  const [photoOutcome, setPhotoOutcome] = useState<PhotoOutcome | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState<number | null>(null);
  // Every preview URL ever made, so all are released when the form goes away.
  const previewUrls = useRef(new Set<string>());
  useEffect(() => {
    const urls = previewUrls.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  function addPhotos(files: File[]) {
    const { added, problem } = pickPhotos(files, photos.length, (file) => {
      const url = URL.createObjectURL(file);
      previewUrls.current.add(url);
      return url;
    });
    setPhotoProblem(problem);
    if (added.length) setPhotos((current) => [...current, ...added]);
  }

  function removePhoto(key: string) {
    setPhotoProblem(null);
    setPhotos((current) => {
      const removed = current.find((photo) => photo.key === key);
      if (removed) {
        URL.revokeObjectURL(removed.previewUrl);
        previewUrls.current.delete(removed.previewUrl);
      }
      return current.filter((photo) => photo.key !== key);
    });
  }

  /** Uploads each photo after the request is saved; reports which failed. */
  async function sendPhotos(token: string | null): Promise<PhotoOutcome> {
    if (!photos.length) return { sent: 0, failed: [] };
    if (!token) return { sent: 0, failed: photos.map((_, i) => i + 1) };
    const failed: number[] = [];
    let sent = 0;
    for (const [index, photo] of photos.entries()) {
      setUploadingPhoto(index + 1);
      try {
        const file = await preparePhoto(photo.file);
        const result = await uploadCustomRequestPhoto({
          token,
          position: index,
          file,
        });
        if (result.success) sent += 1;
        else failed.push(index + 1);
      } catch {
        failed.push(index + 1);
      }
    }
    setUploadingPhoto(null);
    return { sent, failed };
  }

  const {
    register,
    control,
    handleSubmit,
    setError,
    clearErrors,
    getValues,
    formState: { errors },
  } = useForm<CustomRequestFormInput, unknown, CustomRequestFormOutput>({
    resolver: zodResolver(customRequestSchema),
    defaultValues: {
      customerName: "",
      customerPhone: "",
      customerEmail: "",
      itemIdea: "",
      quantity: "1",
      coloursSize: "",
      neededBy: "",
      budget: "",
      notes: "",
      giftWrap: false,
      giftNote: "",
      idempotencyKey,
      honeypot: "",
    },
  });
  const whatsappAvailable = Boolean(
    buildWhatsAppLink({ number: whatsappNumber, message: "" }),
  );

  const submit = handleSubmit((_parsed, event) => {
    const formElement = event?.target;
    if (!(formElement instanceof HTMLFormElement)) return;
    if (formElement.dataset.submitting === "true") return;
    formElement.dataset.submitting = "true";
    clearErrors();
    setWhatsappHref(null);

    startTransition(async () => {
      try {
        // Raw values: the server validates them again with the same schema.
        const result = await submitCustomRequest(getValues(), photos.length);
        if (result.success) {
          // The request is saved; photos follow, one upload each.
          const outcome = await sendPhotos(result.uploadToken);
          setPhotoOutcome(outcome);
          setReference(result.reference);
          return;
        }
        for (const [field, message] of Object.entries(
          result.fieldErrors ?? {},
        )) {
          setError(field as keyof CustomRequestFormInput, { message });
        }
        setError("root", { message: result.message });
      } catch {
        setError("root", {
          message:
            "We could not send your request. Check your connection and try again.",
        });
      }
      delete formElement.dataset.submitting;
    });
  });

  function sendOnWhatsApp() {
    clearErrors();
    const parsed = whatsappSchema.safeParse(getValues());
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (typeof field === "string" && !errors[field as FieldName]) {
          setError(field as FieldName, { message: issue.message });
        }
      }
      setError("root", {
        message: "Check the highlighted fields, then try WhatsApp again.",
      });
      return;
    }
    const href = buildWhatsAppLink({
      number: whatsappNumber,
      message: buildCustomRequestWhatsAppMessage(parsed.data, { giftWrapFee }),
    });
    if (!href) return;
    // Nothing is sent to our server: the details go straight to WhatsApp.
    setWhatsappHref(href);
    window.open(href, "_blank", "noopener,noreferrer");
  }

  if (reference) {
    return (
      <div
        className="border-silver bg-card shadow-soft rounded-2xl border p-6 text-center sm:p-8"
        role="status"
      >
        <span className="bg-gold/20 text-gold-text dark:text-gold-light mx-auto inline-flex size-12 items-center justify-center rounded-2xl">
          <CircleCheck aria-hidden="true" className="size-6" />
        </span>
        <h2 className="font-heading mt-4 text-2xl font-bold">Request sent</h2>
        <p className="text-muted-foreground mt-3 leading-7">
          Your reference is{" "}
          <strong className="text-foreground font-mono tracking-wide">
            {reference}
          </strong>
          . Please keep it in case you contact us.
        </p>
        {photoOutcome && <PhotoOutcomeNote outcome={photoOutcome} />}
        <p className="text-muted-foreground mt-3 leading-7">
          Sending a request does not confirm an order or a price. We will
          contact you to discuss whether it is possible.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            className="bg-brand text-brand-foreground lift-sm press hover-fine:hover:bg-brand-hover focus-visible:outline-ring inline-flex min-h-12 items-center justify-center rounded-lg px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
            href="/products"
          >
            Browse the shop
          </Link>
        </div>
      </div>
    );
  }

  function renderField({
    name,
    label,
    type = "text",
    autoComplete,
    inputMode,
    placeholder,
    required,
    helper,
    multiline,
    maxLength,
    wide,
  }: FieldConfig) {
    const error = errors[name];
    const id = fid(name);
    const describedBy =
      [helper ? `${id}-helper` : null, error ? `${id}-error` : null]
        .filter(Boolean)
        .join(" ") || undefined;
    return (
      <div className={wide ? "sm:col-span-2" : undefined} key={name}>
        <label className="mb-1.5 block text-sm font-medium" htmlFor={id}>
          {label}
          {required ? (
            " *"
          ) : (
            <span className="text-muted-foreground"> (optional)</span>
          )}
        </label>
        {multiline ? (
          <textarea
            className={`${fieldClass} min-h-24 resize-y py-2`}
            id={id}
            maxLength={maxLength}
            {...register(name)}
            aria-describedby={describedBy}
            aria-invalid={Boolean(error)}
          />
        ) : (
          <Input
            autoComplete={autoComplete}
            className="min-h-11 rounded-lg px-3"
            id={id}
            inputMode={inputMode}
            max={name === "quantity" ? 500 : undefined}
            maxLength={maxLength}
            min={
              name === "quantity"
                ? 1
                : name === "neededBy"
                  ? todayInPakistan()
                  : undefined
            }
            placeholder={placeholder}
            type={type}
            {...register(name)}
            aria-describedby={describedBy}
            aria-invalid={Boolean(error)}
          />
        )}
        {helper && (
          <p
            className="text-muted-foreground mt-1.5 text-xs"
            id={`${id}-helper`}
          >
            {helper}
          </p>
        )}
        {error?.message && (
          <p
            className="text-destructive mt-1.5 flex items-start gap-1.5 text-sm"
            id={`${id}-error`}
          >
            <CircleAlert
              aria-hidden="true"
              className="mt-0.5 size-3.5 shrink-0"
            />
            <span>{error.message}</span>
          </p>
        )}
      </div>
    );
  }

  return (
    <form className="space-y-5" method="post" noValidate onSubmit={submit}>
      <input type="hidden" {...register("idempotencyKey")} />
      <div
        aria-hidden="true"
        className="absolute -left-[10000px] size-px overflow-hidden"
      >
        <label htmlFor={fid("website")}>Website</label>
        <input
          autoComplete="off"
          id={fid("website")}
          tabIndex={-1}
          {...register("honeypot")}
        />
      </div>

      {errors.root?.message && (
        <div
          className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium"
          role="alert"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p>{errors.root.message}</p>
        </div>
      )}

      <FormSection icon={User} id={fid("details-heading")} title="Your details">
        <div className="grid gap-4 sm:grid-cols-2">
          {detailFields.map(renderField)}
        </div>
      </FormSection>

      <FormSection
        icon={Palette}
        id={fid("item-heading")}
        title="What you'd like"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {itemFields.map(renderField)}
        </div>
      </FormSection>

      <FormSection
        icon={Gift}
        id={fid("gift-heading")}
        title="Gift wrapping (optional)"
      >
        <Controller
          control={control}
          name="giftWrap"
          render={({ field }) => (
            <div className="flex items-start gap-3">
              <Checkbox
                aria-describedby={fid("giftWrap-helper")}
                checked={field.value === true}
                id={fid("giftWrap")}
                name={field.name}
                onBlur={field.onBlur}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                ref={field.ref}
              />
              <div>
                <label className="text-sm leading-6" htmlFor={fid("giftWrap")}>
                  Gift wrapping ({formatPrice(giftWrapFee)})
                </label>
                <p
                  className="text-muted-foreground text-xs"
                  id={fid("giftWrap-helper")}
                >
                  Added to the price we agree with you. Nothing is charged now.
                </p>
              </div>
            </div>
          )}
        />
        <div className="mt-4">
          <label
            className="mb-1.5 block text-sm font-medium"
            htmlFor={fid("giftNote")}
          >
            Gift message
            <span className="text-muted-foreground"> (optional)</span>
          </label>
          <textarea
            className={`${fieldClass} min-h-20 resize-y py-2`}
            id={fid("giftNote")}
            maxLength={200}
            {...register("giftNote")}
            aria-describedby={
              errors.giftNote
                ? `${fid("giftNote-helper")} ${fid("giftNote-error")}`
                : fid("giftNote-helper")
            }
            aria-invalid={Boolean(errors.giftNote)}
          />
          <p
            className="text-muted-foreground mt-1.5 text-xs"
            id={fid("giftNote-helper")}
          >
            Up to 200 characters. We write it on a card with your order.
          </p>
          {errors.giftNote?.message && (
            <p
              className="text-destructive mt-1.5 flex items-start gap-1.5 text-sm"
              id={fid("giftNote-error")}
            >
              <CircleAlert
                aria-hidden="true"
                className="mt-0.5 size-3.5 shrink-0"
              />
              <span>{errors.giftNote.message}</span>
            </p>
          )}
        </div>
      </FormSection>

      <FormSection icon={ImageIcon} id={fid("photos-heading")} title="Photos">
        <CustomOrderPhotos
          disabled={isPending}
          onAdd={addPhotos}
          onRemove={removePhoto}
          photos={photos}
          problem={photoProblem}
        />
      </FormSection>

      <div className="border-silver bg-card shadow-soft space-y-4 rounded-2xl border p-5 sm:p-6">
        <p className="text-muted-foreground text-sm leading-6">
          Sending a request does not confirm an order or a price. We will
          contact you to discuss whether it is possible. Please do not send
          payment until we have agreed the details.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            className="bg-brand text-brand-foreground lift-sm press hover-fine:hover:bg-brand-hover focus-visible:outline-ring inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isPending}
            type="submit"
          >
            <Send aria-hidden="true" className="size-4" />
            {uploadingPhoto !== null
              ? `Sending photo ${uploadingPhoto} of ${photos.length}…`
              : isPending
                ? "Sending…"
                : "Send request"}
          </button>
          {whatsappAvailable ? (
            <button
              className="border-brand text-foreground lift-sm press hover-fine:hover:bg-brand/5 focus-visible:outline-ring inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg border px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isPending}
              onClick={sendOnWhatsApp}
              type="button"
            >
              <MessageCircle
                aria-hidden="true"
                className="text-brand dark:text-gold-light size-5"
              />
              Send on WhatsApp
            </button>
          ) : null}
        </div>
        <p className="text-muted-foreground text-xs leading-5">
          &ldquo;Send request&rdquo; saves your details so we can reply.
          {whatsappAvailable
            ? " “Send on WhatsApp” opens WhatsApp with a message; our website does not save it, and your phone number and email are left out. Photos are not added to that message: attach them in WhatsApp."
            : null}
        </p>
        {whatsappHref ? (
          <div
            className="border-gold/50 bg-gold/10 rounded-xl border px-4 py-3 text-sm leading-6"
            role="status"
          >
            <p className="font-semibold">
              Press Send in WhatsApp to send your message.
            </p>
            <p className="text-muted-foreground mt-1">
              We only receive it once you press Send there. WhatsApp did not
              open?{" "}
              <a
                className="text-brand dark:text-gold-light focus-visible:outline-ring rounded-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
                href={whatsappHref}
                rel="noopener noreferrer"
                target="_blank"
              >
                Open WhatsApp
              </a>
            </p>
          </div>
        ) : null}
      </div>
    </form>
  );
}

type PhotoOutcome = { sent: number; failed: number[] };

function PhotoOutcomeNote({ outcome }: { outcome: PhotoOutcome }) {
  if (!outcome.sent && !outcome.failed.length) return null;
  if (!outcome.failed.length) {
    return (
      <p className="text-muted-foreground mt-3 leading-7">
        {outcome.sent === 1
          ? "Your photo was sent with the request."
          : `All ${outcome.sent} photos were sent with the request.`}
      </p>
    );
  }
  const names = outcome.failed.map((n) => `photo ${n}`).join(", ");
  return (
    <p
      className="border-destructive/30 bg-destructive/10 text-destructive mt-4 rounded-xl border px-4 py-3 text-left text-sm leading-6 font-medium"
      role="alert"
    >
      Your request is saved, but {names} did not upload. Please send{" "}
      {outcome.failed.length === 1 ? "it" : "them"} to us on WhatsApp with your
      reference.
    </p>
  );
}

function FormSection({
  icon: Icon,
  id,
  title,
  children,
}: {
  icon: LucideIcon;
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="border-silver bg-card shadow-soft rounded-2xl border p-5 sm:p-6"
    >
      <div className="flex items-center gap-2.5">
        <span className="bg-gold/20 text-gold-text dark:text-gold-light inline-flex size-9 shrink-0 items-center justify-center rounded-xl">
          <Icon aria-hidden="true" className="size-4.5" />
        </span>
        <h2
          className="font-heading text-card-foreground text-lg font-semibold"
          id={id}
        >
          {title}
        </h2>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}
