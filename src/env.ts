/** Bindings and vars from wrangler.jsonc, plus the one secret. */
export interface Env {
  DB: D1Database;
  /** Secret: `wrangler secret put ANTHROPIC_API_KEY`. Never in code, never in the client. */
  ANTHROPIC_API_KEY?: string;
  /** The book as plain text, e.g. https://commonplace.jakehoover.com/entries.txt */
  BOOK_URL: string;
  /** Claude model ID that does the reading. */
  MODEL: string;
  /** IANA time zone used for the form's default date. */
  TIMEZONE: string;
  /** "1" only under `npm run dev` (wrangler dev --var LOCAL_DEV:1); never set in production. */
  LOCAL_DEV?: string;
}
