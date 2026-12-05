// Missions for the My Website builder.
//
// This file exists twice and must stay identical:
//   serverSide/services/siteMissions.js            (decides who gets XP)
//   clientSide/src/Components/WebsiteBuilder/siteMissions.js  (shows the checkmarks)
// A server test fails if the two copies differ.
//
// Level 1 (HTML and CSS) can be done in block mode or code mode.
// Level 2 (JavaScript) needs code mode, and opens once Level 1 is complete.
// Every check reads the page's HTML, CSS and JavaScript as text.

const stripMarkupComments = (s) => String(s || '').replace(/<!--[\s\S]*?-->/g, '');
const stripBlockComments = (s) => String(s || '').replace(/\/\*[\s\S]*?\*\//g, '');
// Line comments, but not the // inside "https://..."
const stripJsComments = (s) => stripBlockComments(s).replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');

const textOf = (s) => s.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim();
const words = (s) => textOf(s).split(/\s+/).filter(Boolean).length;
const escapeRe = (s) => s.replace(/[$]/g, '\\$');

// All "<tag ...>inner</tag>" matches in the HTML
const elements = (html, tag) => {
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'gi');
  return [...html.matchAll(re)].map((m) => m[1]);
};

// The value of a CSS property inside the rule(s) for a selector, e.g. body { background-color: ... }
const ruleValue = (css, selector, property) => {
  const re = new RegExp(`(^|[}\\s,])${selector}\\s*\\{([^}]*)\\}`, 'gi');
  for (const m of css.matchAll(re)) {
    const prop = new RegExp(`(^|;|\\s)${property}\\s*:\\s*([^;]+)`, 'i').exec(m[2]);
    if (prop) return prop[2].trim();
  }
  return null;
};

const WHITE = ['#fff', '#ffffff', 'white', 'rgb(255, 255, 255)', 'rgb(255,255,255)'];

// Names of functions the kid wrote: function go() {}, const go = () => {}, const go = function () {}
const functionNames = (js) => [
  ...[...js.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]),
  ...[...js.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/g)].map((m) => m[1]),
];

const countWord = (text, name) => (text.match(new RegExp(`(^|[^\\w$])${escapeRe(name)}(?![\\w$])`, 'g')) || []).length;

export const SITE_MISSIONS = [
  // ---------- Level 1: HTML and CSS ----------
  {
    id: 1,
    level: 1,
    title: 'Give your page a big title',
    tip: 'Add a Title block, or write an <h1> in the HTML.',
    xp: 10,
    check: ({ html }) => elements(html, 'h1').some((inner) => textOf(inner).length > 0),
  },
  {
    id: 2,
    level: 1,
    title: 'Write a sentence about yourself (at least 5 words)',
    tip: 'Add a Text block, or write a <p> in the HTML.',
    xp: 10,
    check: ({ html }) => elements(html, 'p').some((inner) => words(inner) >= 5),
  },
  {
    id: 3,
    level: 1,
    title: 'Change the background color',
    tip: 'Pick a background in Page style, or set background-color on body in the CSS.',
    xp: 10,
    check: ({ css }) => {
      const value = ruleValue(css, 'body', 'background-color') || ruleValue(css, 'body', 'background');
      return !!value && !WHITE.includes(value.toLowerCase());
    },
  },
  {
    id: 4,
    level: 1,
    title: 'Add 3 stickers',
    tip: 'Add a Stickers block and pick 3, or use class="sticker" in the HTML.',
    xp: 10,
    check: ({ html }) => (html.match(/class\s*=\s*["'][^"']*\bsticker\b[^"']*["']/gi) || []).length >= 3,
  },
  {
    id: 5,
    level: 1,
    title: 'Make a list of 3 favorite things',
    tip: 'Add a List block, or write a <ul> with three <li> in the HTML.',
    xp: 10,
    check: ({ html }) =>
      [...elements(html, 'ul'), ...elements(html, 'ol')].some(
        (inner) => elements(inner, 'li').filter((li) => textOf(li).length > 0).length >= 3
      ),
  },
  {
    id: 6,
    level: 1,
    title: 'Add a button',
    tip: 'Add a Button block, or write a <button> in the HTML.',
    xp: 10,
    check: ({ html }) => elements(html, 'button').some((inner) => textOf(inner).length > 0),
  },
  {
    id: 7,
    level: 1,
    title: 'Code mode: write your own CSS rule for p',
    tip: 'Switch to Code, open CSS and add something like: p { color: purple; }',
    xp: 20,
    check: ({ css }) => ruleValue(css, 'p', '[a-z-]+') !== null,
  },

  // ---------- Level 2: JavaScript (hard) ----------
  {
    id: 8,
    level: 2,
    title: 'Make your button react when it is clicked',
    tip: "In the JS tab: document.querySelector('button').addEventListener('click', () => { ... })",
    xp: 20,
    check: ({ html, js }) =>
      /addEventListener\s*\(\s*['"]click['"]/.test(js) ||
      /\.onclick\s*=/.test(js) ||
      /\sonclick\s*=\s*["'][^"']*\S[^"']*["']/i.test(html),
  },
  {
    id: 9,
    level: 2,
    title: 'Change something on the page with JavaScript',
    tip: "Change text or style, like: title.textContent = 'Hello!' or document.body.style.backgroundColor = 'gold'",
    xp: 20,
    check: ({ js }) =>
      /\.(textContent|innerText|innerHTML)\s*\+?=(?!=)/.test(js) ||
      /\.style\.[A-Za-z]+\s*=(?!=)/.test(js) ||
      /\.classList\.(add|remove|toggle)\s*\(/.test(js),
  },
  {
    id: 10,
    level: 2,
    title: 'Count clicks with a variable',
    tip: 'Make a variable like let clicks = 0; and add 1 to it each click: clicks++',
    xp: 20,
    check: ({ js }) =>
      [...js.matchAll(/\b(?:let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*-?\d+/g)].some(([, name]) => {
        const n = escapeRe(name);
        return new RegExp(`(^|[^\\w$])(${n}\\s*(\\+\\+|\\+=|-=|--)|(\\+\\+|--)\\s*${n}(?![\\w$])|${n}\\s*=\\s*${n}\\s*[-+])`).test(js);
      }),
  },
  {
    id: 11,
    level: 2,
    title: 'Make a decision with if',
    tip: "For example: if (clicks === 10) { alert('You did it!'); }",
    xp: 20,
    check: ({ js }) => /\bif\s*\(/.test(js),
  },
  {
    id: 12,
    level: 2,
    title: 'Write your own function and use it',
    tip: 'Make a function like function cheer() { ... } and call it: cheer()',
    xp: 20,
    check: ({ html, js }) => functionNames(js).some((name) => countWord(js, name) + countWord(html, name) >= 2),
  },
  {
    id: 13,
    level: 2,
    title: 'Add a surprise with Math.random()',
    tip: 'Pick a random color, joke or emoji each click with Math.random()',
    xp: 30,
    check: ({ js }) => /\bMath\.random\s*\(/.test(js),
  },
];

export const LEVEL_1_IDS = SITE_MISSIONS.filter((m) => m.level === 1).map((m) => m.id);

/** Level 2 opens once every Level 1 mission is done. */
export const level2Unlocked = (doneIds) => LEVEL_1_IDS.every((id) => doneIds.includes(id));

/** Ids of the missions this page passes (both levels; the caller applies the lock). */
export function passedMissions({ html, css, js }) {
  const page = {
    html: stripMarkupComments(html),
    css: stripBlockComments(css),
    js: stripJsComments(js),
  };
  return SITE_MISSIONS.filter((m) => {
    try {
      return m.check(page);
    } catch {
      return false;
    }
  }).map((m) => m.id);
}
