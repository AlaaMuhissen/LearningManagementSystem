-- Remove questions that were inserted twice into the same topic.
--
-- 8 topics (html Links, Images, Tables, Forms; css Flexbox; javascript Functions;
-- python Conditionals, Lists) got two copies of their questions, so the game
-- showed 6 challenges per level with each question twice. After this every
-- topic has 9 questions (3 per level), 216 in total.
--
-- For each duplicate the lowest id is kept. Hint and point records on a removed
-- copy move to the kept one. Points students already have are not taken away.
--
-- Run the three steps ONE AT A TIME.
-- Step 2 is a single statement: it either does everything or nothing.


-- =====================================================================
-- STEP 1 (read only): preview. Expect 71 rows.
-- =====================================================================
WITH dup_map AS (
  SELECT q.id AS dup_id,
         (SELECT MIN(q2.id) FROM question q2
          WHERE q2.topic_id = q.topic_id AND q2.level = q.level
            AND q2.question_text = q.question_text) AS keep_id
  FROM question q
  UNION
  SELECT a.id, b.id
  FROM question a JOIN question b ON a.topic_id = b.topic_id AND a.level = b.level
  WHERE a.id = 197 AND b.id = 27
)
SELECT d.dup_id, d.keep_id, t."lanName", t.topic_name, q.level, q.question_text
FROM dup_map d
JOIN question q ON q.id = d.dup_id
JOIN topics t ON t.id = q.topic_id
WHERE d.dup_id <> d.keep_id
ORDER BY d.dup_id;


-- =====================================================================
-- STEP 2: remove the duplicates. Run only if step 1 showed 71 rows.
-- Returns one row of counts. Expect duplicates = 71, questions_deleted = 71.
-- =====================================================================
WITH dup_map AS (
  SELECT dup_id, keep_id FROM (
    SELECT q.id AS dup_id,
           (SELECT MIN(q2.id) FROM question q2
            WHERE q2.topic_id = q.topic_id AND q2.level = q.level
              AND q2.question_text = q.question_text) AS keep_id
    FROM question q
    UNION
    SELECT a.id, b.id
    FROM question a JOIN question b ON a.topic_id = b.topic_id AND a.level = b.level
    WHERE a.id = 197 AND b.id = 27
  ) m
  WHERE dup_id <> keep_id
),
-- Question counts per level once the duplicates are gone
new_counts AS (
  SELECT syllabus_id, topic_id, level, COUNT(*)::int AS n
  FROM question
  WHERE id NOT IN (SELECT dup_id FROM dup_map)
  GROUP BY syllabus_id, topic_id, level
),
-- Points: move to the kept question, or drop if the student already has that one
points_moved AS (
  UPDATE points_award pa SET source_id = d.keep_id
  FROM dup_map d
  WHERE pa.source_type = 'question' AND pa.source_id = d.dup_id
    AND NOT EXISTS (SELECT 1 FROM points_award p2
                    WHERE p2.user_id = pa.user_id AND p2.source_type = 'question'
                      AND p2.source_id = d.keep_id)
  RETURNING 1
),
points_dropped AS (
  DELETE FROM points_award pa
  USING dup_map d
  WHERE pa.source_type = 'question' AND pa.source_id = d.dup_id
    AND EXISTS (SELECT 1 FROM points_award p2
                WHERE p2.user_id = pa.user_id AND p2.source_type = 'question'
                  AND p2.source_id = d.keep_id)
  RETURNING 1
),
hints_moved AS (
  UPDATE hint_usage hu SET question_id = d.keep_id
  FROM dup_map d
  WHERE hu.question_id = d.dup_id
  RETURNING 1
),
answers_deleted AS (
  DELETE FROM answer a USING dup_map d WHERE a.question_id = d.dup_id
  RETURNING 1
),
questions_deleted AS (
  DELETE FROM question q USING dup_map d WHERE q.id = d.dup_id
  RETURNING 1
),
levels_fixed AS (
  UPDATE level l SET "questionsNum" = c.n
  FROM new_counts c
  WHERE c.syllabus_id = l.syllabus_id AND c.topic_id = l.topic_id
    AND c.level = l.current_level AND l."questionsNum" IS DISTINCT FROM c.n
  RETURNING 1
),
-- Students who got past the new count: cap it and mark the level complete
progress_capped AS (
  UPDATE level_progress lp SET "currQuestion" = c.n, completed = true
  FROM topic_progress tp
  JOIN topics t ON t.topic_name = tp."topicName"
               AND t.language_id = tp.language_id
               AND t.syllabus_id = tp.syllabus_id
  JOIN new_counts c ON c.topic_id = t.id AND c.syllabus_id = t.syllabus_id
  WHERE tp.id = lp.topic_id AND c.level = lp.level_id AND lp."currQuestion" > c.n
  RETURNING 1
)
SELECT
  (SELECT COUNT(*) FROM dup_map)           AS duplicates,
  (SELECT COUNT(*) FROM questions_deleted) AS questions_deleted,
  (SELECT COUNT(*) FROM answers_deleted)   AS answers_deleted,
  (SELECT COUNT(*) FROM points_moved)      AS points_moved,
  (SELECT COUNT(*) FROM points_dropped)    AS points_dropped,
  (SELECT COUNT(*) FROM hints_moved)       AS hints_moved,
  (SELECT COUNT(*) FROM levels_fixed)      AS levels_fixed,
  (SELECT COUNT(*) FROM progress_capped)   AS progress_capped;


-- =====================================================================
-- STEP 3 (read only): check. Expect 24 rows, every one with 9 questions.
-- =====================================================================
SELECT t.id, t."lanName", t.topic_name, COUNT(q.id) AS questions
FROM topics t LEFT JOIN question q ON q.topic_id = t.id
GROUP BY t.id, t."lanName", t.topic_name
ORDER BY t.id;
