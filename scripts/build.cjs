// Keep the download self-contained. Uses only the Node.js standard library.
const fs = require('node:fs');
const { Script } = require('node:vm');
const { compactScript, compactStyle } = require('./compact.cjs');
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

const defaults = {
  NETLAB_SYNC_ENDPOINT: 'https://netlab-zh-sync.immensetrout16.chatgpt.site/api/v1/sync',
  NETLAB_APP_HOST: 'https://zhangge11.github.io/network-lab-zh/',
};

// Only literal HTTPS addresses (or loopback HTTP for development) may enter
// the CSP, inline JS and pairing links. No credentials, wildcards or fragments.
function publicUrl(key, env) {
  const raw = env[key] ?? defaults[key];
  const app = key === 'NETLAB_APP_HOST';
  const invalid = () => { throw new Error('Invalid ' + key + ': expected a public HTTPS URL'); };
  if (!raw || /[\s"'`<>\\;*?#@&]/.test(raw) || raw.startsWith('/')) invalid();
  const input = app && !raw.includes('://') ? 'https://' + raw : raw;
  if (!/^https?:\/\/[^/]/i.test(input)) invalid();
  let url;
  try { url = new URL(input); } catch { invalid(); }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) invalid();
  if (url.username || url.password || url.search || url.hash ||
      (!loopback && !/^[a-z0-9.-]+$/.test(url.hostname)) ||
      !/^\/[a-zA-Z0-9._~%/-]*$/.test(url.pathname)) invalid();
  if (!app && (url.pathname === '/' || url.pathname.endsWith('/'))) invalid();
  if (app && !url.pathname.endsWith('/') && !/\.html?$/i.test(url.pathname)) url.pathname += '/';
  return url.href;
}

function build({ dev = false, env = process.env } = {}) {
  const config = {
    syncEndpoint: publicUrl('NETLAB_SYNC_ENDPOINT', env),
    appHost: publicUrl('NETLAB_APP_HOST', env),
  };
  const script = (file) => {
    const code = read(file);
    return dev ? '// ' + file + '\n' + code : compactScript(code);
  };
  const js = [
    '/* qrcode-generator 2.0.4\n' + read('vendor/qrcode-LICENSE.txt') + '\n*/',
    script('vendor/qrcode.js'),
    'const netlabConfig = Object.freeze(' + JSON.stringify(config) + ');',
    ...modules.map((name) => script('src/' + name + '.js')),
  ].join(dev ? '\n\n' : '\n');
  const style = read('src/style.css');
  const css = dev ? style : compactStyle(style);
  const template = read('src/template.html');
  for (const marker of ['/*style*/', '/*app*/', '__NETLAB_SYNC_ENDPOINT__']) {
    if (template.split(marker).length !== 2) throw new Error('Missing or repeated marker ' + marker);
  }
  if (/<\/script\b/i.test(js) || /<\/style\b/i.test(css)) throw new Error('Unexpected closing tag in source');
  new Script('"use strict";\n' + js);
  const html = template
    .replace('<!doctype html>', () => '<!doctype html>\n<!--\n' + read('LICENSE') + '\n-->')
    .replace('__NETLAB_SYNC_ENDPOINT__', () => config.syncEndpoint)
    .replace('/*style*/', () => css)
    .replace('/*app*/', () => js) + '\n';
  const revision = createHash('sha256').update(html).digest('hex');
  const sw = read('src/worker.js').replace('__REVISION__', revision) + '\n';
  return { html, sw, config };
}

function main(args) {
  if (args.some((arg) => !['--dev', '--check'].includes(arg)))
    throw new Error('Usage: node scripts/build.cjs [--dev] [--check]');
  const { html, sw } = build({ dev: args.includes('--dev') });
  for (const [file, body] of [['index.html', html], ['sw.js', sw]]) {
    const dest = path.join(root, file);
    if (args.includes('--check')) {
      if (body !== fs.readFileSync(dest, 'utf8').replace(/\r\n?/g, '\n'))
        throw new Error(file + ' 与源码、构建模式或环境变量不同步，请重新构建');
      console.log(file + ' matches the source.');
    } else {
      fs.writeFileSync(dest, body, 'utf8');
      console.log('Built ' + file + ' (' + Buffer.byteLength(body) + ' bytes)');
    }
  }
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { build };
