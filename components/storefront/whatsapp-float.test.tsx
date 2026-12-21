import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { pathnameMock } = vi.hoisted(() => ({ pathnameMock: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: pathnameMock }));

import {
  coversSomething,
  FLOAT_CLEARANCE,
  isTypingTarget,
  restingRect,
  samplePoints,
  WhatsAppFloat,
} from "@/components/storefront/whatsapp-float";

const HREF = "https://wa.me/923001234567?text=Hi";

class FakeResizeObserver {
  observe() {}
  disconnect() {}
}

beforeEach(() => {
  pathnameMock.mockReturnValue("/");
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "elementsFromPoint");
  document.body.innerHTML = "";
});

function float() {
  return screen.queryByRole("link", { name: "Message us on WhatsApp" });
}

describe("where the float appears", () => {
  it.each([
    "/",
    "/products",
    "/products/felt-rose-kit",
    "/cart",
    "/checkout",
    "/contact",
    "/track-order",
    "/order/AP-2026-0001",
    "/no-such-page",
  ])("is shown on the storefront page %s", (pathname) => {
    pathnameMock.mockReturnValue(pathname);
    render(<WhatsAppFloat href={HREF} />);
    expect(float()).toHaveAttribute("href", HREF);
  });

  it.each(["/admin", "/admin/orders", "/admin/login", "/admin/no-such-page"])(
    "is never shown under %s",
    (pathname) => {
      pathnameMock.mockReturnValue(pathname);
      render(<WhatsAppFloat href={HREF} />);
      expect(float()).toBeNull();
    },
  );

  it("is not shown without a WhatsApp number", () => {
    render(<WhatsAppFloat href={null} />);
    expect(float()).toBeNull();
  });

  it("keeps its text for screen readers but shows only the icon on phones", () => {
    render(<WhatsAppFloat href={HREF} />);
    const label = screen.getByText("Message us");
    expect(label).toHaveClass("hidden", "sm:inline");
    expect(float()).toHaveAccessibleName("Message us on WhatsApp");
  });

  it("sits inside a labelled landmark", () => {
    render(<WhatsAppFloat href={HREF} />);
    const landmark = screen.getByRole("complementary", { name: "WhatsApp chat" });
    expect(landmark).toContainElement(float());
  });
});

describe("stepping aside while typing", () => {
  it("hides while a text field has focus and returns afterwards", async () => {
    render(
      <>
        <input aria-label="Name" />
        <button type="button">Plain button</button>
        <WhatsAppFloat href={HREF} />
      </>,
    );
    expect(float()).not.toHaveAttribute("data-hidden");

    await act(async () => screen.getByLabelText("Name").focus());
    expect(float()).toHaveAttribute("data-hidden", "true");

    await act(async () => screen.getByText("Plain button").focus());
    expect(float()).not.toHaveAttribute("data-hidden");
  });
});

describe("stepping aside after content moves", () => {
  it.each(["animationend", "transitionend"])(
    "rechecks on %s, so a control that slides under it hides it",
    async (eventName) => {
      vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
        window.setTimeout(() => callback(0), 0),
      );
      vi.stubGlobal("cancelAnimationFrame", (id: number) =>
        window.clearTimeout(id),
      );
      let stack: Element[] = [];
      document.elementsFromPoint = () => stack;

      render(
        <>
          <button data-testid="card" type="button">
            Felt
          </button>
          <WhatsAppFloat href={HREF} />
        </>,
      );
      await act(() => new Promise((resolve) => setTimeout(resolve, 5)));
      expect(float()).not.toHaveAttribute("data-hidden");

      // The card finishes its reveal animation under the button; no scroll.
      stack = [screen.getByTestId("card")];
      await act(async () => {
        screen
          .getByTestId("card")
          .dispatchEvent(new Event(eventName, { bubbles: true }));
        await new Promise((resolve) => setTimeout(resolve, 5));
      });
      expect(float()).toHaveAttribute("data-hidden", "true");
    },
  );
});

describe("isTypingTarget", () => {
  it.each([
    ['<input type="text">', true],
    ['<input type="tel">', true],
    ["<input>", true],
    ["<textarea></textarea>", true],
    ["<select></select>", true],
    ['<div contenteditable="true"></div>', true],
    ['<input type="checkbox">', false],
    ['<input type="submit">', false],
    ["<button></button>", false],
    ["<a href='/'>x</a>", false],
  ])("%s → %s", (html, expected) => {
    const host = document.createElement("div");
    host.innerHTML = html;
    expect(isTypingTarget(host.firstElementChild)).toBe(expected);
  });

  it("is false when nothing has focus", () => {
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe("coversSomething", () => {
  function setup(html: string) {
    document.body.innerHTML = `${html}<a id="float" href="#"><span id="icon"></span></a>`;
    return {
      float: document.getElementById("float")!,
      icon: document.getElementById("icon")!,
      el: (id: string) => document.getElementById(id)!,
    };
  }

  it("ignores the float itself and the page background", () => {
    const { float, icon } = setup("");
    expect(
      coversSomething(
        [[icon, float, document.body, document.documentElement]],
        float,
      ),
    ).toBe(false);
  });

  it("ignores plain text", () => {
    const { float, el } = setup('<p id="text">Hello</p>');
    expect(coversSomething([[float, el("text"), document.body]], float)).toBe(
      false,
    );
  });

  it.each([
    ['<button id="target">Add to cart</button>', "button"],
    ['<a id="target" href="/cart">Cart</a>', "link"],
    ['<input id="target">', "input"],
    ['<label><span id="target">Agree</span><input type="checkbox"></label>', "label text"],
    ['<div role="button"><span id="target">x</span></div>', "custom button"],
  ])("hides over a %s (%s)", (html) => {
    const { float, el } = setup(html);
    expect(coversSomething([[float, el("target")]], float)).toBe(true);
  });

  it("hides over any part of a fixed or sticky bar", () => {
    const { float, el } = setup(
      '<div style="position: fixed"><p id="target">Total Rs 1,800</p></div>',
    );
    expect(coversSomething([[float, el("target")]], float)).toBe(true);

    const sticky = setup(
      '<div style="position: sticky"><p id="target">Summary</p></div>',
    );
    expect(
      coversSomething([[sticky.float, sticky.el("target")]], sticky.float),
    ).toBe(true);
  });

  it("checks every sample point, not only the centre", () => {
    const { float, el } = setup(
      '<p id="text">Hello</p><button id="target">Pay</button>',
    );
    expect(
      coversSomething(
        [[float, el("text")], [float, el("target")]],
        float,
      ),
    ).toBe(true);
  });
});

describe("samplePoints", () => {
  it("looks a clear margin beyond the button, so it fades before touching a link", () => {
    const rect = { left: 100, right: 148, top: 200, bottom: 248 };
    const points = samplePoints(rect);
    expect(FLOAT_CLEARANCE).toBeGreaterThanOrEqual(12);
    expect(points).toHaveLength(9);
    expect(points).toContainEqual([124, 224]);
    expect(Math.min(...points.map(([x]) => x))).toBe(100 - FLOAT_CLEARANCE);
    expect(Math.max(...points.map(([x]) => x))).toBe(148 + FLOAT_CLEARANCE);
    expect(Math.min(...points.map(([, y]) => y))).toBe(200 - FLOAT_CLEARANCE);
    expect(Math.max(...points.map(([, y]) => y))).toBe(248 + FLOAT_CLEARANCE);
  });
});

describe("restingRect", () => {
  it("measures where the button rests, ignoring its hide slide", () => {
    const el = document.createElement("a");
    for (const [key, value] of Object.entries({
      offsetLeft: 311,
      offsetTop: 748,
      offsetWidth: 48,
      offsetHeight: 48,
    })) {
      Object.defineProperty(el, key, { value });
    }
    // While fading out it is drawn 8px lower; that must not move the check.
    el.getBoundingClientRect = () =>
      ({ left: 311, right: 359, top: 756, bottom: 804 }) as DOMRect;
    expect(restingRect(el)).toEqual({ left: 311, right: 359, top: 748, bottom: 796 });
  });
});
