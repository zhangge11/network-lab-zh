const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const vm = require('node:vm');
const path = require('node:path');
const { build } = require('../scripts/build.cjs');
const { compactScript, compactStyle } = require('../scripts/compact.cjs');
const qrcode = require('../vendor/qrcode.js');
const sha = (data) => createHash('sha256').update(data).digest('hex');

const original = build({ env: {} });
const debug = build({ env: {}, dev: true });
assert.equal(build({ env: {} }).html, original.html);
assert.ok(Buffer.byteLength(original.html) < Buffer.byteLength(debug.html));
assert.ok(debug.html.includes('// src/app.js'));
assert.ok(!original.html.includes('// src/app.js'));
const env = {
  NETLAB_SYNC_ENDPOINT: 'https://sync.example.org:8443/api/v1/sync',
  NETLAB_APP_HOST: 'learn.example.org/course',
};
const custom = build({ env });
assert.equal(custom.config.appHost, 'https://learn.example.org/course/');
assert.equal(custom.config.syncEndpoint, env.NETLAB_SYNC_ENDPOINT);
assert.ok(!custom.html.includes(original.config.appHost));
assert.ok(!custom.html.includes(original.config.syncEndpoint));
assert.equal(build({ env: { NETLAB_APP_HOST: 'http://localhost:8080/test.html' } }).config.appHost,
  'http://localhost:8080/test.html');
for (const { html, sw, config, manifest, files, buildId } of [original, debug, custom]) {
  assert.ok(sw.includes(sha(html)));
  assert.equal(files['index.html'], sha(html));
  assert.equal(files['manifest.webmanifest'], sha(manifest));
  assert.equal(config.version, require('../package.json').version);
  assert.match(html, /manifest-src 'self';/);
  assert.match(html, /img-src data: 'self';/);
  assert.ok(html.includes(buildId) && sw.includes(buildId));
  const app = JSON.parse(manifest);
  const url = new URL('./', config.appHost);
  assert.equal(app.id, url.pathname);
  assert.equal(new URL(app.start_url, url).href, url.href);
  assert.equal(new URL(app.scope, url).href, url.href);
  assert.equal(app.display, 'standalone');
  assert.equal(app.name, '网络实验室');
  assert.deepEqual(app.shortcuts.map((s) => s.url), ['./#notes', './#practice', './#cloud']);
  assert.deepEqual(app.icons.map((s) => [s.sizes, s.purpose]),
    [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]);
  assert.equal(Object.keys(files).length, 6);
  for (const icon of [...app.icons, { src: 'icons/apple-touch-icon.png', sizes: '180x180' }]) {
    const data = fs.readFileSync(path.resolve(__dirname, '..', icon.src));
    assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal([data.readUInt32BE(16), data.readUInt32BE(20)].join('x'), icon.sizes);
    assert.equal(files[icon.src], sha(data));
    assert.ok(sw.includes(sha(data)));
  }
  assert.ok(html.includes('Object.freeze(' + JSON.stringify(config) + ')'));
  assert.equal(html.match(/connect-src ([^;]+);/)[1], config.syncEndpoint);
  assert.match(html, /default-src 'none'/);
  assert.doesNotMatch(html, /unsafe-eval|__NETLAB_|<script[^>]*\ssrc=/i);
  assert.match(html, /Copyright \(c\) 2009 Kazuhiko Arase/);
  const license = fs.readFileSync(require.resolve('../vendor/qrcode-LICENSE.txt'), 'utf8').trim().replace(/\r/g, '');
  assert.ok(html.includes(license));
  assert.equal((html.match(/<script>/g) || []).length, 1);
}
for (const raw of ['', 'http://insecure.example/sync', 'javascript:alert(1)', 'https://*/',
  'https://user:pass@host.test/api', 'https://bad.test/api; img-src *', 'https://bad.test/api?token=x',
  'https://bad.test/api#fragment', 'https://bad.test/</script>', '//example.org/path']) {
  for (const key of Object.keys(env))
    assert.throws(() => build({ env: { [key]: raw } }), new RegExp('Invalid ' + key));
}
assert.throws(() => build({ env: { NETLAB_SYNC_ENDPOINT: 'https://sync.example.org/' } }),
  /NETLAB_SYNC_ENDPOINT/);

// Preserve template text, escapes, regex, automatic semicolon insertion and selectors.
const code = [
  '   // safe to remove',
  '   const url = "https://example.org/a//b";',
  '   const re = /a\\/\\/b/;',
  '   function f() { return',
  '     7; }',
  '   const raw = String.raw`   start',
  '    // literal whitespace and comments',
  '    ${`nested ${1}`}  `;',
  '   const str = "text\\',
  '     with leading spaces";',
  '   JSON.stringify([url,re.test(url),raw,str,f()]);',
].join('\n');
const compact = compactScript(code);
assert.ok(!compact.includes('safe to remove'));
assert.equal(vm.runInNewContext(compact), vm.runInNewContext(code));
const css = compactStyle(' /* remove */ .a :is(b, c) { width: calc(50% - 1px); content: "/* keep */  "; }');
assert.equal(css, '.a :is(b,c){width:calc(50% - 1px);content:"/* keep */  ";}');
assert.deepEqual(Array.from(original.html.matchAll(/@media\s*\(max-width:\s*(\d+)px\)/g), (m) => +m[1]),
  [1200, 930, 770, 520, 380]);

// Fixture rendered once by the original upstream v2.0.4 Byte encoder.
const qr = qrcode(0, 'M');
qr.addData('https://learn.example.org/study/#pair=ABCD-EFGH-JKLM-NPQR-STUV-WXYZ-2345-6789', 'Byte');
qr.make();
const svg = qr.createSvgTag({ cellSize: 5, margin: 20, scalable: true });
assert.equal(sha(svg), '4b35349dbaf033b7249bbc2fcba4a97d0b21be4d25b0ab222dcb92e40ce69179');
assert.throws(() => qr.addData('42', 'Numeric'), /Byte/);
assert.equal(qr.createDataURL, undefined);
console.log('PASS deterministic dev and compact builds, self-hosted CSP, literal preservation and QR SVG');
