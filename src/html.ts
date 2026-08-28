import type { Reading } from "./db";

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
}
const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const CSS = `
:root { color-scheme: light dark; --bg: #fff; --fg: #1a1a1a; --muted: #6b6b6b; --line: #dcdcdc; }
@media (prefers-color-scheme: dark) { :root { --bg: #121212; --fg: #e6e6e6; --muted: #9a9a9a; --line: #333; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg);
  font: 16px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
header, main { max-width: 42rem; margin: 0 auto; padding: 0 1rem; }
header { padding-top: 1rem; display: flex; justify-content: space-between; align-items: baseline; }
header a { color: inherit; text-decoration: none; }
header .name { font-weight: 600; letter-spacing: .02em; }
header .log { font-size: .85rem; color: var(--muted); }
main { padding-bottom: 5rem; }
h1 { font-size: 1.1rem; font-weight: 600; margin: 1.5rem 0 .5rem; }
h2 { font-size: .8rem; margin: 2.5rem 0 .5rem; color: var(--muted); text-transform: uppercase; letter-spacing: .08em; }
label { display: block; margin: 1rem 0 .3rem; font-size: .85rem; color: var(--muted); }
textarea, input[type=text], input[type=date] { width: 100%; font: inherit; padding: .6rem .7rem;
  border: 1px solid var(--line); border-radius: 8px; background: transparent; color: inherit; }
textarea { min-height: 14rem; resize: vertical; line-height: 1.5; }
button { font: inherit; cursor: pointer; }
form.read button[type=submit] { display: block; width: 100%; margin-top: 1.2rem; padding: .85rem;
  border: 0; border-radius: 8px; background: var(--fg); color: var(--bg); font-weight: 600; }
.hint { font-size: .85rem; color: var(--muted); margin-top: .8rem; }
article.reading { border-top: 1px solid var(--line); padding: 1rem 0; }
.meta { font-size: .85rem; color: var(--muted); }
.meta a { color: inherit; }
.verdict { font-weight: 700; color: var(--fg); }
.first { margin: .4rem 0; font-style: italic; }
.reason { margin: .4rem 0; }
form.published { display: flex; flex-wrap: wrap; gap: .4rem; align-items: center;
  font-size: .85rem; color: var(--muted); margin-top: .6rem; }
form.published button { padding: .3rem .8rem; border: 1px solid var(--line); border-radius: 999px;
  background: transparent; color: var(--fg); font-size: .85rem; }
form.published button[aria-pressed=true] { background: var(--fg); color: var(--bg); border-color: var(--fg); }
blockquote.passage { margin: 1rem 0; padding: 0 0 0 1rem; border-left: 3px solid var(--line); white-space: pre-wrap; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: .3rem 1rem; font-size: .9rem; margin: 1rem 0; }
dt { color: var(--muted); } dd { margin: 0; overflow-wrap: anywhere; }
.error { border: 1px solid var(--line); border-radius: 8px; padding: 1rem; margin-top: 1.5rem; }
.empty { color: var(--muted); }
`;

export function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="light dark">
<title>${esc(title)}</title>
<style>${CSS}</style>
</head>
<body>
<header><a class="name" href="/">curator</a> <a class="log" href="/readings.jsonl">readings.jsonl</a></header>
<main>
${body}
</main>
</body>
</html>`;
}

export function indexPage(o: {
  today: string;
  readings: Reading[];
  bookUrl: string;
  model: string;
}): string {
  const list = o.readings.length
    ? o.readings.map(readingCard).join("\n")
    : `<p class="empty">No readings yet.</p>`;
  return layout(
    "curator",
    `<h1>Read a candidate cold</h1>
<form method="post" action="/read" class="read">
  <label for="passage">Passage</label>
  <textarea id="passage" name="passage" required maxlength="20000" autocomplete="off" spellcheck="false"></textarea>
  <label for="date">Date</label>
  <input id="date" name="date" type="date" value="${esc(o.today)}" required>
  <label for="context">Context</label>
  <input id="context" name="context" type="text" maxlength="300" autocomplete="off" placeholder="one line on where it came from">
  <button type="submit">Read it</button>
  <p class="hint">A fresh <code>${esc(o.model)}</code> reads <a href="${esc(o.bookUrl)}">the book so far</a> and this candidate, then answers KEEP or PASS. Every reading is logged. Publishing stays manual.</p>
</form>

<h2>Readings</h2>
${list}`,
  );
}

function readingCard(r: Reading): string {
  return `<article class="reading">
  <p class="meta"><time datetime="${esc(r.entry_date)}">${esc(r.entry_date)}</time> · <span class="verdict">${esc(r.verdict)}</span> · <a href="/readings/${esc(r.id)}">open</a></p>
  <p class="first">${esc(firstLine(r.passage))}</p>
  <p class="reason">${esc(r.reason)}</p>
  ${publishedControl(r)}
</article>`;
}

export function readingPage(r: Reading): string {
  return layout(
    `${r.verdict} · ${r.entry_date}`,
    `<h1><span class="verdict">${esc(r.verdict)}</span></h1>
<p class="reason">${esc(r.reason)}</p>
${publishedControl(r)}
<dl>
  <dt>date</dt><dd>${esc(r.entry_date)}</dd>
  <dt>context</dt><dd>${esc(r.context) || "<span class='empty'>none</span>"}</dd>
  <dt>model</dt><dd>${esc(r.model)}</dd>
  <dt>read at</dt><dd>${esc(r.created_at)}</dd>
  <dt>book</dt><dd>sha256 ${esc(r.book_sha256.slice(0, 12))}…</dd>
</dl>
<blockquote class="passage">${esc(r.passage)}</blockquote>
<details><summary class="empty">raw answer</summary><blockquote class="passage">${esc(r.raw)}</blockquote></details>
<p><a href="/">← all readings</a></p>`,
  );
}

function publishedControl(r: Reading): string {
  const pressed = (v: number | null) => (r.published === v ? ` aria-pressed="true"` : "");
  return `<form method="post" action="/published" class="published">
    <input type="hidden" name="id" value="${esc(r.id)}">
    <span>published</span>
    <button name="published" value="yes"${pressed(1)}>yes</button>
    <button name="published" value="no"${pressed(0)}>no</button>
    <button name="published" value="clear"${pressed(null)}>undecided</button>
  </form>`;
}

export function errorPage(title: string, message: string): string {
  return layout(
    title,
    `<div class="error"><h1>${esc(title)}</h1><p>${esc(message)}</p><p><a href="/">← back</a></p></div>`,
  );
}

function firstLine(passage: string, max = 140): string {
  const line = passage.split("\n").map((l) => l.trim()).find((l) => l.length > 0) ?? "";
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}
