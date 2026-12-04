"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  ChevronRight,
  CircleUserRound,
  ExternalLink,
  LogOut,
  Menu,
  MessageSquareText,
  Plus,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import { cn } from "cn";
import { adminLogout } from "@/actions/admin-login";
import { adminBreadcrumbs, badgeText } from "@/components/admin/admin-nav";
import {
  AdminSidebarNav,
  CountBadge,
  useSidebarCollapsed,
  type AdminCounts,
} from "@/components/admin/admin-sidebar";
import { AdminThemeToggle } from "@/components/admin/admin-theme-toggle";
import {
  OverflowMenu,
  overflowMenuItemClass,
} from "@/components/admin/overflow-menu";
import { adminControlClass } from "@/components/admin/admin-controls";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const iconButtonClass =
  "text-muted-foreground hover-fine:hover:bg-muted hover-fine:hover:text-foreground relative inline-flex size-10 shrink-0 items-center justify-center rounded-[8px] transition-colors motion-reduce:transition-none";

export function AdminBreadcrumbs({ pathname }: { pathname: string }) {
  const crumbs = adminBreadcrumbs(pathname);
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="text-muted-foreground flex min-w-0 items-center gap-1 text-[13px]">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li
              className={cn(
                "flex min-w-0 items-center gap-1",
                // On phones only the current page is shown, so nothing wraps.
                !last && "hidden sm:flex",
              )}
              key={`${crumb.label}-${index}`}
            >
              {crumb.href && !last ? (
                <Link
                  className="hover-fine:hover:text-foreground inline-flex min-h-10 items-center rounded-sm transition-colors"
                  href={crumb.href}
                >
                  {crumb.label}
                </Link>
              ) : (
                <span
                  aria-current="page"
                  className="text-foreground truncate font-semibold"
                >
                  {crumb.label}
                </span>
              )}
              {!last && (
                <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * Searches the orders list (order number, name or phone) with the same GET
 * filter the orders page already uses. On phones it is an icon that opens
 * a full-width field.
 */
export function HeaderOrderSearch({ maxLength }: { maxLength: number }) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <button
        aria-controls="admin-header-search"
        aria-expanded={open}
        aria-label="Search orders"
        className={cn(iconButtonClass, "md:hidden", open && "hidden")}
        onClick={() => {
          setOpen(true);
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
        type="button"
      >
        <Search aria-hidden="true" className="size-5" />
      </button>
      <form
        action="/admin/orders"
        className={cn(
          "items-center gap-2",
          open
            ? "bg-card absolute inset-x-0 top-0 z-10 flex h-full px-3 md:static md:px-0"
            : "hidden md:flex",
        )}
        id="admin-header-search"
        method="get"
        role="search"
      >
        <label className="sr-only" htmlFor="admin-header-search-input">
          Search orders by order number, name or phone
        </label>
        <span className="relative block w-full md:w-64">
          <Search
            aria-hidden="true"
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <input
            autoComplete="off"
            className={cn(adminControlClass, "h-10 pl-9 sm:h-10")}
            id="admin-header-search-input"
            maxLength={maxLength}
            name="search"
            onKeyDown={(event) => {
              if (event.key === "Escape" && open) setOpen(false);
            }}
            placeholder="Order no., name or phone"
            ref={inputRef}
            type="search"
          />
        </span>
        {open && (
          <button
            aria-label="Close search"
            className={cn(iconButtonClass, "md:hidden")}
            onClick={() => setOpen(false)}
            type="button"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        )}
      </form>
    </>
  );
}

export function NotificationsMenu({ counts }: { counts: AdminCounts }) {
  const total = counts.pendingOrders + counts.newRequests;
  const label =
    total > 0
      ? `Notifications: ${counts.pendingOrders} pending orders, ${counts.newRequests} new requests`
      : "Notifications: nothing waiting";
  return (
    <OverflowMenu
      label={label}
      menuClassName="w-64"
      trigger={
        <>
          <Bell aria-hidden="true" className="size-5" />
          {total > 0 && (
            <span
              aria-hidden="true"
              className="bg-gold text-accent-foreground absolute -top-0.5 -right-0.5 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums"
            >
              {badgeText(total)}
            </span>
          )}
        </>
      }
      triggerClassName="relative size-10 sm:size-10"
    >
      <Link
        className={overflowMenuItemClass}
        href="/admin/orders?status=PENDING"
        role="menuitem"
      >
        <ShoppingBag aria-hidden="true" />
        <span className="flex-1">Pending orders</span>
        <span className="font-semibold tabular-nums">{counts.pendingOrders}</span>
      </Link>
      <Link
        className={overflowMenuItemClass}
        href="/admin/requests?status=NEW"
        role="menuitem"
      >
        <MessageSquareText aria-hidden="true" />
        <span className="flex-1">New custom requests</span>
        <span className="font-semibold tabular-nums">{counts.newRequests}</span>
      </Link>
    </OverflowMenu>
  );
}

export function AccountMenu() {
  return (
    <OverflowMenu
      label="Account"
      trigger={<CircleUserRound aria-hidden="true" className="size-5" />}
      triggerClassName="size-10 sm:size-10"
    >
      <p className="text-muted-foreground px-3 pt-2 pb-1 text-xs">
        Signed in as the owner
      </p>
      <a
        className={overflowMenuItemClass}
        href="/"
        rel="noopener noreferrer"
        role="menuitem"
        target="_blank"
      >
        <ExternalLink aria-hidden="true" />
        View store
      </a>
      <form action={adminLogout}>
        <button className={overflowMenuItemClass} role="menuitem" type="submit">
          <LogOut aria-hidden="true" />
          Log out
        </button>
      </form>
    </OverflowMenu>
  );
}

export function AdminHeader({
  pendingCount,
  newRequestCount = 0,
  searchMaxLength = 64,
}: {
  pendingCount: number;
  newRequestCount?: number;
  searchMaxLength?: number;
}) {
  const pathname = usePathname();
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const counts: AdminCounts = {
    pendingOrders: pendingCount,
    newRequests: newRequestCount,
  };

  return (
    <>
      <aside
        aria-label="Sidebar"
        className="admin-sidebar border-border bg-card scrollbar-brand fixed inset-y-0 left-0 z-30 hidden w-[var(--admin-sidebar-width)] overflow-x-hidden overflow-y-auto border-r transition-[width] duration-200 motion-reduce:transition-none lg:block"
      >
        <AdminSidebarNav
          collapsed={collapsed}
          counts={counts}
          onToggleCollapsed={toggleCollapsed}
        />
      </aside>
      <header className="border-border/80 bg-card/95 supports-[backdrop-filter]:bg-card/85 sticky top-0 z-20 border-b backdrop-blur">
        <div className="relative flex min-h-16 items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <div className="lg:hidden">
              <Sheet onOpenChange={setDrawerOpen} open={drawerOpen}>
                <SheetTrigger
                  render={
                    <Button
                      aria-label="Open admin navigation"
                      size="icon"
                      variant="outline"
                    />
                  }
                >
                  <Menu aria-hidden="true" />
                  {pendingCount + newRequestCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="bg-gold absolute top-1 right-1 size-2 rounded-full"
                    />
                  )}
                </SheetTrigger>
                <SheetContent className="w-[min(86vw,20rem)] p-0" side="left">
                  <SheetHeader className="sr-only">
                    <SheetTitle>Admin navigation</SheetTitle>
                  </SheetHeader>
                  <div className="admin-drawer scrollbar-brand min-h-0 flex-1 overflow-y-auto">
                    <AdminSidebarNav
                      counts={counts}
                      mobile
                      onNavigate={() => setDrawerOpen(false)}
                    />
                  </div>
                </SheetContent>
              </Sheet>
            </div>
            <AdminBreadcrumbs pathname={pathname} />
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <HeaderOrderSearch maxLength={searchMaxLength} />
            <Link
              aria-label="New product"
              className={buttonVariants({
                className: "hidden h-10 sm:inline-flex",
                size: "sm",
              })}
              href="/admin/products/new"
            >
              <Plus aria-hidden="true" data-icon="inline-start" />
              New product
            </Link>
            <Link
              aria-label="New product"
              className={cn(iconButtonClass, "sm:hidden")}
              href="/admin/products/new"
            >
              <Plus aria-hidden="true" className="size-5" />
            </Link>
            <NotificationsMenu counts={counts} />
            <AdminThemeToggle className="size-10" />
            <AccountMenu />
          </div>
        </div>
      </header>
    </>
  );
}

export { CountBadge };
