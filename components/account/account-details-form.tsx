"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { saveCustomerDetails } from "@/actions/customer-account";
import {
  AuthField,
  FormAlert,
  SubmitButton,
} from "@/components/account/auth-fields";
import {
  customerDetailsSchema,
  type CustomerDetailsData,
  type CustomerDetailsInput,
} from "@/lib/customer-schema";

export function AccountDetailsForm({
  email,
  initial,
}: {
  email: string;
  initial: CustomerDetailsInput;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<
    { tone: "success" | "error"; message: string } | null
  >(null);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isDirty },
  } = useForm<CustomerDetailsInput, unknown, CustomerDetailsData>({
    mode: "onTouched",
    resolver: zodResolver(customerDetailsSchema),
    defaultValues: initial,
  });

  const submit = handleSubmit((values) => {
    setStatus(null);
    startTransition(async () => {
      const result = await saveCustomerDetails(values);
      if (result.success) {
        reset(values);
        setStatus({ tone: "success", message: "Your details are saved. Checkout will use them next time." });
        router.refresh();
        return;
      }
      if (result.loggedOut) {
        router.push("/login?next=%2Faccount%3Ftab%3Ddetails");
        return;
      }
      for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
        setError(field as keyof CustomerDetailsInput, { message });
      }
      setStatus({ tone: "error", message: result.message });
    });
  });

  return (
    <form aria-busy={pending} className="space-y-5" method="post" noValidate onSubmit={submit}>
      <div className="grid gap-5 sm:grid-cols-2">
        <AuthField
          autoComplete="name"
          error={errors.name?.message}
          id="details-name"
          label="Name"
          defaultValue={initial.name}
          {...register("name")}
        />
        <AuthField
          autoComplete="tel"
          error={errors.phone?.message}
          id="details-phone"
          inputMode="tel"
          label="Mobile number"
          placeholder="03XX XXXXXXX"
          defaultValue={initial.phone}
          {...register("phone")}
        />
        <div className="space-y-2 sm:col-span-2">
          <p className="text-sm font-medium">Email</p>
          <p className="border-silver bg-muted/40 text-muted-foreground flex min-h-12 items-center rounded-lg border px-3.5 [overflow-wrap:anywhere]">
            {email}
          </p>
          <p className="text-muted-foreground text-xs">
            Your login email. Message us if you need to change it.
          </p>
        </div>
        <div className="sm:col-span-2">
          <AuthField
            autoComplete="street-address"
            error={errors.addressLine1?.message}
            id="details-address"
            label="Delivery address"
            defaultValue={initial.addressLine1}
            {...register("addressLine1")}
          />
        </div>
        <AuthField
          autoComplete="address-level2"
          error={errors.city?.message}
          id="details-city"
          label="City"
          defaultValue={initial.city}
          {...register("city")}
        />
        <AuthField
          autoComplete="address-level1"
          error={errors.province?.message}
          id="details-province"
          label="Province"
          defaultValue={initial.province}
          {...register("province")}
        />
        <AuthField
          autoComplete="postal-code"
          error={errors.postalCode?.message}
          id="details-postal"
          label="Postal code (optional)"
          defaultValue={initial.postalCode}
          {...register("postalCode")}
        />
      </div>
      {status ? <FormAlert tone={status.tone}>{status.message}</FormAlert> : null}
      <div className="sm:max-w-56">
        <SubmitButton disabled={!isDirty} pending={pending} pendingLabel="Saving…">
          Save details
        </SubmitButton>
      </div>
    </form>
  );
}
