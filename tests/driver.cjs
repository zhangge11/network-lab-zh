const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const file = pathToFileURL(path.resolve(__dirname, '..', 'index.html')).href;
const engines = process.env.LAB_EDGE ? [false, true] : [false];
async function open(edge = false) {
  const browser = await chromium.launch({
    headless: true,
    executablePath: edge ? process.env.LAB_EDGE : process.env.LAB_CHROME,
  });
  console.log(edge ? 'Edge' : 'Chromium', browser.version());
  return browser;
}
async function pageOf(browser, width, height) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    offline: true,
    acceptDownloads: true,
    locale: 'zh-CN',
  });
  const page = await ctx.newPage();
  page.issues = [];
  page.on('pageerror', (e) => {
    page.issues.push(e.message);
    console.log(e.stack);
  });
  page.on('console', (msg) => {
    if (['error', 'warning'].includes(msg.type())) {
      console.log(msg.text());
      page.issues.push(msg.text());
    }
  });
  page.on('request', (req) => {
    if (!req.url().startsWith('file:') && !req.url().startsWith('data:')) {
      page.issues.push(req.url());
      console.log('unexpected', req.url());
    }
  });
  await page.goto(file);
  return page;
}
module.exports = { open, pageOf, file, engines };
