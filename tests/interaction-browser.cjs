const assert = require('node:assert/strict');
const { open, engines, file } = require('./driver.cjs');

async function test(edge) {
  const b = await open(edge);
  try {
    const p = await b.newPage({
      viewport: { width: 1366, height: 800 },
      colorScheme: 'dark',
      reducedMotion: 'no-preference',
      offline: true,
      locale: 'zh-CN',
    });
    const issues = [];
    p.on('pageerror', (err) => issues.push(err.message));
    p.on('request', (r) => {
      if (/^https?:/.test(r.url())) issues.push('unexpected network request');
    });
    p.setDefaultTimeout(7000);
    const click = (s) => p.locator(s).click();
    const focus = (s) => p.locator(s).focus();
    const key = (v) => p.keyboard.press(v);
    const step = () => p.evaluate(() => idx);
    await p.goto(file);
    assert.ok(await p.evaluate(() => saved.dark && document.documentElement.matches('.dark')));
    await click('header [data-do="theme"]');
    await p.evaluate(() => {
      const old = JSON.parse(localStorage.getItem('network-lab.zh.2'));
      old.drills = Array.from({ length: 11 }, (_, i) => i === 2 || i === 10);
      old.notes[11] = '升级前的笔记';
      localStorage.setItem('network-lab.zh.2', JSON.stringify(old));
    });
    await p.reload();
    assert.equal(await p.evaluate(() => saved.dark), false, 'respect a saved light preference');
    const migrated = await p.evaluate(() => JSON.parse(localStorage.getItem('network-lab.zh.2')));
    assert.equal(migrated.notes[11], '升级前的笔记');
    assert.deepEqual(
      migrated.drills,
      Array.from({ length: 12 }, (_, i) => i === 2 || i === 10),
    );

    // A single selected tab owns the panel. Roving focus must never scrub the experiment.
    await click('#single');
    await focus('#tabs [data-tab="0"]');
    for (const [k, expected] of [
      ['ArrowLeft', 2],
      ['ArrowRight', 0],
      ['End', 2],
      ['Home', 0],
      ['ArrowRight', 1],
    ]) {
      await key(k);
      assert.equal(await step(), 1);
      assert.ok(
        await p.evaluate((n) => {
          const current = document.activeElement;
          const panel = document.getElementById('pane');
          return (
            current.matches('#tabs [role=tab][aria-selected=true]') &&
            +current.dataset.tab === n &&
            current.getAttribute('aria-controls') === panel.id &&
            panel.getAttribute('aria-labelledby') === current.id &&
            [...document.querySelectorAll('#tabs [role=tab]')].every(
              (t) => t.tabIndex === (t === current ? 0 : -1),
            )
          );
        }, expected),
      );
    }
    await key('Tab');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'pane');
    for (const control of ['#f-domain', '#settings .seg button:first-child']) {
      await focus(control);
      await key('ArrowRight');
      assert.equal(await step(), 1);
    }
    await p.evaluate(() => openLab(1));
    await focus('[data-bit="2"]');
    await key('ArrowRight');
    assert.equal(await step(), 0);
    await focus('#main');
    await key('ArrowRight');
    assert.equal(await step(), 1);

    // Check the live CSS preference and the saved preference separately.
    await p.evaluate(() => openLab(2));
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.waitForFunction(() => document.documentElement.matches('.reduce'));
    const landed = () =>
      p.evaluate(() => {
        seek(1, true);
        const pos = () => [ball.style.left, ball.style.top].join(',');
        const initial = pos();
        packetAt(1);
        return initial === pos() && motion.length > 0;
      });
    assert.ok(await landed());
    await p.emulateMedia({ reducedMotion: 'no-preference' });
    await p.waitForFunction(() => !document.documentElement.matches('.reduce'));
    assert.equal(await landed(), false);
    await click('header [data-do=guide]');
    await click('#motionSwitch');
    await key('Escape');
    assert.ok(await landed());
    await p.evaluate(() => {
      saved.reduced = false;
      appearance();
      save();
    });

    // Starting the final step is different from finishing it, even after a pause.
    await p.evaluate(() => {
      openLab(6);
      seek(model.steps.length - 1);
      play();
      pause();
      fraction = 0.99;
      refresh();
    });
    assert.equal(await p.locator('#cmd').count(), 0);
    assert.doesNotMatch(await p.innerText('#phase'), /完成/);
    assert.doesNotMatch(await p.innerText('#pane'), /终端已经打开|做随堂练习/);
    assert.doesNotMatch(await p.evaluate(() => reportBody()), /已完成本轮|student@lab-vps/);
    await click('#play');
    await p.waitForSelector('#cmd');
    assert.equal(await p.evaluate(() => saved.runs[6]), 1);
    await p.evaluate(() => {
      openLab(0);
      beginTask();
      updateValues('dns', 'hit');
      seek(model.steps.length - 1);
      play();
      pause();
    });
    assert.equal(await p.evaluate(() => mission.ok || saved.tasks[0]), false);
    await click('#single');
    assert.ok(await p.evaluate(() => mission.ok && saved.tasks[0] && saved.runs[0] === 1));

    // The input node, caret, expansion and scroll position survive timeline updates.
    await p.evaluate(() => openLab(8));
    await click('#sixBox summary');
    await p.fill('#sixInput', '2001:db8:0:0:0:0:0:3');
    assert.ok(
      await p.evaluate(() => {
        const input = document.getElementById('sixInput');
        input.scrollIntoView({ block: 'center' });
        input.setSelectionRange(3, 8);
        const y = scrollY;
        seek(1);
        seek(2);
        return (
          document.activeElement === input &&
          input.selectionStart === 3 &&
          input.selectionEnd === 8 &&
          document.getElementById('sixBox').open &&
          Math.abs(scrollY - y) < 2
        );
      }),
    );
    assert.match(await p.innerText('#sixResult'), /2001:db8::3/);

    // Every transparent hit region must cover the matching point, including after resize.
    await p.evaluate(() => {
      openLab(4);
      seek(model.steps.length);
      preset(0);
      seek(model.steps.length);
    });
    for (const width of [1440, 320, 768, 1920]) {
      await p.setViewportSize({ width, height: 760 });
      await p.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      );
      assert.equal(await p.locator('#plot circle').count(), 8);
      assert.ok(
        await p.evaluate(() =>
          [...document.querySelectorAll('#plot g')].every((g) => {
            const c = g.querySelector('circle').getBoundingClientRect();
            const hit = g.querySelector('rect').getBoundingClientRect();
            return (
              c.width > 6 &&
              Math.abs(c.width - c.height) < 0.3 &&
              c.left >= hit.left &&
              c.right <= hit.right &&
              c.top >= hit.top &&
              c.bottom <= hit.bottom
            );
          }),
        ),
        'distorted or displaced point at width ' + width,
      );
      const target = p.locator('#plot [data-sample="3"]');
      await target.hover();
      assert.match(await target.textContent(), /第 3 秒.*Mbps/);
      await target.click();
      assert.equal(await step(), 5);
      await p.evaluate(() => seek(model.steps.length));
    }

    // The same buttons survive clue expansion and both answers on a short screen.
    await p.setViewportSize({ width: 379, height: 500 });
    await click('header [data-do=menu]');
    assert.ok(await p.locator('#cloudTop').isHidden());
    assert.ok(await p.locator('#cloudSide').isVisible());
    await click('#cloudSide');
    await click('[data-cloud=join]');
    assert.ok(await p.locator('#togglePairCode').isVisible());
    assert.ok(await p.evaluate(() => $('dialogBody').scrollWidth <= $('dialogBody').clientWidth));
    await key('Escape');
    await click('.toolnav [data-do=clinic]');
    const order = await p.evaluate(() =>
      [...document.querySelectorAll('[data-clinic]')].map((el) => drills[+el.dataset.clinic].lab),
    );
    assert.deepEqual(
      order,
      Array.from({ length: 12 }, (_, i) => i),
    );
    const showCase = (value) =>
      p.evaluate((v) => {
        const random = Math.random;
        try {
          Math.random = () => v;
          document.querySelectorAll('.caseList [data-clinic]')[2].click();
          return [...document.querySelectorAll('[data-diagnose]')].map(
            (el) => +el.dataset.diagnose,
          );
        } finally {
          Math.random = random;
        }
      }, value);
    const orderA = await showCase(0);
    await click('#modal [data-do=clinic]');
    const orderB = await showCase(0.99);
    assert.notDeepEqual(orderA, orderB);
    const right = await p.evaluate(() => drills[exercise.i].right);
    for (const selector of [
      '[data-clue="2"]',
      '[data-diagnose="' + ((right + 1) % 3) + '"]',
      '[data-diagnose="' + right + '"]',
    ]) {
      const result = await p.evaluate((sel) => {
        const dialog = $('dialogBody'),
          button = dialog.querySelector(sel);
        button.focus({ preventScroll: true });
        button.scrollIntoView({ block: 'center' });
        const y = dialog.scrollTop;
        button.click();
        return [
          button === document.activeElement,
          y,
          dialog.scrollTop,
          [...dialog.querySelectorAll('[data-diagnose]')].map((el) => +el.dataset.diagnose),
        ];
      }, selector);
      assert.ok(
        result[0] && result[1] > 0 && result[1] === result[2],
        selector + ' focus or scroll',
      );
      assert.deepEqual(result[3], orderB);
    }
    await click('.dialogActions [data-clinic]');
    assert.match(await p.innerText('#dialogTitle'), /案例 04/);
    assert.deepEqual(issues, []);
    console.log(
      edge ? 'Edge' : 'Chrome',
      'PASS timing, keyboard, preferences, IPv6 focus, speed plot, small screens, shuffled cases',
    );
  } finally {
    await b.close();
  }
}
Promise.allSettled(engines.map(test)).then((results) => {
  for (const r of results)
    if (r.status === 'rejected') {
      console.error(r.reason);
      process.exitCode = 1;
    }
});
