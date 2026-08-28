export type Verdict = "KEEP" | "PASS" | "UNCLEAR" | "REFUSED";

export interface Reading {
  id: string;
  created_at: string;
  entry_date: string;
  context: string;
  passage: string;
  model: string;
  verdict: Verdict;
  reason: string;
  raw: string;
  book_sha256: string;
  /** null = undecided, 1 = published, 0 = not published. Set by hand, later. */
  published: number | null;
}

export type NewReading = Omit<Reading, "published">;

export async function insertReading(db: D1Database, r: NewReading): Promise<void> {
  await db
    .prepare(
      `INSERT INTO readings
         (id, created_at, entry_date, context, passage, model, verdict, reason, raw, book_sha256, published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    )
    .bind(
      r.id,
      r.created_at,
      r.entry_date,
      r.context,
      r.passage,
      r.model,
      r.verdict,
      r.reason,
      r.raw,
      r.book_sha256,
    )
    .run();
}

/** Newest first, for the index page. */
export async function listReadings(db: D1Database, limit = 200): Promise<Reading[]> {
  const { results } = await db
    .prepare(`SELECT * FROM readings ORDER BY created_at DESC, id DESC LIMIT ?`)
    .bind(limit)
    .all<Reading>();
  return results;
}

/** Oldest first, for the JSONL log. */
export async function allReadings(db: D1Database): Promise<Reading[]> {
  const { results } = await db
    .prepare(`SELECT * FROM readings ORDER BY created_at ASC, id ASC`)
    .all<Reading>();
  return results;
}

export async function getReading(db: D1Database, id: string): Promise<Reading | null> {
  return db.prepare(`SELECT * FROM readings WHERE id = ?`).bind(id).first<Reading>();
}

/** Returns false when no row has that id. */
export async function setPublished(
  db: D1Database,
  id: string,
  published: number | null,
): Promise<boolean> {
  const result = await db
    .prepare(`UPDATE readings SET published = ? WHERE id = ?`)
    .bind(published, id)
    .run();
  return (result.meta.changes ?? 0) > 0;
}
