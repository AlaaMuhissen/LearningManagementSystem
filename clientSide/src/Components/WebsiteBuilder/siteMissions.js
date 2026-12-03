// Missions for the My Website builder.
//
// This file exists twice and must stay identical:
//   serverSide/services/siteMissions.js            (decides who gets XP)
//   clientSide/src/Components/WebsiteBuilder/siteMissions.js  (shows the checkmarks)
// A server test fails if the two copies differ.
//
// Every check looks at the page's HTML and CSS, so a mission can be done in
// block mode or in code mode.

const stripComments = (s) => String(s || '').replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
const textOf = (s) => s.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim();
const words = (s) => textOf(s).split(/\s+/).filter(Boolean).length;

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

export const SITE_MISSIONS = [
  {
    id: 1,
    title: 'Give your page a big title',
    tip: 'Add a Title block, or write an <h1> in the HTML.',
    xp: 10,
    check: ({ html }) => elements(html, 'h1').some((inner) => textOf(inner).length > 0),
  },
  {
    id: 2,
    title: 'Write a sentence about yourself (at least 5 words)',
    tip: 'Add a Text block, or write a <p> in the HTML.',
    xp: 10,
    check: ({ html }) => elements(html, 'p').some((inner) => words(inner) >= 5),
  },
  {
    id: 3,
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
    title: 'Add 3 stickers',
    tip: 'Add a Stickers block and pick 3, or use class="sticker" in the HTML.',
    xp: 10,
    check: ({ html }) => (html.match(/class\s*=\s*["'][^"']*\bsticker\b[^"']*["']/gi) || []).length >= 3,
  },
  {
    id: 5,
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
    title: 'Add a button',
    tip: 'Add a Button block, or write a <button> in the HTML.',
    xp: 10,
    check: ({ html }) => elements(html, 'button').some((inner) => textOf(inner).length > 0),
  },
  {
    id: 7,
    title: 'Code mode: write your own CSS rule for p',
    tip: 'Switch to Code, open CSS and add something like: p { color: purple; }',
    xp: 20,
    check: ({ css }) => ruleValue(css, 'p', '[a-z-]+') !== null,
  },
];

/** Ids of the missions this page passes. */
export function passedMissions({ html, css }) {
  const page = { html: stripComments(html), css: stripComments(css) };
  return SITE_MISSIONS.filter((m) => {
    try {
      return m.check(page);
    } catch {
      return false;
    }
  }).map((m) => m.id);
}
