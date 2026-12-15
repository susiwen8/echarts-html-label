const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const playwright = require('playwright');

async function check(browser, fallback, requireNative) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  if (fallback) {
    await page.addInitScript(() => {
      Object.defineProperty(CanvasRenderingContext2D.prototype,'drawElementImage',{value:undefined});
    });
  }
  await page.goto(pathToFileURL(path.join(__dirname,'browser.html')).href);
  await page.waitForFunction(() => /^(PASS|FAIL)/.test(document.querySelector('#results').textContent));
  const text = await page.locator('#results').textContent();
  console.log(text);
  assert.match(text,/^PASS/);
  assert.deepEqual(errors,[]);
  if (fallback) assert.match(text,/native fallback/);
  else if (requireNative) assert.match(text,/3x PNG color samples/);
  await page.close();
}

(async () => {
  const engine = process.argv[2] || 'chrome';
  const browser = engine === 'chrome'
    ? await playwright.chromium.launch({channel:'chrome'})
    : await playwright[engine].launch();
  try {
    await check(browser,false,engine === 'chrome');
    await check(browser,true,false);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
