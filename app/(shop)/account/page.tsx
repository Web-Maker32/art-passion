import type { Metadata } from "next";
import Link from "next/link";
import {
  CircleCheck,
  LayoutDashboard,
  PackageSearch,
  ShoppingBag,
  UserRound,
} from "lucide-react";
import { cn } from "cn";
import { AccountDetailsForm } from "@/components/account/account-details-form";
import { DeleteAccountForm } from "@/components/account/delete-account-form";
import { FormAlert } from "@/components/account/auth-fields";
import { LogoutButton } from "@/components/account/logout-button";
import { OrderCard } from "@/components/account/order-card";
import { PasswordForm } from "@/components/account/password-form";
import { Container } from "@/components/storefront/container";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { customerSeesAdminLink } from "@/lib/customer-admin-link";
import { getCustomerLoginMethods, requireCustomer } from "@/lib/customer-auth";
import { formatPakistaniMobile } from "@/lib/phone";
import {
  CUSTOMER_ORDER_HISTORY_LIMIT,
  getMyOrders,
} from "@/lib/queries/customer-orders";

export const metadata: Metadata = {
  title: "My account",
  robots: { index: false, follow: false },
};

export const instant = false;

type Tab = "orders" | "details";

const tabs: Array<{ id: Tab; label: string; icon: typeof ShoppingBag }> = [
  { id: "orders", label: "Orders", icon: ShoppingBag },
  { id: "details", label: "Details", icon: UserRound },
];

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[]; notice?: string | string[] }>;
}) {
  const { tab: tabParam, notice: noticeParam } = await searchParams;
  const tab: Tab = tabParam === "details" ? "details" : "orders";
  const customer = await requireCustomer(
    tab === "details" ? "/account?tab=details" : "/account",
  );
  const orders = tab === "orders" ? await getMyOrders() : [];
  const loginMethods =
    tab === "details" ? await getCustomerLoginMethods(customer.id) : null;
  const googleLinkedNotice = tab === "details" && noticeParam === "google-linked";
  const firstName = customer.name.trim().split(/\s+/)[0] || customer.name;
  const showAdminLink = await customerSeesAdminLink(customer.id, customer.email);

  return (
    <Container className="py-8 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-gold-text text-sm font-semibold tracking-wide uppercase">
              My account
            </p>
            <h1 className="font-heading text-h1 mt-2 font-bold text-balance [overflow-wrap:anywhere]">
              Hello, {firstName}
            </h1>
            <p className="text-muted-foreground mt-2 [overflow-wrap:anywhere]">
              Signed in as {customer.email}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {showAdminLink ? (
              // A shortcut only: /admin still asks for the admin login.
              <Link
                className="bg-brand text-brand-foreground ring-gold/60 hover-fine:hover:bg-brand-hover focus-visible:outline-ring duration-interaction press inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold ring-1 transition-colors ring-inset focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none"
                href="/admin"
              >
                <LayoutDashboard aria-hidden="true" className="text-gold-light size-4" />
                Go to admin
              </Link>
            ) : null}
            <LogoutButton />
          </div>
        </div>

        <nav
          aria-label="Account sections"
          className="bg-muted/60 border-silver mt-8 inline-flex w-full rounded-xl border p-1 sm:w-auto"
        >
          {tabs.map(({ id, label, icon: Icon }) => {
            const active = id === tab;
            return (
              <Link
                aria-current={active ? "page" : undefined}
                className={cn(
                  "focus-visible:outline-ring inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 sm:flex-none motion-reduce:transition-none",
                  active
                    ? "bg-card text-foreground shadow-soft dark:bg-gold-light dark:text-header-teal"
                    : "text-muted-foreground hover-fine:hover:text-foreground",
                )}
                href={id === "orders" ? "/account" : "/account?tab=details"}
                key={id}
                scroll={false}
              >
                <Icon aria-hidden="true" className="size-4" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-6">
          {tab === "orders" ? (
            <section aria-labelledby="orders-heading">
              <h2 className="sr-only" id="orders-heading">
                Your orders
              </h2>
              {orders.length === 0 ? (
                <Card className="ring-border items-center rounded-2xl px-6 py-10 text-center">
                  <span
                    aria-hidden="true"
                    className="bg-gold/20 text-gold-text dark:text-gold-light inline-flex size-14 items-center justify-center rounded-2xl"
                  >
                    <ShoppingBag className="size-6" />
                  </span>
                  <div>
                    <p className="font-heading text-xl font-semibold">
                      No orders yet
                    </p>
                    <p className="text-muted-foreground mx-auto mt-2 max-w-sm text-sm leading-6">
                      When you order while logged in, your orders and their
                      status will show up here.
                    </p>
                  </div>
                  <Button
                    className="focus-visible:outline-ring focus-visible:outline-2 focus-visible:outline-offset-2"
                    nativeButton={false}
                    render={<Link href="/products" />}
                    size="lg"
                  >
                    Start shopping
                  </Button>
                </Card>
              ) : (
                <ul className="space-y-3">
                  {orders.map((order) => (
                    <li key={order.orderNumber}>
                      <OrderCard order={order} />
                    </li>
                  ))}
                </ul>
              )}
              {orders.length >= CUSTOMER_ORDER_HISTORY_LIMIT ? (
                <p className="text-muted-foreground mt-4 text-sm">
                  Showing your {CUSTOMER_ORDER_HISTORY_LIMIT} most recent orders.
                </p>
              ) : null}
              <p className="text-muted-foreground mt-6 flex items-start gap-2 text-sm leading-6">
                <PackageSearch
                  aria-hidden="true"
                  className="text-gold-text dark:text-gold-light mt-0.5 size-4 shrink-0"
                />
                <span>
                  Orders placed as a guest are not listed here. Check them on{" "}
                  <Link
                    className="text-foreground hover-fine:hover:underline focus-visible:outline-ring rounded-sm font-medium underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
                    href="/track-order"
                  >
                    Track order
                  </Link>
                  .
                </span>
              </p>
            </section>
          ) : (
            <section aria-labelledby="details-heading">
              {googleLinkedNotice ? (
                <div className="mb-6">
                  <FormAlert tone="success">
                    Your Google account is now linked. To keep your account
                    safe we removed the old password, because we had not
                    checked that this email was yours. Set a new one below if
                    you also want to log in with your email.
                  </FormAlert>
                </div>
              ) : null}
              <Card className="ring-border rounded-2xl py-0">
                <CardContent className="p-5 sm:p-7">
                  <h2
                    className="font-heading text-xl font-semibold"
                    id="details-heading"
                  >
                    Your details
                  </h2>
                  <p className="text-muted-foreground mt-1 mb-6 text-sm">
                    We fill these in for you at checkout. You can still change
                    them on each order.
                  </p>
                  <AccountDetailsForm
                    email={customer.email}
                    initial={{
                      name: customer.name,
                      phone: customer.phone
                        ? formatPakistaniMobile(customer.phone)
                        : "",
                      addressLine1: customer.addressLine1 ?? "",
                      city: customer.city ?? "",
                      province: customer.province ?? "",
                      postalCode: customer.postalCode ?? "",
                    }}
                  />
                </CardContent>
              </Card>
              {loginMethods ? (
                <Card className="ring-border mt-6 rounded-2xl py-0" id="password">
                  <CardContent className="p-5 sm:p-7">
                    <h2
                      className="font-heading text-xl font-semibold"
                      id="password-heading"
                    >
                      {loginMethods.hasPassword ? "Password and login" : "Set a password"}
                    </h2>
                    <p className="text-muted-foreground mt-1 mb-6 text-sm">
                      {loginMethods.hasPassword
                        ? "Change the password you use to log in with your email."
                        : "You log in with Google. Set a password if you also want to log in with your email."}
                    </p>
                    {loginMethods.google ? (
                      <p className="border-silver bg-muted/40 mb-6 flex items-center gap-2 rounded-lg border px-3.5 py-3 text-sm">
                        <CircleCheck aria-hidden="true" className="text-success size-4 shrink-0" />
                        <span>Google account connected. You can use Continue with Google to log in.</span>
                      </p>
                    ) : null}
                    <PasswordForm email={customer.email} hasPassword={loginMethods.hasPassword} />
                  </CardContent>
                </Card>
              ) : null}
              {loginMethods ? (
                <Card
                  aria-labelledby="delete-account-heading"
                  className="ring-destructive/30 mt-6 rounded-2xl py-0"
                  id="delete-account"
                  role="region"
                >
                  <CardContent className="p-5 sm:p-7">
                    <h2
                      className="font-heading text-destructive text-xl font-semibold"
                      id="delete-account-heading"
                    >
                      Delete my account
                    </h2>
                    <p className="text-muted-foreground mt-1 mb-4 text-sm">
                      You can still shop as a guest afterwards.
                    </p>
                    <DeleteAccountForm email={customer.email} hasPassword={loginMethods.hasPassword} />
                  </CardContent>
                </Card>
              ) : null}
            </section>
          )}
        </div>
      </div>
    </Container>
  );
}
