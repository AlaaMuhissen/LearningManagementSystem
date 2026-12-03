-- Four drag-and-drop questions have blocks from two languages mixed together:
--   #28  Python  "if statement that checks if a number is positive" also has the JavaScript blocks
--   #198 JavaScript, same question, also has the Python blocks
--   #164 CSS     "select an element by its id" also has JavaScript blocks
--   #225 JavaScript, same question, also has the CSS blocks
-- Nobody can solve these: the correct answer is code in two languages at once.
-- This deletes only the blocks in the wrong language (12 rows), matched by exact text.
--
-- One statement: it either does everything or nothing. Expect blocks_removed = 12
-- (0 if you run it again).

WITH wrong (question_id, value) AS (
  VALUES
    (28,  'if (n > 0) {'),
    (28,  'console.log("Positive");'),
    (28,  '}'),
    (198, 'if n > 0:'),
    (198, '    print("Positive")'),
    (164, 'let el = document.getElementById('),
    (164, '"myDiv"'),
    (164, ');'),
    (225, '#header {'),
    (225, 'background:'),
    (225, 'navy;'),
    (225, '}')
),
removed AS (
  DELETE FROM answer a
  USING wrong w
  WHERE a.question_id = w.question_id AND a.value = w.value
  RETURNING a.question_id
)
SELECT COUNT(*) AS blocks_removed FROM removed;
