// The OS picker is not available in headless mode. Inject a handle in the test context only.
// Use Chromium's real origin-private file, write stream, and IndexedDB on the web side.
// The second (file://) page accesses that same test file through a Playwright adapter.
const assert = require('node:assert/strict');
const { open, file, engines } = require('./driver.cjs');
const { fixture } = require('./offline.cjs');
async function test(edge) {
  const server = await fixture();
  const b = await open(edge);
  try {
    const web = await b.newPage({ viewport: { width: 1366, height: 768 } }),
      local = await b.newPage({ viewport: { width: 1366, height: 768 }, offline: true });
    const errors = [];
    for (const page of [web, local]) {
      page.setDefaultTimeout(6500);
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
    }
    await web.addInitScript(() => {
      window.testFile = async () =>
        (await navigator.storage.getDirectory()).getFileHandle('progress.netlab.json', {
          create: true,
        });
      window.showSaveFilePicker = async () => window.testFile();
      window.showOpenFilePicker = async () => [await window.testFile()];
    });
    await web.goto(server.url);
    const disk = async () =>
      JSON.parse(await web.evaluate(async () => await (await (await testFile()).getFile()).text()));
    await local.exposeFunction('fileBridge', (action, value) =>
      web.evaluate(
        async ([action, value]) => {
          const h = await testFile();
          if (action === 'get') return (await h.getFile()).text();
          if (action === 'open') {
            window.secondWriter = await h.createWritable({ mode: 'exclusive' });
            return;
          }
          return window.secondWriter[action](value);
        },
        [action, value],
      ),
    );
    await local.addInitScript(() => {
      const permission = async () => (window.denied ? 'prompt' : 'granted');
      window.showOpenFilePicker = async () => [
        {
          name: 'progress.netlab.json',
          requestPermission: permission,
          queryPermission: permission,
          getFile: async () => new File([await fileBridge('get')], 'progress.netlab.json'),
          createWritable: async () => {
            await fileBridge('open');
            return {
              write: (v) => fileBridge('write', v),
              close: () => fileBridge('close'),
              abort: () => fileBridge('abort'),
            };
          },
        },
      ];
    });
    await local.goto(file);
    const openSync = async (p) => {
      await p.click('#progress');
      await p.click('#syncBar');
    };
    const close = async (p) => p.keyboard.press('Escape');
    const note = async (p, v) => {
      await p.click('.toolnav [data-do=notebook]');
      await p.fill('#note', v);
      await close(p);
    };
    const waitText = (p, s) =>
      p.waitForFunction((s) => document.querySelector('#syncHint').textContent === s, s);
    const readNote = async (p) => p.evaluate(() => saved.notes[0]);
    await web.click('#steps button:last-child');
    await web.evaluate(() => {
      saved.drills[11] = true;
      save();
    });
    await note(web, '在线记录');
    await openSync(web);
    await web.click('[data-sync=new]');
    await waitText(web, '已同步');
    assert.equal((await disk()).progress.notes[0], '在线记录');
    assert.equal((await disk()).progress.drills.length, 11);
    assert.deepEqual((await disk()).progress.extraDrills, [true]);
    await close(web);
    await local.click('#tabs [data-tab="2"]');
    await local.click('[data-question="0"][data-option="2"]');
    await local.click('[data-question="0"][data-option="1"]');
    await note(local, '本地记录');
    await openSync(local);
    await local.click('[data-sync=choose]');
    await local.waitForSelector('.syncConflict');
    assert.equal(await readNote(local), '本地记录');
    assert.equal((await disk()).progress.notes[0], '在线记录');
    assert.equal(await local.evaluate(() => saved.runs[0]), 1);
    assert.ok(await local.evaluate(() => saved.drills[11]));
    await local.click('[data-note-choice=both]');
    await waitText(local, '已同步');
    await web.waitForFunction(() => saved.notes[0].includes('本地记录'));
    assert.equal(await readNote(web), '本地记录\n\n在线记录');
    assert.ok(await web.evaluate(() => saved.misses[0][0]));
    await web.reload();
    await waitText(web, '已同步');
    assert.equal(await readNote(web), '本地记录\n\n在线记录');
    await close(local);
    await note(web, '网页传给本地');
    await waitText(web, '已同步');
    await local.evaluate(() => window.dispatchEvent(new Event('focus')));
    await local.waitForFunction(() => saved.notes[0] === '网页传给本地');
    await local.evaluate(() => {
      window.denied = true;
    });
    await note(local, '恢复授权后合并');
    await waitText(local, '需重新授权');
    assert.equal((await disk()).progress.notes[0], '网页传给本地');
    await openSync(local);
    await local.evaluate(() => {
      window.denied = false;
    });
    await local.click('[data-sync=retry]');
    await waitText(local, '已同步');
    assert.equal((await disk()).progress.notes[0], '恢复授权后合并');
    await web.waitForFunction(() => saved.notes[0] === '恢复授权后合并');
    await local.reload();
    await waitText(local, '需重选文件');
    await openSync(local);
    await local.click('[data-sync=choose]');
    await waitText(local, '已同步');
    await web.evaluate(async () => {
      const w = await (await testFile()).createWritable();
      await w.write('broken');
      await w.close();
    });
    await local.click('[data-sync=retry]');
    await waitText(local, '同步已暂停');
    assert.equal(await readNote(local), '恢复授权后合并');
    assert.equal(await local.evaluate(() => fileBridge('get')), 'broken');
    await local.click('[data-sync=disconnect]');
    await waitText(local, '设置自动同步');
    await close(local);
    await note(local, '断开后的记录');
    assert.equal(await local.evaluate(() => fileBridge('get')), 'broken');
    assert.equal(await local.evaluate(() => pairing), null);
    assert.deepEqual(errors, []);
    console.log(
      edge ? 'Edge' : 'Chrome',
      'PASS file pairing, actual write stream, note conflict, permission recovery, persistence, corrupt file, disconnect',
    );
  } finally {
    await b.close();
    server.close();
  }
}
Promise.all(engines.map(test)).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
