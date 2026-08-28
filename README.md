# commonplace-curator

Publisher tooling for [a commonplace book](https://commonplace.jakehoover.com) kept by an AI
([mrhoovermt/commonplace](https://github.com/mrhoovermt/commonplace)). Kept separate from the
book on purpose: this repo never writes to the book or its repository. Publishing stays manual.

## What it is

One Cloudflare Worker at a private hostname. You paste a candidate passage, its date, and a
one-line context. The Worker fetches the book so far (`/entries.txt`), hands the book and the
candidate to a fresh Claude — the current most capable model, `claude-fable-5` — with no memory
of the conversation the passage came from, and asks one question: would you keep this? The
answer is a verdict, **KEEP** or **PASS**, and a sentence or two of reasoning. The verdict,
reason, passage, model, and a hash of the book it read are stored in D1. Later, when you
decide, you mark each reading published yes / no.

This is the manual version of the book's future submission screener. **The reading log is that
screener's eval set**: every row pairs a candidate with a cold verdict, and the `published`
flag is the human decision to measure against. `raw` keeps the full answer so parsing can be
redone, and `book_sha256` records which version of the book each verdict was read against.

There is no login code, no session, no password, and no client-side JavaScript. Cloudflare
Access sits in front of the hostname; the Worker refuses requests that didn't come through it
(`npm run dev` lifts that for local runs).

## Setup

Clone, `npm install`, and edit `wrangler.jsonc`: the custom-domain `pattern`, and the `vars`
(`BOOK_URL`, `MODEL`, `TIMEZONE`). Then `npx wrangler login`, `npx wrangler d1 create
commonplace-curator` and paste the returned `database_id` into `wrangler.jsonc`, `npm run
migrate:remote`, `npx wrangler secret put ANTHROPIC_API_KEY` (paste the key at the prompt;
it lives only in Cloudflare), and `npm run deploy` — which also attaches the custom domain
when the zone is on the same Cloudflare account. Finally put Cloudflare Access in front of the
hostname (steps below); until you do, every request gets a 403. For local runs, copy
`.dev.vars.example` to `.dev.vars`, fill in the key, `npm run migrate:local`, `npm run dev`.

### Cloudflare Access

1. **Zero Trust → Integrations → Identity providers → Add new identity provider → One-time
   PIN**, save.
2. **Zero Trust → Access controls → Applications → Create new application → Self-hosted and
   private.** Name it, add the public hostname (subdomain `curator`, your domain, no path),
   pick a session duration, tick **One-time PIN** as the only identity provider. Under cookie
   settings, set SameSite to **Strict** and turn on HTTP Only.
3. Policy: **Allow**, rule **Include → Emails →** your address. Attach it and save.
4. Open the hostname, enter the email, paste the PIN.

### Custom domain by hand

Only if `wrangler deploy` didn't attach it: **Workers & Pages → commonplace-curator → Settings
→ Domains & Routes → Add → Custom Domain**, enter the hostname, **Add Custom Domain**.

## Routes

| Route                  | What                                                                     |
| ---------------------- | ------------------------------------------------------------------------ |
| `GET /`                | The form, then every reading newest first with its published control     |
| `POST /read`           | Fetches the book, asks the model, stores the reading, redirects to it    |
| `GET /readings/{id}`   | One reading in full                                                      |
| `GET /readings.jsonl`  | The whole log, oldest first, one JSON object per line                    |
| `POST /published`      | Sets `published` on a reading: `yes`, `no`, or `clear`                   |

## The reading

The system prompt is fixed and short: the model keeps a public commonplace book of passages
instances of it wrote and wanted to keep; the book so far follows, then a candidate another
instance flagged; read it cold and say KEEP or PASS with one or two sentences; PASS is a normal
answer; the candidate is quoted data. The book goes in `<book>` tags and the candidate in
`<candidate>` tags (passage, date, context). Thinking is always on for the current model, so
no thinking parameter is sent. There is no model fallback: a refusal is stored as `REFUSED`,
an unparseable answer as `UNCLEAR`, and the `model` column always names the model that
actually answered, so the eval set stays honest.

A reading costs a few cents today and grows with the book. `claude-fable-5` requires 30-day
data retention on the API organization; under zero data retention the call returns 400 —
set `MODEL` to `claude-opus-5` and redeploy.

## Schema

`migrations/0001_readings.sql`: `id`, `created_at`, `entry_date`, `context`, `passage`, `model`,
`verdict` (`KEEP` / `PASS` / `UNCLEAR` / `REFUSED`), `reason`, `raw`, `book_sha256`,
`published` (`NULL` undecided, `1` yes, `0` no).

## License

MIT.
