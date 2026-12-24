import {
  LayoutDashboard,
  ListChecks,
  MessageSquareText,
  Package,
  ShoppingBag,
  Tags,
  type LucideIcon,
} from "lucide-react";

export type AdminNavLink = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Which count badge, if any, this link shows. */
  badge?: "pendingOrders" | "newRequests";
  /** Breadcrumb label for a page below this section. */
  detailLabel?: string;
};

export type AdminNavGroup = { label: string; links: AdminNavLink[] };

export const adminNavGroups: AdminNavGroup[] = [
  {
    label: "Overview",
    links: [{ href: "/admin", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Sales",
    links: [
      {
        href: "/admin/orders",
        label: "Orders",
        icon: ShoppingBag,
        badge: "pendingOrders",
        detailLabel: "Order details",
      },
      {
        href: "/admin/requests",
        label: "Custom requests",
        icon: MessageSquareText,
        badge: "newRequests",
        detailLabel: "Request details",
      },
    ],
  },
  {
    label: "Catalogue",
    links: [
      {
        href: "/admin/products",
        label: "Products",
        icon: Package,
        detailLabel: "Product details",
      },
      { href: "/admin/categories", label: "Categories", icon: Tags },
      {
        href: "/admin/custom-options",
        label: "Custom order lists",
        icon: ListChecks,
      },
    ],
  },
];

export const adminNavLinks = adminNavGroups.flatMap((group) => group.links);

export function isActiveAdminLink(href: string, pathname: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export type Breadcrumb = { label: string; href?: string };

/** Admin › Section › Page, the last item being the current page (no href). */
export function adminBreadcrumbs(pathname: string): Breadcrumb[] {
  const section = adminNavLinks.find(
    (link) => link.href !== "/admin" && isActiveAdminLink(link.href, pathname),
  );
  if (!section) return [{ label: "Admin", href: "/admin" }, { label: "Dashboard" }];
  if (pathname === section.href) {
    return [{ label: "Admin", href: "/admin" }, { label: section.label }];
  }
  const page = pathname.endsWith("/new")
    ? "New product"
    : (section.detailLabel ?? section.label);
  return [
    { label: "Admin", href: "/admin" },
    { label: section.label, href: section.href },
    { label: page },
  ];
}

/** "9+" past nine, so a badge never grows wider than two characters. */
export function badgeText(count: number): string {
  return count > 9 ? "9+" : String(count);
}

export const SIDEBAR_STORAGE_KEY = "art-passion-admin-sidebar";
