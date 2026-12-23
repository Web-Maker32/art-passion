"use client";

import { useRef, useState, type ComponentProps } from "react";
import {
  Controller,
  useFieldArray,
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormClearErrors,
  type UseFormGetValues,
  type UseFormRegister,
} from "react-hook-form";
import { SectionCard } from "@/components/admin/admin-cards";
import { AdminInput, AdminTextarea } from "@/components/admin/admin-controls";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type {
  ProductFormData,
  ProductFormInput,
} from "@/lib/admin-product-schema";
import { CUSTOMISATION_LIMITS } from "@/lib/customisation";

const toLines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** A list edited as one item per line. Keeps blank lines while typing. */
function LinesTextarea({
  value,
  onChange,
  ...props
}: Omit<ComponentProps<"textarea">, "value" | "onChange"> & {
  value: string[];
  onChange: (lines: string[]) => void;
}) {
  const saved = value.join("\n");
  const [text, setText] = useState(saved);
  return (
    <AdminTextarea
      {...props}
      onChange={(event) => {
        setText(event.target.value);
        onChange(toLines(event.target.value));
      }}
      // A form reset changes the value from outside, so show that instead.
      value={toLines(text).join("\n") === saved ? text : saved}
    />
  );
}

/** The first message in a field's errors, including those of list entries. */
function firstMessage(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined;
  if (
    "message" in error &&
    typeof error.message === "string" &&
    error.message
  ) {
    return error.message;
  }
  if ("root" in error) return firstMessage(error.root);
  return Array.isArray(error)
    ? error.map(firstMessage).find(Boolean)
    : undefined;
}

function FieldError({ id, error }: { id: string; error: unknown }) {
  const message = firstMessage(error);
  if (!message) return null;
  return (
    <p className="text-destructive mt-1 text-xs" id={id}>
      {message}
    </p>
  );
}

/** Points at the help and error text that is really on the page. */
function describedBy(id: string, error: unknown, hasHelp = false) {
  const ids = [
    ...(hasHelp ? [`${id}-help`] : []),
    ...(firstMessage(error) ? [`${id}-error`] : []),
  ];
  return ids.length > 0 ? ids.join(" ") : undefined;
}

const optional = <span className="text-muted-foreground">(optional)</span>;

/** The Customise section of the product form: off unless the admin turns it on. */
export function ProductCustomisationFields({
  control,
  register,
  getValues,
  clearErrors,
  errors,
  busy,
  whatsIncludedText,
}: {
  control: Control<ProductFormInput, unknown, ProductFormData>;
  register: UseFormRegister<ProductFormInput>;
  getValues: UseFormGetValues<ProductFormInput>;
  clearErrors: UseFormClearErrors<ProductFormInput>;
  errors: FieldErrors<ProductFormInput>["customisation"];
  busy: boolean;
  whatsIncludedText: string;
}) {
  const items = useFieldArray({ control, name: "customisation.items" });
  const extras = useFieldArray({ control, name: "customisation.extras" });
  const addItemRef = useRef<HTMLButtonElement>(null);
  const addExtraRef = useRef<HTMLButtonElement>(null);
  const enabled = useWatch({ control, name: "customisable" });

  // The "What's included" lines that are not listed as items yet.
  function addIncludedItems() {
    // Read from the form: `items.fields` misses names typed since the last add.
    const current = getValues("customisation.items") ?? [];
    const listed = new Set(
      current.map(({ name }) => name.trim().toLowerCase()),
    );
    const missing = whatsIncludedText
      .split(/[\n,]+/)
      .map((name) => name.trim())
      .filter((name) => {
        const key = name.toLowerCase();
        if (!name || listed.has(key)) return false;
        listed.add(key);
        return true;
      })
      .slice(0, CUSTOMISATION_LIMITS.items - items.fields.length);
    items.append(
      missing.map((name) => ({ name, removable: true, swaps: [] })),
      { shouldFocus: false },
    );
  }

  // Blank rows would otherwise stop the product from saving while customising
  // is off. Filled rows are kept for when it is turned on again.
  function removeBlankRows() {
    items.replace(
      (getValues("customisation.items") ?? []).filter(
        ({ name, swaps }) => name.trim() !== "" || swaps.length > 0,
      ),
    );
    extras.replace(
      (getValues("customisation.extras") ?? []).filter(
        ({ name }) => name.trim() !== "",
      ),
    );
  }

  return (
    <SectionCard
      title="Customise"
      description="Let customers change this product before they add it to the cart. They can always skip it."
    >
      <div className="space-y-6">
        <Controller
          control={control}
          name="customisable"
          render={({ field }) => (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium">
              <Checkbox
                checked={field.value ?? false}
                onCheckedChange={(checked) => {
                  field.onChange(checked === true);
                  if (checked !== true) removeBlankRows();
                  // Saving checks the options again.
                  clearErrors("customisation");
                }}
              />
              Customers can customise this product
            </label>
          )}
        />
        <FieldError error={errors} id="customise-error" />

        {/* Stays visible with errors, so a problem is never hidden. */}
        {(enabled || errors) && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="customise-colours">
                Colours to choose{" "}
                <span className="text-muted-foreground">(one per line)</span>
              </Label>
              <Controller
                control={control}
                name="customisation.colours"
                render={({ field }) => (
                  <LinesTextarea
                    aria-describedby={describedBy(
                      "customise-colours",
                      errors?.colours,
                      true,
                    )}
                    aria-invalid={Boolean(errors?.colours)}
                    id="customise-colours"
                    onBlur={field.onBlur}
                    onChange={field.onChange}
                    placeholder={"Red\nSky blue\nYellow"}
                    rows={4}
                    value={field.value ?? []}
                  />
                )}
              />
              <p
                className="text-muted-foreground text-xs"
                id="customise-colours-help"
              >
                The customer picks one, or leaves it as shown.
              </p>
              <FieldError
                error={errors?.colours}
                id="customise-colours-error"
              />
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Items inside</h3>
                <div className="flex flex-wrap gap-2">
                  {whatsIncludedText.trim() !== "" && (
                    <Button
                      disabled={
                        busy ||
                        items.fields.length >= CUSTOMISATION_LIMITS.items
                      }
                      onClick={addIncludedItems}
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      Copy from What&apos;s included
                    </Button>
                  )}
                  <Button
                    disabled={
                      busy || items.fields.length >= CUSTOMISATION_LIMITS.items
                    }
                    ref={addItemRef}
                    onClick={() =>
                      items.append({ name: "", removable: true, swaps: [] })
                    }
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    Add item
                  </Button>
                </div>
              </div>
              <p className="text-muted-foreground text-xs">
                List only the items customers may change. Leaving one out or
                swapping it does not change the price.
              </p>
              <FieldError
                error={Array.isArray(errors?.items) ? undefined : errors?.items}
                id="customise-items-error"
              />
              <ul className="space-y-3">
                {items.fields.map((field, index) => {
                  const error = errors?.items?.[index];
                  const path = `customisation.items.${index}` as const;
                  return (
                    <li
                      className="space-y-3 rounded-[8px] border p-3"
                      key={field.id}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor={`customise-item-${index}`}>
                            Item {index + 1}
                          </Label>
                          <AdminInput
                            aria-describedby={describedBy(
                              `customise-item-${index}`,
                              error?.name,
                            )}
                            aria-invalid={Boolean(error?.name)}
                            id={`customise-item-${index}`}
                            placeholder="e.g. Cotton bag"
                            {...register(`${path}.name`)}
                          />
                          <FieldError
                            error={error?.name}
                            id={`customise-item-${index}-error`}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor={`customise-swaps-${index}`}>
                            Can be swapped for{" "}
                            <span className="sr-only">(item {index + 1})</span>{" "}
                            <span className="text-muted-foreground">
                              (one per line, optional)
                            </span>
                          </Label>
                          <Controller
                            control={control}
                            name={`${path}.swaps`}
                            render={({ field: swaps }) => (
                              <LinesTextarea
                                aria-describedby={describedBy(
                                  `customise-swaps-${index}`,
                                  error?.swaps,
                                )}
                                aria-invalid={Boolean(error?.swaps)}
                                id={`customise-swaps-${index}`}
                                onBlur={swaps.onBlur}
                                onChange={swaps.onChange}
                                placeholder={"Gift box\nExtra felt flower"}
                                rows={2}
                                value={swaps.value ?? []}
                              />
                            )}
                          />
                          <FieldError
                            error={error?.swaps}
                            id={`customise-swaps-${index}-error`}
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Controller
                          control={control}
                          name={`${path}.removable`}
                          render={({ field: removable }) => (
                            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                              <Checkbox
                                checked={removable.value}
                                onCheckedChange={(checked) => {
                                  removable.onChange(checked === true);
                                  // The "tick this or add a swap" message.
                                  clearErrors(`${path}.swaps`);
                                }}
                              />
                              Can be removed
                              <span className="sr-only">
                                {" "}
                                (item {index + 1})
                              </span>
                            </label>
                          )}
                        />
                        <Button
                          aria-label={`Delete item ${index + 1}`}
                          disabled={busy}
                          onClick={() => {
                            items.remove(index);
                            addItemRef.current?.focus();
                          }}
                          size="sm"
                          type="button"
                          variant="destructive"
                        >
                          Delete
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Extras to add</h3>
                <Button
                  disabled={
                    busy || extras.fields.length >= CUSTOMISATION_LIMITS.extras
                  }
                  ref={addExtraRef}
                  onClick={() => extras.append({ name: "", price: 0 })}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  Add extra
                </Button>
              </div>
              <p className="text-muted-foreground text-xs">
                Each extra adds its price to every piece ordered. Use 0 for a
                free extra.
              </p>
              <FieldError
                error={
                  Array.isArray(errors?.extras) ? undefined : errors?.extras
                }
                id="customise-extras-error"
              />
              <ul className="space-y-3">
                {extras.fields.map((field, index) => {
                  const error = errors?.extras?.[index];
                  const path = `customisation.extras.${index}` as const;
                  return (
                    <li
                      className="grid gap-3 rounded-[8px] border p-3 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-start"
                      key={field.id}
                    >
                      <div className="space-y-1.5">
                        <Label htmlFor={`customise-extra-${index}`}>
                          Extra {index + 1}
                        </Label>
                        <AdminInput
                          aria-describedby={describedBy(
                            `customise-extra-${index}`,
                            error?.name,
                          )}
                          aria-invalid={Boolean(error?.name)}
                          id={`customise-extra-${index}`}
                          placeholder="e.g. Greeting card"
                          {...register(`${path}.name`)}
                        />
                        <FieldError
                          error={error?.name}
                          id={`customise-extra-${index}-error`}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`customise-extra-price-${index}`}>
                          Price (Rs)
                          <span className="sr-only"> of extra {index + 1}</span>
                        </Label>
                        <AdminInput
                          aria-describedby={describedBy(
                            `customise-extra-price-${index}`,
                            error?.price,
                          )}
                          aria-invalid={Boolean(error?.price)}
                          id={`customise-extra-price-${index}`}
                          inputMode="numeric"
                          min={0}
                          step={1}
                          type="number"
                          {...register(`${path}.price`, {
                            valueAsNumber: true,
                          })}
                        />
                        <FieldError
                          error={error?.price}
                          id={`customise-extra-price-${index}-error`}
                        />
                      </div>
                      <Button
                        aria-label={`Delete extra ${index + 1}`}
                        className="justify-self-end sm:mt-6"
                        disabled={busy}
                        onClick={() => {
                          extras.remove(index);
                          addExtraRef.current?.focus();
                        }}
                        size="sm"
                        type="button"
                        variant="destructive"
                      >
                        Delete
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="customise-note">
                Short note from the customer {optional}
              </Label>
              <AdminInput
                aria-describedby={describedBy(
                  "customise-note",
                  errors?.noteLabel,
                  true,
                )}
                aria-invalid={Boolean(errors?.noteLabel)}
                id="customise-note"
                placeholder="e.g. Name to add"
                {...register("customisation.noteLabel")}
              />
              <p
                className="text-muted-foreground text-xs"
                id="customise-note-help"
              >
                This is the question customers see. Leave it empty for no note.
              </p>
              <FieldError error={errors?.noteLabel} id="customise-note-error" />
            </div>
          </>
        )}
      </div>
    </SectionCard>
  );
}
