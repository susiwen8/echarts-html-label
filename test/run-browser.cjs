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

async function checkDemo(browser) {
  const page = await browser.newPage();
  try {
    const demo = pathToFileURL(path.join(__dirname,'../examples/index.html'));
    demo.hash = 'components';
    await page.goto(demo.href);
    await page.evaluate(() => window.initialRender);
    const stats = page.locator('#stats');
    assert.match(await stats.textContent(), /新绘制 10/);
    await page.locator('#again').click();
    await page.waitForFunction(() => document.querySelector('#stats').textContent !== '');
    assert.match(await stats.textContent(), /新绘制 0.*复用 10/);
    await page.locator('#toggleSource').click();
    assert.equal(await page.locator('[data-file][aria-pressed=true]').getAttribute('data-file'), 'demo.ts');
    assert.match(await page.locator('#sourceCode .current').textContent(), /组合图配置/);
    console.log('PASS component demo first repeat and TypeScript source');
  } finally {
    await page.close();
  }
}

(async () => {
  const engine = process.argv[2] || 'chrome';
  const browser = engine === 'chrome'
    ? await playwright.chromium.launch({channel:'chrome'})
    : await playwright[engine].launch();
  try {
    await check(browser,false,engine === 'chrome');
    await check(browser,true,false);
    if (engine === 'chrome') await checkDemo(browser);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
