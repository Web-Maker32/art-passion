"use client";

import type { FormEvent, ReactNode } from "react";
import {
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import Link from "next/link";
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type Control,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  CircleCheck,
  MessageCircle,
  Plus,
  Send,
  X,
} from "lucide-react";
import { submitCustomRequest } from "@/actions/custom-request";
import {
  choiceClass,
  choiceInputClass,
  optionFieldClass,
} from "@/components/storefront/choice-styles";
import {
  CustomOrderPhotos,
  pickPhotos,
  type PickedPhoto,
} from "@/components/storefront/custom-order-photos";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  buildCustomRequestWhatsAppMessage,
  customRequestGiftLines,
  customRequestLines,
  toCustomRequestDetails,
} from "@/lib/custom-request-details";
import type { CustomOrderOptions } from "@/lib/custom-request-options-schema";
import {
  preparePhoto,
  uploadCustomRequestPhoto,
} from "@/lib/custom-request-photo-upload";
import {
  CHILD_AGE_RANGES,
  CUSTOM_REQUEST_LIMITS,
  CUSTOM_REQUEST_MAX_QUANTITY,
  customRequestFieldsSchema,
  customRequestIdeaSchema,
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

/** Each step checks only its own fields before moving on. */
const steps: Array<{ title: string; fields: FieldName[] }> = [
  {
    title: "Your idea",
    fields: ["productType", "baseProductSlug", "theme", "itemIdea"],
  },
  {
    title: "Details",
    fields: [
      "colours",
      "otherColours",
      "size",
      "itemsInside",
      "personalisation",
      "ageRange",
      "quantity",
    ],
  },
  {
    title: "Extras",
    fields: ["budget", "neededBy", "notes", "giftWrap", "giftNote"],
  },
  {
    title: "Contact and summary",
    fields: ["customerName", "customerPhone", "customerEmail"],
  },
];
const LAST_STEP = steps.length - 1;

/** The first step with a problem, so a hidden field never blocks silently. */
function stepOf(fieldNames: string[]): number | null {
  const step = steps.findIndex(({ fields }) =>
    fields.some((field) => fieldNames.includes(field)),
  );
  return step === -1 ? null : step;
}

/** Fields made of plain text. The others have their own controls. */
type TextFieldName = Exclude<
  FieldName,
  "colours" | "itemsInside" | "giftWrap" | "ageRange" | "baseProductSlug"
>;

type FieldConfig = {
  name: TextFieldName;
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

const contactFields: FieldConfig[] = [
  {
    name: "customerName",
    label: "Your name",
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

const whatsappSchema = customRequestFieldsSchema.omit({
  customerPhone: true,
  customerEmail: true,
});

const textareaClass =
  "border-input placeholder:text-muted-foreground dark:bg-input/30 w-full rounded-lg border bg-transparent px-3 py-2 text-base transition-colors outline-none";

const secondaryButtonClass =
  "border-brand text-foreground lift-sm press hover-fine:hover:bg-brand/5 focus-visible:outline-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60";

const textButtonClass =
  "text-brand dark:text-gold-light focus-visible:outline-ring min-h-11 rounded-sm text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2";

export type BaseProduct = { slug: string; title: string };

/**
 * The custom order request in four short steps. Every step stays on the page
 * (hidden), so going back never loses an answer. Only the product type, the
 * idea, a name and a mobile number are required.
 */
export function CustomOrderForm({
  idempotencyKey,
  whatsappNumber,
  giftWrapFee,
  options,
  products,
}: {
  idempotencyKey: string;
  whatsappNumber?: string;
  /** Whole rupees, from GIFT_WRAP_FEE (the same setting checkout uses). */
  giftWrapFee: number;
  options: CustomOrderOptions;
  products: BaseProduct[];
}) {
  // Unique ids: checkout uses some of the same field names (giftWrap,
  // giftNote), and Next can keep both pages mounted (hidden) at once.
  const uid = useId();
  const fid = (name: string) => `custom-${name}-${uid}`;
  // The step on screen, and the field to go to on it. Every move makes a new
  // object, so the same problem can take the customer back twice.
  const [view, setView] = useState<{
    step: number;
    field?: FieldName;
    moved?: boolean;
  }>({ step: 0 });
  const { step } = view;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const sentRef = useRef<HTMLHeadingElement>(null);
  const shownRef = useRef<unknown>(null);
  const itemsRef = useRef<HTMLFieldSetElement>(null);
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
    setFocus,
    trigger,
    formState: { errors },
  } = useForm<CustomRequestFormInput, unknown, CustomRequestFormOutput>({
    resolver: zodResolver(customRequestSchema),
    mode: "onTouched",
    defaultValues: {
      customerName: "",
      customerPhone: "",
      customerEmail: "",
      productType: "",
      baseProductSlug: "",
      theme: "",
      itemIdea: "",
      colours: [],
      otherColours: "",
      size: "",
      itemsInside: [],
      personalisation: "",
      ageRange: "",
      quantity: "1",
      neededBy: "",
      budget: "",
      notes: "",
      giftWrap: false,
      giftNote: "",
      idempotencyKey,
      honeypot: "",
    },
  });
  const items = useFieldArray({ control, name: "itemsInside" });
  const whatsappAvailable = Boolean(
    buildWhatsAppLink({ number: whatsappNumber, message: "" }),
  );

  function goTo(next: number, field?: FieldName) {
    setView({ step: next, field, moved: next !== step });
    setWhatsappHref(null);
    // A message about sending does not belong on the step moved to.
    if (!field) clearErrors("root");
  }

  // Once the step is on screen, start reading and scrolling from its top, or
  // from the field with a problem.
  const showView = useEffectEvent((next: typeof view) => {
    // Next keeps a page alive when the customer looks elsewhere and runs this
    // again on return; leave them where they were.
    if (shownRef.current === next) return;
    shownRef.current = next;
    const { field, moved } = next;
    if (moved) {
      headingRef.current?.focus({ preventScroll: true });
      headingRef.current?.scrollIntoView?.({
        behavior: "instant",
        block: "start",
      });
    }
    if (field) setFocus(field);
  });
  useEffect(() => showView(view), [view]);

  // The short "Request sent" card replaces the whole form.
  useEffect(() => {
    if (!reference || shownRef.current === reference) return;
    shownRef.current = reference;
    sentRef.current?.focus({ preventScroll: true });
    sentRef.current?.scrollIntoView?.({
      behavior: "instant",
      block: "center",
    });
  }, [reference]);

  /** Opens the first step with a problem, at the first field that has one. */
  function goToProblem(fieldNames: string[]) {
    const problemStep = stepOf(fieldNames);
    if (problemStep === null) return;
    goTo(
      problemStep,
      steps[problemStep].fields.find((field) => fieldNames.includes(field)),
    );
  }

  function showProblems(fieldErrors: Record<string, string>, message: string) {
    for (const [field, problem] of Object.entries(fieldErrors)) {
      setError(field as FieldName, { message: problem });
    }
    setError("root", { message });
    goToProblem(Object.keys(fieldErrors));
  }

  async function next() {
    clearErrors("root");
    if (await trigger(steps[step].fields, { shouldFocus: true })) {
      goTo(step + 1);
    }
  }

  const send = (submitEvent: FormEvent<HTMLFormElement>) =>
    handleSubmit(
      (_parsed, event) => {
        const formElement = event?.target;
        if (!(formElement instanceof HTMLFormElement)) return;
        if (formElement.dataset.submitting === "true") return;
        formElement.dataset.submitting = "true";
        clearErrors();
        setWhatsappHref(null);

        startTransition(async () => {
          try {
            // Raw values: the server validates them again with the same schema.
            const result = await submitCustomRequest(
              getValues(),
              photos.length,
            );
            if (result.success) {
              // The request is saved; photos follow, one upload each.
              const outcome = await sendPhotos(result.uploadToken);
              setPhotoOutcome(outcome);
              setReference(result.reference);
              return;
            }
            showProblems(result.fieldErrors ?? {}, result.message);
          } catch {
            setError("root", {
              message:
                "We could not send your request. Check your connection and try again.",
            });
          }
          delete formElement.dataset.submitting;
        });
      },
      (problems) => {
        setError("root", {
          message: "Check the highlighted fields and try again.",
        });
        goToProblem(Object.keys(problems));
      },
    )(submitEvent);

  function sendOnWhatsApp() {
    clearErrors();
    const values = getValues();
    const parsed = whatsappSchema.safeParse(values);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        fieldErrors[String(issue.path[0])] ??= issue.message;
      }
      showProblems(
        fieldErrors,
        "Check the highlighted fields, then try WhatsApp again.",
      );
      return;
    }
    const href = buildWhatsAppLink({
      number: whatsappNumber,
      message: buildCustomRequestWhatsAppMessage(
        parsed.data.customerName,
        toCustomRequestDetails(
          parsed.data,
          productTitle(products, parsed.data.baseProductSlug),
        ),
        giftWrapFee,
      ),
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
        <h2
          className="font-heading mt-4 text-2xl font-bold outline-none"
          ref={sentRef}
          tabIndex={-1}
        >
          Request sent
        </h2>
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
        <FieldLabel htmlFor={id} required={required}>
          {label}
        </FieldLabel>
        {multiline ? (
          <textarea
            className={`${textareaClass} min-h-24 resize-y`}
            id={id}
            maxLength={maxLength}
            placeholder={placeholder}
            {...register(name)}
            aria-describedby={describedBy}
            aria-invalid={Boolean(error)}
            aria-required={required || undefined}
          />
        ) : (
          <Input
            autoComplete={autoComplete}
            className="min-h-11 rounded-lg px-3"
            id={id}
            inputMode={inputMode}
            max={name === "quantity" ? CUSTOM_REQUEST_MAX_QUANTITY : undefined}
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
            aria-required={required || undefined}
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
        <FieldMessage id={`${id}-error`} message={error?.message} />
      </div>
    );
  }

  /** One of the admin's options, or the customer's own words. */
  function renderChoice(
    name: "productType" | "theme" | "size",
    legend: string,
    choices: string[],
    otherLabel: string,
  ) {
    return (
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <ChoiceOrOther
            error={errors[name]?.message}
            id={fid(name)}
            inputRef={field.ref}
            legend={legend}
            onBlur={field.onBlur}
            onChange={(value) => {
              field.onChange(value);
              clearErrors(name);
            }}
            options={choices}
            otherLabel={otherLabel}
            required={name === "productType"}
            value={field.value ?? ""}
          />
        )}
      />
    );
  }

  const itemsError =
    errors.itemsInside?.message ?? errors.itemsInside?.root?.message;

  return (
    <form
      className="space-y-5"
      method="post"
      noValidate
      onSubmit={(event) => {
        if (step === LAST_STEP) {
          void send(event);
          return;
        }
        event.preventDefault();
        void next();
      }}
    >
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

      <ol className="grid grid-cols-4 gap-2">
        {steps.map(({ title }, index) => (
          <li
            aria-current={index === step ? "step" : undefined}
            className={index <= step ? undefined : "text-muted-foreground"}
            key={title}
          >
            <span
              aria-hidden="true"
              className={`block h-1.5 rounded-full ${
                index <= step ? "bg-brand dark:bg-gold-light" : "bg-border"
              }`}
            />
            <span className="sr-only mt-1.5 text-xs font-medium sm:not-sr-only sm:block">
              {title}
            </span>
          </li>
        ))}
      </ol>

      <section
        aria-labelledby={fid("step-heading")}
        className="border-silver bg-card shadow-soft rounded-2xl border p-5 sm:p-6"
      >
        <h2
          className="font-heading text-card-foreground scroll-mt-28 text-lg font-semibold outline-none"
          id={fid("step-heading")}
          ref={headingRef}
          tabIndex={-1}
        >
          <span className="text-muted-foreground block text-sm font-normal">
            Step {step + 1} of {steps.length}
          </span>
          {steps[step].title}
        </h2>

        <div className="mt-5 space-y-6" hidden={step !== 0}>
          {renderChoice(
            "productType",
            "What would you like made?",
            options.productTypes,
            "Something else",
          )}
          {products.length > 0 && (
            <div>
              <FieldLabel htmlFor={fid("baseProductSlug")}>
                Start from
              </FieldLabel>
              <select
                className={optionFieldClass}
                id={fid("baseProductSlug")}
                {...register("baseProductSlug")}
                aria-describedby={
                  errors.baseProductSlug
                    ? fid("baseProductSlug-error")
                    : undefined
                }
                aria-invalid={Boolean(errors.baseProductSlug)}
              >
                <option value="">From scratch</option>
                <optgroup label="Something like">
                  {products.map(({ slug, title }) => (
                    <option key={slug} value={slug}>
                      {title}
                    </option>
                  ))}
                </optgroup>
              </select>
              <FieldMessage
                id={fid("baseProductSlug-error")}
                message={errors.baseProductSlug?.message}
              />
            </div>
          )}
          {renderChoice(
            "theme",
            "Theme or occasion",
            options.themes,
            "Another theme",
          )}
          {renderField({
            name: "itemIdea",
            label: "Describe your idea",
            required: true,
            multiline: true,
            helper: "A sentence or two is enough.",
            maxLength: CUSTOM_REQUEST_LIMITS.itemIdea,
          })}
        </div>

        <div className="mt-5 space-y-6" hidden={step !== 1}>
          {options.colours.length > 0 && (
            <Controller
              control={control}
              name="colours"
              render={({ field }) => {
                const chosen = field.value ?? [];
                return (
                  <fieldset
                    aria-describedby={
                      errors.colours ? fid("colours-error") : undefined
                    }
                  >
                    <legend className="mb-2 text-sm font-medium">
                      Colours{" "}
                      <span className="text-muted-foreground">
                        (optional, up to {CUSTOM_REQUEST_LIMITS.colours})
                      </span>
                    </legend>
                    <div className="flex flex-wrap gap-2">
                      {options.colours.map((colour, index) => (
                        <label className={choiceClass} key={colour}>
                          <input
                            checked={chosen.includes(colour)}
                            className={choiceInputClass}
                            onBlur={field.onBlur}
                            onChange={(event) => {
                              field.onChange(
                                event.target.checked
                                  ? [...chosen, colour]
                                  : chosen.filter((name) => name !== colour),
                              );
                              clearErrors("colours");
                            }}
                            ref={index === 0 ? field.ref : undefined}
                            type="checkbox"
                          />
                          {colour}
                        </label>
                      ))}
                    </div>
                    <FieldMessage
                      id={fid("colours-error")}
                      message={errors.colours?.message}
                    />
                  </fieldset>
                );
              }}
            />
          )}
          {renderField({
            name: "otherColours",
            label: options.colours.length > 0 ? "Other colours" : "Colours",
            placeholder: "e.g. mint green and cream",
            maxLength: CUSTOM_REQUEST_LIMITS.otherColours,
          })}
          {renderChoice("size", "Size", options.sizes, "Another size")}

          <fieldset
            aria-describedby={itemsError ? fid("itemsInside-error") : undefined}
            className="outline-none"
            ref={itemsRef}
            tabIndex={-1}
          >
            <legend className="mb-1 text-sm font-medium">
              Items inside{" "}
              <span className="text-muted-foreground">(optional)</span>
            </legend>
            <p className="text-muted-foreground mb-2 text-xs">
              For sets and kits: what should be in it, and how many of each.
            </p>
            {items.fields.length > 0 && (
              <ul className="mb-3 space-y-3">
                {items.fields.map((item, index) => {
                  const error = errors.itemsInside?.[index];
                  const id = fid(`item-${index}`);
                  return (
                    <li key={item.id}>
                      <div className="flex items-end gap-2">
                        <div className="min-w-0 flex-1">
                          <label
                            className="mb-1 block text-xs"
                            htmlFor={`${id}-name`}
                          >
                            Item {index + 1}
                          </label>
                          <Input
                            className="min-h-11 rounded-lg px-3"
                            id={`${id}-name`}
                            maxLength={CUSTOM_REQUEST_LIMITS.choice}
                            {...register(`itemsInside.${index}.name`)}
                            aria-describedby={error ? `${id}-error` : undefined}
                            aria-invalid={Boolean(error?.name)}
                          />
                        </div>
                        <div className="w-20 shrink-0">
                          <label
                            className="mb-1 block text-xs"
                            htmlFor={`${id}-quantity`}
                          >
                            How many
                            <span className="sr-only">
                              {" "}
                              of item {index + 1}
                            </span>
                          </label>
                          <Input
                            className="min-h-11 rounded-lg px-3"
                            id={`${id}-quantity`}
                            inputMode="numeric"
                            max={CUSTOM_REQUEST_MAX_QUANTITY}
                            min={1}
                            type="number"
                            {...register(`itemsInside.${index}.quantity`)}
                            aria-describedby={error ? `${id}-error` : undefined}
                            aria-invalid={Boolean(error?.quantity)}
                          />
                        </div>
                        <button
                          aria-label={`Remove item ${index + 1}`}
                          className="press hover-fine:hover:bg-muted focus-visible:outline-ring inline-flex size-11 shrink-0 items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2"
                          onClick={() => {
                            // Before removing: with a full list the Add button
                            // is still switched off, so step back to the group.
                            itemsRef.current?.focus();
                            items.remove(index);
                          }}
                          type="button"
                        >
                          <X aria-hidden="true" className="size-4" />
                        </button>
                      </div>
                      <FieldMessage
                        id={`${id}-error`}
                        message={
                          error?.name?.message ?? error?.quantity?.message
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            )}
            <button
              className="border-brand/60 press hover-fine:hover:bg-brand/5 focus-visible:outline-ring inline-flex min-h-11 items-center gap-2 rounded-lg border border-dashed px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={items.fields.length >= CUSTOM_REQUEST_LIMITS.items}
              onClick={() => items.append({ name: "", quantity: "1" })}
              type="button"
            >
              <Plus
                aria-hidden="true"
                className="text-brand dark:text-gold-light size-4"
              />
              Add an item
            </button>
            <FieldMessage id={fid("itemsInside-error")} message={itemsError} />
          </fieldset>

          {renderField({
            name: "personalisation",
            label: "Name or message to add",
            multiline: true,
            helper: "Please check the spelling: we make it exactly as written.",
            maxLength: CUSTOM_REQUEST_LIMITS.personalisation,
          })}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor={fid("ageRange")}>
                Child&apos;s age range
              </FieldLabel>
              <select
                className={optionFieldClass}
                id={fid("ageRange")}
                {...register("ageRange")}
                aria-describedby={
                  errors.ageRange
                    ? `${fid("ageRange-helper")} ${fid("ageRange-error")}`
                    : fid("ageRange-helper")
                }
                aria-invalid={Boolean(errors.ageRange)}
              >
                <option value="">Not for a child, or not sure</option>
                {CHILD_AGE_RANGES.map((range) => (
                  <option key={range}>{range}</option>
                ))}
              </select>
              <p
                className="text-muted-foreground mt-1.5 text-xs"
                id={fid("ageRange-helper")}
              >
                So we can make it suitable, for example without small parts.
              </p>
              <FieldMessage
                id={fid("ageRange-error")}
                message={errors.ageRange?.message}
              />
            </div>
            {renderField({
              name: "quantity",
              label: "Quantity",
              type: "number",
              inputMode: "numeric",
              required: true,
            })}
          </div>
        </div>

        <div className="mt-5 space-y-6" hidden={step !== 2}>
          <div className="grid gap-4 sm:grid-cols-2">
            {renderField({
              name: "budget",
              label: "Budget (Rs)",
              inputMode: "numeric",
              placeholder: "e.g. 2500",
              helper:
                "Whole rupees. This helps us suggest options; it is not a price.",
              maxLength: 20,
            })}
            {renderField({
              name: "neededBy",
              label: "Needed by",
              type: "date",
            })}
          </div>
          <CustomOrderPhotos
            disabled={isPending}
            onAdd={addPhotos}
            onRemove={removePhoto}
            photos={photos}
            problem={photoProblem}
          />
          <div>
            <Controller
              control={control}
              name="giftWrap"
              render={({ field }) => (
                <div className="flex items-start gap-3">
                  <Checkbox
                    className="mt-3.5"
                    aria-describedby={fid("giftWrap-helper")}
                    checked={field.value === true}
                    id={fid("giftWrap")}
                    name={field.name}
                    onBlur={field.onBlur}
                    onCheckedChange={(checked) =>
                      field.onChange(checked === true)
                    }
                    ref={field.ref}
                  />
                  <div>
                    <label
                      className="flex min-h-11 cursor-pointer items-center text-sm leading-6"
                      htmlFor={fid("giftWrap")}
                    >
                      Gift wrapping ({formatPrice(giftWrapFee)})
                    </label>
                    <p
                      className="text-muted-foreground text-xs"
                      id={fid("giftWrap-helper")}
                    >
                      Added to the price we agree with you. Nothing is charged
                      now.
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
                className={`${textareaClass} min-h-20 resize-y`}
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
          </div>
          {renderField({
            name: "notes",
            label: "Anything else?",
            multiline: true,
            maxLength: CUSTOM_REQUEST_LIMITS.notes,
          })}
        </div>

        <div className="mt-5 space-y-6" hidden={step !== LAST_STEP}>
          <div className="grid gap-4 sm:grid-cols-2">
            {contactFields.map(renderField)}
          </div>
          {step === LAST_STEP && (
            <RequestSummary
              control={control}
              disabled={isPending}
              giftWrapFee={giftWrapFee}
              onChange={goTo}
              photoCount={photos.length}
              products={products}
            />
          )}
        </div>
      </section>

      <div className="space-y-4">
        {step === LAST_STEP && (
          <p className="text-muted-foreground text-sm leading-6">
            Sending a request does not confirm an order or a price. We will
            contact you to discuss whether it is possible. Please do not send
            payment until we have agreed the details.
          </p>
        )}
        {errors.root?.message && (
          <div
            className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium"
            role="alert"
          >
            <CircleAlert
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            <p>{errors.root.message}</p>
          </div>
        )}
        <div className="flex flex-col gap-3 sm:flex-row">
          {step > 0 && (
            <button
              className={`${secondaryButtonClass} order-last sm:order-none`}
              disabled={isPending}
              onClick={() => goTo(step - 1)}
              type="button"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              Back
            </button>
          )}
          <button
            className="bg-brand text-brand-foreground lift-sm press hover-fine:hover:bg-brand-hover focus-visible:outline-ring inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isPending}
            onClick={(event) => {
              // The second click of a double click would act on the next step.
              if (event.detail > 1) event.preventDefault();
            }}
            type="submit"
          >
            {step < LAST_STEP ? (
              <>
                Next: {steps[step + 1].title}
                <ArrowRight aria-hidden="true" className="size-4" />
              </>
            ) : (
              <>
                <Send aria-hidden="true" className="size-4" />
                {uploadingPhoto !== null
                  ? `Sending photo ${uploadingPhoto} of ${photos.length}…`
                  : isPending
                    ? "Sending…"
                    : "Send request"}
              </>
            )}
          </button>
          {step === LAST_STEP && whatsappAvailable && (
            <button
              className={`${secondaryButtonClass} flex-1`}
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
          )}
        </div>
        {step === LAST_STEP && (
          <p className="text-muted-foreground text-xs leading-5">
            &ldquo;Send request&rdquo; saves your details so we can reply.
            {whatsappAvailable
              ? " “Send on WhatsApp” opens WhatsApp with a message; our website does not save it, and your phone number and email are left out. Photos are not added to that message: attach them in WhatsApp."
              : null}
          </p>
        )}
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

function productTitle(
  products: BaseProduct[],
  slug: string | undefined,
): string | null {
  return products.find((product) => product.slug === slug)?.title ?? null;
}

/** Every answer in one place before sending, with a way back to each step. */
function RequestSummary({
  control,
  products,
  photoCount,
  giftWrapFee,
  disabled,
  onChange,
}: {
  control: Control<CustomRequestFormInput, unknown, CustomRequestFormOutput>;
  products: BaseProduct[];
  photoCount: number;
  giftWrapFee: number;
  disabled: boolean;
  onChange: (step: number) => void;
}) {
  const parsed = customRequestIdeaSchema.safeParse(useWatch({ control }));
  if (!parsed.success) return null;
  const details = toCustomRequestDetails(
    parsed.data,
    productTitle(products, parsed.data.baseProductSlug),
  );
  const lines = [
    ...customRequestLines(details),
    ...customRequestGiftLines(details, giftWrapFee),
    { label: "Photos", value: photoCount > 0 ? String(photoCount) : null },
  ];
  return (
    <div className="border-silver rounded-xl border p-4">
      <h3 className="font-semibold">Check your request</h3>
      <dl className="mt-2 divide-y text-sm">
        {lines.map(({ label, value }) =>
          value === null ? null : (
            <div className="flex justify-between gap-4 py-2" key={label}>
              <dt className="text-muted-foreground max-w-2/5 shrink-0">
                {label}
              </dt>
              <dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere] whitespace-pre-line">
                <bdi>{value}</bdi>
              </dd>
            </div>
          ),
        )}
      </dl>
      <div className="mt-2 flex flex-wrap gap-x-5">
        {steps.slice(0, LAST_STEP).map(({ title }, index) => (
          <button
            className={textButtonClass}
            disabled={disabled}
            key={title}
            onClick={() => onChange(index)}
            type="button"
          >
            Change {title.toLowerCase()}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Radio chips for the admin's options plus "Something else", which opens a text
 * box. With no options to offer it is just the text box.
 */
function ChoiceOrOther({
  id,
  legend,
  options,
  value,
  onChange,
  onBlur,
  inputRef,
  otherLabel,
  required = false,
  error,
}: {
  id: string;
  legend: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  inputRef: (element: HTMLInputElement | null) => void;
  otherLabel: string;
  required?: boolean;
  error?: string;
}) {
  const [typing, setTyping] = useState(false);
  const errorId = `${id}-error`;
  const describedBy = error ? errorId : undefined;
  const ownWords = (
    <Input
      aria-describedby={describedBy}
      aria-invalid={Boolean(error)}
      aria-required={required || undefined}
      aria-label={options.length > 0 ? `${legend}: ${otherLabel}` : undefined}
      className="min-h-11 rounded-lg px-3"
      id={id}
      maxLength={CUSTOM_REQUEST_LIMITS.choice}
      onBlur={onBlur}
      onChange={(event) => onChange(event.target.value)}
      placeholder="In your own words"
      ref={inputRef}
      value={value}
    />
  );
  if (options.length === 0) {
    return (
      <div>
        <FieldLabel htmlFor={id} required={required}>
          {legend}
        </FieldLabel>
        {ownWords}
        <FieldMessage id={errorId} message={error} />
      </div>
    );
  }

  const chips = [
    ...(required ? [] : [{ key: "none", label: "No preference", text: "" }]),
    ...options.map((option) => ({
      key: `option:${option}`,
      label: option,
      text: option,
    })),
  ];
  return (
    <fieldset
      aria-describedby={describedBy}
      aria-invalid={Boolean(error)}
      aria-required={required || undefined}
      role="radiogroup"
    >
      <legend className="mb-2 text-sm font-medium">
        {legend}
        {required ? (
          " *"
        ) : (
          <span className="text-muted-foreground"> (optional)</span>
        )}
      </legend>
      <div className="flex flex-wrap gap-2">
        {chips.map(({ key, label, text }, index) => (
          <label className={choiceClass} key={key}>
            <input
              checked={!typing && value === text}
              className={choiceInputClass}
              name={`${id}-choice`}
              onChange={() => {
                setTyping(false);
                onChange(text);
              }}
              ref={index === 0 && !typing ? inputRef : undefined}
              type="radio"
            />
            {label}
          </label>
        ))}
        <label className={choiceClass}>
          <input
            checked={typing}
            className={choiceInputClass}
            name={`${id}-choice`}
            onChange={() => {
              setTyping(true);
              onChange("");
            }}
            type="radio"
          />
          {otherLabel}
        </label>
      </div>
      {typing && <div className="mt-3">{ownWords}</div>}
      <FieldMessage id={errorId} message={error} />
    </fieldset>
  );
}

function FieldLabel({
  htmlFor,
  required = false,
  children,
}: {
  htmlFor: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="mb-1.5 block text-sm font-medium" htmlFor={htmlFor}>
      {children}
      {required ? (
        " *"
      ) : (
        <span className="text-muted-foreground"> (optional)</span>
      )}
    </label>
  );
}

function FieldMessage({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p
      className="text-destructive mt-1.5 flex items-start gap-1.5 text-sm"
      id={id}
    >
      <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
      <span>{message}</span>
    </p>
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
