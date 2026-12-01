-- Remove questions that were inserted twice into the same topic.
--
-- 8 topics (html Links, Images, Tables, Forms; css Flexbox; javascript Functions;
-- python Conditionals, Lists) got two copies of their questions, so the game
-- showed 6 challenges per level with each question twice. After this every
-- topic has 9 questions (3 per level), 216 in total.
--
-- For each duplicate the lowest id is kept. Hints and point records that point
-- at a removed copy are moved to the kept one. Points students already have are
-- not taken away.
--
-- THIS SCRIPT DOES NOT COMMIT. Check the result sets, then run COMMIT;
-- If anything looks wrong, run ROLLBACK; and nothing changes.

BEGIN;

-- 1. Map each duplicate to the copy that stays
CREATE TEMP TABLE dup_map ON COMMIT DROP AS
SELECT q.id AS dup_id, k.keep_id
FROM question q
JOIN LATERAL (
  SELECT MIN(q2.id) AS keep_id
  FROM question q2
  WHERE q2.topic_id = q.topic_id
    AND q2.level = q.level
    AND q2.question_text = q.question_text
) k ON true
WHERE k.keep_id <> q.id;

-- JavaScript Functions: 197 is 27 without the words "and calls it"
INSERT INTO dup_map (dup_id, keep_id)
SELECT 197, 27
WHERE EXISTS (
    SELECT 1 FROM question a JOIN question b ON a.topic_id = b.topic_id AND a.level = b.level
    WHERE a.id = 197 AND b.id = 27
  )
  AND NOT EXISTS (SELECT 1 FROM dup_map WHERE dup_id = 197);

-- Preview: expect 71 rows
SELECT d.dup_id, d.keep_id, t."lanName", t.topic_name, q.level, q.question_text
FROM dup_map d
JOIN question q ON q.id = d.dup_id
JOIN topics t ON t.id = q.topic_id
ORDER BY d.dup_id;

-- 2. Move points records to the kept question (unless the student already has it)
UPDATE points_award pa
SET source_id = d.keep_id
FROM dup_map d
WHERE pa.source_type = 'question'
  AND pa.source_id = d.dup_id
  AND NOT EXISTS (
    SELECT 1 FROM points_award p2
    WHERE p2.user_id = pa.user_id AND p2.source_type = 'question' AND p2.source_id = d.keep_id
  );
DELETE FROM points_award pa
USING dup_map d
WHERE pa.source_type = 'question' AND pa.source_id = d.dup_id;

-- 3. Move hint history to the kept question
UPDATE hint_usage hu
SET question_id = d.keep_id
FROM dup_map d
WHERE hu.question_id = d.dup_id;

-- 4. Delete the duplicates' answers, then the duplicates
DELETE FROM answer a USING dup_map d WHERE a.question_id = d.dup_id;
DELETE FROM question q USING dup_map d WHERE q.id = d.dup_id;

-- 5. Make each level's question count match what is left (shows the rows it changed)
UPDATE level l
SET "questionsNum" = c.n
FROM (
  SELECT syllabus_id, topic_id, level, COUNT(*)::int AS n
  FROM question
  GROUP BY syllabus_id, topic_id, level
) c
WHERE c.syllabus_id = l.syllabus_id
  AND c.topic_id = l.topic_id
  AND c.level = l.current_level
  AND l."questionsNum" IS DISTINCT FROM c.n
RETURNING l.topic_id, l.current_level, l."questionsNum";

-- 6. Students who got past question 3 in those levels: cap at the new count and
--    mark the level complete (shows the rows it changed)
UPDATE level_progress lp
SET "currQuestion" = l."questionsNum", completed = true
FROM topic_progress tp
JOIN topics t
  ON t.topic_name = tp."topicName"
 AND t.language_id = tp.language_id
 AND t.syllabus_id = tp.syllabus_id
JOIN level l
  ON l.topic_id = t.id
 AND l.syllabus_id = t.syllabus_id
WHERE tp.id = lp.topic_id
  AND l.current_level = lp.level_id
  AND lp."currQuestion" > l."questionsNum"
RETURNING lp.id, lp.student_id, t.topic_name, lp.level_id, lp."currQuestion";

-- 7. Check: expect 216 questions, and 9 per topic (24 rows, all 9)
SELECT COUNT(*) AS total_questions FROM question;
SELECT t.id, t."lanName", t.topic_name, COUNT(q.id) AS questions
FROM topics t LEFT JOIN question q ON q.topic_id = t.id
GROUP BY t.id, t."lanName", t.topic_name
ORDER BY t.id;

-- If the numbers above are right:   COMMIT;
-- Otherwise:                         ROLLBACK;
