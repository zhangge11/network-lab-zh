'use strict';

// Operate on physical lines only. Never join statements (ASI), parse slashes
// as regex/division or edit inline strings. Keep each module's entire possible
// template region verbatim, including nested templates and String.raw content.
function compactScript(source) {
  const lines = source.split('\n');
  const opaque = (line) => line.includes('`') || line.includes('/*') || line.includes('*/');
  const first = lines.findIndex(opaque);
  let last = lines.length - 1;
  while (last >= 0 && !opaque(lines[last])) last--;
  const output = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if ((i >= first && i <= last) || lines[i - 1]?.endsWith('\\')) {
      output.push(line);
      continue;
    }
    const code = line.trimStart();
    if (code && !/^\/\/(?![!@#])/.test(code)) output.push(code);
  }
  return output.join('\n');
}

// Keep strings, escaped characters, descendant selectors and calc() operators.
// Whitespace is optional adjacent to braces/semicolons and after commas/colons.
function compactStyle(source) {
  const tokens = /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\\[\s\S]|\/\*[\s\S]*?\*\/|\s+/g;
  return source.replace(tokens, (token, index) => {
    if (token.startsWith('/*')) {
      if (token.startsWith('/*!')) return token;
      // Do not merge tokens separated only by an inline comment.
      return index && !/\s/.test(source[index - 1]) && !/\s/.test(source[index + token.length] || ' ')
        ? token : '';
    }
    if (!/^\s/.test(token)) return token;
    const left = source[index - 1], right = source[index + token.length];
    return !left || !right || '{};,:'.includes(left) || '{};'.includes(right) ? '' : ' ';
  }).trim();
}

module.exports = { compactScript, compactStyle };
