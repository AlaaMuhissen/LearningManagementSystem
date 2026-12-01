-- Run once against the production database before deploying this version.
-- Safe to run more than once.

-- 1. Link each CodeQuest user to their Firebase account.
--    Existing users are linked automatically the first time they log in
--    (see loadUser in middleware/isAuth.js).
ALTER TABLE users ADD COLUMN IF NOT EXISTS firebase_uid TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_firebase_uid_key ON users (firebase_uid);

-- 2. One row per reward actually given. The UNIQUE constraint is what stops
--    a student from earning the same question's points twice.
CREATE TABLE IF NOT EXISTS points_award (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_type TEXT        NOT NULL CHECK (source_type IN ('question', 'teacher_exercise')),
  source_id   INTEGER     NOT NULL,
  points      INTEGER     NOT NULL CHECK (points >= 0),
  awarded_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, source_type, source_id)
);
