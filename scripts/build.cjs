// Keep the download self-contained. Uses only the Node.js standard library.
const fs = require('node:fs');
const { createHash } = require('node:crypto');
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
  'sync',
  'cloud-crypto',
  'cloud',
  'cloud-view',
  'terminal',
  'app',
];
const js =
  '/* qrcode-generator 2.0.4\n' +
  read('vendor/qrcode-LICENSE.txt') +
  '\n*/\n' +
  read('vendor/qrcode.js') +
  '\n\n' +
  modules.map((name) => '// src/' + name + '.js\n' + read('src/' + name + '.js')).join('\n\n');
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
const revision = createHash('sha256').update(html).digest('hex');
const sw = read('src/worker.js').replace('__REVISION__', revision) + '\n';
for (const [file, body] of [
  ['index.html', html],
  ['sw.js', sw],
]) {
  const dest = path.join(root, file);
  if (process.argv.includes('--check')) {
    if (body !== fs.readFileSync(dest, 'utf8').replace(/\r\n?/g, '\n'))
      throw new Error(file + ' 与源码不同步，请运行 npm run build');
    console.log(file + ' matches the source.');
  } else {
    fs.writeFileSync(dest, body, 'utf8');
    console.log('Built ' + file + ' (' + Buffer.byteLength(body) + ' bytes)');
  }
}
