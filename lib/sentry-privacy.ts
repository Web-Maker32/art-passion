import type * as Sentry from "@sentry/nextjs";

/**
 * Shared Sentry privacy policy for the browser, server and edge runtimes.
 *
 * Everything sent is rebuilt from an allowlist, never edited in place, so a
 * field added by a future SDK version is left out until it is reviewed here.
 * Every cleaner fails closed: if it throws, the original is never returned.
 *
 * The `beforeSend*` hooks are not enough on their own. The SDK skips
 * `beforeSend` for its own internal errors, can restore a span's segment name
 * after `beforeSendSpan`, and has no hook for sessions or envelope headers. The
 * envelope gate therefore cleans everything again just before transport.
 */

type Options = NonNullable<Parameters<typeof Sentry.init>[0]>;
type SpanCallback = NonNullable<Options["beforeSendSpan"]>;
type Span = Parameters<SpanCallback>[0];
type Client = NonNullable<ReturnType<typeof Sentry.getClient>>;
type UnknownRecord = Record<string, unknown>;

const FILTERED = "[Filtered]";
const HTTP_METHODS = "GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS";

/** The only path segments kept. Slugs, order numbers and ids become `:param`. */
const KNOWN_SEGMENTS = new Set([
  ...["(info)", "(shop)", "(panel)", "(print)"],
  ...["[slug]", "[id]", "[orderNumber]", ":slug", ":id", ":orderNumber"],
  ...["about", "contact", "faq", "payment-info", "privacy", "privacy-policy"],
  ...["returns", "shipping", "shipping-and-returns", "terms"],
  ...["cart", "categories", "checkout", "order", "products", "search"],
  ...["track-order", "admin", "orders", "print", "new", "login", "api"],
  ...["images", "upload", "health", "webhooks", "payments"],
  ...["custom-order", "requests"],
  ...["account", "signup", "forgot-password", "reset-password", "google", "callback"],
]);

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function match(value: unknown, pattern: RegExp): string | undefined {
  return typeof value === "string" && pattern.test(value) ? value : undefined;
}

function finite(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function bool(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

/**
 * Order numbers, custom request references, phone-length digit runs, and hex
 * runs longer than a git SHA.
 */
function looksSensitive(value: string): boolean {
  return /AP-\d{4}-\d{4,}|CR-\d{4}-[A-Z0-9]{6}|\d{9,}|[a-f0-9]{41,}/i.test(
    value,
  );
}

/** Short machine-written labels such as `http.server` or `auto.http.nextjs`. */
function label(value: unknown): string | undefined {
  const text = match(value, /^[a-z][\w.-]{0,63}$/i);
  return text && !looksSensitive(text) ? text : undefined;
}

// Order access tokens are 64 hex characters, so they cannot match an id.
const traceId = (value: unknown) => match(value, /^[a-f0-9]{32}$/);
const spanId = (value: unknown) => match(value, /^[a-f0-9]{16}$/);
const uuid = (value: unknown) => match(value, /^[a-f0-9-]{32,36}$/i);
const version = (value: unknown) => match(value, /^\d{1,4}\.[\w.-]{1,30}$/);
/** Release names come from the build (normally a git SHA), not from visitors. */
const release = (value: unknown) => match(value, /^[\w.@+-]{1,63}$/);
const numeric = (value: unknown) => match(value, /^\d(\.\d{1,20})?$/);
const method = (value: unknown) =>
  match(value, new RegExp(`^(${HTTP_METHODS})$`));

function compact<T extends UnknownRecord>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as T;
}

/** Removes the origin, query and fragment, and hides all unknown segments. */
export function cleanPath(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const path = value
    .replace(/[?#][^]*$/, "")
    .replace(/^[a-z][a-z\d+.-]*:\/\/[^/]*/i, "");
  if (!path.startsWith("/")) return undefined;
  return path
    .split("/")
    .slice(0, 10)
    .map((part) => (part === "" || KNOWN_SEGMENTS.has(part) ? part : ":param"))
    .join("/");
}

/** Keeps `METHOD` and `METHOD /route`; any other name is free-form text. */
function cleanName(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const parts = value.match(
    new RegExp(`^(?:(${HTTP_METHODS})(?:\\s+|$))?(/\\S*)?$`),
  );
  if (!parts) return undefined;
  const path = cleanPath(parts[2]);
  return [parts[1], path].filter(Boolean).join(" ") || undefined;
}

/** Keeps code locations. A page URL used as a "file" is filtered out. */
function cleanFile(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const file = value.replace(/[?#][^]*$/, "");
  const isCode =
    /^[\w:./\\@()[\]~$+-]{1,400}\.[cm]?[jt]sx?$/.test(file) &&
    !looksSensitive(file);
  return isCode || /^node:[\w/]{1,60}$/.test(file) ? file : FILTERED;
}

function cleanFrame(value: unknown): UnknownRecord {
  const frame = isRecord(value) ? value : {};
  const fn = match(frame.function, /^[\w$.<>[\]?]{1,100}$/);
  return compact({
    filename: cleanFile(frame.filename),
    abs_path: cleanFile(frame.abs_path),
    function: fn && !looksSensitive(fn) ? fn : undefined,
    lineno: finite(frame.lineno),
    colno: finite(frame.colno),
    in_app: bool(frame.in_app),
  });
}

function cleanException(value: unknown): UnknownRecord {
  const exception = isRecord(value) ? value : {};
  const mechanism = isRecord(exception.mechanism) ? exception.mechanism : null;
  const stack = isRecord(exception.stacktrace) ? exception.stacktrace : null;
  return compact({
    type: label(exception.type) ?? "Error",
    // Messages are free-form and may quote customer input or database rows.
    value: FILTERED,
    mechanism: mechanism
      ? compact({
          type: label(mechanism.type) ?? "generic",
          handled: bool(mechanism.handled),
        })
      : undefined,
    stacktrace: stack
      ? { frames: asArray(stack.frames).map(cleanFrame) }
      : undefined,
  });
}

function rebuildBreadcrumb(value: unknown): UnknownRecord {
  const crumb = isRecord(value) ? value : {};
  const data = isRecord(crumb.data) ? crumb.data : {};
  return compact({
    timestamp: finite(crumb.timestamp),
    type: label(crumb.type),
    category: label(crumb.category),
    level: label(crumb.level),
    data: compact({
      method: method(data.method),
      status_code: finite(data.status_code),
      url: cleanPath(data.url),
      from: cleanPath(data.from),
      to: cleanPath(data.to),
    }),
  });
}

function rebuildSdk(value: unknown): UnknownRecord {
  const sdk = isRecord(value) ? value : {};
  return compact({
    name: label(sdk.name),
    version: version(sdk.version),
    // Tells Sentry not to add the visitor's IP address when it receives this.
    settings: { infer_ip: "never" },
  });
}

function rebuildEvent(value: unknown): UnknownRecord | null {
  if (!isRecord(value) || value.type !== undefined) return null;
  const exception = isRecord(value.exception) ? value.exception : null;
  const contexts = isRecord(value.contexts) ? value.contexts : {};
  const trace = isRecord(contexts.trace) ? contexts.trace : {};
  const debugMeta = isRecord(value.debug_meta) ? value.debug_meta : {};

  // Debug ids are what links minified frames to the uploaded source maps.
  const images = asArray(debugMeta.images).flatMap((image) => {
    if (!isRecord(image) || image.type !== "sourcemap") return [];
    const debugId = uuid(image.debug_id);
    const codeFile = cleanFile(image.code_file);
    return debugId && codeFile && codeFile !== FILTERED
      ? [{ type: "sourcemap", code_file: codeFile, debug_id: debugId }]
      : [];
  });

  return compact({
    event_id: traceId(value.event_id),
    timestamp: finite(value.timestamp),
    platform: label(value.platform),
    level: label(value.level),
    release: release(value.release),
    environment: label(value.environment),
    transaction: cleanName(value.transaction),
    message: exception ? undefined : FILTERED,
    exception: exception
      ? { values: asArray(exception.values).map(cleanException) }
      : undefined,
    breadcrumbs: asArray(value.breadcrumbs).map(rebuildBreadcrumb),
    contexts: traceId(trace.trace_id)
      ? {
          trace: compact({
            trace_id: traceId(trace.trace_id),
            span_id: spanId(trace.span_id),
            parent_span_id: spanId(trace.parent_span_id),
          }),
        }
      : undefined,
    debug_meta: images.length > 0 ? { images } : undefined,
    sdk: rebuildSdk(value.sdk),
  });
}

const spanAttributes: Record<string, (value: unknown) => unknown> = {
  "sentry.op": label,
  "sentry.origin": label,
  "sentry.kind": label,
  "sentry.trace_lifecycle": label,
  "sentry.segment.id": spanId,
  "sentry.sdk.name": label,
  "sentry.sdk.version": version,
  "sentry.release": release,
  "sentry.environment": label,
  "http.request.method": method,
  "http.response.status_code": finite,
  "http.route": cleanPath,
  "db.system.name": label,
  "db.operation.name": label,
  "browser.web_vital.lcp.value": finite,
  "browser.web_vital.cls.value": finite,
  "browser.web_vital.inp.value": finite,
  "browser.web_vital.fcp.value": finite,
  "browser.web_vital.ttfb.value": finite,
};

/** `serialized` is the `{ value, type }` form used inside an envelope. */
function rebuildSpan(value: unknown, serialized: boolean): UnknownRecord {
  if (!isRecord(value)) throw new TypeError("Invalid span");
  const source = isRecord(value.attributes) ? value.attributes : {};
  const attributes: UnknownRecord = {};

  for (const [key, clean] of Object.entries(spanAttributes)) {
    const entry = source[key];
    if (!serialized) {
      const cleaned = clean(entry);
      if (cleaned !== undefined) attributes[key] = cleaned;
    } else if (isRecord(entry)) {
      const cleaned = clean(entry.value);
      const type = match(entry.type, /^(string|integer|double|boolean)$/);
      if (cleaned !== undefined && type) {
        attributes[key] = { value: cleaned, type };
      }
    }
  }

  const op = serialized
    ? isRecord(attributes["sentry.op"])
      ? attributes["sentry.op"].value
      : undefined
    : attributes["sentry.op"];

  return compact({
    trace_id: traceId(value.trace_id),
    span_id: spanId(value.span_id),
    parent_span_id: spanId(value.parent_span_id),
    name: cleanName(value.name) ?? op ?? FILTERED,
    start_timestamp: finite(value.start_timestamp),
    end_timestamp: finite(value.end_timestamp),
    status: value.status === "error" ? "error" : "ok",
    is_segment: value.is_segment === true,
    attributes,
  });
}

/** Returns null (drop) if the event cannot be cleaned. */
export function cleanEvent(event: unknown): UnknownRecord | null {
  try {
    return rebuildEvent(event);
  } catch {
    return null;
  }
}

/** Returns null (drop) if the breadcrumb cannot be cleaned. */
export function cleanBreadcrumb(breadcrumb: unknown): UnknownRecord | null {
  try {
    return rebuildBreadcrumb(breadcrumb);
  } catch {
    return null;
  }
}

/**
 * The SDK cannot drop a span here, and sends the ORIGINAL span if this throws
 * or returns nothing. On failure, return a blank span with no ids instead. The
 * envelope gate then drops it.
 */
export function cleanSpan(span: unknown): UnknownRecord {
  try {
    return rebuildSpan(span, false);
  } catch {
    return {
      trace_id: "",
      span_id: "",
      name: FILTERED,
      start_timestamp: 0,
      end_timestamp: 0,
      status: "ok",
      is_segment: false,
      attributes: {},
    };
  }
}

function cleanSpanContainer(payload: unknown): [UnknownRecord, unknown] | null {
  if (!isRecord(payload)) return null;
  const items = asArray(payload.items).flatMap((item) => {
    try {
      const span = rebuildSpan(item, true);
      return span.trace_id && span.span_id ? [span] : [];
    } catch {
      return [];
    }
  });
  if (items.length === 0) return null;
  return [
    {
      type: "span",
      item_count: items.length,
      content_type: "application/vnd.sentry.items.span.v2+json",
    },
    {
      version: 2,
      ingest_settings: { infer_ip: "never", infer_user_agent: "never" },
      items,
    },
  ];
}

const isoDate = (value: unknown) =>
  match(value, /^\d{4}-\d{2}-\d{2}T[\d:.]{5,15}Z$/);

/** Keeps crash-free counts. Drops the user id, IP address and user agent. */
function cleanSession(payload: unknown): UnknownRecord | null {
  if (!isRecord(payload)) return null;
  const source = isRecord(payload.attrs) ? payload.attrs : {};
  const attrs = compact({
    release: release(source.release),
    environment: label(source.environment),
  });
  if (Array.isArray(payload.aggregates)) {
    return {
      attrs,
      aggregates: payload.aggregates.filter(isRecord).map((entry) =>
        compact({
          started: isoDate(entry.started),
          exited: finite(entry.exited),
          errored: finite(entry.errored),
          crashed: finite(entry.crashed),
          unhandled: finite(entry.unhandled),
        }),
      ),
    };
  }
  return compact({
    sid: uuid(payload.sid),
    init: bool(payload.init),
    started: isoDate(payload.started),
    timestamp: isoDate(payload.timestamp),
    status: label(payload.status),
    errors: finite(payload.errors),
    duration: finite(payload.duration),
    attrs,
  });
}

function cleanClientReport(payload: unknown): UnknownRecord | null {
  if (!isRecord(payload)) return null;
  return compact({
    timestamp: finite(payload.timestamp),
    discarded_events: asArray(payload.discarded_events)
      .filter(isRecord)
      .map((entry) =>
        compact({
          reason: label(entry.reason),
          category: label(entry.category),
          quantity: finite(entry.quantity),
        }),
      ),
  });
}

/** Unlisted types (logs, metrics, replays, attachments...) are dropped. */
function cleanItem(item: unknown): [UnknownRecord, unknown] | null {
  try {
    if (!Array.isArray(item) || !isRecord(item[0])) return null;
    const type = item[0].type;
    if (type === "span") return cleanSpanContainer(item[1]);
    const payload =
      type === "event"
        ? rebuildEvent(item[1])
        : type === "session" || type === "sessions"
          ? cleanSession(item[1])
          : type === "client_report"
            ? cleanClientReport(item[1])
            : null;
    return payload ? [{ type }, payload] : null;
  } catch {
    return null;
  }
}

function cleanEnvelopeHeaders(value: unknown): UnknownRecord {
  const headers = isRecord(value) ? value : {};
  const sdk = isRecord(headers.sdk) ? headers.sdk : {};
  const trace = isRecord(headers.trace) ? headers.trace : null;
  return compact({
    event_id: traceId(headers.event_id),
    sent_at: isoDate(headers.sent_at),
    // The tunnel reads the DSN to know which Sentry project to forward to.
    dsn: match(headers.dsn, /^https?:\/\/[\w-]+@[\w.:-]+\/[\w/-]+$/),
    sdk: compact({ name: label(sdk.name), version: version(sdk.version) }),
    trace:
      trace && traceId(trace.trace_id) && traceId(trace.public_key)
        ? compact({
            trace_id: traceId(trace.trace_id),
            public_key: traceId(trace.public_key),
            org_id: match(trace.org_id, /^\d{1,20}$/),
            release: release(trace.release),
            environment: label(trace.environment),
            sample_rate: numeric(trace.sample_rate),
            sample_rand: numeric(trace.sample_rand),
            sampled: match(trace.sampled, /^(true|false)$/),
          })
        : undefined,
  });
}

/**
 * Cleans an envelope in place, because the SDK sends this same array. On any
 * failure the envelope is emptied; the transport never sends an empty one.
 */
export function cleanEnvelope(envelope: unknown): void {
  const target = envelope as [unknown, unknown];
  try {
    const items = asArray(target[1]).flatMap((item) => {
      const cleaned = cleanItem(item);
      return cleaned ? [cleaned] : [];
    });
    const headers = cleanEnvelopeHeaders(target[0]);
    target[0] = headers;
    target[1] = items;
  } catch {
    // If even this throws, the SDK's send is rejected and nothing is sent.
    target[0] = {};
    target[1] = [];
  }
}

const privacyGate = {
  name: "ArtPassionPrivacyGate",
  // Runs before any integration is set up, so it also sees the first session.
  beforeSetup(client: Client) {
    client.on("beforeEnvelope", cleanEnvelope);
    // This name is also added to the `baggage` header on outgoing requests.
    client.on("createDsc", (dsc) => {
      delete dsc.transaction;
    });
  },
};

/** Spread into every `Sentry.init` call. */
export const sentryPrivacyOptions = {
  integrations: [privacyGate],

  // Errors are always reported. This only samples performance traces.
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1,
  // Pinned: `beforeSendSpan` is ignored in the older "static" mode.
  traceLifecycle: "stream" as const,

  // SDK v11 collects everything that is not explicitly turned off.
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: { request: false, response: false },
    httpBodies: [],
    urlQueryParams: false,
    graphQL: { document: false, variables: false },
    genAI: { inputs: false, outputs: false },
    mcp: { inputs: false, outputs: false },
    databaseQueryData: false,
    queues: false,
    stackFrameVariables: false,
    frameContextLines: 0,
  },

  beforeSend: (event: Sentry.ErrorEvent) =>
    cleanEvent(event) as Sentry.ErrorEvent | null,
  beforeBreadcrumb: (breadcrumb: Sentry.Breadcrumb) =>
    cleanBreadcrumb(breadcrumb) as Sentry.Breadcrumb | null,
  beforeSendSpan: (span: Span) => cleanSpan(span) as unknown as Span,
  beforeSendLog: () => null,
  beforeSendMetric: () => null,
};
