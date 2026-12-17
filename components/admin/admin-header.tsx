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
  Moon,
  Plus,
  Search,
  ShoppingBag,
  Sun,
  X,
} from "lucide-react";
import { useTheme } from "next-themes";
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
import { pluralize } from "@/lib/format";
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
                  className="hover-fine:hover:text-foreground inline-flex min-h-10 min-w-0 items-center rounded-sm transition-colors"
                  href={crumb.href}
                >
                  <span className="truncate">{crumb.label}</span>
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
                <ChevronRight
                  aria-hidden="true"
                  className="size-3.5 shrink-0"
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * The phone-only search button. It sits beside the menu button, as its own
 * bordered button, and opens the full-width order search field.
 */
export function HeaderSearchButton({
  open,
  onOpen,
}: {
  open: boolean;
  onOpen: () => void;
}) {
  return (
    <Button
      aria-controls="admin-header-search"
      aria-expanded={open}
      aria-label="Search orders"
      className={cn("size-10 lg:hidden", open && "hidden")}
      onClick={onOpen}
      size="icon"
      type="button"
      variant="outline"
    >
      <Search aria-hidden="true" className="size-5" />
    </Button>
  );
}

/**
 * Searches the orders list (order number, name or phone) with the same GET
 * filter the orders page already uses. On phones it is hidden until
 * HeaderSearchButton opens it as a full-width field over the header.
 */
export function HeaderOrderSearch({
  maxLength,
  open,
  onClose,
  inputRef,
}: {
  maxLength: number;
  open: boolean;
  onClose: () => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
}) {
  return (
    <form
      action="/admin/orders"
      className={cn(
        "items-center gap-2",
        open
          ? "bg-card absolute inset-x-0 top-0 z-10 flex h-full px-3 lg:static lg:px-0"
          : "hidden lg:flex",
      )}
      id="admin-header-search"
      method="get"
      role="search"
    >
      <label className="sr-only" htmlFor="admin-header-search-input">
        Search orders by order number, name or phone
      </label>
      <span className="relative block w-full lg:w-64">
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
            if (event.key === "Escape" && open) onClose();
          }}
          placeholder="Order no., name or phone"
          ref={inputRef}
          type="search"
        />
      </span>
      {open && (
        <button
          aria-label="Close search"
          className={cn(iconButtonClass, "lg:hidden")}
          onClick={onClose}
          type="button"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      )}
    </form>
  );
}

export function NotificationsMenu({ counts }: { counts: AdminCounts }) {
  const total = counts.pendingOrders + counts.newRequests;
  const label =
    total > 0
      ? `Notifications: ${pluralize(counts.pendingOrders, "pending order")}, ${pluralize(counts.newRequests, "new request")}`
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
        <span className="font-semibold tabular-nums">
          {counts.pendingOrders}
        </span>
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
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <OverflowMenu
      label="Account"
      trigger={<CircleUserRound aria-hidden="true" className="size-5" />}
      triggerClassName="size-10 sm:size-10"
    >
      <p className="text-muted-foreground px-3 pt-2 pb-1 text-xs">
        Signed in as the owner
      </p>
      {/* On phones the header has no room for the theme toggle, so it lives here. */}
      <button
        className={cn(overflowMenuItemClass, "sm:hidden")}
        onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        role="menuitem"
        type="button"
      >
        <Sun aria-hidden="true" className="hidden dark:block" />
        <Moon aria-hidden="true" className="dark:hidden" />
        Toggle color theme
      </button>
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
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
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
        <div className="relative flex min-h-16 items-center justify-between gap-3 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            {/* Menu and search are two separate 40px buttons with an 8px gap,
                so each keeps its own focus ring on phones. */}
            <div className="lg:hidden">
              <Sheet onOpenChange={setDrawerOpen} open={drawerOpen}>
                <SheetTrigger
                  render={
                    <Button
                      aria-label="Open menu"
                      className="relative size-10"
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
            <HeaderSearchButton
              onOpen={() => {
                setSearchOpen(true);
                requestAnimationFrame(() => searchInputRef.current?.focus());
              }}
              open={searchOpen}
            />
            <AdminBreadcrumbs pathname={pathname} />
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-1.5">
            <HeaderOrderSearch
              inputRef={searchInputRef}
              maxLength={searchMaxLength}
              onClose={() => setSearchOpen(false)}
              open={searchOpen}
            />
            {/* One control: an icon-only "+" on phones, "+ New product" from 640px. */}
            <Link
              aria-label="New product"
              className={cn(
                buttonVariants({ size: "sm" }),
                "size-10 px-0 sm:w-auto sm:pr-3.5 sm:pl-3",
              )}
              href="/admin/products/new"
            >
              <Plus aria-hidden="true" className="size-5 sm:size-3.5" />
              <span className="hidden sm:inline">New product</span>
            </Link>
            <NotificationsMenu counts={counts} />
            {/* On phones the theme toggle moves into the account menu. */}
            <AdminThemeToggle className="hidden size-10 sm:inline-flex" />
            <AccountMenu />
          </div>
        </div>
      </header>
    </>
  );
}

export { CountBadge };
