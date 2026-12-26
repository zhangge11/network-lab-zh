// Keep the download self-contained. Uses only the Node.js standard library.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n?/g, '\n').trimEnd();
const modules = [
  'graphics',
  'models',
  'course',
  'scene',
  'widgets',
  'advanced',
  'observations',
  'study',
  'state',
  'terminal',
  'app',
];
const js = modules.map((name) => '// src/' + name + '.js\n' + read('src/' + name + '.js')).join('\n\n');
const css = read('src/style.css');
const source = read('src/template.html');
for (const marker of ['/*style*/', '/*app*/']) {
  if (source.split(marker).length !== 2)
    throw new Error('Missing or repeated template marker ' + marker);
}
if (/<\/script\b/i.test(js) || /<\/style\b/i.test(css))
  throw new Error('Unexpected closing tag in source');
new (require('node:vm').Script)('"use strict";\n' + js);
const html =
  source
    .replace('<!doctype html>', () => '<!doctype html>\n<!--\n' + read('LICENSE') + '\n-->')
    .replace('/*style*/', () => css)
    .replace('/*app*/', () => js) + '\n';
if (process.argv.includes('--check')) {
  if (html !== fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/\r\n?/g, '\n'))
    throw new Error('index.html 与源码不同步，请运行 npm run build');
  console.log('The offline file matches the source.');
} else {
  fs.writeFileSync(path.join(root, 'index.html'), html, 'utf8');
  console.log('Built index.html (' + Buffer.byteLength(html) + ' bytes)');
}
