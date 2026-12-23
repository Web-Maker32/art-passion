"use client";

import { useId, useRef } from "react";
import { ChevronDown } from "lucide-react";
import {
  CUSTOMISATION_LIMITS,
  CUSTOMISED_EXCHANGE_NOTICE,
  emptyCustomisationChoices,
  hasCustomisationChoices,
  type CustomisationChoices,
  type CustomisationSetup,
} from "@/lib/customisation";
import { formatPrice, pluralize } from "@/lib/format";

const choiceClass =
  "duration-interaction ease-interaction active:bg-muted/70 hover-fine:hover:border-brand dark:hover-fine:hover:border-gold-light flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border-2 px-3 py-2 text-sm transition-colors [overflow-wrap:anywhere] has-checked:border-brand has-checked:bg-brand/5 dark:has-checked:border-gold-light border-silver";

const fieldClass =
  "border-input bg-background focus-visible:outline-ring min-h-11 w-full min-w-0 rounded-lg border px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2";

/**
 * "Customise (optional)" on the product page. Closed until opened, and every
 * part starts on the standard product, so it can be skipped entirely.
 */
export function ProductCustomiser({
  setup,
  choices,
  onChange,
}: {
  setup: CustomisationSetup;
  choices: CustomisationChoices;
  onChange: (choices: CustomisationChoices) => void;
}) {
  const id = useId();
  const summaryRef = useRef<HTMLElement>(null);
  const count =
    (choices.colour === null ? 0 : 1) +
    choices.items.length +
    choices.extras.length +
    (choices.note.trim() === "" ? 0 : 1);

  function changeItem(name: string, value: string) {
    const others = choices.items.filter((item) => item.name !== name);
    onChange({
      ...choices,
      items:
        value === "keep"
          ? others
          : [
              ...others,
              // "swap:" keeps a swap named "keep" or "remove" unambiguous.
              { name, swap: value === "remove" ? null : value.slice(5) },
            ],
    });
  }

  return (
    <details className="group border-silver rounded-xl border">
      <summary
        ref={summaryRef}
        className="focus-visible:outline-ring flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden"
      >
        <span>
          Customise (optional)
          {count > 0 && (
            <span className="text-muted-foreground ml-2 text-sm font-normal">
              {pluralize(count, "choice")}
            </span>
          )}
        </span>
        <ChevronDown
          aria-hidden="true"
          className="text-muted-foreground motion-safe:duration-interaction size-4 shrink-0 group-open:rotate-180 motion-safe:transition-transform"
        />
      </summary>
      <div className="border-silver space-y-5 border-t p-4">
        {setup.colours.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Colour</legend>
            <div className="flex flex-wrap gap-2">
              {[null, ...setup.colours].map((colour) => (
                <label className={choiceClass} key={colour ?? ""}>
                  <input
                    checked={choices.colour === colour}
                    className="accent-brand dark:accent-gold-light size-4 shrink-0"
                    name={`${id}-colour`}
                    onChange={() => onChange({ ...choices, colour })}
                    type="radio"
                  />
                  {colour ?? "As shown"}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {setup.items.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Items inside</legend>
            <div className="space-y-3">
              {setup.items.map((item, index) => {
                const choice = choices.items.find(
                  ({ name }) => name === item.name,
                );
                return (
                  <div key={item.name}>
                    <label
                      className="mb-1 block text-sm [overflow-wrap:anywhere]"
                      htmlFor={`${id}-item-${index}`}
                    >
                      {item.name}
                    </label>
                    <select
                      className={fieldClass}
                      id={`${id}-item-${index}`}
                      onChange={(event) =>
                        changeItem(item.name, event.target.value)
                      }
                      value={
                        !choice
                          ? "keep"
                          : choice.swap === null
                            ? "remove"
                            : `swap:${choice.swap}`
                      }
                    >
                      <option value="keep">Keep it</option>
                      {item.removable && (
                        <option value="remove">Leave it out</option>
                      )}
                      {item.swaps.map((swap) => (
                        <option key={swap} value={`swap:${swap}`}>
                          Swap for {swap}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </fieldset>
        )}

        {setup.extras.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Add extras</legend>
            <div className="grid gap-2">
              {setup.extras.map((extra) => (
                <label className={choiceClass} key={extra.name}>
                  <input
                    checked={choices.extras.includes(extra.name)}
                    className="accent-brand dark:accent-gold-light size-4 shrink-0"
                    onChange={(event) =>
                      onChange({
                        ...choices,
                        extras: event.target.checked
                          ? [...choices.extras, extra.name]
                          : choices.extras.filter(
                              (name) => name !== extra.name,
                            ),
                      })
                    }
                    type="checkbox"
                  />
                  <span className="min-w-0 flex-1">{extra.name}</span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {extra.price > 0 ? `+${formatPrice(extra.price)}` : "Free"}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {setup.noteLabel && (
          <div>
            <label
              className="mb-1 block text-sm font-semibold [overflow-wrap:anywhere]"
              htmlFor={`${id}-note`}
            >
              {setup.noteLabel}
            </label>
            <input
              aria-describedby={`${id}-note-help`}
              autoComplete="off"
              className={fieldClass}
              id={`${id}-note`}
              maxLength={CUSTOMISATION_LIMITS.note}
              onChange={(event) =>
                onChange({ ...choices, note: event.target.value })
              }
              type="text"
              value={choices.note}
            />
            <p
              className="text-muted-foreground mt-1 text-xs"
              id={`${id}-note-help`}
            >
              Up to {CUSTOMISATION_LIMITS.note} characters. Please check the
              spelling: we make it exactly as written.
            </p>
          </div>
        )}

        <p className="bg-muted rounded-lg px-3 py-2 text-sm">
          {CUSTOMISED_EXCHANGE_NOTICE}
        </p>

        {hasCustomisationChoices(choices) && (
          <button
            className="text-brand dark:text-gold-light focus-visible:outline-ring min-h-11 rounded-sm text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
            onClick={() => {
              onChange(emptyCustomisationChoices());
              // This button disappears, so keep keyboard focus nearby.
              summaryRef.current?.focus();
            }}
            type="button"
          >
            Clear my choices
          </button>
        )}
      </div>
    </details>
  );
}
