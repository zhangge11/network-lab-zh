const { open, pageOf } = require('./driver.cjs'),
  assert = require('node:assert/strict');
async function check(edge, width) {
  const browser = await open(edge);
  let p;
  try {
    p = await pageOf(browser, width, 845);
    p.setDefaultTimeout(5000);
    const $ = (s) => p.locator(s),
      click = (s) => $(s).click(),
      txt = (s) => $(s).innerText(),
      nav = async (i) => {
        if (width < 931) await click('header [data-do=menu]');
        if (i === 7) await click('[data-group="1"]');
        await click('#labs [data-lab="' + i + '"]');
      },
      end = () => click('#steps button:last-child'),
      opt = (k, v) => $('#f-' + k).selectOption(v),
      seg = (k, v) => click('[data-param="' + k + '"][data-v="' + v + '"]');
    for (let i = 0; i < 12; i++) {
      await nav(i);
      await click('[data-do=mission]');
      await click('[data-do=hint]');
      assert.ok(await $('.advice').isVisible());
      await click('[data-do=hint]');
      await end();
      assert.equal(await $('.taskGlyph.passed').count(), 0);
      if (i === 0) {
        await seg('scheme', 'HTTP');
        await opt('dns', 'hit');
        await end();
        assert.equal(await $('.taskGlyph.passed').count(), 0);
        await seg('scheme', 'HTTPS');
        await end();
      } else if (i === 1) {
        await opt('prefix', '16');
        await end();
      } else if (i === 2) {
        await seg('proto', 'TCP');
        await end();
      } else if (i === 3) {
        await seg('method', 'POST');
        await end();
        assert.equal(await $('.taskGlyph.passed').count(), 0);
        await seg('scheme', 'HTTPS');
        await opt('cert', 'ok');
        await end();
      } else if (i === 4) {
        await $('#f-busy').fill('0');
        await end();
      } else if (i === 5) {
        await opt('mode', 'split');
        await end();
        assert.equal(await $('.taskGlyph.passed').count(), 0);
        await seg('target', 'public');
        await end();
      } else if (i === 6) {
        const cmd = async (a) => {
          await $('#cmd').fill(a);
          await p.keyboard.press('Enter');
        };
        await cmd('exit');
        assert.equal(await $('.taskGlyph.passed').count(), 0);
        await click('[data-do=reconnect]');
        await click('#play');
        await end();
        for (const s of ['whoami', 'cd notes', 'cat network.txt', 'exit']) await cmd(s);
      }
      if (i === 7) {
        await opt('assign', 'manual');
        await seg('reply', 'yes');
        await end();
      }
      if (i === 8) {
        await opt('six', 'slow');
        await end();
      }
      if (i === 9) {
        await $('#f-payload').fill('1452');
        await end();
      }
      if (i === 10) {
        await seg('special', 'no');
        await $('#f-ttl').fill('4');
        await end();
      }
      if (i === 11) {
        await opt('connect', '8443');
        await opt('rule', 'allow');
        await opt('bind', 'nic');
        await end();
      }
      assert.equal(await $('.taskGlyph.passed').count(), 1);
      await click('[data-do=stopMission]');
      console.log(width, 'challenge', i + 1, 'passed');
    }
    await p.reload();
    if (width < 931) await click('header [data-do=menu]');
    await click('#progress');
    assert.match(await txt('.summary div:last-child'), /12 \/ 12/);
    assert.deepEqual(p.issues, []);
    console.log(width, 'all challenges saved');
  } catch (e) {
    if (p) await p.screenshot({ path: 'challenge' + width + '.png' });
    throw e;
  } finally {
    await browser.close();
  }
}
Promise.allSettled([check(!!process.env.LAB_EDGE, 390), check(false, 1366)]).then((rr) => {
  for (const r of rr)
    if (r.status === 'rejected') {
      console.error(r.reason);
      process.exitCode = 1;
    }
});
