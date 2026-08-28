-- One row per reading. This log is the eval set for the phase-2 submission screener.
CREATE TABLE readings (
  id          TEXT PRIMARY KEY,          -- crypto.randomUUID()
  created_at  TEXT NOT NULL,             -- ISO 8601, UTC
  entry_date  TEXT NOT NULL,             -- YYYY-MM-DD, as submitted
  context     TEXT NOT NULL DEFAULT '',  -- one line on where the passage came from
  passage     TEXT NOT NULL,
  model       TEXT NOT NULL,             -- the model that actually answered (response.model)
  verdict     TEXT NOT NULL,             -- KEEP | PASS | UNCLEAR | REFUSED
  reason      TEXT NOT NULL,
  raw         TEXT NOT NULL,             -- the full answer, so parsing can be redone later
  book_sha256 TEXT NOT NULL,             -- hash of entries.txt the reader saw; the book grows
  published   INTEGER                    -- NULL undecided, 1 yes, 0 no; set by hand, later
);
CREATE INDEX readings_created_at ON readings (created_at);
