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
  await page.goto(pathToFileURL(path.join(__dirname,'frameworks.html')).href);
  await page.waitForFunction(() => /^(PASS|FAIL)/.test(document.querySelector('#results').textContent));
  const components = await page.locator('#results').textContent();
  console.log(components);
  assert.match(components,/^PASS/);
  if (fallback) assert.match(components,/native fallback without mounting/);
  else if (requireNative) assert.match(components,/mixed frameworks in one paint/);
  assert.deepEqual(errors,[]);
  await page.goto(pathToFileURL(path.join(__dirname,'declarative.html')).href);
  await page.waitForFunction(() => /^(PASS|FAIL)/.test(document.querySelector('#results').textContent));
  const declarative = await page.locator('#results').textContent();
  console.log(declarative);
  assert.match(declarative,/^PASS/);
  if (fallback) assert.match(declarative,/no factories/);
  else if (requireNative) assert.match(declarative,/2x PNG contains HTML pixels/);
  assert.deepEqual(errors,[]);
  await page.goto(pathToFileURL(path.join(__dirname,'series.html')).href);
  await page.waitForFunction(() => /^(PASS|FAIL)/.test(document.querySelector('#results').textContent));
  const series = await page.locator('#results').textContent();
  console.log(series);
  assert.match(series,/^PASS/);
  if (fallback) assert.match(series,/native fallback/);
  else if (requireNative) assert.match(series,/HTML snapshots/);
  assert.deepEqual(errors,[]);
  await page.goto(pathToFileURL(path.join(__dirname,'parity.html')).href);
  await page.waitForFunction(() => /^(PASS|FAIL)/.test(document.querySelector('#results').textContent));
  const parity = await page.locator('#results').textContent();
  console.log(parity);
  assert.match(parity,/^PASS/);
  if (fallback) assert.match(parity,/fallback without factories/);
  else if (requireNative) assert.match(parity,/controller transformed dataset/);
  assert.deepEqual(errors,[]);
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
    await page.locator('#toggleSource').click();
    await page.locator('a[href="#interactive"]').click();
    await page.waitForFunction(()=>document.querySelector('#examples [aria-current]')?.hash==='#interactive'
      && !document.getElementById('save').disabled);
    for (const mode of ['html','native']) {
      await page.waitForSelector('#status[data-mode='+mode+']');
      const point=await page.evaluate(()=>{
        const root=document.getElementById('chart');
        const chart=echarts.getInstanceByDom(root);
        const row=chart.getOption().series[0].data[0];
        const [x,y]=chart.convertToPixel({seriesIndex:0},row.value.slice(0,2));
        return {x,y,name:row.name};
      });
      await page.locator('#chart').click({position:{x:point.x,y:point.y}});
      await page.waitForFunction(name=>document.querySelector('#detail').textContent.includes(name),point.name);
      assert.equal(await page.locator('#chart button,[data-ehl-layer],.channel-tile').count(),0);
      if (mode==='html') await page.locator('#richMode').click();
    }
    console.log('PASS native scatter click in both label modes without mounted controls');
    await page.locator('a[href="benchmark.html"]').click();
    await page.waitForFunction(()=>Number(document.querySelectorAll('#readings b')[1]?.textContent)>0);
    assert.equal(await page.locator('[data-ehl-viewport]').count(),0);
    assert.equal(await page.locator('#gallery button').count(),10);
    await page.locator('#gallery button').filter({hasText:'sparkline'}).evaluate(button=>{
      button.click();
      document.getElementById('repeat').click();
    });
    await page.waitForFunction(()=>Number(document.querySelectorAll('#readings b')[3]?.textContent)>0);
    await page.locator('#toggleSource').click();
    assert.equal(await page.locator('[data-file][aria-pressed=true]').getAttribute('data-file'), 'benchmark.ts');
    assert.match(await page.locator('#sourceCode .current').textContent(), /性能测试配置/);
    await page.setViewportSize({width:390,height:840});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log('PASS benchmark template selection, cache, inline TypeScript and mobile width');
    await page.goto(pathToFileURL(path.join(__dirname,'../examples/frameworks.html')).href);
    for (const framework of ['vue','react','svelte']) {
      if (framework!=='vue') await page.locator('#frameworks a[href="#'+framework+'"]').click();
      await page.waitForFunction(()=>document.querySelector('#stats').textContent.includes('新绘制 5'));
      await page.locator('#again').click();
      await page.waitForFunction(()=>document.querySelector('#stats').textContent.includes('复用 5'));
      assert.equal(await page.locator('[data-ehl-layer],canvas[data-echarts-html-label]').count(),0);
    }
    await page.locator('#change').click();
    await page.waitForFunction(()=>document.querySelector('#stats').textContent.includes('复用 4'));
    await page.locator('#toggleSource').click();
    assert.match(await page.locator('#sourceCode .current').textContent(), /svelteLabel/);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.locator('[data-file="main.ts"]').click();
    assert.match(await page.locator('#sourceCode .current').textContent(), /htmlFormatter/);
    await page.locator('#imperative').click();
    await page.waitForFunction(()=>document.querySelector('#stats').textContent.includes('新绘制 5'));
    assert.match(await page.locator('#sourceCode .current').textContent(), /labels.setOption/);
    await page.locator('#declarative').click();
    await page.waitForFunction(()=>document.querySelector('#stats').textContent.includes('新绘制 5'));
    assert.match(await page.locator('#sourceCode .current').textContent(), /htmlFormatter/);
    console.log('PASS framework demo, API switch, single edit and TSX source');

    const legacy=pathToFileURL(path.join(__dirname,'../examples/series.html'));
    legacy.hash='calendar';
    await page.goto(legacy.href,{waitUntil:'commit'});
    await page.waitForURL('**/index.html#calendar');
    await page.waitForSelector('#examples [aria-current][href="#calendar"]');
    await page.evaluate(()=>window.initialRender);
    assert.match(await stats.textContent(), /新绘制 28/);
    const ids=await page.locator('#examples a').evaluateAll(links=>links.map(link=>link.hash));
    assert.equal(new Set(ids).size,20);
    assert.equal(await page.locator('a[href*="series.html"]').count(),0);
    const instance=await page.evaluateHandle(()=>echarts.getInstanceByDom(document.getElementById('chart')));
    for (const id of ids) {
      await page.locator('#examples a[href="'+id+'"]').click();
      await page.waitForFunction(hash=>document.querySelector('#examples [aria-current]')?.hash===hash
        && !document.getElementById('save').disabled,id);
      const info=await page.evaluate(chart=>[
        document.getElementById('status').dataset.mode,document.getElementById('notice').textContent,
        document.documentElement.scrollWidth<=innerWidth,!!document.querySelector('[data-ehl-layer],[data-ehl-viewport]'),
        chart===echarts.getInstanceByDom(document.getElementById('chart'))
      ],instance);
      assert.deepEqual(info,['html','',true,false,true],id+' '+JSON.stringify(info));
      console.log('PASS gallery',id,await stats.textContent());
    }
    await page.locator('#toggleSource').click();
    const line=page.locator('#sourceCode .current');
    assert.match(await line.textContent(),/象形柱图配置/);
    await page.locator('#richMode').click();
    await page.waitForSelector('#status[data-mode=native]');
    await page.locator('#examples a[href="#bar"]').click();
    await page.waitForFunction(()=>document.querySelector('#examples [aria-current]')?.hash==='#bar'
      && !document.getElementById('patch').disabled && !document.getElementById('save').disabled
      && document.querySelector('#status').dataset.mode==='native');
    assert.match(await line.textContent(),/柱状图配置/);
    await page.locator('#cssMode').click();
    await page.waitForSelector('#status[data-mode=html]');
    await page.locator('#patch').click();
    await page.waitForFunction(()=>document.querySelector('#stats').textContent.includes('复用 16'));
    await page.locator('#examples a[href="#graph"]').click();
    await page.waitForFunction(()=>document.querySelector('#stats').textContent.includes('新绘制 6'));
    assert.match(await line.textContent(),/关系图配置/);
    await page.locator('#tileSource').click();
    assert.match(await line.textContent(),/function person/);
    assert.ok(await page.locator('#change').isHidden());
    const download=page.waitForEvent('download');
    await page.locator('#save').click();
    assert.equal((await download).suggestedFilename(),'echarts-graph-html-3x.png');
    console.log('PASS unified gallery, old links, source, rendering modes, PNG and mobile width');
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
