import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { captureException } = vi.hoisted(() => ({ captureException: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException }));

import GlobalError from "@/app/global-error";

// GlobalError renders its own <html>, so it must be mounted on a document.
let page: Document;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  captureException.mockClear();
  page = document.implementation.createHTMLDocument();
  root = createRoot(page);
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

it("takes error and retry from the same props, reports and retries", async () => {
  const error = new Error("Test failure");
  const retry = vi.fn();

  await act(async () =>
    root.render(<GlobalError error={error} retry={retry} />),
  );

  expect(page.querySelector("h1")?.textContent).toBe(
    "We couldn’t load this page",
  );
  expect(captureException).toHaveBeenCalledExactlyOnceWith(error);

  await act(async () => page.querySelector("button")?.click());
  expect(retry).toHaveBeenCalledOnce();
});

it("still renders when the thrown value is not an Error", async () => {
  await act(async () =>
    root.render(<GlobalError error="plain text" retry={vi.fn()} />),
  );

  expect(page.querySelector("[role=alert]")).not.toBeNull();
  expect(captureException).toHaveBeenCalledExactlyOnceWith("plain text");
});
