import Anthropic from "@anthropic-ai/sdk";
import { allReadings, getReading, insertReading, listReadings, setPublished } from "./db";
import type { Env } from "./env";
import { errorPage, indexPage, readingPage } from "./html";
import { BookUnavailable, fetchBook, readCandidate } from "./reader";

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);

    // Not auth: Cloudflare Access is. This only makes the Worker inert when Access
    // isn't in front of it (before setup, or after a misconfiguration).
    // `npm run dev` passes --var LOCAL_DEV:1 so wrangler dev skips it.
    if (env.LOCAL_DEV !== "1" && !request.headers.get("cf-access-jwt-assertion")) {
      return html(
        errorPage(
          "Not available",
          "This tool sits behind Cloudflare Access. Put an Access application in front of this hostname. (For local runs, `npm run dev`.)",
        ),
        403,
      );
    }

    // Plain form posts must come from this origin. Every current browser sends Origin on POST.
    if (request.method === "POST" && request.headers.get("origin") !== url.origin) {
      return html(errorPage("Refused", "Cross-site form post."), 403);
    }

    try {
      if (request.method === "GET" && url.pathname === "/") return index(env);
      if (request.method === "POST" && url.pathname === "/read") return read(request, env);
      if (request.method === "GET" && url.pathname === "/readings.jsonl") return jsonl(env);
      if (request.method === "GET" && url.pathname.startsWith("/readings/")) {
        return reading(url.pathname.slice("/readings/".length), env);
      }
      if (request.method === "POST" && url.pathname === "/published") return published(request, env);
      return html(errorPage("Not found", "Nothing here."), 404);
    } catch (err) {
      console.error(err);
      return html(errorPage("Something broke", (err as Error).message), 500);
    }
  },
} satisfies ExportedHandler<Env>;

async function index(env: Env): Promise<Response> {
  const readings = await listReadings(env.DB);
  return html(
    indexPage({ today: todayIn(env.TIMEZONE), readings, bookUrl: env.BOOK_URL, model: env.MODEL }),
  );
}

async function read(request: Request, env: Env): Promise<Response> {
  const form = await request.formData();
  const passage = str(form.get("passage")).replace(/\r\n?/g, "\n").trim();
  const date = str(form.get("date")).trim();
  const context = str(form.get("context")).replace(/\s+/g, " ").trim();

  if (!passage) return bad("The passage is empty.");
  if (passage.length > 20_000) return bad("The passage is over 20,000 characters.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    return bad("The date must be YYYY-MM-DD.");
  }
  if (context.length > 300) return bad("The context line is over 300 characters.");
  if (!env.ANTHROPIC_API_KEY) {
    return html(
      errorPage(
        "No API key",
        "ANTHROPIC_API_KEY is not set on this Worker. Run `npx wrangler secret put ANTHROPIC_API_KEY` (or put it in .dev.vars for wrangler dev). Nothing was read.",
      ),
      500,
    );
  }

  let book;
  try {
    book = await fetchBook(env.BOOK_URL);
  } catch (err) {
    if (err instanceof BookUnavailable) {
      return html(errorPage("Couldn't fetch the book", `${err.message} Nothing was read.`), 502);
    }
    throw err;
  }

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  let result;
  try {
    result = await readCandidate(client, env.MODEL, book, { passage, date, context });
  } catch (err) {
    return apiError(err);
  }

  const id = crypto.randomUUID();
  await insertReading(env.DB, {
    id,
    created_at: new Date().toISOString(),
    entry_date: date,
    context,
    passage,
    model: result.model,
    verdict: result.verdict,
    reason: result.reason,
    raw: result.raw,
    book_sha256: book.sha256,
  });
  return Response.redirect(new URL(`/readings/${id}`, request.url).toString(), 303);
}

async function reading(id: string, env: Env): Promise<Response> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return html(errorPage("Not found", "No reading with that id."), 404);
  const r = await getReading(env.DB, id);
  if (!r) return html(errorPage("Not found", "No reading with that id."), 404);
  return html(readingPage(r));
}

async function jsonl(env: Env): Promise<Response> {
  const rows = await allReadings(env.DB);
  const lines = rows.map((r) =>
    JSON.stringify({ ...r, published: r.published === null ? null : r.published === 1 }),
  );
  return new Response(lines.length ? `${lines.join("\n")}\n` : "", {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

const PUBLISHED: Record<string, number | null> = { yes: 1, no: 0, clear: null };

async function published(request: Request, env: Env): Promise<Response> {
  const form = await request.formData();
  const id = str(form.get("id"));
  const value = str(form.get("published"));
  if (!Object.hasOwn(PUBLISHED, value)) return bad("published must be yes, no, or clear.");
  const ok = await setPublished(env.DB, id, PUBLISHED[value] ?? null);
  if (!ok) return html(errorPage("Not found", "No reading with that id."), 404);
  return Response.redirect(backTo(request), 303);
}

/** Same-origin referer, else the index. */
function backTo(request: Request): string {
  const base = new URL(request.url);
  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const r = new URL(referer);
      if (r.origin === base.origin) return r.toString();
    } catch {
      /* fall through */
    }
  }
  return new URL("/", base).toString();
}

function apiError(err: unknown): Response {
  if (err instanceof Anthropic.AuthenticationError) {
    return html(
      errorPage(
        "API key rejected",
        "The Claude API rejected ANTHROPIC_API_KEY. Set it again with `npx wrangler secret put ANTHROPIC_API_KEY`. Nothing was read.",
      ),
      502,
    );
  }
  if (err instanceof Anthropic.RateLimitError) {
    return html(errorPage("Rate limited", "The Claude API is rate limiting this key. Try again in a minute. Nothing was read."), 503);
  }
  if (err instanceof Anthropic.APIError) {
    return html(errorPage(`API error${err.status ? ` ${err.status}` : ""}`, `${err.message} Nothing was read.`), 502);
  }
  throw err;
}

function todayIn(tz: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function bad(message: string): Response {
  return html(errorPage("Can't read that", message), 400);
}

function html(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "same-origin",
      "x-content-type-options": "nosniff",
    },
  });
}
