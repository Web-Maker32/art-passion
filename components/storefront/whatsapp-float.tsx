"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";

const CONTROL_SELECTOR = [
  "a[href]",
  "button",
  "input",
  "select",
  "textarea",
  "summary",
  "label",
  '[role="button"]',
  '[role="link"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="combobox"]',
  '[contenteditable=""]',
  '[contenteditable="true"]',
].join(",");

const TYPING_SELECTOR = [
  "input:not([type=button]):not([type=submit]):not([type=reset]):not([type=checkbox]):not([type=radio])",
  "select",
  "textarea",
  '[contenteditable=""]',
  '[contenteditable="true"]',
].join(",");

/** True when the focused element is a field the visitor types or picks in. */
export function isTypingTarget(element: Element | null): boolean {
  return element instanceof Element && element.matches(TYPING_SELECTOR);
}

function isInFixedOrStickyBar(element: Element, float: Element): boolean {
  for (
    let node: Element | null = element;
    node && node !== document.body && node !== document.documentElement;
    node = node.parentElement
  ) {
    if (node === float || float.contains(node)) return false;
    const { position } = getComputedStyle(node);
    if (position === "fixed" || position === "sticky") return true;
  }
  return false;
}

/**
 * Given the elements stacked under each sample point of the button (as
 * returned by document.elementsFromPoint), reports whether the button would
 * cover a control, or a fixed or sticky bar such as a bottom purchase bar.
 */
export function coversSomething(stacks: Element[][], float: Element): boolean {
  return stacks.some((stack) =>
    stack.some((element) => {
      if (element === float || float.contains(element)) return false;
      if (element === document.body || element === document.documentElement) {
        return false;
      }
      return (
        element.closest(CONTROL_SELECTOR) !== null ||
        isInFixedOrStickyBar(element, float)
      );
    }),
  );
}

/**
 * The button's box without its hide slide: offsetLeft/offsetTop ignore the
 * `translate` it gets while fading out, so the spot it checks never moves.
 */
export function restingRect(float: HTMLElement): {
  left: number;
  right: number;
  top: number;
  bottom: number;
} {
  const left = float.offsetLeft;
  const top = float.offsetTop;
  return {
    left,
    top,
    right: left + float.offsetWidth,
    bottom: top + float.offsetHeight,
  };
}

/** Empty space kept around the button, past its gold ring and pulse. */
export const FLOAT_CLEARANCE = 12;

/**
 * The centre, corners and edge midpoints of the button, pushed out by
 * FLOAT_CLEARANCE, so it fades before a link or button scrolling towards it
 * (like "Explore Gift Sets") gets close, not once they already touch.
 */
export function samplePoints(rect: {
  left: number;
  right: number;
  top: number;
  bottom: number;
}): Array<[number, number]> {
  const left = rect.left - FLOAT_CLEARANCE;
  const right = rect.right + FLOAT_CLEARANCE;
  const top = rect.top - FLOAT_CLEARANCE;
  const bottom = rect.bottom + FLOAT_CLEARANCE;
  const midX = (rect.left + rect.right) / 2;
  const midY = (rect.top + rect.bottom) / 2;
  return [
    [midX, midY],
    [left, top],
    [midX, top],
    [right, top],
    [left, midY],
    [right, midY],
    [left, bottom],
    [midX, bottom],
    [right, bottom],
  ];
}

/**
 * A fixed "Message us" button on every storefront page; never under /admin.
 * On phones it is icon-only.
 *
 * At 360px a fixed button cannot stay visible without sometimes covering
 * something, so it steps aside: it hides while a text field or select has
 * focus, and while the spot it sits on holds a link, button, form control or
 * a fixed or sticky bar. It comes back once that spot is clear. It never
 * hides while it has keyboard focus itself, and it hides under open sheets
 * and dialogs (see globals.css).
 *
 * The link is built on the server (the number is not a public env var) and
 * passed in; interaction styles live in the whatsapp-float utilities.
 */
export function WhatsAppFloat({ href }: { href: string | null }) {
  const pathname = usePathname();
  const ref = useRef<HTMLAnchorElement>(null);
  const [typing, setTyping] = useState(false);
  const [covering, setCovering] = useState(false);
  const enabled = Boolean(href) && !pathname.startsWith("/admin");

  useEffect(() => {
    if (!enabled) return;

    let frame = 0;
    const check = () => {
      frame = 0;
      const float = ref.current;
      if (!float || typeof document.elementsFromPoint !== "function") return;
      if (float.contains(document.activeElement)) {
        setCovering(false);
        return;
      }
      // Measure where the button rests, not where it is drawn: while hidden
      // it slides down 0.5rem, and measuring that would clear the spot, show
      // it, slide it back and hide it again in a loop.
      const stacks = samplePoints(restingRect(float)).map(([x, y]) =>
        document.elementsFromPoint(x, y),
      );
      setCovering(coversSomething(stacks, float));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    const onFocusChange = () => {
      // focusout fires before the next element takes focus.
      queueMicrotask(() => setTyping(isTypingTarget(document.activeElement)));
      schedule();
    };

    onFocusChange();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    document.addEventListener("focusin", onFocusChange);
    document.addEventListener("focusout", onFocusChange);
    // Content that grows or shrinks without scrolling (accordions, cart
    // updates) can move a control under the button.
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    // Scroll-reveal cards and other animated content settle into place after
    // the scroll check has run, and transforms do not trigger the observer.
    document.addEventListener("animationend", schedule);
    document.addEventListener("transitionend", schedule);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      document.removeEventListener("animationend", schedule);
      document.removeEventListener("transitionend", schedule);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("focusin", onFocusChange);
      document.removeEventListener("focusout", onFocusChange);
      observer.disconnect();
    };
  }, [enabled, pathname]);

  if (!enabled || !href) return null;

  const hidden = typing || covering;

  // The aside gives the button a labelled landmark of its own; it has no
  // layout, the link inside is fixed.
  return (
    <aside aria-label="WhatsApp chat">
      <a
        aria-label="Message us on WhatsApp"
        className="whatsapp-float group bg-brand text-brand-foreground focus-visible:outline-ring shadow-card ring-brand-gold fixed right-[calc(1rem+env(safe-area-inset-right))] bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 inline-flex size-12 items-center justify-center gap-2 rounded-full font-sans ring-2 focus-visible:outline-2 focus-visible:outline-offset-2 sm:w-auto sm:px-4"
        data-hidden={hidden ? "true" : undefined}
        href={href}
        ref={ref}
        rel="noopener noreferrer"
        target="_blank"
      >
        <span
          aria-hidden="true"
          className="whatsapp-float-pulse absolute inset-0 rounded-full"
        />
        <MessageCircle
          aria-hidden="true"
          className="whatsapp-float-icon relative size-5 shrink-0"
        />
        <span className="relative hidden text-sm leading-none font-medium whitespace-nowrap sm:inline">
          Message us
        </span>
      </a>
    </aside>
  );
}
