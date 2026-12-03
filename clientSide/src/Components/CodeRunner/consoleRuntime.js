// Code that runs *inside* the sandbox (Web Worker or preview iframe), as text.
// It replaces console / prompt / alert so their output goes to our console
// panel through `__cqSend(type, text)`, which each sandbox defines.

export const INPUT_MISSING_MESSAGE =
  'Your program asked for input, but the Inputs box is empty. Add a line for each input.';

// Show values roughly the way a browser console does:
// [1, 2, 3]   { name: 'Sam', age: 12 }   Set(2) { 1, 2 }
export const FORMAT_RUNTIME = `
function __cqFormat(v, depth) {
  depth = depth || 0;
  if (typeof v === 'string') return depth ? "'" + v + "'" : v;
  if (v === null) return 'null';
  if (v === undefined) return 'undefined';
  if (typeof v === 'function') return v.name ? '[Function: ' + v.name + ']' : '[Function]';
  if (typeof v === 'symbol' || typeof v === 'bigint') return v.toString();
  if (typeof v !== 'object') return String(v);
  if (v instanceof Error) return v.name + ': ' + v.message;
  if (depth > 3) return Array.isArray(v) ? '[Array]' : '[Object]';
  if (Array.isArray(v)) return '[' + v.map(function (x) { return __cqFormat(x, depth + 1); }).join(', ') + ']';
  if (typeof Set !== 'undefined' && v instanceof Set) {
    return 'Set(' + v.size + ') { ' + Array.from(v).map(function (x) { return __cqFormat(x, depth + 1); }).join(', ') + ' }';
  }
  if (typeof Map !== 'undefined' && v instanceof Map) {
    return 'Map(' + v.size + ') { ' + Array.from(v).map(function (e) {
      return __cqFormat(e[0], depth + 1) + ' => ' + __cqFormat(e[1], depth + 1);
    }).join(', ') + ' }';
  }
  if (typeof Element !== 'undefined' && v instanceof Element) {
    return '<' + v.tagName.toLowerCase() + (v.id ? ' id="' + v.id + '"' : '') + '>';
  }
  var keys = Object.keys(v);
  if (!keys.length) return '{}';
  return '{ ' + keys.map(function (k) { return k + ': ' + __cqFormat(v[k], depth + 1); }).join(', ') + ' }';
}
function __cqArgs(args) {
  return Array.prototype.map.call(args, function (a) { return __cqFormat(a); }).join(' ');
}`;

// `inputsJson` is a JSON array of strings: what prompt() returns, in order.
export const consoleRuntime = (inputsJson) => `
${FORMAT_RUNTIME}
var __cqInputs = ${inputsJson};
var __cqInputIndex = 0;
console.log = function () { __cqSend('stdout', __cqArgs(arguments) + '\\n'); };
console.info = console.log;
console.debug = console.log;
console.warn = function () { __cqSend('warn', __cqArgs(arguments) + '\\n'); };
console.error = function () { __cqSend('stderr', __cqArgs(arguments) + '\\n'); };
console.table = function (d) { __cqSend('stdout', __cqFormat(d) + '\\n'); };
console.clear = function () {};
self.prompt = function (message) {
  message = message === undefined ? '' : String(message);
  if (__cqInputIndex >= __cqInputs.length) throw new Error(${JSON.stringify(INPUT_MISSING_MESSAGE)});
  var value = __cqInputs[__cqInputIndex++];
  __cqSend('stdout', message + (message && !/\\s$/.test(message) ? ' ' : ''));
  __cqSend('input', value + '\\n');
  return value;
};
self.alert = function (message) { __cqSend('stdout', String(message) + '\\n'); };
self.confirm = function (message) { __cqSend('stdout', String(message) + ' (OK)\\n'); return true; };`;
