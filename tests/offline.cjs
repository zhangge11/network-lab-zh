// This loopback-only fixture simulates Pages under a repository path.
const fs = require('node:fs'),
  http = require('node:http'),
  path = require('node:path');
const assert = require('node:assert/strict');
const { open, engines } = require('./driver.cjs');
const { build } = require('../scripts/build.cjs');
const root = path.resolve(__dirname, '..');
const base = '/network-lab-zh/';
const types = {
  '.html': 'text/html; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.js': 'application/javascript',
  '.png': 'image/png',
};
const paths = new Set(['', 'sw.js', ...Object.keys(build().files)].map((p) => base + p));
async function fixture() {
  const history = [];
  const overrides = new Map();
  const server = http.createServer((req, res) => {
    history.push({ method: req.method, url: req.url });
    const pathname = req.url.split('?')[0];
    if (!paths.has(pathname)) {
      res.writeHead(404);
      res.end('unknown');
      return;
    }
    const file = pathname.slice(base.length) || 'index.html';
    res.writeHead(200, {
      'content-type': types[path.extname(file)],
      'cache-control': 'no-store',
    });
    res.end(overrides.get(file) ?? fs.readFileSync(path.join(root, file)));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: 'http://127.0.0.1:' + server.address().port + base,
    overrides,
    history,
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}
async function test(edge) {
  const b = await open(edge),
    server = await fixture();
  const ctx = await b.newContext({ locale: 'zh-CN' });
  const errors = [];
  try {
    const page = async () => {
      const p = await ctx.newPage();
      p.setDefaultTimeout(8500);
      p.on('pageerror', (e) => errors.push(e.message));
      p.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      return p;
    };
    const p = await page();
    await p.goto(server.url);
    await p.waitForFunction(() => document.getElementById('syncHint')?.textContent === '断网可用');
    await p.click('#progress');
    await p.click('#syncBar');
    assert.match(await p.innerText('#cacheStatus'), /断网可用/);
    await p.keyboard.press('Escape');
    await p.click('#labs [data-lab="3"]');
    await p.click('#steps button:last-child');
    await p.click('.toolnav [data-do=notebook]');
    await p.fill('#note', '离线前记录');
    await p.close();
    await ctx.setOffline(true);
    const q = await page();
    const offlineResponse = await q.goto(server.url);
    assert.equal(offlineResponse.fromServiceWorker(), true);
    assert.match(await q.innerText('#title'), /HTTP/);
    await q.click('.toolnav [data-do=notebook]');
    assert.equal(await q.inputValue('#note'), '离线前记录');
    await q.fill('#note', '断网期间修改');
    await q.keyboard.press('Escape');
    await q.click('#tabs [data-tab="2"]');
    await q.click('[data-question="0"][data-option="2"]');
    const other = await page();
    const second = await other.goto(server.url + 'index.html?from=bookmark');
    assert.ok(second.fromServiceWorker());
    await other.click('.toolnav [data-do=notebook]');
    assert.equal(await other.inputValue('#note'), '断网期间修改');
    await other.fill('#note', '另一标签页');
    await q.waitForFunction(() => saved.notes[3] === '另一标签页');
    await q.click('[data-question="1"][data-option="0"]');
    await other.waitForFunction(() => saved.correct[3][1]);
    await ctx.setOffline(false);
    await other.reload();
    await other.click('#tabs [data-tab="2"]');
    assert.equal(await other.locator('.questions .correct').count(), 2);
    assert.equal(await other.evaluate(() => saved.notes[3]), '另一标签页');
    // Simulate eviction of just this app's offline cache without wiping local records.
    await other.evaluate(async () => {
      for (const name of await caches.keys())
        if (name.startsWith('netlab.zh:')) await caches.delete(name);
    });
    await other.reload();
    await other.waitForFunction(
      () => document.getElementById('syncHint').textContent === '断网可用',
    );
    await ctx.setOffline(true);
    assert.ok((await other.goto(server.url)).fromServiceWorker());
    assert.equal(await other.evaluate(() => saved.notes[3]), '另一标签页');
    await ctx.setOffline(false);
    assert.deepEqual(errors, []);
    assert.ok(
      server.history.every(
        (r) =>
          r.method === 'GET' &&
          paths.has(r.url.split('?')[0]),
      ),
    );
    console.log(
      edge ? 'Edge' : 'Chrome',
      'PASS same URL offline reopen, query/index, tabs, quiz, note and reconnect, only static GETs',
    );
  } finally {
    await b.close();
    server.close();
  }
}
if (require.main === module)
  Promise.all(engines.map(test)).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { fixture };
