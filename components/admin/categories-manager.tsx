"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { CircleAlert, FolderOpen, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createAdminCategory,
  deleteAdminCategory,
  renameAdminCategory,
} from "@/actions/admin-categories";
import {
  createCategorySchema,
  type AdminCategoryRow,
} from "@/lib/admin-category-schema";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AdminInput } from "@/components/admin/admin-controls";
import { useUnsavedChangesWarning } from "@/components/admin/use-unsaved-changes";
import { TableCard } from "@/components/admin/admin-cards";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

/** The first problem with a name, checked the same way the server does. */
function nameProblem(name: string): string | null {
  const parsed = createCategorySchema.safeParse({ name });
  return parsed.success ? null : (parsed.error.issues[0]?.message ?? null);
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

function productCountLabel(count: number): string {
  return count === 1 ? "1 product" : `${count} products`;
}

/**
 * Admin category manager: create, rename inline, and delete a category no
 * product uses. Errors show next to the field they are about, not only in a
 * toast. Renaming keeps the slug stable (handled server-side).
 */
export function CategoriesManager({
  categories,
}: {
  categories: AdminCategoryRow[];
}) {
  const [newName, setNewName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<AdminCategoryRow | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const editingOriginal =
    categories.find((category) => category.id === editingId)?.name ?? "";
  // A typed new name, or a rename in progress, counts as unsaved work.
  useUnsavedChangesWarning(
    newName.trim() !== "" ||
      (editingId !== null && editName.trim() !== editingOriginal.trim()),
  );
  const [isPending, startTransition] = useTransition();

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = nameProblem(newName);
    if (problem) {
      setCreateError(problem);
      return;
    }
    setCreateError(null);
    startTransition(async () => {
      const result = await createAdminCategory({ name: newName.trim() });
      if (result.success) {
        toast.success(result.message);
        setNewName("");
      } else {
        setCreateError(result.message);
      }
    });
  }

  function startRename(category: AdminCategoryRow) {
    setEditingId(category.id);
    setEditName(category.name);
    setRenameError(null);
  }

  function cancelRename() {
    setEditingId(null);
    setEditName("");
    setRenameError(null);
  }

  function commitRename(id: string) {
    const problem = nameProblem(editName);
    if (problem) {
      setRenameError(problem);
      return;
    }
    setRenameError(null);
    startTransition(async () => {
      const result = await renameAdminCategory({ id, name: editName.trim() });
      if (result.success) {
        toast.success(result.message);
        cancelRename();
      } else {
        setRenameError(result.message);
      }
    });
  }

  function openDelete(category: AdminCategoryRow) {
    setDeleteError(null);
    setDeleting(category);
  }

  function confirmDelete() {
    if (!deleting) return;
    const { id } = deleting;
    startTransition(async () => {
      const result = await deleteAdminCategory({ id });
      if (result.success) {
        toast.success(result.message);
        setDeleting(null);
      } else {
        setDeleteError(result.message);
      }
    });
  }

  return (
    <div className="space-y-6">
      <form
        className="bg-card flex flex-col gap-3 rounded-[12px] border p-4 sm:flex-row sm:items-start"
        method="post"
        noValidate
        onSubmit={handleCreate}
      >
        <div className="flex flex-1 flex-col gap-1.5">
          <label
            className="text-[13px] font-medium"
            htmlFor="new-category-name"
          >
            New category
          </label>
          <AdminInput
            aria-describedby={createError ? "new-category-error" : undefined}
            aria-invalid={Boolean(createError)}
            disabled={isPending}
            id="new-category-name"
            maxLength={60}
            onChange={(event) => {
              setNewName(event.target.value);
              if (createError) setCreateError(null);
            }}
            placeholder="e.g. Wall art"
            value={newName}
          />
          {createError && (
            <FieldError id="new-category-error" message={createError} />
          )}
        </div>
        <Button className="min-h-11 sm:mt-[1.6rem]" disabled={isPending} type="submit">
          {isPending && !editingId && !deleting ? "Adding…" : "Add category"}
        </Button>
      </form>

      {categories.length === 0 ? (
        <TableCard>
          <AdminEmptyState
            description="Add your first category using the form above."
            icon={FolderOpen}
            title="No categories yet"
          />
        </TableCard>
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="hidden sm:table-cell">Slug</TableHead>
                <TableHead className="text-right">Products</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.map((category) => {
                const isEditing = editingId === category.id;
                return (
                  <TableRow key={category.id}>
                    <TableCell className="max-w-56 align-top">
                      {isEditing ? (
                        <div className="space-y-1.5">
                          <AdminInput
                            aria-describedby={
                              renameError ? `rename-${category.id}-error` : undefined
                            }
                            aria-invalid={Boolean(renameError)}
                            aria-label={`New name for ${category.name}`}
                            autoFocus
                            disabled={isPending}
                            maxLength={60}
                            onChange={(event) => {
                              setEditName(event.target.value);
                              if (renameError) setRenameError(null);
                            }}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                commitRename(category.id);
                              } else if (event.key === "Escape") {
                                cancelRename();
                              }
                            }}
                            value={editName}
                          />
                          {renameError && (
                            <FieldError
                              id={`rename-${category.id}-error`}
                              message={renameError}
                            />
                          )}
                        </div>
                      ) : (
                        <div className="min-w-0">
                          <p className="truncate font-semibold">
                            {category.name}
                          </p>
                          <p className="text-muted-foreground truncate font-mono text-xs sm:hidden">
                            /{category.slug}
                          </p>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden align-top font-mono text-xs sm:table-cell">
                      /{category.slug}
                    </TableCell>
                    <TableCell className="text-right align-top">
                      <Link
                        aria-label={`${productCountLabel(category.productCount)} in ${category.name}`}
                        className="text-foreground hover-fine:hover:underline tabular-nums underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                        href={`/admin/products?category=${category.id}`}
                      >
                        {productCountLabel(category.productCount)}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right align-top">
                      {isEditing ? (
                        <div className="flex justify-end gap-2">
                          <Button
                            disabled={isPending}
                            onClick={() => commitRename(category.id)}
                            size="sm"
                            type="button"
                          >
                            {isPending ? "Saving…" : "Save"}
                          </Button>
                          <Button
                            disabled={isPending}
                            onClick={cancelRename}
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <div className="flex justify-end gap-2">
                          <Button
                            aria-label={`Rename ${category.name}`}
                            disabled={isPending}
                            onClick={() => startRename(category)}
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            <Pencil aria-hidden="true" data-icon="inline-start" />
                            <span aria-hidden="true">Rename</span>
                          </Button>
                          <Button
                            aria-label={`Delete ${category.name}`}
                            disabled={isPending}
                            onClick={() => openDelete(category)}
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            <Trash2 aria-hidden="true" className="text-destructive" />
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableCard>
      )}

      <Dialog
        onOpenChange={(open) => {
          if (!open && !isPending) setDeleting(null);
        }}
        open={deleting !== null}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {deleting?.name}?</DialogTitle>
            <DialogDescription>
              {deleting && deleting.productCount > 0
                ? `${productCountLabel(deleting.productCount)} still ${deleting.productCount === 1 ? "uses" : "use"} this category. Move ${deleting.productCount === 1 ? "it" : "them"} to another category first, then delete it.`
                : "It will disappear from the shop menu. This cannot be undone."}
            </DialogDescription>
          </DialogHeader>
          {deleteError && (
            <FieldError id="delete-category-error" message={deleteError} />
          )}
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>
              Keep it
            </DialogClose>
            <Button
              disabled={isPending || (deleting?.productCount ?? 0) > 0}
              onClick={confirmDelete}
              type="button"
              variant="destructive"
            >
              {isPending ? "Deleting…" : "Delete category"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
