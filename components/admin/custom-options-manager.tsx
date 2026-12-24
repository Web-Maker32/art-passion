"use client";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  CircleAlert,
  Eye,
  EyeOff,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";
import {
  createAdminCustomOption,
  hideAdminCustomOption,
  moveAdminCustomOption,
  renameAdminCustomOption,
  type AdminCustomOptionActionResult,
} from "@/actions/admin-custom-options";
import { SectionCard } from "@/components/admin/admin-cards";
import { AdminInput } from "@/components/admin/admin-controls";
import { Chip } from "@/components/admin/chip";
import { useUnsavedChangesWarning } from "@/components/admin/use-unsaved-changes";
import { Button } from "@/components/ui/button";
import {
  CUSTOM_OPTION_KINDS,
  customOptionKindText,
  type AdminCustomOption,
  type AdminCustomOptionLists,
  type CustomOptionKind,
} from "@/lib/custom-request-options-schema";
import { CUSTOMISATION_LIMITS } from "@/lib/customisation";

/** One card per list: add, rename, reorder, and hide or show each option. */
export function CustomOptionsManager({
  lists,
}: {
  lists: AdminCustomOptionLists;
}) {
  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      {CUSTOM_OPTION_KINDS.map((kind) => (
        <OptionList key={kind} kind={kind} options={lists[kind]} />
      ))}
    </div>
  );
}

function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p
      className="text-destructive flex items-start gap-1.5 text-sm"
      id={id}
      role="alert"
    >
      <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

function OptionList({
  kind,
  options,
}: {
  kind: CustomOptionKind;
  options: AdminCustomOption[];
}) {
  const text = customOptionKindText[kind];
  const newId = `new-${kind}`;
  const [newName, setNewName] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(
    null,
  );
  const listRef = useRef<HTMLUListElement>(null);
  const renamed = useRef<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const savedName = options.find(({ id }) => id === editing?.id)?.name;
  useUnsavedChangesWarning(
    newName.trim() !== "" ||
      (editing !== null && editing.name.trim() !== savedName),
  );

  // Closing the rename box returns the keyboard to that row's Rename button.
  useEffect(() => {
    if (editing) {
      renamed.current = editing.id;
      return;
    }
    if (!renamed.current) return;
    listRef.current
      ?.querySelector<HTMLElement>(
        `[data-rename="${CSS.escape(renamed.current)}"]`,
      )
      ?.focus();
    renamed.current = null;
  }, [editing]);

  /** Runs one change, then reports success in a toast or calls onError. */
  function save(
    change: () => Promise<AdminCustomOptionActionResult>,
    onDone: () => void = () => {},
    onError: (message: string) => void = (message) => toast.error(message),
  ) {
    startTransition(async () => {
      try {
        const result = await change();
        if (!result.success) {
          onError(result.message);
          return;
        }
        toast.success(result.message);
        onDone();
      } catch {
        onError("The change could not be saved. Check your connection.");
      }
    });
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAddError(null);
    save(
      () => createAdminCustomOption({ kind, name: newName }),
      () => setNewName(""),
      setAddError,
    );
  }

  function rename() {
    if (!editing) return;
    setEditError(null);
    save(
      () => renameAdminCustomOption(editing),
      () => setEditing(null),
      setEditError,
    );
  }

  return (
    <SectionCard title={text.title}>
      {options.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          This list is empty. Customers can still type their own words.
        </p>
      ) : (
        <ul className="divide-y" ref={listRef}>
          {options.map((option, index) => (
            <li
              className="flex flex-wrap items-center justify-between gap-2 py-2"
              key={option.id}
            >
              {editing?.id === option.id ? (
                <form
                  className="flex min-w-0 flex-1 flex-wrap items-start gap-2"
                  method="post"
                  noValidate
                  onSubmit={(event) => {
                    event.preventDefault();
                    rename();
                  }}
                >
                  <div className="min-w-40 flex-1 space-y-1.5">
                    <AdminInput
                      aria-describedby={
                        editError ? `rename-${option.id}-error` : undefined
                      }
                      aria-invalid={Boolean(editError)}
                      aria-label={`New name for ${option.name}`}
                      autoFocus
                      readOnly={isPending}
                      maxLength={CUSTOMISATION_LIMITS.optionName}
                      onChange={(event) => {
                        setEditing({ id: option.id, name: event.target.value });
                        setEditError(null);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Escape" && !isPending)
                          setEditing(null);
                      }}
                      value={editing.name}
                    />
                    {editError && (
                      <FieldError
                        id={`rename-${option.id}-error`}
                        message={editError}
                      />
                    )}
                  </div>
                  <Button disabled={isPending} type="submit">
                    Save
                  </Button>
                  <Button
                    disabled={isPending}
                    onClick={() => setEditing(null)}
                    type="button"
                    variant="outline"
                  >
                    Cancel
                  </Button>
                </form>
              ) : (
                <>
                  <span className="flex min-w-0 flex-1 basis-32 flex-wrap items-center gap-2 text-sm font-medium [overflow-wrap:anywhere]">
                    <span
                      className={
                        option.hidden ? "text-muted-foreground" : undefined
                      }
                    >
                      {option.name}
                    </span>
                    {option.hidden && <Chip tone="neutral">Hidden</Chip>}
                  </span>
                  <span className="flex gap-1">
                    <Button
                      aria-label={`Move ${option.name} up`}
                      disabled={isPending || index === 0}
                      onClick={() =>
                        save(() =>
                          moveAdminCustomOption({
                            id: option.id,
                            direction: "up",
                          }),
                        )
                      }
                      className="data-disabled:cursor-not-allowed data-disabled:opacity-50"
                      focusableWhenDisabled
                      size="icon"
                      type="button"
                      variant="outline"
                    >
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button
                      aria-label={`Move ${option.name} down`}
                      disabled={isPending || index === options.length - 1}
                      onClick={() =>
                        save(() =>
                          moveAdminCustomOption({
                            id: option.id,
                            direction: "down",
                          }),
                        )
                      }
                      className="data-disabled:cursor-not-allowed data-disabled:opacity-50"
                      focusableWhenDisabled
                      size="icon"
                      type="button"
                      variant="outline"
                    >
                      <ArrowDown aria-hidden="true" />
                    </Button>
                    <Button
                      aria-label={`Rename ${option.name}`}
                      data-rename={option.id}
                      disabled={isPending}
                      onClick={() => {
                        setEditing({ id: option.id, name: option.name });
                        setEditError(null);
                      }}
                      className="data-disabled:cursor-not-allowed data-disabled:opacity-50"
                      focusableWhenDisabled
                      size="icon"
                      type="button"
                      variant="outline"
                    >
                      <Pencil aria-hidden="true" />
                    </Button>
                    <Button
                      aria-label={`${option.hidden ? "Show" : "Hide"} ${option.name}`}
                      disabled={isPending}
                      onClick={() =>
                        save(() =>
                          hideAdminCustomOption({
                            id: option.id,
                            hidden: !option.hidden,
                          }),
                        )
                      }
                      className="data-disabled:cursor-not-allowed data-disabled:opacity-50"
                      focusableWhenDisabled
                      size="icon"
                      type="button"
                      variant="outline"
                    >
                      {option.hidden ? (
                        <Eye aria-hidden="true" />
                      ) : (
                        <EyeOff aria-hidden="true" />
                      )}
                    </Button>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <form
        className="mt-4 flex flex-wrap items-end gap-2 border-t pt-4"
        method="post"
        noValidate
        onSubmit={add}
      >
        <div className="min-w-40 flex-1 space-y-1.5">
          <label className="text-[13px] font-medium" htmlFor={newId}>
            Add a {text.one}
          </label>
          <AdminInput
            aria-describedby={addError ? `${newId}-error` : undefined}
            aria-invalid={Boolean(addError)}
            id={newId}
            readOnly={isPending}
            maxLength={CUSTOMISATION_LIMITS.optionName}
            onChange={(event) => {
              setNewName(event.target.value);
              setAddError(null);
            }}
            placeholder={text.example}
            value={newName}
          />
        </div>
        <Button className="min-h-11" disabled={isPending} type="submit">
          Add
        </Button>
        {addError && (
          <div className="basis-full">
            <FieldError id={`${newId}-error`} message={addError} />
          </div>
        )}
      </form>
    </SectionCard>
  );
}
