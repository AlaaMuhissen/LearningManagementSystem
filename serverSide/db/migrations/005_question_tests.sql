-- Test cases for level 3 JavaScript and Python questions.
-- The game runs the student's code against these in the browser and shows
-- which pass. Questions are reworded so they name the function to write or
-- say exactly what to print, otherwise a test couldn't call them.
--
-- Two statements. Run them one at a time. Safe to run more than once.
-- Points still also need the server's snippet check (002), so a faked
-- "all tests passed" earns nothing extra.


-- STEP 1: the table
CREATE TABLE IF NOT EXISTS question_test (
  id          SERIAL PRIMARY KEY,
  question_id INTEGER NOT NULL REFERENCES question(id) ON DELETE CASCADE,
  position    INTEGER NOT NULL,
  call_expr   TEXT,                         -- e.g. largest([3, 9, 2]); NULL = run the whole program
  inputs      JSONB   NOT NULL DEFAULT '[]', -- what input() / prompt() return, in order
  expected    TEXT    NOT NULL,             -- printed value, or lines that must appear in order
  UNIQUE (question_id, position)
);


-- STEP 2: reword the questions and add their tests (one statement: all or nothing).
-- Expect questions_reworded = 25 and tests_added = 56 (0 on a second run).
WITH new_text (id, lan, text) AS (
  VALUES
    (25, 'javascript', 'Write a function largest(numbers) that returns the largest number in the array'),
    (26, 'javascript', 'Write a recursive function factorial(n) that returns n! (for example factorial(5) is 120)'),
    (27, 'javascript', 'Write a higher-order function applyTwice(fn, x) that calls fn on x, then calls fn again on the result, and returns it'),
    (204, 'javascript', 'Write a function classifyTriangle(a, b, c) that uses nested if statements to return ''equilateral'', ''isosceles'' or ''scalene'''),
    (206, 'javascript', 'Write a function validateForm(email, password) that returns true only when the email contains @ and the password has at least 8 characters, otherwise false'),
    (213, 'javascript', 'Given const nums = [5, 120, 300, 50], write a loop that finds the first number greater than 100 and prints it with console.log'),
    (214, 'javascript', 'Write a function flatten(grid) that uses loops to turn a 2D array into a 1D array'),
    (215, 'javascript', 'Write a function totalPassing(scores) that uses filter to keep scores of 60 or more, map to add 5 to each, and reduce to return their total'),
    (222, 'javascript', 'Write a function sortNumbers(nums) that returns the numbers sorted in ascending order'),
    (223, 'javascript', 'Write a function unique(items) that returns a new array without duplicates, keeping the first time each value appears'),
    (224, 'javascript', 'Write a function average(nested) that flattens a nested array of numbers and returns their average'),
    (34, 'python', 'Write a function winner(player, computer) for rock paper scissors that returns ''player'', ''computer'' or ''tie'''),
    (35, 'python', 'Write a function bmi_category(weight, height) that calculates the BMI and returns ''Underweight'' (below 18.5), ''Normal'' (below 25), ''Overweight'' (below 30) or ''Obese'''),
    (36, 'python', 'Write a number guessing game: the secret number is 7. Keep asking for a guess with input() and print ''Too low'' or ''Too high'' until the guess is right, then print ''Correct!'''),
    (43, 'python', 'Write a function every_other(items) that uses list slicing to return every other element, starting with the first'),
    (44, 'python', 'Write a function grade_stats(grades) that returns the average, the highest and the lowest grade, in that order'),
    (45, 'python', 'Write a function double_positives(nums) that uses one list comprehension to keep the positive numbers and double them'),
    (241, 'python', 'Set a = 5 and b = 10, swap them without a temporary variable, then print a and b'),
    (249, 'python', 'Write a calculator: read a number, then an operator (+, -, * or /), then another number with input(), and print the result'),
    (250, 'python', 'Write a program that prints a triangle of stars with 4 rows: 1 star in the first row, 2 in the second, and so on'),
    (267, 'python', 'Given fruits = [''apple'', ''banana'', ''cherry''], write a loop that uses enumerate to print each index and fruit on its own line'),
    (268, 'python', 'Given names = [''Lina'', ''Omar''] and ages = [12, 13], write a loop that uses zip to print each name with its age'),
    (269, 'python', 'Write a function even_squares(n) that uses a list comprehension to return the squares of the even numbers in range(n)'),
    (276, 'python', 'Write a recursive function digit_sum(n) that returns the sum of the digits of a number (for example digit_sum(1234) is 10)'),
    (277, 'python', 'Write a function sort_by_age(people) that uses a lambda to return the list of dictionaries sorted by their ''age''')
),
reworded AS (
  UPDATE question q
  SET question_text = n.text
  FROM new_text n
  WHERE q.id = n.id AND q.level = 3 AND q."lanName" = n.lan
  RETURNING q.id
),
new_tests (question_id, position, call_expr, inputs, expected) AS (
  VALUES
    (25, 1, 'largest([3, 9, 2])', '[]', '9'),
    (25, 2, 'largest([-5, -1, -8])', '[]', '-1'),
    (25, 3, 'largest([7])', '[]', '7'),
    (26, 1, 'factorial(5)', '[]', '120'),
    (26, 2, 'factorial(1)', '[]', '1'),
    (26, 3, 'factorial(0)', '[]', '1'),
    (27, 1, 'applyTwice(n => n + 3, 1)', '[]', '7'),
    (27, 2, 'applyTwice(s => s + ''!'', ''hi'')', '[]', 'hi!!'),
    (204, 1, 'classifyTriangle(3, 3, 3)', '[]', 'equilateral'),
    (204, 2, 'classifyTriangle(3, 3, 5)', '[]', 'isosceles'),
    (204, 3, 'classifyTriangle(5, 3, 5)', '[]', 'isosceles'),
    (204, 4, 'classifyTriangle(3, 4, 5)', '[]', 'scalene'),
    (206, 1, 'validateForm(''lina@mail.com'', ''secret123'')', '[]', 'true'),
    (206, 2, 'validateForm(''linamail.com'', ''secret123'')', '[]', 'false'),
    (206, 3, 'validateForm(''lina@mail.com'', ''abc'')', '[]', 'false'),
    (213, 1, NULL, '[]', '120'),
    (214, 1, 'flatten([[1, 2], [3, 4]])', '[]', '[1, 2, 3, 4]'),
    (214, 2, 'flatten([[5], [], [6, 7]])', '[]', '[5, 6, 7]'),
    (215, 1, 'totalPassing([50, 80, 95])', '[]', '185'),
    (215, 2, 'totalPassing([57, 70])', '[]', '75'),
    (215, 3, 'totalPassing([10, 20])', '[]', '0'),
    (222, 1, 'sortNumbers([10, 1, 5])', '[]', '[1, 5, 10]'),
    (222, 2, 'sortNumbers([3, -2, 25, 100])', '[]', '[-2, 3, 25, 100]'),
    (223, 1, 'unique([1, 1, 2, 3, 3])', '[]', '[1, 2, 3]'),
    (223, 2, 'unique([''a'', ''b'', ''a''])', '[]', '[''a'', ''b'']'),
    (224, 1, 'average([[1, 2], [3, 4]])', '[]', '2.5'),
    (224, 2, 'average([[10], [20, 30]])', '[]', '20'),
    (34, 1, 'winner(''rock'', ''scissors'')', '[]', 'player'),
    (34, 2, 'winner(''rock'', ''paper'')', '[]', 'computer'),
    (34, 3, 'winner(''scissors'', ''paper'')', '[]', 'player'),
    (34, 4, 'winner(''paper'', ''paper'')', '[]', 'tie'),
    (35, 1, 'bmi_category(50, 1.8)', '[]', 'Underweight'),
    (35, 2, 'bmi_category(70, 1.75)', '[]', 'Normal'),
    (35, 3, 'bmi_category(85, 1.75)', '[]', 'Overweight'),
    (35, 4, 'bmi_category(110, 1.75)', '[]', 'Obese'),
    (36, 1, NULL, '["3", "9", "7"]', 'Too low
Too high
Correct'),
    (36, 2, NULL, '["7"]', 'Correct'),
    (43, 1, 'every_other([1, 2, 3, 4, 5])', '[]', '[1, 3, 5]'),
    (43, 2, 'every_other([''a'', ''b'', ''c'', ''d''])', '[]', '[''a'', ''c'']'),
    (44, 1, 'grade_stats([80, 90, 70])', '[]', '(80.0, 90, 70)'),
    (44, 2, 'grade_stats([100])', '[]', '(100.0, 100, 100)'),
    (45, 1, 'double_positives([1, -2, 3])', '[]', '[2, 6]'),
    (45, 2, 'double_positives([-1, 0])', '[]', '[]'),
    (241, 1, NULL, '[]', '10 5'),
    (249, 1, NULL, '["6", "*", "7"]', '42'),
    (249, 2, NULL, '["9", "-", "4"]', '5'),
    (249, 3, NULL, '["8", "/", "2"]', '4'),
    (250, 1, NULL, '[]', '*
**
***
****'),
    (267, 1, NULL, '[]', '0 apple
1 banana
2 cherry'),
    (268, 1, NULL, '[]', 'Lina 12
Omar 13'),
    (269, 1, 'even_squares(10)', '[]', '[0, 4, 16, 36, 64]'),
    (269, 2, 'even_squares(3)', '[]', '[0, 4]'),
    (276, 1, 'digit_sum(1234)', '[]', '10'),
    (276, 2, 'digit_sum(7)', '[]', '7'),
    (276, 3, 'digit_sum(905)', '[]', '14'),
    (277, 1, 'sort_by_age([{''name'': ''A'', ''age'': 30}, {''name'': ''B'', ''age'': 20}])', '[]', '[{''name'': ''B'', ''age'': 20}, {''name'': ''A'', ''age'': 30}]')
),
added AS (
  INSERT INTO question_test (question_id, position, call_expr, inputs, expected)
  SELECT t.question_id, t.position, t.call_expr, t.inputs::jsonb, t.expected
  FROM new_tests t
  JOIN question q ON q.id = t.question_id AND q.level = 3
  ON CONFLICT (question_id, position) DO NOTHING
  RETURNING 1
)
SELECT (SELECT COUNT(*) FROM reworded) AS questions_reworded,
       (SELECT COUNT(*) FROM added)    AS tests_added;
