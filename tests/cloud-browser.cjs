// Two independent browser profiles, an in-memory CAS endpoint, and real Web Crypto.
// No real cloud space, pairing code or network access is required by this test.
const { open, file, engines } = require('./driver.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { appHost: site, syncEndpoint: api } = require('../scripts/build.cjs').build().config;
const dataFile = path.resolve(__dirname, '../index.html');
async function test(edge) {
  const b = await open(edge);
  const errors = [],
    rooms = new Map(),
    calls = [];
  let fail = 0,
    stale = 0,
    corrupt = false;
  try {
    async function device(mobile = false) {
      const p = await b.newPage({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 },
        serviceWorkers: 'block',
        locale: 'zh-CN',
        isMobile: mobile,
        hasTouch: mobile,
      });
      p.setDefaultTimeout(10000);
      p.on('pageerror', (e) => errors.push(e.name));
      await p.context().route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.protocol === 'file:' || url.protocol === 'data:') return route.continue();
        if (url.origin + url.pathname === site)
          return route.fulfill({ path: dataFile, contentType: 'text/html; charset=utf-8' });
        errors.push('unexpected request: ' + url.hostname);
        return route.abort();
      });
      await p.addInitScript(() => {
        window.fetch = async (url, init) => {
          const value = await window.testEndpoint(url, init.body);
          return new Response(value.status === 204 ? null : JSON.stringify(value.body), {
            status: value.status,
            headers: { 'content-type': 'application/json' },
          });
        };
      });
      await p.exposeFunction('testEndpoint', async (url, raw) => {
        assert.equal(url, api);
        const reply = (status, body = {}) => ({ status, body });
        const body = JSON.parse(raw);
        const { op, auth, cipher, rev } = body;
        calls.push(body);
        if (fail > 0) {
          fail--;
          return reply(503);
        }
        const record = rooms.get(auth);
        if (op === 'new') {
          if (record) return reply(409);
          rooms.set(auth, { cipher, rev: 1 });
          return reply(201, { rev: 1 });
        }
        if (!record) return reply(404);
        if (op === 'pull') {
          if (corrupt) return reply(200, { rev: record.rev + 1, cipher: record.cipher });
          return reply(200, record.rev === rev ? { rev } : record);
        }
        if (stale > 0) {
          stale--;
          return reply(409);
        }
        if (rev !== record.rev) return reply(409);
        if (op === 'put') {
          rooms.set(auth, { cipher, rev: rev + 1 });
          return reply(200, { rev: rev + 1 });
        }
        if (op === 'delete') {
          rooms.delete(auth);
          return reply(204);
        }
        return reply(400);
      });
      return p;
    }
    const desk = await device(),
      phone = await device(true);
    const click = (p, action) => p.click('[data-cloud="' + action + '"]');
    const close = (p) => p.keyboard.press('Escape');
    const synced = (p) =>
      p.waitForFunction(
        () => cloudInfo?.rev > 0 && cloudSync.label() === '已同步' && !cloudSync.details().running,
      );
    const wake = (p) => p.evaluate(() => window.dispatchEvent(new Event('focus')));
    const edit = async (p, i, text) =>
      p.evaluate(
        ([index, v]) => {
          saved.notes[index] = v;
          save();
          return document.getElementById('syncHint').textContent;
        },
        [i, text],
      );
    const get = (p, i) => p.evaluate((i) => saved.notes[i], i);
    const hint = (p) => p.textContent('#syncHint');
    await desk.goto(file);
    assert.equal(calls.length, 0);
    await desk.click('#steps button:last-child');
    await desk.evaluate(() => {
      saved.drills[11] = true;
      save();
    });
    await desk.click('.toolnav [data-do=notebook]');
    await desk.fill('#note', '离线观察 🛰️ <script>仅文本');
    await close(desk);
    await desk.click('#progress');
    await desk.click('#cloudBar');
    await click(desk, 'create');
    assert.ok((await desk.innerText('#cloudView')).includes(new URL(api).host));
    assert.match(await desk.innerText('#cloudView'), /180 天/);
    assert.equal(calls.length, 0);
    await click(desk, 'new');
    await desk.waitForSelector('#pairQR svg');
    assert.equal(await hint(desk), '云端已同步');
    assert.equal(rooms.size, 1);
    const code = await desk.inputValue('#pairSecret');
    assert.equal(code.split('-').length, 8);
    assert.ok(await desk.evaluate((host) => {
      const expected = qrcode(0, 'M');
      expected.addData(host + '#pair=' + document.getElementById('pairSecret').value, 'Byte');
      expected.make();
      const svg = expected.createSvgTag({ cellSize: 5, margin: 20, scalable: true });
      const probe = document.createElement('div');
      probe.innerHTML = svg;
      return probe.innerHTML === document.getElementById('pairQR').innerHTML;
    }, site), 'QR should point at the configured site');
    assert.ok(
      !JSON.stringify(calls).includes('离线观察') &&
        !JSON.stringify(calls).includes(code.replaceAll('-', '')),
    );
    await click(desk, 'home');
    await close(desk);
    await phone.goto(site + '#pair=' + code);
    assert.equal(phone.url(), site);
    assert.ok(await phone.isVisible('#pairCode'));
    assert.equal(await phone.getAttribute('#pairCode', 'type'), 'password');
    assert.equal(await phone.getAttribute('#pairCode', 'maxlength'), '160');
    await phone.click('#togglePairCode');
    assert.equal(await phone.getAttribute('#pairCode', 'type'), 'text');
    assert.equal(await phone.textContent('#togglePairCode'), '隐藏配对码');
    await phone.click('#togglePairCode');
    assert.equal(await phone.getAttribute('#pairCode', 'type'), 'password');
    assert.ok((await phone.inputValue('#pairCode')) === code);
    const prior = calls.length;
    await click(phone, 'check');
    await phone.waitForSelector('[data-cloud=accept]');
    assert.ok(calls.slice(prior).every((x) => x.op === 'pull'));
    assert.equal(await get(phone, 0), '');
    await click(phone, 'accept');
    await synced(phone);
    assert.equal(await hint(phone), '云端已同步');
    assert.equal(await get(phone, 0), await get(desk, 0));
    assert.ok(await phone.evaluate(() => saved.drills[11]));
    await close(phone);
    await phone.context().setOffline(true);
    await phone.click('#tabs [data-tab="2"]');
    await phone.click('[data-question="0"][data-option="1"]');
    await edit(phone, 1, '手机断网写入');
    await desk.context().setOffline(true);
    await edit(desk, 2, '电脑断网写入');
    assert.ok(await phone.evaluate(() => cloudSync.label() === '离线待同步'));
    assert.equal(await hint(phone), '离线待同步');
    await desk.reload();
    assert.equal(await hint(desk), '离线待同步');
    assert.equal(await get(desk, 2), '电脑断网写入');
    await desk.context().setOffline(false);
    await synced(desk);
    stale = 1;
    await phone.context().setOffline(false);
    await synced(phone);
    assert.equal(stale, 0);
    await wake(desk);
    await desk.waitForFunction(() => saved.notes[1] === '手机断网写入' && saved.correct[0][0]);
    assert.equal(await get(phone, 2), '电脑断网写入');
    await phone.context().setOffline(true);
    await desk.context().setOffline(true);
    await edit(desk, 3, '电脑版本');
    await edit(phone, 3, '手机版本');
    await desk.context().setOffline(false);
    await synced(desk);
    await phone.context().setOffline(false);
    await phone.waitForFunction(() => cloudInfo.conflicts.length === 1);
    await phone.click('#cloudTop');
    assert.match(await phone.innerText('.syncConflict'), /电脑版本/);
    assert.match(await phone.innerText('.syncConflict'), /手机版本/);
    await click(phone, 'both-3');
    await synced(phone);
    await wake(desk);
    await desk.waitForFunction(() => saved.notes[3].includes('手机版本'));
    assert.ok((await get(desk, 3)).includes('电脑版本'));
    await close(phone);
    fail = 1;
    assert.equal(await edit(desk, 4, '自动重试'), '待上传');
    await desk.waitForFunction(() => cloudSync.details().status === 'error');
    await synced(desk);
    await wake(phone);
    await phone.waitForFunction(() => saved.notes[4] === '自动重试');
    corrupt = true;
    await wake(phone);
    await phone.waitForFunction(() => cloudSync.details().issue === 'invalid');
    assert.equal(await get(phone, 4), '自动重试');
    corrupt = false;
    await phone.click('#cloudTop');
    await click(phone, 'now');
    await synced(phone);
    await click(phone, 'leave');
    await click(phone, 'disconnect');
    await phone.waitForFunction(() => !cloudInfo);
    assert.equal(await hint(phone), await phone.evaluate(() => progressSync.label()));
    assert.equal(await get(phone, 4), '自动重试');
    await click(phone, 'join');
    await phone.fill('#pairCode', 'bad');
    await click(phone, 'check');
    assert.match(await phone.innerText('#cloudHint'), /32/);
    const link = site + '#pair=' + code.toLowerCase();
    const beforePaste = calls.length;
    await phone.fill('#pairCode', link);
    assert.ok((await phone.inputValue('#pairCode')) === link);
    assert.equal(calls.length, beforePaste);
    await click(phone, 'check');
    await click(phone, 'accept');
    await synced(phone);
    assert.equal(await hint(phone), '云端已同步');
    assert.ok(!JSON.stringify(calls).includes('#pair='));
    await click(phone, 'remove');
    assert.ok(await phone.isDisabled('[data-cloud=delete]'));
    await phone.check('#deleteCheck');
    await click(phone, 'delete');
    await phone.waitForFunction(() => !cloudInfo);
    assert.equal(rooms.size, 0);
    await wake(desk);
    await desk.waitForFunction(() => cloudSync.details().issue === 'missing');
    assert.equal(await get(desk, 4), '自动重试');
    assert.deepEqual(errors, []);
    console.log(
      edge ? 'Edge' : 'Chrome',
      'PASS encrypted create, explicit QR join, two-way offline resume, 409/503, conflicts, tamper, re-pair, deletion',
    );
  } finally {
    await b.close();
  }
}
Promise.allSettled(engines.map(test)).then((results) => {
  for (const r of results)
    if (r.status === 'rejected') {
      console.error(
        r.reason.stack.replace(/[A-Z0-9]{4}(?:-[A-Z0-9]{4}){7}/g, '[private]').slice(0, 750),
      );
      process.exitCode = 1;
    }
});
