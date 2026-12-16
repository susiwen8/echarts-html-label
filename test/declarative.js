const {install,htmlLabel,whenHtmlLabelsReady:ready,supportsHtmlLabels}=EChartsHtmlLabel;
const log=[];
function assert(ok,msg){if(!ok)throw Error(msg);log.push(msg)}
const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
const root=document.getElementById('chart');
const colors={normal:'#c41447',emphasis:'#1055e6',select:'#019067',blur:'#666666'};
const calls=[];
function render(p){
  calls.push(p);
  const el=document.createElement('div');
  el.style.cssText='width:62px;height:26px;font:14px/26px sans-serif;color:white;background:'+colors[p.state];
  el.textContent=p.name;
  return el;
}
const label=htmlLabel({formatter:'native {c}',htmlFormatter:render,htmlCache:'auto',position:'top'});
const option={animation:false,xAxis:{type:'category',data:['A','B','C','D']},yAxis:{max:100},
  dataZoom:[{type:'inside',xAxisIndex:0}],
  series:[{id:'sales',type:'bar',label,selectedMode:'multiple',data:[10,30,40,55]}]};
const images=c=>c.getZr().storage.getDisplayList(true).filter(x=>x.type==='image'&&x.style.image);
// Sample the empty right edge of the 62px card. At DPR 1 the first
// few pixels on the left can contain antialiased text.
function sample(image) {
  const canvas=image.style.image;
  return canvas.getContext('2d').getImageData(Math.floor(canvas.width*0.87),
    Math.floor(canvas.height/2),1,1).data.slice(0,3).join();
}
const normal='196,20,71';
async function check(){
  echarts.use([install,install]);
  const chart=echarts.init(root);
  try {
    const original=chart.setOption;
    const returned=chart.setOption(option);
    const first=await ready(chart);
    if(!supportsHtmlLabels()){
      assert(!calls.length && first.reason==='unsupported' && !images(chart).length,'native fallback, no factories');
      return;
    }
    assert(returned===undefined && chart.setOption===original && first.rendered===4,'native setOption, one registration '+JSON.stringify(first));
    const pixels=images(chart).map(sample);
    assert(calls.length===4 && pixels.length===4 && pixels.every(rgb=>rgb===normal),
      'four native bitmap labels '+JSON.stringify({calls:calls.length,pixels}));
    assert(chart.getOption().series[0].label.formatter==='native {c}' && !option.series[0].label.rich,'native configuration intact');
    const png=new Image();png.src=chart.getDataURL({pixelRatio:2});await png.decode();
    const canvas=document.createElement('canvas');canvas.width=png.width;canvas.height=png.height;
    const ctx=canvas.getContext('2d');ctx.drawImage(png,0,0);
    assert(images(chart).every(el=>{
      const [x,y]=el.transformCoordToGlobal(el.style.x+54,el.style.y+9);
      return ctx.getImageData(x*2,y*2,1,1).data.slice(0,3).join()===normal;
    }),'2x PNG contains HTML pixels');
    chart.setOption(option);
    const repeat=await ready(chart);
    assert(repeat.reused===4 && calls.length===4,'warm cache '+JSON.stringify(repeat));
    chart.setOption({series:[{id:'sales',data:[11,30,40,55]}]});
    const edit=await ready(chart);
    assert(edit.rendered===1 && edit.reused===3,'partial merge');
    chart.dispatchAction({type:'highlight',seriesIndex:0,dataIndex:1});await frame();
    assert(images(chart).length===4,'default emphasis keeps bitmap');
    chart.dispatchAction({type:'downplay',seriesIndex:0});await frame();
    const state={label:{htmlFormatter:render}};
    chart.setOption({series:[{id:'sales',emphasis:{...state,focus:'self'},select:state,blur:state}]});
    const result=await ready(chart);
    assert(result.rendered===12 && result.reused===4,'state bitmaps '+JSON.stringify(result));
    chart.dispatchAction({type:'highlight',seriesIndex:0,dataIndex:1});await frame();
    const hi=images(chart).map(sample);
    assert(hi.includes('16,85,230') && hi.includes('102,102,102'),'emphasis and blur '+hi);
    chart.dispatchAction({type:'downplay',seriesIndex:0});await frame();
    chart.dispatchAction({type:'select',seriesIndex:0,dataIndex:2});await frame();
    assert(images(chart).map(sample).includes('1,144,103'),'select');
    chart.resize({width:640});await ready(chart);
    assert(images(chart).map(sample).includes('1,144,103'),'preserve active selection after resize');
    chart.dispatchAction({type:'unselect',seriesIndex:0,dataIndex:2});await frame();
    assert(images(chart).every(el=>sample(el)===normal),'restore normal after unselect');
    chart.dispatchAction({type:'dataZoom',start:66,end:100});await ready(chart);
    assert(images(chart).length===2 && chart.getOption().dataZoom[0].start===66,'dataZoom preserves window');
    chart.setOption({series:[{id:'sales',label:{renderMode:'native'}}]});
    assert((await ready(chart)).mode==='native' && !images(chart).length,'disable with merge');
    chart.setOption(option,{notMerge:true,lazyUpdate:true});
    assert((await ready(chart)).mode==='html' && images(chart).length===4,'lazyUpdate ready');
    chart.setOption({series:[{id:'sales',data:[1,2,3,4]}]});
    const pending=ready(chart);
    chart.setOption({series:[{id:'sales',data:[5,6,7,8]}]});
    await pending;
    assert(calls.at(-1).value===8 && images(chart).length===4,'latest update wins');
    chart.setOption({animation:false,xAxis:{type:'category'},yAxis:{},
      dataset:[{source:[['city','sales'],['A',22],['B',45],['C',80]]},
        {transform:{type:'filter',config:{dimension:'sales','>':30}}}],
      series:{type:'bar',label,datasetIndex:1,encode:{x:'city',y:'sales'}}},true);
    const transformed=await ready(chart);
    assert(transformed.rendered===2 && calls.at(-1).encoded.y[0]===80 && calls.at(-1).name==='C','transformed dataset');
    for(const type of ['scatter','line','pie']){
      chart.setOption({animation:false,xAxis:{},yAxis:{},series:{type,label:{...label,position:type==='pie'?'outside':'top'},
        showSymbol:true,data:type==='pie'?[1,2,3]:[[1,20],[2,30],[3,40]]}},true);
      await ready(chart);
      assert(images(chart).length===3,type+' label hosts');
    }
    chart.setOption({...option,series:[{...option.series[0],label:{...label,htmlFormatter:p=>{if(p.dataIndex===2)throw Error('bad');return render(p)}}}]},true);
    const partial=await ready(chart);
    assert(partial.issues?.length===1 && images(chart).length===3,'row error stays local');
    chart.setOption(option,true);await ready(chart);
    chart.setOption({series:[{id:'sales',label:{htmlPlaceholder:'previous',htmlVersion:12}}]});
    assert(images(chart).length===4,'previous snapshot while waiting');
    await ready(chart);
    chart.setOption({series:[{id:'sales',label:{htmlPlaceholder:'hidden',htmlVersion:13}}]});
    assert(images(chart).length===0,'hidden placeholder');
    await ready(chart);
    assert(images(chart).length===4,'hidden placeholder resolved');
    chart.setOption({series:[{id:'sales',emphasis:{label:{renderMode:'native',formatter:'text {c}'}}}]});
    await ready(chart);
    chart.dispatchAction({type:'highlight',seriesIndex:0,dataIndex:1});await frame();
    assert(images(chart).length===3 && chart.getZr().storage.getDisplayList(true)
      .some(el=>el.type==='tspan' && el.style.text==='text 30'),'native emphasis override');
    chart.dispatchAction({type:'downplay',seriesIndex:0});await frame();
    assert(images(chart).length===4,'downplay restores bitmap');
    chart.setOption({series:[{id:'sales',label:{htmlFormatter:()=>null,htmlPlaceholder:'hidden'}}]});
    const empty=await ready(chart);
    assert(empty.reason==='empty' && !images(chart).length && chart.getZr().storage.getDisplayList(true)
      .some(el=>el.type==='tspan' && el.style.text==='native 30'),'null restores hidden native text');
    chart.clear();await ready(chart);
    assert(!images(chart).length,'clear removes labels');
    chart.setOption(option,true);
    const closing=ready(chart);
    chart.dispose();
    assert((await closing).mode==='cancelled','dispose cancels');
    assert(!document.querySelector('[data-ehl-layer],[data-echarts-html-label]'),'no overlay or leftover canvas');
    const svg=echarts.init(root,null,{renderer:'svg'});
    try {
      const count=calls.length;
      svg.setOption(option);
      assert((await ready(svg)).reason==='unsupported' && count===calls.length && root.textContent.includes('native'),'SVG fallback');
    } finally {svg.dispose()}
  } finally { if(!chart.isDisposed())chart.dispose(); }
}
const output=document.getElementById('results');
check().then(()=>output.textContent='PASS\n'+log.join('\n'),e=>output.textContent='FAIL\n'+e.stack+'\n'+log.join('\n'));
