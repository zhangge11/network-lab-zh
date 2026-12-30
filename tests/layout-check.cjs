const { open, pageOf } = require('./driver.cjs');
(async () => {
  const browser = await open();
  const anomalies = new Map();
  let cnt = 0;
  try {
    const page = await pageOf(browser, 1400, 820);
    for (const [width, height] of [
      [320, 640],
      [350, 640],
      [360, 720],
      [375, 812],
      [379, 720],
      [380, 780],
      [381, 780],
      [390, 844],
      [428, 926],
      [512, 880],
      [519, 740],
      [520, 740],
      [521, 740],
      [606, 744],
      [615, 782],
      [627, 768],
      [628, 768],
      [650, 830],
      [740, 800],
      [769, 850],
      [770, 850],
      [771, 850],
      [780, 1024],
      [820, 700],
      [929, 850],
      [930, 960],
      [931, 600],
      [950, 720],
      [985, 700],
      [1024, 600],
      [1081, 750],
      [1199, 720],
      [1200, 720],
      [1201, 720],
      [1221, 720],
      [1280, 720],
      [1366, 768],
      [1440, 900],
      [1600, 900],
      [1920, 1080],
      [2560, 1440],
    ]) {
      await page.setViewportSize({ width, height });
      const { warnings, count } = await page.evaluate(async () => {
        let warn = [];
        for (let i = 0; i < labs.length; i++) {
          openLab(i);
          layout();
          if (labs[i].id === 'ip') document.querySelector('[data-case="1"]').click();
          if (labs[i].id === 'ssh') seek(model.steps.length);
          await new Promise(requestAnimationFrame);
          const rect = (x) => x.getBoundingClientRect(),
            overlap = (a, b) =>
              Math.min(a.right, b.right) > Math.max(a.left, b.left) + 2 &&
              Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1;
          const report = (msg) => warn.push(i + ' ' + msg);
          if (document.documentElement.scrollWidth > innerWidth) report('window overflow');
          const group = (sel, name) => {
            let all = [...document.querySelectorAll(sel)].filter((x) => x.offsetWidth > 0);
            for (const [j, a] of all.entries()) {
              const A = rect(a);
              if (a.matches('.deviceName,.deviceSub,.pathTag,.artbox')) {
                let s = rect(document.querySelector('#stage'));
                if (A.y < s.y - 3 || A.bottom > s.bottom + 2 || A.x < s.x - 3 || A.right > s.right + 3)
                  report(name + ' outside ' + a.className);
              }
              for (const b of all.slice(j + 1)) {
                const B = rect(b);
                if (overlap(A, B))
                  report(
                    name +
                      ' overlap ' +
                      (a.className || a.id) +
                      ' ' +
                      (b.className || b.id) +
                      ' ' +
                      a.textContent.slice(0, 5) +
                      '/' +
                      b.textContent.slice(0, 5),
                  );
              }
            }
          };
          group('.deviceName,.deviceSub,.artbox,.pathTag,#phase,#clock,.expand,#plot,#bubble', 'graph');
          group(
            '#settings .fieldLabel,#settings .seg:not(.field),#settings .selectwrap,#settings .textwrap,#settings .restore',
            'fields',
          );
          group('#tabs button', 'tabs');
          for (const x of document.querySelectorAll(
            '.observation,#tabs,#sidebar,#settings,#controls,.field,.seg,.metrics,.insight,.procedure,#steps,.records,.bitpanel,.viewer,.packetRow,.terminal,button:not(.device)',
          )) {
            if (x.offsetWidth && x.scrollWidth > x.clientWidth + 4)
              report('wide ' + (x.className || x.id) + ' +' + (x.scrollWidth - x.clientWidth));
          }
        }
        return { warnings: [...new Set(warn)], count: labs.length };
      });
      for (let msg of warnings) {
        if (!anomalies.has(msg)) anomalies.set(msg, []);
        anomalies.get(msg).push(width);
      }
      cnt += count;
    }
    console.log(cnt, 'views');
    for (const [msg, widths] of anomalies) console.log(msg, ':', widths.join(','));
    console.log('Browser issues', page.issues);
    if (anomalies.size || page.issues.length) throw Error('Layout checks failed');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
