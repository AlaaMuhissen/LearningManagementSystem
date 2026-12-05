-- My Website, part 2: JavaScript and hosting.
--
-- js            the page's JavaScript (code mode)
-- slug          the name in the public address: /s/<slug>
-- review_*      a version the student sent to their teacher, waiting for approval
-- live_*        the approved version anyone can open at /s/<slug>
--
-- Two statements. Safe to run more than once.


-- STEP 1: new columns
ALTER TABLE student_site
  ADD COLUMN IF NOT EXISTS js          TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS slug        TEXT,
  ADD COLUMN IF NOT EXISTS review_html TEXT,
  ADD COLUMN IF NOT EXISTS review_css  TEXT,
  ADD COLUMN IF NOT EXISTS review_js   TEXT,
  ADD COLUMN IF NOT EXISTS review_at   TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS live_html   TEXT,
  ADD COLUMN IF NOT EXISTS live_css    TEXT,
  ADD COLUMN IF NOT EXISTS live_js     TEXT,
  ADD COLUMN IF NOT EXISTS live_at     TIMESTAMPTZ;


-- STEP 2: two students can't have the same address
CREATE UNIQUE INDEX IF NOT EXISTS student_site_slug_key ON student_site (slug);
