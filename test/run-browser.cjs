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
  if (fallback) {
    const gallery = pathToFileURL(path.join(__dirname,'../examples/index.html'));
    gallery.hash='people';
    await page.goto(gallery.href);
    await page.evaluate(()=>window.initialRender);
    for (const id of ['people','stocks','kpi','avoidance']) {
      await page.locator('#examples a[href="#'+id+'"]').click();
      await page.waitForFunction(id=>document.querySelector('#examples [aria-current]')?.hash==='#'+id
        && !document.getElementById('save').disabled,id);
      if (id==='avoidance') assert.ok(await page.locator('#avoidEnabled').isDisabled());
      assert.ok(await page.locator('#cssMode').isDisabled());
      assert.equal(await page.locator('#status').getAttribute('data-mode'),'native');
      assert.match(await page.locator('#notice').textContent(),/不支持 HTML-in-Canvas/);
      assert.equal(await page.locator('[data-ehl-layer],[data-ehl-viewport],.cast-card,.stock-tile,.metric-card,.station-tile').count(),0);
    }
    console.log('PASS featured scenes without HTML-in-Canvas');
  }
  assert.deepEqual(errors,[]);
  await page.close();
}

async function checkLab(page, url) {
  const ready = () => page.waitForSelector('#save:enabled');
  const go = async scene => {
    await page.click('.lab-tabs [href="#' + scene + '"]');
    await page.waitForSelector('body[data-scene="' + scene + '"]');
    await ready();
  };
  await page.goto(url + '#edit');
  await ready();
  assert.equal(await page.locator('#chart input').count(), 4);
  const editor = page.locator('#chart input[aria-label^="Q1"]');
  await page.waitForFunction(() => !document.querySelector('#chart input')?.closest('[inert]'));
  await editor.focus();
  assert.ok(await editor.evaluate(node => document.activeElement === node), 'focus the live Q1 input');
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('95');
  assert.equal(await editor.inputValue(), '95', 'keyboard input replaces the previous target');
  await page.keyboard.press('Enter');
  await ready();
  assert.match(await page.locator('#summary').innerText(), /302$/);
  assert.ok(await editor.evaluate(node => document.activeElement === node));
  await page.click('#reset');
  await ready();
  assert.equal(await editor.inputValue(), '64');

  await go('market');
  await page.click('#play');
  const price = await page.locator('#metric').textContent();
  await page.click('#step');
  await ready();
  assert.notEqual(await page.locator('#metric').textContent(), price);
  assert.equal(await page.locator('#chart .lab-quote').count(), 1);
  await go('org');
  const manager = page.locator('button.lab-person').filter({hasText: 'Leo'});
  await manager.focus();
  await page.keyboard.press('Enter');
  await ready();
  assert.equal(await page.locator('#chart .lab-person').count(), 5);
  assert.equal(await manager.getAttribute('aria-expanded'), 'false');
  await page.click('#expand');
  await ready();
  assert.equal(await page.locator('#chart .lab-person').count(), 7);
  await go('morph');
  const tag = page.locator('#chart .lab-pill').nth(1);
  await tag.focus();
  await page.keyboard.press('Enter');
  await ready();
  for (const shape of ['pie', 'scatter', 'bar']) {
    const result = await tag.evaluate(async node => {
      const chart = echarts.getInstanceByDom(document.getElementById('chart'));
      const series = i => chart.getModel().getSeriesByIndex(i);
      const pos = () => series(1).getData().getItemGraphicEl(1).getComputedTransform()[4];
      const start = pos();
      node.dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowRight', bubbles:true}));
      const samples = [];
      const deadline = performance.now() + 5000;
      while (document.getElementById('save').disabled && performance.now() < deadline) {
        await new Promise(requestAnimationFrame);
        samples.push(pos());
      }
      const end = pos();
      return [series(0).subType, series(0).isUniversalTransitionEnabled(),
        samples.some(x => Math.abs(x - start) > 0.1 && Math.abs(x - end) > 0.1),
        node.isConnected && document.activeElement === node, node.getAttribute('aria-pressed')];
    });
    assert.deepEqual(result, [shape, true, true, true, 'true']);
  }
  await page.click('#toggleSource');
  assert.match(await page.locator('#sourceCode').textContent(), /universalTransition/);
  console.log('PASS input focus, quote stepping, team expansion and three chart morphs');
}

async function checkTransitions(page, url) {
  await page.goto(url + '#bar');
  await page.waitForSelector('#status[data-mode="html"]');
  const result = await page.evaluate(async () => {
    const chart = echarts.getInstanceByDom(document.getElementById('chart'));
    const save = document.getElementById('save');
    const read = () => {
      const bar = chart.getModel().getSeriesByIndex(0).getData().getItemGraphicEl(0);
      return [bar.shape.height, bar.getTextContent().getComputedTransform()[5]];
    };
    const start = read();
    document.getElementById('change').click();
    const samples = [];
    const deadline = performance.now() + 5000;
    while (save.disabled && performance.now() < deadline) {
      await new Promise(requestAnimationFrame);
      samples.push(read());
    }
    const end = read();
    return {
      ready: !save.disabled && document.getElementById('status').dataset.mode === 'html',
      moved: samples.some(frame => frame.every((v, i) => (v - start[i]) * (end[i] - v) > 0.01))
    };
  });
  assert.ok(result.ready, 'export is available after the last frame');
  assert.ok(result.moved, 'bar and label both pass through intermediate positions');
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.click('#patch');
  await page.waitForSelector('#status[data-mode="html"]');
  assert.equal(await page.evaluate(() =>
    echarts.getInstanceByDom(document.getElementById('chart')).getOption().animation), false);
  await page.emulateMedia({reducedMotion: 'no-preference'});
  console.log('PASS data transition, label motion and reduced motion');
}

async function checkDemo(browser) {
  const page = await browser.newPage();
  try {
    const demo = pathToFileURL(path.join(__dirname,'../examples/index.html'));
    await checkTransitions(page, demo.href);
    await checkLab(page, new URL('en/lab.html', demo).href);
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

    await page.goto(pathToFileURL(path.join(__dirname,'../examples/en/modes.html')).href+'#auto');
    const live = page.locator('#chart canvas[data-ehl-live]');
    const north = page.locator('#chart canvas button').first();
    await page.waitForFunction(()=>document.querySelector('#stats').textContent.includes('Live DOM 2'));
    assert.equal(await live.count(),2);
    await north.click();
    await page.waitForFunction(()=>document.querySelector('#events').textContent.endsWith('1'));
    await north.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('#events').textContent.endsWith('2')
      && !document.querySelector('#save').disabled);
    assert.ok(await north.evaluate(el=>el===document.activeElement));
    // Trigger overlapping paints without waiting for a frame in between.
    await north.evaluate(async el=>{
      window.retainedControl=el;
      el.click();
      for (let i=0;i<10;i++) await Promise.resolve();
      el.click();
    });
    await page.waitForFunction(()=>document.querySelector('#events').textContent.endsWith('4')
      && !document.querySelector('#save').disabled);
    assert.ok(await page.evaluate(()=>window.retainedControl===document.activeElement
      && window.retainedControl.isConnected && document.querySelectorAll('#chart canvas button').length===2));
    await page.locator('#live').click();
    await page.waitForFunction(()=>document.querySelector('#stats').textContent.includes('Live DOM 4'));
    assert.equal(await live.count(),4);
    await page.locator('#auto').click();
    await page.waitForFunction(()=>/Live DOM 2\s*·\s*Snapshot 2/.test(document.querySelector('#stats').textContent));
    assert.equal(await live.count(),2);
    await page.locator('#snapshot').click();
    await page.waitForFunction(()=>document.querySelector('#stats').textContent.includes('Snapshot 4'));
    assert.equal(await live.count(),0);
    assert.equal(await page.locator('#chart canvas[content=drawable]').count(),0);
    console.log('PASS persistent controls, automatic selection, keyboard and snapshot cleanup');

    const legacy=pathToFileURL(path.join(__dirname,'../examples/series.html'));
    legacy.hash='calendar';
    await page.goto(legacy.href,{waitUntil:'commit'});
    await page.waitForURL('**/index.html#calendar');
    await page.waitForSelector('#examples [aria-current][href="#calendar"]');
    await page.evaluate(()=>window.initialRender);
    assert.match(await stats.textContent(), /新绘制 28/);
    const ids=await page.locator('#examples a').evaluateAll(links=>links.map(link=>link.hash));
    assert.equal(new Set(ids).size,24);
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
    // The source panel stays open while navigating between demos and scenes.
    await page.setViewportSize({width:1280,height:960});
    await page.waitForFunction(c => c.getWidth() > 800 && !document.getElementById('save').disabled,instance);
    const ready = id => page.waitForFunction(id => location.hash === '#'+id
      && document.querySelector('#examples [aria-current]')?.hash === '#'+id
      && document.querySelector('#status').dataset.mode === 'html'
      && !document.getElementById('save').disabled, id);
    const series = () => page.evaluate(c => c.getOption().series.map(({data,links})=>({data,links})), instance);
    for (const [id,count,renderer,style] of [
      ['people',19,'characterTile','cast-card'], ['stocks',20,'stockTile','stock-tile'], ['kpi',4,'metricTile','metric-card']
    ]) {
      await page.locator('#examples a[href="#'+id+'"]').click();
      await ready(id);
      assert.equal(await page.locator('[data-file][aria-pressed=true]').getAttribute('data-file'), 'scenes.ts');
      const title = await page.locator('#examples [aria-current]').textContent();
      assert.ok((await line.textContent()).includes(title+'配置'));
      await page.locator('#tileSource').click();
      assert.ok((await line.textContent()).includes('function '+renderer+'('));
      await page.locator('[data-file="demo.css"]').click();
      assert.ok((await line.textContent()).includes('.'+style+' {'));
      await page.locator('[data-file="scenes.js"]').click();
      assert.ok((await line.textContent()).includes(title+'配置'));
      await page.locator('[data-file="scenes.ts"]').click();
      await page.locator('#again').click();
      await ready(id);
      assert.match(await stats.textContent(),new RegExp('新绘制 0.*复用 '+count+'$'));
      const before = await series();
      if (id === 'people') {
        const x = await page.evaluate(c=>c.getWidth()/2,instance);
        for (const selected of [true,false]) {
          await page.locator('#chart').click({position:{x,y:72}});
          await ready(id);
          const graph = (await series())[0];
          assert.equal(graph.data[1].chosen,selected);
          assert.equal(graph.links.filter(d=>d.label.show).length,selected?4:10);
        }
      } else {
        await page.locator('#change').click();
        await ready(id);
        const after = await series();
        if (id === 'stocks') {
          assert.notEqual(before[0].data[0].children[0].price,after[0].data[0].children[0].price);
          assert.equal(after[0].data.flatMap(d=>d.children).length,16);
        } else {
          assert.deepEqual(after[1].data,before[2].data);
          assert.deepEqual(after[0].data[0].values,after[2].data);
          assert.notDeepEqual(before[3].data,after[3].data);
          assert.equal(after[3].data.reduce((s,d)=>s+d.value,0),after[0].data[1].values.reduce((s,n)=>s+n,0));
        }
      }
      await page.locator('#richMode').click();
      await page.waitForSelector('#status[data-mode=native]');
      await page.locator('#cssMode').click();
      await ready(id);
      const png = page.waitForEvent('download');
      await page.locator('#save').click();
      assert.equal((await png).suggestedFilename(),'echarts-'+id+'-html-3x.png');
    }
    await page.locator('#examples a[href="#bar"]').click();
    await ready('bar');
    assert.equal(await page.locator('[data-file][aria-pressed=true]').getAttribute('data-file'), 'demo.ts');
    assert.match(await line.textContent(),/柱状图配置/);
    console.log('PASS featured scenes, selection, market and KPI updates, cache, source, modes and PNG');

    const report = async () => {
      await ready('avoidance');
      return page.evaluate(async c=>{
        const {layout}=await EChartsHtmlLabel.whenHtmlLabelsReady(c);
        const items=layout.diagnostics.placements;
        const rects=items.map(p=>p.placed).filter(Boolean);
        const overlap=rects.some((a,i)=>rects.slice(i+1).some(b=>a.x<b.x+b.width && b.x<a.x+a.width
          && a.y<b.y+b.height && b.y<a.y+a.height));
        return {count:items.length,visible:rects.length,overlap,moved:layout.moved,hidden:layout.hidden,
          zoom:c.getOption().dataZoom[0].start,first:items[0].dataIndex};
      },instance);
    };
    const guides=()=>page.evaluate(c=>c.getZr().storage.getDisplayList(true)
      .filter(el=>el.parent?.name==='avoidance-guides').length,instance);
    await page.locator('#examples a[href="#avoidance"]').click();
    const initial=await report();
    assert.equal(initial.count,100);
    assert.ok(!initial.overlap && initial.moved>0 && initial.hidden>0);
    assert.equal(initial.visible+initial.hidden,100);
    assert.equal(await page.locator('#stationVisible').textContent(),String(initial.visible));
    assert.match(await page.locator('#stationTime').textContent(),/ms/);
    assert.equal(await page.locator('[data-file][aria-pressed=true]').getAttribute('data-file'),'avoidance.ts');
    assert.match(await line.textContent(),/自动避让配置/);
    await page.locator('#tileSource').click();
    assert.match(await line.textContent(),/function stationTile/);
    const original=await series();
    await page.locator('#avoidEnabled').click();
    const off=await report();
    assert.ok(off.overlap && off.moved===0 && off.hidden===0 && off.visible===100);
    assert.deepEqual(await series(),original);
    await page.locator('#avoidEnabled').click();
    await ready('avoidance');
    await page.locator('#stationDirection').selectOption('original');
    assert.equal((await report()).moved,0);
    await page.locator('#stationPriority').selectOption('low');
    assert.notEqual((await report()).first,initial.first);
    await page.locator('#stationDirection').selectOption('all');
    await ready('avoidance');
    await page.locator('#stationBoxes').check();
    assert.equal(await guides(),100);
    await page.locator('#stationPaths').check();
    assert.ok(await guides()>100);
    await page.locator('#stationZoomIn').click();
    const zoomed=await report();
    assert.ok(zoomed.zoom>0 && zoomed.count<100);
    await page.locator('#stationGap').fill('12');
    assert.equal((await report()).zoom,zoomed.zoom);
    await page.locator('#stationReset').click();
    assert.equal((await report()).zoom,0);
    await page.locator('#stationCount').selectOption('1000');
    const dense=await report();
    assert.ok(dense.count===1000 && dense.hidden>0 && !dense.overlap);
    await page.locator('#examples a[href="#people"]').click();
    await ready('people');
    assert.ok(await page.locator('#avoidControls').isHidden());
    assert.equal(await guides(),0);
    assert.equal(await page.locator('[data-file][aria-pressed=true]').getAttribute('data-file'),'scenes.ts');
    console.log('PASS avoidance controls, measured boxes, zoom, dense layout, source and cleanup');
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
