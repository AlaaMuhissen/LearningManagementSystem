-- My Website: each student builds one web page.
-- The page is stored both as the block list (for block mode) and as the
-- HTML and CSS it produces (what the preview and the missions use).
-- Mission rewards go into points_award like question rewards, so each
-- mission pays out once.
--
-- Three statements. Safe to run more than once.


-- STEP 1: one website per user
CREATE TABLE IF NOT EXISTS student_site (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  mode       TEXT        NOT NULL DEFAULT 'blocks' CHECK (mode IN ('blocks', 'code')),
  blocks     JSONB       NOT NULL DEFAULT '{}',
  html       TEXT        NOT NULL DEFAULT '',
  css        TEXT        NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- STEP 2 and 3: allow website missions as a reward source
ALTER TABLE points_award DROP CONSTRAINT IF EXISTS points_award_source_type_check;

ALTER TABLE points_award ADD CONSTRAINT points_award_source_type_check
  CHECK (source_type IN ('question', 'teacher_exercise', 'site_mission'));
