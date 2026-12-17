const {install,htmlLabel,whenHtmlLabelsReady,supportsHtmlLabels}=EChartsHtmlLabel;
echarts.use(install);
const xy={xAxis:{min:0,max:5},yAxis:{min:0,max:5}};
const category={xAxis:{type:'category',data:['A','B','C']},yAxis:{}};
const values=[{name:'A',value:80},{name:'B',value:60},{name:'C',value:40}];
const nodes=[{name:'A',x:100,y:100,value:3},{name:'B',x:220,y:140,value:2},{name:'C',x:150,y:260,value:1}];
const links=[{source:'A',target:'B',value:2},{source:'B',target:'C',value:1}];
const tree=[{name:'A',value:80,children:values.slice(1)}];
const heat={visualMap:{min:0,max:10,show:false},xAxis:{type:'category',data:['A','B','C']},yAxis:{type:'category',data:['X','Y']}};
echarts.registerMap('test',{type:'FeatureCollection',features:values.map(({name},i)=>({
  type:'Feature',properties:{name},geometry:{type:'Polygon',coordinates:[[[i,0],[i,1],[i+1,1],[i+1,0],[i,0]]]}
}))});
const fixtures=[
  ['graph',{data:nodes,links,layout:'none'}],
  ['tree',{data:tree,expandAndCollapse:false}],
  ['sankey',{data:nodes,links}],
  ['funnel',{data:values}],
  ['sunburst',{data:tree}],
  ['treemap',{data:tree,breadcrumb:{show:false}}],
  ['heatmap',{data:[[0,0,1],[1,0,2],[2,1,3]]},heat],
  ['heatmap',{coordinateSystem:'calendar',data:[['2025-01-01',1],['2025-01-02',2],['2025-01-03',3]]},
    {calendar:{range:'2025-01'},visualMap:heat.visualMap}],
  ['effectScatter',{data:[[1,2],[2,3],[3,1]]},xy],
  ['pictorialBar',{data:values},category],
  ['chord',{data:nodes,links}],
  ['map',{map:'test',data:values}],
  ['lines',{coordinateSystem:'cartesian2d',data:[{coords:[[1,1],[2,3]]},{coords:[[1,3],[3,2]]}]},xy],
  ['radar',{data:[{name:'x',value:[2,1,3]}]},{radar:{indicator:values.map(x=>({name:x.name,max:4}))}}],
  ['gauge',{data:values.slice(0,1)}]
];
const log=[];
const output=document.getElementById('results');
function check(ok,msg) {if (!ok) throw Error(msg)}
const native=!supportsHtmlLabels();
function pixels(chart){
  const canvas=chart.renderToCanvas({pixelRatio:1});
  const rgba=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
  let count=0;
  for(let i=0;i<rgba.length;i+=4) {
    if(rgba[i]===200 && rgba[i+1]===23 && rgba[i+2]===109 && rgba[i+3]>200) count++;
  }
  return count;
}
// Force overlapping auto-sized HTML cards at one coordinate. Inspect the
// rendered screen rectangles, not just the engine's placement counters.
async function checkLayout() {
  const chart=echarts.init(document.getElementById('chart'));
  const controller=EChartsHtmlLabel.createHtmlLabels(chart);
  const data=[0,1,2].map(i=>({name:'point '+i,value:[2,2]}));
  const render=p=>{
    const d=document.createElement('div');
    d.style.cssText='width:'+(52+8*p.dataIndex)+'px;height:22px;background:#c8176d';
    d.textContent=p.name;
    return d;
  };
  const htmlLayout={avoidOverlap:true,candidates:['current','bottom'],gap:6,priority:p=>p.dataIndex};
  const option=label=>({...xy,animation:false,series:[{type:'scatter',symbolSize:14,data,
    label:{position:'top',show:true,formatter:'{b}',...label}}]});
  const hosts=()=>{
    const s=chart.getModel().getSeriesByIndex(0).getData();
    return data.map((_,i)=>s.getItemGraphicEl(i).getSymbolPath());
  };
  function verify(result) {
    const list=hosts().map(h=>h.getTextContent());
    if(native) {
      check(!result.layout && !pixels(chart) && list.every(t=>!t.ignore),'native scatter changed');
      return;
    }
    check(result.layout?.moved===1 && result.layout.hidden===1,'collision count '+JSON.stringify(result));
    check(list[0].ignore && !list[1].ignore && !list[2].ignore,'collision priority');
    const [lower,upper]=list.slice(1).map(text=>{
      const transform=text.getComputedTransform();
      const rect=text.getBoundingRect().clone();
      rect.applyTransform(transform);
      return rect;
    });
    check(upper.y+upper.height+5.99<=lower.y && upper.width>=68 && pixels(chart)>0,
      'overlap after layout '+JSON.stringify([lower,upper]));
  }
  try {
    chart.setOption(option(htmlLabel({htmlFormatter:render,htmlLayout,htmlCache:'auto'})));
    verify(await whenHtmlLabelsReady(chart));
    chart.resize({width:520});
    verify(await whenHtmlLabelsReady(chart));
    chart.setOption(option({renderMode:'native'}));
    await whenHtmlLabelsReady(chart);
    check(hosts().every(h=>!h.getTextContent().ignore && !h.textConfig.offset?.some(Boolean))
      && !pixels(chart),'did not restore scatter');
    verify(await controller.setOption(option({}),{render,htmlLayout},{notMerge:true}));
    controller.dispose();
    check(hosts().every(h=>!h.getTextContent().ignore && !h.textConfig.offset?.some(Boolean)),
      'dispose did not restore geometry');
    log.push('measured collision, priority, resize, restore, both APIs');
  } finally {
    controller.dispose();
    chart.dispose();
  }
}

async function run(){
  await checkLayout();
  for(const [type,opt,base] of fixtures){
    const chart=echarts.init(document.getElementById('chart'));
    const name=type+(opt.coordinateSystem==='calendar'?' calendar':'');
    const seen=[];
    const label=htmlLabel({
      htmlCache:'auto',htmlKey:p=>p.dataIndex,
      htmlFormatter:p=>{
        seen.push(p);
        const d=document.createElement('div');
        d.style.cssText='width:24px;height:14px;background:#c8176d';
        return d;
      }
    });
    const slots=type==='gauge'?{title:label,detail:label}:type==='treemap'
      ?{label,upperLabel:{...label,height:28}}:type==='graph'||type==='sankey'?{label,edgeLabel:label}:{label};
    const option={...base,animation:false,series:[{type,...opt,...slots}]};
    try{
      chart.setOption(option);
      const result=await whenHtmlLabelsReady(chart);
      const expected=slots.edgeLabel?5:type==='gauge'||type==='lines'?2:3;
      const n=pixels(chart);
      const summary=seen.map(p=>[p.dataIndex,p.name,p.labelRole,p.indicatorName,p.dimensionValue]);
      if(native){
        check(!seen.length && !n && result.reason==='unsupported',name+' fallback');
        log.push(name+' native');
        continue;
      }
      check(n>0 && seen.length===expected && result.rendered===expected,
        name+' bitmap count or pixels '+JSON.stringify([n,summary,result]));
      if(slots.edgeLabel){
        const edges=seen.filter(p=>p.labelRole==='edgeLabel');
        check(edges.length===2 && edges.every((p,i)=>p.dataType==='edge' && p.dataIndex===i
          && p.edge?.source===links[i].source && p.edge?.target===links[i].target
          && p.value===links[i].value),name+' edge parameters');
      }
      if(type==='radar'){
        check(seen.every((p,i)=>p.dimensionIndex===i && p.indicatorName===values[i].name
          && p.dimensionValue===p.value[i]),'radar indicators '+JSON.stringify(summary));
      }
      if(type==='treemap'){
        check(seen.filter(p=>p.labelRole==='upperLabel' && p.name==='A').length===1 &&
          seen.every(p=>p.availableWidth>0 && p.availableHeight>0),'treemap bounds '+JSON.stringify(summary));
      }
      if(type==='gauge')check(seen.map(p=>p.labelRole).join()==='title,detail','gauge roles');
      chart.resize({width:700});
      const repeat=await whenHtmlLabelsReady(chart);
      check(repeat.reused===expected && pixels(chart)>0,name+' resize '+JSON.stringify(repeat));
      const disable={renderMode:'native'};
      chart.setOption({series:[Object.fromEntries(Object.keys(slots).map(k=>[k,disable]))]});
      await whenHtmlLabelsReady(chart);
      check(!pixels(chart),name+' native restore');
      const controller=EChartsHtmlLabel.createHtmlLabels(chart);
      try {
        const rules=Object.keys(slots).map(labelRole=>({labelRole,render:label.htmlFormatter,key:label.htmlKey}));
        const plain={...base,animation:false,series:[{type,...opt,...Object.fromEntries(
          Object.keys(slots).map(k=>[k,{show:true,...(k==='upperLabel'?{height:28}:{})}]))}]};
        const before=seen.length;
        const imperative=await controller.setOption(plain,rules,{notMerge:true});
        check(imperative.rendered===expected && pixels(chart)>0 &&
          JSON.stringify(seen.slice(before).map(p=>[p.dataIndex,p.name,p.labelRole,p.indicatorName,p.dimensionValue]))===JSON.stringify(summary),
          name+' controller parity '+JSON.stringify(imperative));
        chart.resize({width:720});
        await controller.whenReady();
        check(pixels(chart)>0 && seen.length===before+expected,name+' controller resize');
      } finally {controller.dispose()}
      log.push(name+' '+n+' px, both APIs');
    }catch(e){log.push('ERROR '+name+' '+e.message)}
    finally{chart.dispose()}
  }
  check(!document.querySelector('[data-ehl-layer],[data-echarts-html-label]'),'leftover canvas or layer');
  check(!log.some(s=>s.startsWith('ERROR')),'series failures');
}
run().then(()=>output.textContent='PASS '+(native?'native fallback':'HTML snapshots')+'\n'+log.join('\n'),
 e=>output.textContent='FAIL '+e.stack+'\n'+log.join('\n'));
