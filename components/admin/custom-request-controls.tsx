"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import {
  deleteAdminCustomRequest,
  updateCustomRequestStatus,
} from "@/actions/admin-custom-requests";
import type { CustomRequestStatus } from "@/generated/prisma/client";
import { customRequestStatusLabels } from "@/lib/custom-request-display";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const statuses = Object.keys(customRequestStatusLabels) as CustomRequestStatus[];

export function CustomRequestStatusControl({
  id,
  status,
}: {
  id: string;
  status: CustomRequestStatus;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function choose(next: CustomRequestStatus) {
    if (next === status) return;
    startTransition(async () => {
      const result = await updateCustomRequestStatus({ id, status: next });
      if (result.success) {
        toast.success(result.message);
        router.refresh();
      } else {
        toast.error(result.message);
      }
    });
  }

  return (
    <div
      aria-label="Request status"
      className="flex flex-wrap gap-2"
      role="group"
    >
      {statuses.map((value) => (
        <Button
          aria-pressed={value === status}
          disabled={isPending}
          key={value}
          onClick={() => choose(value)}
          type="button"
          variant={value === status ? "default" : "outline"}
        >
          {customRequestStatusLabels[value]}
        </Button>
      ))}
    </div>
  );
}

export function DeleteCustomRequestButton({
  id,
  reference,
}: {
  id: string;
  reference: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [isPending, startTransition] = useTransition();
  const matches = typed.trim().toUpperCase() === reference;

  function remove() {
    startTransition(async () => {
      const result = await deleteAdminCustomRequest({
        id,
        confirmReference: typed,
      });
      if (result.success) {
        toast.success(result.message);
        setOpen(false);
        router.replace("/admin/requests");
        router.refresh();
      } else {
        toast.error(result.message);
      }
    });
  }

  return (
    <>
      <Button
        onClick={() => {
          setTyped("");
          setOpen(true);
        }}
        type="button"
        variant="destructive"
      >
        <Trash2 aria-hidden="true" data-icon="inline-start" />
        Delete request
      </Button>
      <Dialog onOpenChange={setOpen} open={open}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this request?</DialogTitle>
            <DialogDescription>
              This permanently removes the customer&apos;s details and any
              photos they sent from the shop. Copies in your email or WhatsApp
              are not affected.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="confirm-reference">
              Type <span className="font-mono font-semibold">{reference}</span>{" "}
              to confirm
            </Label>
            <Input
              autoComplete="off"
              className="min-h-11"
              id="confirm-reference"
              onChange={(event) => setTyped(event.target.value)}
              value={typed}
            />
          </div>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>
              Keep it
            </DialogClose>
            <Button
              disabled={!matches || isPending}
              onClick={remove}
              type="button"
              variant="destructive"
            >
              {isPending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
