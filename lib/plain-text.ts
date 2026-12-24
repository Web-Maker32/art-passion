/**
 * Clean-up and checks for short text typed by customers and the admin. Shared
 * by product customising and the custom order form, in the browser and on the
 * server.
 */

// Control characters (line breaks and tabs included) and invisible direction
// overrides, which could make a name read differently from what was typed.
// Unpaired surrogates are refused too: the database cannot store them.
const UNSAFE_TEXT =
  /[\u0000-\u001F\u007F-\u009F\u2028-\u202E\u2066-\u2069\uD800-\uDFFF]/u;

// Characters nobody can see (zero-width spaces, direction marks, tags). Dropped,
// so text that looks the same is the same. The joiners U+200C and U+200D stay
// inside words because Urdu and some emoji need them.
const INVISIBLE_TEXT =
  /[\u061C\u200B\u200E\u200F\u2060-\u2064\uFEFF\u{E0000}-\u{E007F}]/gu;

const EDGE = /[\s\u200C\u200D]/u;

// A loop, not a regex with "$": that one takes minutes on a very long run of
// spaces, which would let one request keep the server busy.
function trimEdges(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && EDGE.test(value[start])) start += 1;
  while (end > start && EDGE.test(value[end - 1])) end -= 1;
  return value.slice(start, end);
}

/** Tidies text that belongs on one line. Line breaks are left for the check. */
export function cleanLine(value: string): string {
  return trimEdges(
    value
      .normalize("NFC")
      .replace(INVISIBLE_TEXT, "")
      .replace(/[ \u00A0]+/g, " "),
  );
}

/** Tidies text that may have several lines. */
export function cleanParagraphs(value: string): string {
  return trimEdges(
    value
      .normalize("NFC")
      .replace(/\r\n?/g, "\n")
      .replace(INVISIBLE_TEXT, ""),
  );
}

export function isPlainLine(value: string): boolean {
  return !UNSAFE_TEXT.test(value);
}

/** Like isPlainLine, but line breaks and tabs are allowed. */
export function isPlainText(value: string): boolean {
  return !UNSAFE_TEXT.test(value.replace(/[\n\t]/g, ""));
}
