"use client";

import { useTransition } from "react";
import { Loader2, LogOut } from "lucide-react";
import { logOut } from "@/actions/customer-auth";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      className="focus-visible:outline-ring focus-visible:outline-2 focus-visible:outline-offset-2"
      disabled={pending}
      onClick={() => startTransition(() => logOut())}
      variant="outline"
    >
      {pending ? (
        <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
      ) : (
        <LogOut aria-hidden="true" />
      )}
      {pending ? "Logging out…" : "Log out"}
    </Button>
  );
}
