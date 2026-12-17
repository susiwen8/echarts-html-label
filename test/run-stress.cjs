const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

async function run(browser,seconds) {
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(pathToFileURL(path.join(__dirname,'stress.html')).href);
  const session=await page.context().newCDPSession(page);
  const batch=()=>page.evaluate(()=>cycle());
  async function sample(){
    // Give cancelled paints, animation callbacks and the disposal watchdog time to settle.
    await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,120)));
    await session.send('HeapProfiler.collectGarbage');
    await session.send('HeapProfiler.collectGarbage');
    const {usedSize}=await session.send('Runtime.getHeapUsage');
    const {nodes,jsEventListeners}=await session.send('Memory.getDOMCounters');
    const snapshot=await page.evaluate(()=>{
      const result={...stats,version:echarts.version,tracked:refs.length,retained:survivors()};
      refs.length=0;
      return result;
    });
    const row={...snapshot,usedSize,nodes,jsEventListeners};
    console.log(JSON.stringify(row));
    assert.equal(row.retained,0,'disposed chart, controller or template still reachable');
    assert.deepEqual(errors,[]);
    return row;
  }
  for(let i=0;i<4;i++)await batch();
  const baseline=await sample();
  const start=Date.now();
  let nextSample=start+15000;
  let last;
  do {
    await batch();
    await batch();
    if(Date.now()>=nextSample || Date.now()-start>=seconds*1000){
      last=await sample();
      nextSample=Date.now()+15000;
      // Absolute margins cover browser bookkeeping and compilation after warmup.
      assert.ok(last.usedSize-baseline.usedSize<12*1024*1024,'post-GC JS heap grew by 12 MiB');
      assert.ok(last.nodes-baseline.nodes<150,'DOM node count grew by 150');
      assert.ok(last.jsEventListeners-baseline.jsEventListeners<40,'listener count grew by 40');
    }
  } while(!last || Date.now()-start<seconds*1000);
  assert.ok(last.animated>baseline.animated && last.reused>baseline.reused);
  console.log('PASS animation, cancellation, GC and disposal');
}
(async()=>{
  const seconds=Number(process.argv[2]??180);
  assert.ok(Number.isFinite(seconds) && seconds>0,'duration must be positive');
  const browser=await chromium.launch({channel:'chrome'});
  try {await run(browser,seconds)} finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
