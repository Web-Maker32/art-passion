"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { deleteCustomerAccount } from "@/actions/customer-account";
import {
  FormAlert,
  PasswordField,
  waitMessage,
} from "@/components/account/auth-fields";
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
import { DELETE_ACCOUNT_CONFIRMATION } from "@/lib/customer-schema";

const focusRing =
  "focus-visible:outline-ring focus-visible:outline-2 focus-visible:outline-offset-2";

/**
 * "Delete my account" with a confirm step. Customers with a password
 * re-enter it; Google-only customers confirm in the dialog. On success the
 * server logs them out and redirects to /account-deleted.
 */
export function DeleteAccountForm({
  hasPassword,
  email,
}: {
  hasPassword: boolean;
  email: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [status, setStatus] = useState<
    { tone: "error" | "warning"; message: string } | null
  >(null);

  function onOpenChange(next: boolean) {
    if (pending) return;
    setOpen(next);
    if (!next) {
      setPassword("");
      setPasswordError(undefined);
      setStatus(null);
    }
  }

  function confirmDelete(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (hasPassword && !password) {
      setPasswordError("Enter your password.");
      return;
    }
    setPasswordError(undefined);
    setStatus(null);
    startTransition(async () => {
      // Resolves only when the account was not deleted; success redirects.
      const result = await deleteCustomerAccount({
        confirm: DELETE_ACCOUNT_CONFIRMATION,
        password: hasPassword ? password : "",
      });
      if (result.loggedOut) {
        router.push("/login?next=%2Faccount%3Ftab%3Ddetails");
        return;
      }
      if (result.retryAfterSeconds) {
        setStatus({ tone: "warning", message: waitMessage(result.retryAfterSeconds) });
        return;
      }
      if (result.fieldErrors?.password) {
        setPasswordError(result.fieldErrors.password);
        return;
      }
      setStatus({ tone: "error", message: result.message });
    });
  }

  return (
    <>
      <ul className="text-muted-foreground mb-6 list-disc space-y-1.5 pl-5 text-sm leading-6">
        <li>Your saved details, your password and any Google link are deleted.</li>
        <li>You are logged out everywhere and cannot undo this.</li>
        <li>
          We keep your order records for 6 months, as our privacy policy
          explains. They are no longer linked to an account.
        </li>
      </ul>
      <Button
        className={focusRing}
        onClick={() => setOpen(true)}
        type="button"
        variant="destructive"
      >
        <Trash2 aria-hidden="true" />
        Delete my account
      </Button>

      <Dialog onOpenChange={onOpenChange} open={open}>
        <DialogContent className="sm:max-w-md" showCloseButton={!pending}>
          <form aria-busy={pending} noValidate onSubmit={confirmDelete}>
            <DialogHeader>
              <DialogTitle>Delete your account?</DialogTitle>
              <DialogDescription>
                This permanently deletes the account for {email}. Your order
                records are kept for 6 months. This cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-5 space-y-4">
              {hasPassword ? (
                <>
                  {/* Lets password managers fill the right account. */}
                  <input autoComplete="username" hidden readOnly type="email" value={email} />
                  <PasswordField
                    autoComplete="current-password"
                    error={passwordError}
                    id="delete-account-password"
                    label="Enter your password to confirm"
                    onChange={(event) => setPassword(event.target.value)}
                    value={password}
                  />
                </>
              ) : (
                <p className="text-sm leading-6">
                  You log in with Google, so no password is needed. Choose
                  Delete my account to confirm.
                </p>
              )}
              {status ? <FormAlert tone={status.tone}>{status.message}</FormAlert> : null}
            </div>
            <DialogFooter className="mt-6">
              <DialogClose
                render={<Button className={focusRing} disabled={pending} type="button" variant="outline" />}
              >
                Keep my account
              </DialogClose>
              <Button
                className={focusRing}
                disabled={pending}
                type="submit"
                variant="destructive"
              >
                {pending ? (
                  <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
                ) : (
                  <Trash2 aria-hidden="true" />
                )}
                {pending ? "Deleting…" : "Delete my account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
