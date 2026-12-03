import { consoleRuntime } from './consoleRuntime';
import { addLoopGuards, LOOP_GUARD_RUNTIME } from './loopGuard';

// Pages shown in the sandboxed preview iframe. Each page gets a one-line
// "bridge" script that forwards console output and errors to the parent page
// with postMessage, tagged with a token so only this run's messages count.

const BASE_STYLE = `
    * { box-sizing: border-box; }
    body { font-family: -apple-system, sans-serif; padding: 16px; margin: 0; font-size: 14px; line-height: 1.6; color: #333; }
    a { color: #007aff; }
    img { max-width: 100%; height: auto; }
    button { cursor: pointer; padding: 6px 14px; }
    table { border-collapse: collapse; width: 100%; }
    td, th { border: 1px solid #ccc; padding: 6px 10px; text-align: left; }
    ul, ol { padding-left: 20px; }
    nav { display: flex; gap: 12px; padding: 8px 0; }`;

// One line, so it never shifts the line numbers of the student's code
const bridge = (token, lineOffset, inputs) => {
  const script = `var __cqSend = function (t, x) { parent.postMessage({ __cq: ${JSON.stringify(token)}, type: t, text: x }, '*'); };`
    + consoleRuntime(JSON.stringify(inputs)) + LOOP_GUARD_RUNTIME
    + `window.onerror = function (m, s, l) { __cqSend('error', JSON.stringify({ message: String(m).replace(/^Uncaught /, ''), line: l ? l - ${lineOffset} : undefined })); return true; };`
    + `window.addEventListener('load', function () { __cqSend('loaded', ''); });`;
  return `<script>${script.replace(/\n/g, ' ')}</script>`;
};

const linesBefore = (text) => text.split('\n').length - 1;
const escapeScript = (code) => code.replace(/<\/script/gi, '<\\/script');

/** HTML: the student's markup in a styled page (or their own full document). */
export function buildHtmlDoc(code, token, inputs = []) {
  if (/<html[\s>]/i.test(code)) {
    // A full document: put the bridge first in <head> (or at the very start)
    const b = bridge(token, 0, inputs);
    return /<head[^>]*>/i.test(code)
      ? code.replace(/<head[^>]*>/i, (m) => m + b)
      : b + code;
  }
  const before = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>${BASE_STYLE}
  </style>
`;
  const head = before + 'BRIDGE\n</head>\n<body>\n';
  return head.replace('BRIDGE', bridge(token, linesBefore(head), inputs)) + `${code}\n</body>\n</html>`;
}

/** CSS: the student's styles applied to a sample page with common elements. */
export function buildCssDoc(code, token) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  ${bridge(token, 0, [])}
  <style>
    /* Base styles */${BASE_STYLE}
    .card { border: 1px solid #ccc; padding: 12px; border-radius: 6px; margin: 8px 0; }
    .container { display: flex; gap: 8px; margin: 8px 0; }
    .item { border: 1px solid #ccc; padding: 8px; flex: 1; }
  </style>
  <style>
${code}
  </style>
</head>
<body>
  <header><h1>Heading 1</h1></header>
  <h2>Heading 2</h2>
  <h3>Heading 3</h3>
  <p>This is a paragraph of text to show your styles.</p>
  <blockquote>A quote to style.</blockquote>
  <div class="card">This is a card div</div>
  <div class="container">
    <div class="item">Item 1</div>
    <div class="item">Item 2</div>
    <div class="item">Item 3</div>
  </div>
  <div class="box"></div>
  <a href="#">This is a link, click me!</a>
  <br><br>
  <button>Click me</button>
  <ul><li>List item 1</li><li>List item 2</li></ul>
  <table>
    <tr><th>Name</th><th>Score</th></tr>
    <tr><td>Lina</td><td>95</td></tr>
    <tr><td>Omar</td><td>88</td></tr>
    <tr><td>Sara</td><td>91</td></tr>
  </table>
  <form><label for="name">Name</label> <input id="name" placeholder="Your name"></form>
  <footer><p>Footer</p></footer>
</body>
</html>`;
}

// Elements that the JavaScript DOM questions use (#box, #btn, #panel, ul ...)
const DOM_STARTER = `
  <h2 id="title">My page</h2>
  <div id="box" class="box"></div>
  <p id="output"></p>
  <button id="btn">Click me</button>
  <button id="toggle">Toggle</button>
  <div id="panel" class="panel">I'm the panel</div>
  <ul id="list"><li>First item</li></ul>
  <form id="form">
    <input id="name" placeholder="Name">
    <input id="email" placeholder="Email">
    <input id="password" type="password" placeholder="Password">
    <button type="submit" id="submit">Submit</button>
  </form>
  <p id="error" class="error"></p>
  <p>Count: <span id="count">0</span></p>`;

/** JavaScript that uses the page (document, getElementById ...): run it on a starter page. */
export function buildDomJsDoc(code, token, inputs = []) {
  const before = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>${BASE_STYLE}
    .box { width: 100px; height: 100px; background: #4fc3f7; border-radius: 8px; margin: 8px 0; }
    .panel { padding: 10px; background: #f1f5ff; border-radius: 6px; margin: 8px 0; }
    .hidden { display: none; }
    .error { color: #d32f2f; }
    .done { text-decoration: line-through; color: #888; }
    form { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
  </style>
  BRIDGE
</head>
<body>${DOM_STARTER}
<script>
`;
  const offset = linesBefore(before);
  const doc = before.replace('BRIDGE', bridge(token, offset, inputs))
    + escapeScript(addLoopGuards(code))
    + '\n</script>\n</body>\n</html>';
  return doc;
}
