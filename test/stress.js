// Open stress.html?seconds=180 for a standalone run. The CI driver also forces GC between batches.
const {createHtmlLabels,install,whenHtmlLabelsReady,supportsHtmlLabels}=EChartsHtmlLabel;
echarts.use(install);
const root=document.querySelector('#chart');
const output=document.querySelector('#results');
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const stats={cycles:0,updates:0,frames:0,animated:0,cancelled:0,rendered:0,reused:0,peakEntries:0};
const refs=[];
function check(value,msg){if(!value)throw Error(msg)}
function remember(value){if(value)refs.push(new WeakRef(value))}
function survivors(){return refs.filter(ref=>ref.deref()).length}
async function cycle(){
  check(supportsHtmlLabels(),'Native HTML-in-Canvas required');
  const chart=echarts.init(root,null,{devicePixelRatio:1});
  const config={pixelRatio:1,maxLabels:80,maxCacheEntries:96,maxBytes:512*1024};
  const controller=createHtmlLabels(chart,config);
  remember(chart);
  remember(controller);
  const declarative=stats.cycles%2===0;
  const render=p=>{
    const node=document.createElement('span');
    node.style.cssText='display:block;background:#257462;color:white';
    node.textContent=String(p.value);
    if(p.dataIndex===0)remember(node);
    return node;
  };
  const rule={width:30,height:14,cache:'auto',render};
  chart.on('rendered',()=>{
    stats.frames++;
    if(!chart.getZr().animation.isFinished()) stats.animated++;
  });
  function submit(i){
    const option={animation:true,animationDuration:140,animationDurationUpdate:160,
      xAxis:{type:'category',data:Array.from({length:80},(_,n)=>String(n))},yAxis:{max:105},
      series:[{id:'animated',type:'bar',label:{show:true,position:'top'},
        data:Array.from({length:80},(_,j)=>10+(j*17+(j%2===i%2?i:i-1)*7)%85)}]};
    if(!declarative)return controller.setOption(option,rule);
    chart.setOption({...option,htmlLabels:{...config,rules:[rule]}});
    return whenHtmlLabelsReady(chart);
  }
  let view;
  try {
    for(let i=0;i<16;i++){
      const result=await submit(i);
      check(result.mode==='html' && result.rendered+result.reused===80 && !result.issues,
        'incomplete bitmap batch '+JSON.stringify(result));
      stats.updates++;
      stats.rendered+=result.rendered;
      stats.reused+=result.reused;
      if(!declarative){
        const cache=controller.getCacheStats();
        stats.peakEntries=Math.max(stats.peakEntries,cache.entries);
        check(cache.entries<=96 && cache.bytes<=config.maxBytes,'cache budget exceeded');
      }
      if(i===7)chart.resize({width:720,height:390});
      await frame();
    }
    const pending=submit(17);
    await submit(18);
    const previous=await pending;
    // Declarative waiters follow the winning frame. Controller jobs signal cancellation.
    check(previous.mode===(declarative?'html':'cancelled'),'superseded update');
    stats.cancelled++;
    chart.clear();
    chart.setOption({animation:false,xAxis:{},yAxis:{},series:{type:'scatter',
      data:Array.from({length:1000},(_,i)=>[i,i%53])}},true);
    view=EChartsViewportLabels.createViewportLabels(chart,{width:32,height:14,maxLabels:24,
      maxCacheEntries:32,render:p=>String(p.dataIndex)});
    const atlas=await view.whenReady();
    check(atlas.rendered>0 && atlas.failed===0,'atlas draw');
    remember(view);
    const refresh=view.refresh();
    view.dispose();
    await refresh.catch(()=>{});
    const closing=submit(19);
    controller.dispose();
    chart.dispose();
    check((await closing).mode==='cancelled','pending disposal');
  } finally {
    view?.dispose();
    controller.dispose();
    if(!chart.isDisposed())chart.dispose();
  }
  await frame();
  check(!root.querySelector('canvas') && !document.querySelector('[data-echarts-html-label]'),'retained canvas');
  check(!echarts.getInstanceByDom(root),'retained chart');
  stats.cycles++;
  output.textContent='Running… '+JSON.stringify(stats);
  return {...stats};
}
async function runStress(seconds){
  const start=performance.now();
  do {await cycle()} while(stats.cycles<4 || performance.now()-start<seconds*1000);
  check(stats.animated>stats.cycles && stats.reused>0,'no animation or cache hits');
  output.textContent='PASS '+JSON.stringify({...stats,seconds:(performance.now()-start)/1000});
}
const seconds=Number(new URLSearchParams(location.search).get('seconds'));
if(seconds>0)runStress(seconds).catch(e=>output.textContent='FAIL '+e.stack);
