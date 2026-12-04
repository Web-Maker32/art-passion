"use client";

import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink, LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "cn";
import { adminLogout } from "@/actions/admin-login";
import { Logo } from "@/components/logo";
import {
  adminNavGroups,
  badgeText,
  isActiveAdminLink,
  SIDEBAR_STORAGE_KEY,
  type AdminNavLink,
} from "@/components/admin/admin-nav";

export type AdminCounts = { pendingOrders: number; newRequests: number };

// --- Collapsed rail: stored in local storage, mirrored on <html>. ---------

function readCollapsed(): boolean {
  return document.documentElement.dataset.adminSidebar === "collapsed";
}

const listeners = new Set<() => void>();

function applyCollapsed(collapsed: boolean): void {
  if (collapsed) document.documentElement.dataset.adminSidebar = "collapsed";
  else delete document.documentElement.dataset.adminSidebar;
  listeners.forEach((listener) => listener());
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/** Whether the desktop sidebar is an icon rail, and a way to switch it. */
export function useSidebarCollapsed(): [boolean, () => void] {
  const collapsed = useSyncExternalStore(subscribe, readCollapsed, () => false);
  useEffect(() => {
    try {
      applyCollapsed(localStorage.getItem(SIDEBAR_STORAGE_KEY) === "collapsed");
    } catch {
      // Storage can be blocked; the sidebar then simply starts expanded.
    }
  }, []);
  function toggle() {
    const next = !readCollapsed();
    applyCollapsed(next);
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "collapsed" : "expanded");
    } catch {
      // Not remembered, but still switched for this visit.
    }
  }
  return [collapsed, toggle];
}

// --- Pieces ---------------------------------------------------------------

export function CountBadge({
  count,
  label,
  className,
}: {
  count: number;
  /** Read by screen readers, e.g. "3 pending orders". */
  label: string;
  className?: string;
}) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "bg-gold text-accent-foreground inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
        className,
      )}
      data-testid="count-badge"
    >
      <span aria-hidden="true">{badgeText(count)}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

function badgeFor(link: AdminNavLink, counts: AdminCounts) {
  if (link.badge === "pendingOrders") {
    return {
      count: counts.pendingOrders,
      label: `, ${counts.pendingOrders} pending`,
    };
  }
  if (link.badge === "newRequests") {
    return { count: counts.newRequests, label: `, ${counts.newRequests} new` };
  }
  return null;
}

const itemClass =
  "admin-rail-item group/nav relative flex h-11 items-center gap-3 rounded-[8px] px-3 text-sm font-medium transition-colors motion-reduce:transition-none";

export function AdminSidebarNav({
  counts,
  mobile = false,
  collapsed = false,
  onToggleCollapsed,
  onNavigate,
}: {
  counts: AdminCounts;
  mobile?: boolean;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  /** Called after a link is clicked (the drawer closes itself with it). */
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <div className="flex h-full min-h-0 flex-col gap-5 p-3">
      <Link
        onClick={onNavigate}
        className="admin-rail-item flex min-h-14 items-center gap-3 rounded-[8px] px-2"
        href="/admin"
      >
        <Logo
          className="shrink-0"
          priority={false}
          size={collapsed && !mobile ? 40 : 52}
          variant="badge"
        />
        <span className="admin-rail-label min-w-0">
          <span className="font-heading block text-lg leading-tight font-semibold">
            Art Passion
          </span>
          <span className="text-muted-foreground text-xs">Admin</span>
        </span>
      </Link>

      <nav
        aria-label={mobile ? "Mobile admin navigation" : "Admin navigation"}
        className="space-y-4"
      >
        {adminNavGroups.map((group) => (
          <div key={group.label}>
            <p
              className="admin-rail-hide text-muted-foreground px-3 pb-1.5 text-[11px] font-semibold tracking-[0.08em] uppercase"
              id={`${mobile ? "m" : "d"}-nav-${group.label}`}
            >
              {group.label}
            </p>
            <ul
              aria-labelledby={`${mobile ? "m" : "d"}-nav-${group.label}`}
              className="space-y-1"
            >
              {group.links.map((link) => {
                const active = isActiveAdminLink(link.href, pathname);
                const badge = badgeFor(link, counts);
                const Icon = link.icon;
                const linkProps = {
                  "aria-current": active ? ("page" as const) : undefined,
                  className: cn(
                    itemClass,
                    active
                      ? "bg-gold/15 text-foreground"
                      : "text-muted-foreground hover-fine:hover:bg-muted hover-fine:hover:text-foreground",
                  ),
                  href: link.href,
                  onClick: onNavigate,
                  title: collapsed && !mobile ? link.label : undefined,
                };
                const content = (
                  <>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="bg-gold absolute inset-y-1.5 left-0 w-1 rounded-full"
                      />
                    )}
                    <Icon
                      aria-hidden="true"
                      className={cn(
                        "size-5 shrink-0",
                        active
                          ? "text-gold-text dark:text-gold-light"
                          : "text-muted-foreground group-hover/nav:text-foreground",
                      )}
                    />
                    <span className="admin-rail-label flex-1">{link.label}</span>
                    {badge && (
                      <CountBadge
                        className="admin-rail-badge"
                        count={badge.count}
                        label={badge.label}
                      />
                    )}
                  </>
                );
                return (
                  <li key={link.href}>
                    <Link {...linkProps}>{content}</Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-border mt-auto space-y-3 border-t pt-4">
        <div className="admin-rail-hide px-3">
          <p className="text-sm font-semibold">Art Passion</p>
          <p className="text-muted-foreground text-xs">Owner</p>
        </div>
        <div className="space-y-1.5">
          <a
            className={cn(
              itemClass,
              "text-muted-foreground hover-fine:hover:bg-muted hover-fine:hover:text-foreground",
            )}
            href="/"
            rel="noopener noreferrer"
            target="_blank"
            title={collapsed && !mobile ? "View store" : undefined}
          >
            <ExternalLink aria-hidden="true" className="size-5 shrink-0" />
            <span className="admin-rail-label">View store</span>
          </a>
          <form action={adminLogout}>
            <button
              className={cn(
                itemClass,
                "text-muted-foreground hover-fine:hover:bg-destructive/10 hover-fine:hover:text-destructive w-full",
              )}
              title={collapsed && !mobile ? "Log out" : undefined}
              type="submit"
            >
              <LogOut aria-hidden="true" className="size-5 shrink-0" />
              <span className="admin-rail-label">Log out</span>
            </button>
          </form>
        </div>
        {!mobile && onToggleCollapsed && (
          <button
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              itemClass,
              "text-muted-foreground hover-fine:hover:bg-muted hover-fine:hover:text-foreground w-full",
            )}
            onClick={onToggleCollapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            type="button"
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" className="size-5 shrink-0" />
            ) : (
              <PanelLeftClose aria-hidden="true" className="size-5 shrink-0" />
            )}
            <span aria-hidden="true" className="admin-rail-label">
              Collapse
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
