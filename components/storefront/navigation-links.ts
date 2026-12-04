export const navigationLinks = [
  { href: "/", label: "Home" },
  { href: "/products", label: "Shop" },
  { href: "/#categories", label: "Categories" },
  { href: "/custom-order", label: "Custom order" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
  { href: "/track-order", label: "Track order" },
];

export function isNavigationLinkActive(href: string, pathname: string) {
  if (href === "/#categories") {
    return pathname.startsWith("/categories");
  }
  if (href === "/products") {
    return pathname === "/products" || pathname.startsWith("/products/");
  }
  return pathname === href;
}
