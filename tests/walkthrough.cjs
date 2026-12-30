const { open, pageOf, file } = require('./driver.cjs');
const fs = require('node:fs'),
  assert = require('node:assert/strict');
const { engines } = require('./driver.cjs');
async function flow(edge) {
  const browser = await open(edge);
  const engine = edge ? 'Edge' : 'Chrome';
  let page;
  try {
    page = await pageOf(browser, 1366, 768);
    page.setDefaultTimeout(8000);
    const by = (x) => page.locator(x);
    const click = async (x) => {
      await by(x).click();
    };
    const txt = async (x) => await by(x).innerText();
    const conf = [
      [1, 2, 0],
      [0, 1, 2],
      [1, 2, 0],
      [2, 0, 1],
      [1, 2, 0],
      [0, 1, 2],
      [1, 2, 0],
      [1, 0, 2],
      [1, 2, 0],
      [0, 1, 2],
      [2, 0, 1],
      [0, 1, 2],
    ];
    await by('#speed').selectOption('3');
    await click('#play');
    await page.waitForTimeout(370);
    await click('#play');
    const pause = await txt('#count');
    await page.waitForTimeout(1080);
    assert.equal(await txt('#count'), pause);
    await click('[data-do=reset]');
    assert.equal(await txt('#count'), '0 / 11');
    await click('#single');
    await click('#single');
    const x1 = (await by('#packet').boundingBox()).x;
    await page.waitForTimeout(410);
    const x2 = (await by('#packet').boundingBox()).x;
    assert.ok(x2 > x1 + 10);
    await click('[data-node=d]');
    assert.match(await txt('#annotation'), /缓存/);
    await page.keyboard.press('Escape');
    assert.equal(await by('#annotation').isVisible(), false);
    await click('[data-do=expand]');
    assert.ok(await by('#focusInfo').isVisible());
    await page.keyboard.press('Escape');
    assert.equal(await by('#focusInfo').isVisible(), false);
    await click('[data-do=reset]');
    for (let i = 0; i < 12; i++) {
      if (i === 7) await click('[data-group="1"]');
      await click('#labs [data-lab="' + i + '"]');
      await click('#tabs [data-tab="1"]');
      assert.equal(await by('.concepts article').count(), 4);
      await click('#tabs [data-tab="0"]');
      const count = await by('#steps button').count();
      await click('#play');
      await by('#play').filter({ hasText: '重新播放' }).waitFor({ timeout: 38000 });
      assert.equal(await txt('#count'), count + ' / ' + count);
      assert.equal(await by('#single').isDisabled(), true);
      if (i === 0) {
        assert.match(await txt('#phase'), /渲染网页/);
        assert.match(await txt('#clock'), /252 ms/);
      }
      if (i === 1) assert.equal(await by('[data-bit]').count(), 32);
      if (i === 2) assert.equal(await by('.received').count(), 3);
      if (i === 3) assert.match(await txt('.viewer pre'), /内容不可读/);
      if (i === 4) assert.equal(await by('#plot circle').count(), 8);
      if (i === 5) assert.match(await txt('#phase'), /回复沿隧道返回/);
      if (i === 6) assert.ok(await by('#cmd').isVisible());
      await click('#tabs [data-tab="2"]');
      assert.equal(await by('.questions article').count(), 3);
      const questions = await page.evaluate(() => labs[lab].quiz);
      for (let j = 0; j < 3; j++) {
        const sel = '[data-question="' + j + '"]';
        await click(sel + '[data-option="' + ((conf[i][j] + 1) % 3) + '"]');
        assert.equal(await by('.wrong').count(), 1);
        const feedback = await txt('.questions .redtext');
        assert.ok(feedback.includes(questions[j][4]));
        assert.ok(!feedback.includes(questions[j][3]));
        await click(sel + '[data-option="' + conf[i][j] + '"]');
        assert.ok((await by('.questions article').nth(j).innerText()).includes(questions[j][3]));
        assert.equal(await by('.correct').count(), j + 1);
        assert.equal(await by('.wrong').count(), 0);
      }
      assert.equal(await txt('#progress strong'), '' + (i + 1));
      console.log(engine, 'Lab', i + 1, count, 'autoplay steps, 3 hints and answers OK');
    }
    await page.reload();
    await by('#title').waitFor();
    assert.equal(await txt('#progress strong'), '12');
    assert.equal(await txt('#title'), 'VPS 服务可达性');
    await click('#progress');
    assert.match(await txt('.summary'), /36 \/ 36/);
    const [download] = await Promise.all([page.waitForEvent('download'), click('[data-do=export]')]);
    const contents = await fs.promises.readFile(await download.path());
    const saved = JSON.parse(contents);
    assert.deepEqual(saved.runs, Array(12).fill(1));
    assert.ok(!contents.toString().includes('example.com'));
    await click('[data-do=clear]');
    await click('#confirm [data-do=progress]');
    assert.equal(await txt('#progress strong'), '12');
    await click('[data-do=clear]');
    await click('[data-do=replace]');
    assert.equal(await txt('#progress strong'), '0');
    await click('#progress');
    await by('#importFile').setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"last":-1}'),
    });
    await by('#confirm').filter({ hasText: '无法识别' }).waitFor();
    await by('#importFile').setInputFiles({
      name: 'saved.json',
      mimeType: 'application/json',
      buffer: contents,
    });
    await click('#confirm [data-do=replace]');
    assert.equal(await txt('#progress strong'), '12');
    await page.reload();
    assert.equal(await txt('#progress strong'), '12');
    assert.equal(await by('#speed').inputValue(), '3');
    assert.deepEqual(page.issues, []);
    console.log(
      engine,
      'PASS 12 labs, all steps + 36 wrong/right, progress, reload, export + file import, no console or network issues',
    );
  } catch (err) {
    if (page) await page.screenshot({ path: engine + '-error.png' });
    throw err;
  } finally {
    await browser.close();
  }
}
Promise.allSettled(engines.map(flow)).then((rr) => {
  for (const r of rr)
    if (r.status === 'rejected') {
      console.error(r.reason);
      process.exitCode = 1;
    }
});
