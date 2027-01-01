// Browser lifecycle tests use only a loopback server, never an installed app or a real sync room.
const assert = require('node:assert/strict');
const { open, engines, file } = require('./driver.cjs');
const { fixture } = require('./offline.cjs');
const { build } = require('../scripts/build.cjs');
const current = build(), next = build({ dev: true });

async function test(edge) {
  const server = await fixture(), browser = await open(edge);
  const errors = [];
  try {
    const ctx = await browser.newContext({ locale: 'zh-CN' });
    const p = await ctx.newPage();
    p.setDefaultTimeout(15000);
    p.on('pageerror', (error) => errors.push(error.message));
    const waitForCache = async (version) => {
      await p.waitForFunction(async ({ digest, count }) => {
        const reg = await navigator.serviceWorker.getRegistration();
        const names = (await caches.keys()).filter((s) => s.startsWith('netlab.zh:' + reg.scope + ':'));
        return reg.active?.state === 'activated' && !reg.installing && !reg.waiting &&
          names.length === 1 && names[0].endsWith(digest) &&
          (await (await caches.open(names[0])).keys()).length === count;
      }, { digest: version.files['index.html'], count: Object.keys(version.files).length });
    };
    await p.goto(server.url + '#install');
    await p.waitForFunction(() => document.getElementById('appCache')?.textContent === '断网可用');
    await waitForCache(current);
    assert.equal(p.url(), server.url);
    const protocol = await ctx.newCDPSession(p);
    const manifest = await protocol.send('Page.getAppManifest');
    assert.equal(manifest.url, server.url + 'manifest.webmanifest');
    assert.ok(!manifest.errors.some((e) => e.critical));
    assert.equal(JSON.parse(manifest.data).display, 'standalone');
    assert.equal(await p.locator('link[rel="apple-touch-icon"]').getAttribute('href'), 'icons/apple-touch-icon.png');
    assert.ok(await p.evaluate(() => $('appView').querySelector('img').naturalWidth > 0));
    const windowsEdge = await p.evaluate(() =>
      navigator.userAgent.includes('Windows NT') && navigator.userAgent.includes('Edg/'));
    assert.equal(await p.locator('#edgeShortcut').count(), windowsEdge ? 1 : 0);
    if (windowsEdge) {
      await p.click('#edgeShortcut summary');
      assert.equal(await p.innerText('#edgeShortcut code'), 'edge://apps');
      assert.match(await p.innerText('#edgeShortcut'), /创建桌面快捷方式/);
    }
    // Chromium omits the genuine installation dialog in an incognito test context.
    await p.evaluate(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true });
      event.prompt = async () => { window.prompts = (window.prompts || 0) + 1; };
      event.userChoice = Promise.resolve({ outcome: 'dismissed' });
      window.dispatchEvent(event);
    });
    await p.click('#installNow');
    assert.match(await p.innerText('#installMessage'), /取消/);
    assert.equal(await p.evaluate(() => window.prompts), 1);
    assert.ok(await p.isHidden('#installNow'));
    if (windowsEdge) {
      assert.ok(await p.isVisible('#edgeShortcut code'), 'status changes must not close expanded help');
      await p.click('#edgeShortcut summary');
    }
    await p.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    assert.ok(await p.isHidden('#appInstall'));
    if (windowsEdge) assert.ok(await p.isVisible('#edgeShortcut code'));
    assert.equal(await p.innerText('#appEntry'), '应用与更新');
    await p.click('#appCheck');
    await p.waitForFunction(() => document.getElementById('appUpdate').textContent.includes('最新版本'));
    await p.keyboard.press('Escape');
    await p.click('#labs [data-lab="2"]');
    await p.click('#steps button:last-child');
    await p.click('[data-do=notebook]');
    await p.fill('#note', '更新前的笔记');
    await p.evaluate(async () => {
      await caches.open('netlab.zh:' + location.origin + '/unrelated/:test');
      const name = (await caches.keys()).find((k) => k.includes(location.href + ':'));
      await (await caches.open(name)).delete(new URL('icons/app-512.png', location.href));
    });
    await p.evaluate(() => labApp.check(true));
    await waitForCache(current);

    // A deployment with a stale icon must keep the previous app fully available.
    server.overrides.set('sw.js', next.sw);
    server.overrides.set('index.html', next.html);
    server.overrides.set('icons/app-512.png', Buffer.from('wrong build'));
    await p.evaluate(() => labApp.check(true));
    await waitForCache(current);
    assert.ok(await p.isHidden('#appNotice'));
    assert.equal(await p.evaluate(() => document.activeElement.id), 'note');
    await ctx.setOffline(true);
    const away = await ctx.newPage();
    const resp = await away.goto(server.url + '?launch=test#practice');
    assert.ok(resp.fromServiceWorker());
    assert.equal(await away.evaluate(() => netlabBuild), current.buildId);
    assert.match(await away.innerText('#dialogTitle'), /错题|练习|自测/);
    await away.close();
    await p.fill('#note', '断网更新，仍在输入');
    await p.evaluate(() => $('note').setSelectionRange(2, 4));
    server.overrides.delete('icons/app-512.png');
    // Reconnect automatically. The active document must not reload or lose its caret.
    await ctx.setOffline(false);
    await p.waitForFunction(() => !document.getElementById('appNotice').hidden);
    await waitForCache(next);
    assert.equal(await p.evaluate(() => netlabBuild), current.buildId);
    assert.equal(await p.evaluate(() => document.activeElement.id), 'note');
    assert.equal(await p.inputValue('#note'), '断网更新，仍在输入');
    assert.deepEqual(await p.evaluate(() => [$('note').selectionStart, $('note').selectionEnd]), [2, 4]);
    await p.fill('#note', '自动更新后，保留原有记录');
    await p.keyboard.press('Escape');
    await p.click('[data-do="skipUpdate"]');
    assert.ok(await p.isHidden('#appNotice'));
    await p.click('#appEntry');
    assert.ok(await p.isVisible('#appApply'));
    await ctx.setOffline(true);
    const opened = await ctx.newPage();
    assert.ok((await opened.goto(server.url + '#notes')).fromServiceWorker());
    assert.equal(await opened.evaluate(() => netlabBuild), next.buildId);
    assert.equal(await opened.inputValue('#note'), '自动更新后，保留原有记录');
    assert.ok(await opened.evaluate(() => saved.runs[2] === 1));
    await opened.close();
    await Promise.all([p.waitForEvent('load'), p.click('#appApply')]);
    await p.waitForFunction((id) => netlabBuild === id && $('syncHint').textContent === '断网可用', next.buildId);
    assert.ok(await p.isHidden('#appNotice'));
    const cacheKeys = await p.evaluate(async () => {
      const names = await caches.keys();
      const key = names.find((k) => k.startsWith('netlab.zh:' + location.href + ':'));
      return { other: names.some((k) => k.endsWith('/unrelated/:test')),
        urls: (await (await caches.open(key)).keys()).map((r) => r.url).sort() };
    });
    assert.ok(cacheKeys.other);
    assert.deepEqual(cacheKeys.urls, Object.keys(next.files).map((path) => server.url + path).sort());
    await ctx.close();

    const single = await browser.newPage({ offline: true });
    const calls = [];
    single.on('request', (req) => calls.push(req.url()));
    await single.goto(file);
    assert.ok(await single.isHidden('#appEntry'));
    assert.equal(await single.locator('[rel=manifest], [rel=apple-touch-icon]').count(), 0);
    await single.click('header [data-do=guide]');
    await single.click('.guide [data-do=install]');
    assert.equal(await single.getAttribute('#dialogBody a', 'href'), current.config.appHost + '#install');
    assert.deepEqual(calls, [file]);
    assert.deepEqual(errors, []);
    console.log(edge ? 'Edge' : 'Chrome', 'PASS manifest, shortcuts, install UI, partial rollout, cache repair, reconnect, uninterrupted editing, isolated caches and file edition');
  } finally {
    await browser.close();
    server.close();
  }
}
Promise.all(engines.map(test)).catch((error) => { console.error(error); process.exitCode = 1; });
