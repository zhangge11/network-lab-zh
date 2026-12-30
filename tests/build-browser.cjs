// Both builds run entirely against isolated in-memory HTTPS routes.
const { open } = require('./driver.cjs');
const { build } = require('../scripts/build.cjs');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const env = {
  NETLAB_APP_HOST: 'study.example.org/net/',
  NETLAB_SYNC_ENDPOINT: 'https://sync.example.org:8443/api/v1/sync',
};

async function inspect(browser, dev) {
  const { html, config } = build({ dev, env });
  const page = await browser.newPage({ serviceWorkers: 'block', locale: 'zh-CN' });
  try {
    const requests = [], errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/*', async (route) => {
      const url = route.request().url();
      requests.push(url);
      if (url === config.appHost) return route.fulfill({ contentType: 'text/html', body: html });
      if (url === config.syncEndpoint)
        return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': new URL(config.appHost).origin } });
      return route.abort();
    });
    await page.goto(config.appHost);
    const result = await page.evaluate(async () => {
      // CSSOM keeps raw whitespace around commas and line breaks in var() declarations.
      // Compare those rules canonically, then compare resolved values on actual elements.
      const css = Array.from(document.styleSheets[0].cssRules, (rule) =>
        rule.cssText.replace(/,\s+/g, ',').replace(/\n\s*/g, ' '));
      const resolved = () => Array.from(document.querySelectorAll(
        '#sidebar, #labs, #settings, .field, #stage, .deviceName, #controls, #timeline, #tabs, .metrics, #extras',
      ), (el) => {
        const style = getComputedStyle(el);
        return [style.display, style.width, style.height, style.padding, style.fontSize, style.color,
          style.backgroundImage, style.gridTemplateColumns];
      });
      const views = labs.map((lesson, i) => {
        openLab(i);
        seek(model.steps.length);
        return [lesson.id, document.title, liveReadings(), $('extras').innerText, $('focusInfo').innerText, resolved()];
      });
      const allowed = await fetch(netlabConfig.syncEndpoint, { method: 'POST', body: '{}' });
      let blocked = false;
      try {
        await fetch(new URL('/outside-csp', netlabConfig.syncEndpoint));
      } catch { blocked = true; }
      return { allowed: allowed.status, blocked, css, views };
    });
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, [config.appHost, config.syncEndpoint]);
    assert.equal(result.allowed, 204);
    assert.equal(result.blocked, true, 'CSP must block a different path on the same origin');
    assert.ok(result.views.length >= 12);
    assert.ok(result.css.length > 100);
    return {
      css: createHash('sha256').update(result.css.join('\n')).digest('hex'),
      views: result.views,
    };
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await open();
  try {
    const compact = await inspect(browser, false);
    const debug = await inspect(browser, true);
    assert.deepEqual(compact, debug);
    console.log('PASS custom CSP path enforcement, dev/compact CSSOM and final lesson views');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
