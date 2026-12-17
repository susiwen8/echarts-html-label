const {createHtmlLabels,install,whenHtmlLabelsReady:ready,supportsHtmlLabels}=EChartsHtmlLabel;
const result=document.getElementById('results');
const log=['ECharts '+echarts.version];
function check(test,message){if(!test)throw Error(message);log.push(message)}
const container=document.getElementById('chart');
const images=chart=>chart.getZr().storage.getDisplayList(true).filter(el=>el.type==='image');
const base={animation:false,title:{text:'Sales',subtext:'Q1'},legend:{data:['Revenue']},
  grid:{top:85},xAxis:{type:'category',data:['A','B','C']},yAxis:{min:0,max:100,interval:50},
  series:[{name:'Revenue',type:'line',label:{show:true},data:[20,35,50],
    markPoint:{data:[{name:'peak',coord:[2,50],value:50}]},
    markLine:{data:[{yAxis:70},[{coord:[0,15]},{coord:[2,15]}]]}}]};
async function test(){
  echarts.use(install);
  for(const mode of ['declarative','controller']){
    const chart=echarts.init(container);
    const labels=createHtmlLabels(chart,{afterLayout:true});
    const submit=async(option,rules)=>{
      if(mode==='controller')return labels.setOption(option,rules,{notMerge:true});
      chart.setOption({...option,htmlLabels:{rules}},true);
      return ready(chart);
    };
    const seen=[];
    const rules=['title','subtext','legend','xAxis','yAxis','markPoint','markLine','series'].map(target=>({
      target,key:p=>JSON.stringify([p.dataIndex,p.name,p.value]),width:38,height:16,render(p){
        seen.push([p.target,p.dataIndex,p.value]);
        const span=document.createElement('span');
        span.style.cssText='display:block;color:white;background:#3b6093';
        span.textContent=p.name||String(p.value);
        return span;
      }
    }));
    try {
      const first=await submit(base,rules);
      if(!supportsHtmlLabels()){
        check(first.reason==='unsupported' && !seen.length,mode+' fallback without factories');
        continue;
      }
      const counts=rules.map(r=>seen.filter(([target])=>target===r.target).length);
      check(counts.join()==='1,1,1,3,3,1,2,3' && first.rendered===15 && images(chart).length===15,
        mode+' hosts '+JSON.stringify({counts,first,seen,images:images(chart).length}));
      check(chart.getOption().title[0].text==='Sales' && !chart.getOption().xAxis[0].axisLabel.formatter,mode+' native option');
      chart.resize({width:695});
      const warm=await ready(chart);
      check(warm.reused===15 && images(chart).length===15,mode+' resize cache '+JSON.stringify(warm));
      const source={animation:false,xAxis:{type:'category'},yAxis:{},dataset:[
        {source:[['name','score'],['A',30],['B',70],['C',50]]},
        {transform:{type:'filter',config:{dimension:'score','>':40}}}],
        series:[{type:'bar',datasetIndex:1,label:{show:true},encode:{x:'name',y:'score'}}]};
      const rows=[];
      const filtered=await submit(source,[{filter:p=>p.encoded.y[0]>60,render:p=>{rows.push(p.name);return p.name}}]);
      check(filtered.rendered===1 && rows.join()==='B',mode+' transformed dataset and filter '+JSON.stringify(rows));
      if(mode==='controller'){
        const changed=await labels.updateData([{datasetIndex:0,dataIndex:1,data:['B',90]}]);
        check(changed.rendered===1 && rows.join()==='B,B','controller updates transformed inputs');
        const pending=labels.setOption(base,rules,{notMerge:true});
        const winner=labels.setOption(base,rules,{notMerge:true});
        check((await pending).mode==='cancelled' && (await winner).mode==='html','latest controller layout wins');
        labels.clearCache();
        check(labels.getCacheStats().entries===0,'controller invalidation');
      }
      await submit(base,[]);
      check(!images(chart).length,mode+' disable and restore');
    } finally {labels.dispose();chart.dispose()}
  }
  check(!document.querySelector('[data-echarts-html-label],#chart canvas'),'disposed');
}
test().then(()=>result.textContent='PASS\n'+log.join('\n'),e=>result.textContent='FAIL\n'+e.stack+'\n'+log.join('\n'));
