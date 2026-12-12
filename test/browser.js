async function browserTest() {
  const {createHtmlLabels,supportsHtmlLabels}=EChartsHtmlLabel;
  const log=[];
  const assert=(b,m)=>{if(!b)throw Error(m);log.push(m)};
  const el=document.createElement('div');
  el.style.cssText='width:690px;height:420px;position:fixed;left:0;top:0';
  document.body.append(el);
  let ec, api;
  function init(renderer) {
    ec=echarts.init(el,null,{renderer,devicePixelRatio:2});
    api=createHtmlLabels(ec,{pixelRatio:3});
  }
  const images=()=>ec.getZr().storage.getDisplayList(true).filter(x=>x.type==='image');
  const option={animation:false,xAxis:{type:'category',data:['A','B']},yAxis:{max:100},
    series:[{type:'bar',label:{show:true,position:'top',formatter:'{c}'},data:[35,60]}]};
  const rule={key:p=>p.value,render:p=>{
    const box=document.createElement('div');
    box.style.cssText='width:80px;height:30px;color:white;background:#0841af';
    box.textContent=String(p.value);
    return box;
  }};
  try{
    init('canvas');
    const result=await api.setOption(option,rule);
    if(!supportsHtmlLabels()){
      assert(result.reason==='unsupported','native fallback');
      return log;
    }
    assert(result.rendered===2 && images().length===2,'bar label count');
    assert(images().every(x=>x.style.width===80 && x.style.image.width===240),'auto size / ratio');
    const png=new Image();
    png.src=ec.getDataURL({type:'png',pixelRatio:3});
    await png.decode();
    const out=document.createElement('canvas');out.width=png.width;out.height=png.height;
    const ctx=out.getContext('2d');ctx.drawImage(png,0,0);
    assert(png.width===2070 && png.height===1260 && images().every(x=>{
      const [a,b]=x.transformCoordToGlobal(x.style.x+60,x.style.y+20);
      const [r,g,bv,alpha]=ctx.getImageData(a*3,b*3,1,1).data;
      return Math.abs(r-8)<3 && Math.abs(g-65)<3 && Math.abs(bv-175)<3 && alpha===255;
    }),'3x PNG color samples');
    assert((await api.setOption(option,rule)).reused===2,'cache');
    await api.setOption(option,[]);
    assert(images().length===0,'native labels restored with merge');
    api.clearCache();
    const first=api.setOption(option,rule);
    const last=api.setOption({...option,series:[{...option.series[0],data:[42,85]}]},rule);
    assert((await first).mode==='cancelled' && (await last).mode==='html' &&
      ec.getOption().series[0].data[0].value===42,'last update wins');
    const pie={animation:false,series:{type:'pie',radius:'50%',label:{show:true},
      data:[{name:'A',value:30},{name:'B',value:70}]}};
    const fixed={...rule,width:80,height:30};
    assert((await api.setOption(pie,fixed,{notMerge:true})).mode==='html' && images().length===2,'pie / fixed size');
    const scatter={animation:false,xAxis:{},yAxis:{},series:[{type:'scatter',data:[[2,5],[5,8]]}]};
    await api.setOption(scatter,{render:rule.render},{notMerge:true});
    assert(images().length===2,'scatter / tuple data');
    api.dispose();ec.dispose();init('svg');
    assert((await api.setOption(option,rule)).reason==='unsupported' && !!el.querySelector('svg'),'SVG fallback');
    assert(!document.querySelector('canvas[data-echarts-html-label]'),'temporary canvas cleanup');
    return log;
  } finally {api?.dispose();ec?.dispose();el.remove()}
}
const logNode=document.getElementById('results');
if(logNode) browserTest().then(x=>logNode.textContent='PASS\n'+x.join('\n')).catch(e=>logNode.textContent='FAIL\n'+e.stack);
