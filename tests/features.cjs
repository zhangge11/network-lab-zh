const assert = require('node:assert/strict'),
  fs = require('node:fs');
const { open, pageOf } = require('./driver.cjs');
async function test(edge) {
  const b = await open(edge);
  let p;
  try {
    p = await pageOf(b, 1390, 830);
    p.setDefaultTimeout(5000);
    const $ = (x) => p.locator(x),
      text = (x) => $(x).innerText(),
      expect = async (x, re) => assert.match(await text(x), re);
    const click = (x) => $(x).click(),
      select = (x, v) => $('#f-' + x).selectOption(v),
      fill = (x, v) => $(x).fill(v),
      nav = (i) => click('#labs [data-lab="' + i + '"]'),
      end = () => click('#steps button:last-child');
    const close = () => click('#modal [data-do=close]'),
      press = (k) => p.keyboard.press(k);
    const download = async (x) => {
      const [d] = await Promise.all([p.waitForEvent('download'), click(x)]);
      return fs.readFileSync(await d.path(), 'utf8');
    };
    const importData = async (data) => {
      await $('#importFile').setInputFiles({
        name: 'backup.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(data)),
      });
    };
    const v1 = {
      format: 'NetLab.zh.v1',
      last: 1,
      runs: [1, 0, 0, 0, 0, 0, 0],
      correct: Array.from({ length: 7 }, (_, i) => Array(3).fill(i === 0)),
      tasks: [true, ...Array(6).fill(false)],
      speed: '1.5',
    };
    await p.evaluate((data) => {
      localStorage.removeItem('network-lab.zh.2');
      localStorage.setItem('network-lab.zh.1', JSON.stringify(data));
    }, v1);
    await p.reload();
    assert.equal(await text('#title'), 'IP、子网与 NAT');
    assert.equal(await text('#progress strong'), '1');
    await click('#progress');
    await expect('.summary', /3 \/ 36/);
    await importData({ ...v1, last: -10 });
    await expect('#confirm', /无法识别/);
    await importData(v1);
    await click('[data-do=replace]');
    assert.equal(await text('#progress strong'), '1');
    await click('[data-group="1"]');
    await nav(7);
    await end();
    await expect('.metrics', /3600/);
    await select('dhcp', 'off');
    await end();
    await expect('#phase', /无人提供/);
    await select('assign', 'manual');
    assert.ok(await $('#f-dhcp').isDisabled());
    await click('[data-param=reply][data-v=no]');
    await end();
    await expect('#phase', /没有回答/);
    await select('arp', 'hit');
    assert.ok(await $('#f-reply button').first().isDisabled());
    await end();
    await expect('#phase', /转发/);
    await nav(8);
    await select('six', 'slow');
    await end();
    await expect('#phase', /IPv4/);
    await expect('.races', /已取消/);
    await click('#sixBox summary');
    await fill('#sixInput', '2001:0DB8:0:0:0:0:F:1');
    await expect('#sixResult', /2001:db8::f:1/);
    await fill('#sixInput', '1::2::3');
    await expect('#sixResult', /无法展开/);
    await select('records', 'aaaa');
    await select('stack', '4');
    await end();
    await expect('#phase', /不匹配/);
    await nav(9);
    await fill('#byteCount', '1473');
    await press('Enter');
    await end();
    await expect('.metrics', /2 个/);
    await expect('.tableBox', /185/);
    await select('df', 'block');
    await end();
    await expect('#phase', /需要分片/);
    await click('[data-param=family][data-v="6"]');
    assert.ok(await $('#f-df').isDisabled());
    await fill('#byteCount', '1452');
    await end();
    await expect('.metrics', /1500 B/);
    await expect('#phase', /解封装/);
    await nav(10);
    await fill('#f-ttl', '2');
    await end();
    await expect('#phase', /耗尽/);
    await select('dest', '192.0.2.50');
    await click('[data-param=fallback][data-v=no]');
    await end();
    await expect('#phase', /找不到匹配路由/);
    await nav(11);
    await select('bind', 'loop');
    await end();
    await expect('#phase', /只监听本机/);
    await select('bind', 'stopped');
    await end();
    await expect('#phase', /没有运行/);
    await select('bind', 'nic');
    await select('connect', '8443');
    await end();
    await expect('#phase', /不同/);
    await select('service', '8443');
    await end();
    await expect('.metrics', /200 OK/);
    await click('#backStep');
    await expect('#phase', /应用收到/);
    await click('[data-do=inspect]');
    await fill('#traceQuery', 'GET');
    assert.equal(await $('.logLine').count(), 1);
    await click('.logLine');
    await expect('.trace', /GET/);
    const note = '中文笔记 & symbols ** <b>safe</b>\n第二行';
    await click('.toolnav [data-do=notebook]');
    await fill('#note', note);
    await expect('#noteStatus', /保存/);
    const report = await download('[data-do=downloadReport]');
    assert.ok(
      report.includes('GET / HTTP/1.1') &&
        report.includes(note.split('\n')[0]) &&
        !report.includes('HTTP/1.1 200 OK'),
    );
    await click('[data-do=notesAll]');
    assert.equal(await $('.noteView b').count(), 0);
    assert.equal(await text('.noteView'), note);
    assert.ok((await download('[data-do=collect]')).includes('第二行'));
    await close();
    await click('header [data-do=theme]');
    await click('header [data-do=guide]');
    await click('[data-do=motion]');
    await close();
    await p.reload();
    assert.equal(await $('html').getAttribute('class'), 'dark reduce');
    await click('.toolnav [data-do=notebook]');
    assert.equal(await $('#note').inputValue(), note);
    await close();
    await click('#tabs [data-tab="2"]');
    await click('[data-question="0"][data-option="1"]');
    await click('[data-question="0"][data-option="0"]');
    await expect('#wrongTotal', /1/);
    await click('.toolnav [data-do=practice]');
    await click('[data-review=wrong]');
    await click('[data-response="0"]');
    await click('[data-do=nextReview]');
    await expect('.reviewScore', /1 \/ 1/);
    await click('#modal [data-do=practice]');
    await expect('.strip', /0 道错题/);
    await click('[data-review=test]');
    const set = new Set();
    for (let i = 0; i < 10; i++) {
      set.add(await text('.caseView h3'));
      await click('[data-response="1"]');
      await expect('.feedback', /答对|加入/);
      await click('[data-do=nextReview]');
    }
    assert.equal(set.size, 10);
    await expect('.reviewScore', /10/);
    await close();
    const cases = await p.evaluate(() => drills.map((d) => ({ lab: d.lab, right: d.right })));
    assert.equal(cases.length, 12);
    assert.equal(new Set(cases.map((d) => d.lab)).size, 12);
    for (const [i, { right: k, lab }] of cases.entries()) {
      await click('.toolnav [data-do=clinic]');
      await click('[data-clinic="' + i + '"]');
      assert.ok(await $('.answer').first().isDisabled());
      await click('[data-clue="0"]');
      await click('[data-diagnose="' + ((k + 1) % 3) + '"]');
      await expect('.feedback', /再看/);
      await click('[data-diagnose="' + k + '"]');
      await expect('.feedback', /判断正确/);
      await click('[data-demo="' + i + '"]');
      assert.equal(await p.evaluate(() => saved.last), lab);
      await click('#play');
      await end();
      if (lab === 2) await expect('.trace', /RST \+ ACK/);
      await expect('#phase', /不存在|缺少|没有程序监听|不匹配|完成|被拒绝|发生变化|无人提供|需要分片|耗尽|只监听/);
    }
    await click('#progress');
    await expect('.extraScore', /12 \/ 12/);
    const saved = JSON.parse(await download('[data-do=export]'));
    assert.equal(saved.notes[11], note);
    assert.equal(saved.drills.filter((x) => x).length, 12);
    assert.equal(saved.tasks[0], true);
    await importData({ ...saved, notes: ['test'] });
    await expect('#confirm', /无法识别/);
    await importData({ ...saved, notes: Array(12).fill('a'.repeat(2001)) });
    await expect('#confirm', /无法识别/);
    await importData(saved);
    await click('[data-do=replace]');
    await click('[data-group="0"]');
    await nav(6);
    await end();
    for (const [cmd, re] of [
      ['ip addr', /192.0.2.20\/24/],
      ['ip route', /default via/],
      ['ss -lnt', /127.0.0.1:8080/],
      ['free -h', /Mem:/],
      ['df -h', /30%/],
      ['uname -a', /Linux/],
      ['cat /etc/os-release', /PRETTY_NAME/],
    ]) {
      await fill('#cmd', cmd);
      await press('Enter');
      await expect('#history', re);
      await press('ArrowUp');
      assert.equal(await $('#cmd').inputValue(), cmd);
      await press('ArrowDown');
      assert.equal(await $('#cmd').inputValue(), '');
    }
    await click('#progress');
    assert.ok(!(await download('[data-do=export]')).includes('/etc/os-release'));
    await close();
    assert.deepEqual(p.issues, []);
    console.log(
      edge ? 'Edge' : 'Chrome',
      'PASS v1 migration, import, notes, Markdown, tests, twelve diagnoses, advanced labs, terminal, theme, motion, timeline',
    );
  } catch (e) {
    if (p) await p.screenshot({ path: edge ? 'features-edge.png' : 'features-chrome.png' });
    throw e;
  } finally {
    await b.close();
  }
}
Promise.allSettled(require('./driver.cjs').engines.map(test)).then((results) => {
  for (const r of results)
    if (r.status === 'rejected') {
      console.error(r.reason);
      process.exitCode = 1;
    }
});
