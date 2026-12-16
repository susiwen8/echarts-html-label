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
      assert(result.reason==='unsupported' && !images().length,'native fallback');
      let invoked=false;
      const o={animation:false,dataset:{source:[['x','v'],['A',1]]},
        xAxis:{type:'category'},yAxis:{},series:{type:'bar',label:{show:true}}};
      await api.setOption(o,{render:()=>{invoked=true;return 'no'}},{notMerge:true});
      assert(!invoked && ec.getModel().getSeries()[0].getData().count()===1,'original dataset without HTML');
      const fallback=EChartsViewportLabels.createViewportLabels(ec,{width:64,height:24,render(){invoked=true}});
      assert((await fallback.whenReady()).mode==='native' && !invoked,'viewport fallback');
      fallback.dispose();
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
    const shared={animation:false,dataset:{source:[['city','sales','cost'],['A',1,10],['B',2,20]]},
      xAxis:{type:'category'},yAxis:{},series:[{type:'bar',label:{show:true}},{type:'bar'}]};
    const sales={cache:'auto',render:p=>p.name+' '+p.encoded.y[0]};
    const values=()=>ec.getModel().getSeries().map(s=>{
      const d=s.getData();return d.get(d.mapDimension('y'),0);
    }).join(',');
    await api.setOption(shared,sales,{notMerge:true});
    assert(images().length===2 && values()==='1,10','shared dataset automatic encoding');
    const patched=await api.updateData([{datasetIndex:0,dataIndex:0,data:['A',5,12]}]);
    assert(patched.rendered===1 && patched.reused===1 && values()==='5,12','dataset incremental patch');
    await api.setOption(shared,[]);
    assert(!images().length && values()==='1,10','dataset restored on merge');
    const named={...shared,dataset:{id:'t',source:[{city:'A',cost:15},{city:'B',cost:35}]},
      series:{type:'bar',datasetId:'t',encode:{itemName:'city',x:'city',y:'cost'}}};
    await api.setOption(named,sales,{notMerge:true});
    assert(values()==='15' && images().length===2,'named encode / object rows');

    const interactive={...option,series:[{...option.series[0],selectedMode:'multiple',emphasis:{focus:'self'}}]};
    const swatch=p=>{
      const box=document.createElement('div');
      box.style.cssText='width:32px;height:16px;background:'+
        {normal:'red',emphasis:'lime',blur:'yellow',select:'blue'}[p.state];
      return box;
    };
    const hasColor=(r,g,b)=>images().some(x=>{
      const rgba=x.style.image.getContext('2d').getImageData(3,3,1,1).data;
      return rgba[0]===r && rgba[1]===g && rgba[2]===b;
    });
    const action=async type=>{
      ec.dispatchAction({type,seriesIndex:0,dataIndex:0});
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    };
    await api.setOption(interactive,{render:swatch,states:{emphasis:swatch,select:swatch,blur:swatch}},{notMerge:true});
    assert(hasColor(255,0,0),'normal tile');
    await action('highlight');
    assert(hasColor(0,255,0) && hasColor(255,255,0),'emphasis and blur tile pixels');
    await action('downplay');
    await action('select');
    assert(hasColor(0,0,255),'select tile pixels');
    await action('unselect');
    assert(hasColor(255,0,0) && !hasColor(0,0,255),'state restoration');

    const assets=await api.setOption(option,{render:p=>{
      const image=new Image();
      image.src=p.dataIndex===0?'data:image/svg+xml,'+encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="57" height="21"><rect width="57" height="21" fill="red"/></svg>')
        :'data:image/png;base64,bad';
      return image;
    }},{notMerge:true});
    assert(assets.issues?.length===1 && assets.issues[0].dataIndex===1 &&
      images().length===1 && images()[0].style.width===57 && hasColor(255,0,0),'image decode and isolated failure');

    const components={animation:false,title:{text:'Sales',subtext:'Q1'},legend:{data:['Revenue']},
      grid:{top:85},xAxis:{type:'category',data:['A','B','C']},yAxis:{max:100},
      series:[{name:'Revenue',type:'line',data:[20,35,50],
        markPoint:{data:[{name:'peak',coord:[2,50],value:50}]},
        markLine:{data:[{yAxis:70},[{coord:[0,15]},{coord:[2,15]}]]}}]};
    const rules=['xAxis','legend','title','subtext','markPoint','markLine'].map((target,i)=>({
      target,cache:'auto',render:p=>{
        const node=document.createElement('div');
        node.style.cssText='background:#1da6ab;width:'+(51+i)+'px;height:18px';
        node.textContent=p.name;
        return node;
      }
    }));
    const sizes=()=>images().map(x=>x.style.width).sort().join();
    const firstComponents=await api.setOption(components,rules,{notMerge:true});
    assert(firstComponents.rendered===9 && sizes()==='51,51,51,52,53,54,55,56,56',
      'category, legend, title, subtitle, point and both line forms');
    assert(images().every(x=>x.style.image.width===x.style.width*3),'component bitmap resolution');
    assert((await api.setOption(components,rules)).reused===9,'component cache');
    ec.dispatchAction({type:'legendToggleSelect',name:'Revenue'});
    assert(ec.getOption().legend[0].selected.Revenue===false && !images().some(x=>x.style.width===55),
      'native legend selection hides marker');
    ec.dispatchAction({type:'legendToggleSelect',name:'Revenue'});
    assert(sizes()==='51,51,51,52,53,54,55,56,56','legend selection restores markers');
    await api.setOption(components,[]);
    assert(images().length===0 && ec.getOption().title[0].text==='Sales' &&
      !ec.getOption().xAxis[0].axisLabel.formatter,'restore component labels on merge');
    const flipped={animation:false,xAxis:{},yAxis:{type:'category',data:['A','B','C']},
      series:[{type:'bar',data:[10,30,50]}]};
    await api.setOption(flipped,{...rules[0],target:'yAxis',filter:p=>p.name!=='B'},{notMerge:true});
    assert(sizes()==='51,51' && ec.getZr().storage.getDisplayList().some(e=>e.style.text==='B'),
      'vertical categories with per-label fallback');

    const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const liveOption={animation:false,xAxis:{min:0,max:10},yAxis:{min:0,max:10},
      dataZoom:[{type:'inside',xAxisIndex:0}],series:[{type:'scatter',itemStyle:{opacity:1},
        data:[[4,4],[4,4],[8,8]],label:{show:true,position:'top'}}]};
    const live = {interactive:true,layout:{gap:6,maxShift:65},cache:'auto',priority:p=>p.dataIndex,render:p=>{
      const b=document.createElement('button');
      b.dataset.row=p.dataIndex;
      b.style.cssText='width:86px;height:26px;border:0;padding:0;background:rgb(211,40,50);color:white';
      b.textContent='Open '+p.dataIndex;
      b.onclick=()=>b.dataset.clicked='true';
      return b;
    }};
    const buttons=()=>Array.from(el.querySelectorAll('[data-ehl-layer] button'));
    const row=i=>el.querySelector('[data-ehl-layer] button[data-row="'+i+'"]');
    const rect=i=>row(i).getBoundingClientRect();
    const starting=api.setOption(liveOption,live,{notMerge:true,lazyUpdate:true});
    await api.whenReady();
    assert(buttons().length===3,'whenReady waits for live commit');
    const start=await starting;
    assert(start.rendered===3 && buttons().length===3,'live HTML buttons');
    assert(rect(0).bottom+5<rect(1).top,'priority placement and gap');
    const original=row(0);
    const at=rect(0);
    assert(document.elementFromPoint(at.x+10,at.y+10)===original,'native hit target');
    original.click(); original.focus();
    const again=await api.setOption(liveOption,live);
    assert(again.reused===3 && row(0)===original && original.dataset.clicked==='true'
      && document.activeElement===original,'live reuse preserves listeners and focus');
    const exportImage=new Image();
    exportImage.src=api.getDataURL({type:'png',pixelRatio:3,backgroundColor:'#fff'});
    await exportImage.decode();
    ctx.drawImage(exportImage,0,0);
    const px=ctx.getImageData(Math.floor((at.x+5)*3),Math.floor((at.y+4)*3),1,1).data;
    assert(exportImage.width===2070 && px[0]===211 && px[1]===40 && px[2]===50,'live export at displaced position');
    ec.resize({width:520});await frame();
    assert(rect(0).x<at.x-20 && rect(0).right<=520,'follow resize');
    ec.dispatchAction({type:'dataZoom',start:0,end:60});await frame();
    assert(buttons().length===2 && !row(2),'zoom removes stale click targets');
    ec.dispatchAction({type:'dataZoom',start:0,end:100});await frame();
    assert(buttons().length===3,'zoom restores targets');
    await api.setOption(liveOption,{...live,layout:{maxShift:0}});
    assert(!row(0) && !!row(1),'higher priority label wins');
    await api.setOption(liveOption,[]);
    assert(!el.querySelector('[data-ehl-layer]') && !original.isConnected,'native mode unmounts live layer');
    ec.resize({width:690});
    const linkRule={interactive:true,observeSize:true,render:p=>{
      const a=document.createElement('a');
      a.href='#item-'+p.dataIndex;
      a.textContent=p.name || 'Link';
      a.onclick=e=>{e.preventDefault();a.dataset.followed='yes'};
      return a;
    }};
    await api.setOption(liveOption,linkRule,{notMerge:true});
    const link=el.querySelector('[data-ehl-layer] a');
    link.click();
    assert(link.hash==='#item-0' && link.dataset.followed==='yes','links keep href and native listeners');
    link.focus();
    const oldWidth=link.parentNode.offsetWidth;
    link.textContent='Longer content after loading';
    await frame();await frame();
    assert(link.parentNode.offsetWidth>oldWidth && document.activeElement===link,'resize without losing focus');
    const valuesSeen=[];
    const ticks={target:'xAxis',ticks:'auto',render:p=>{valuesSeen.push(p.value);return String(p.value)+'%' }};
    const numeric={animation:false,xAxis:{type:'value',min:0,max:100,interval:20},yAxis:{max:10},
      dataZoom:[{type:'inside',xAxisIndex:0}],series:[{type:'scatter',data:[[30,4],[45,4],[60,8]]}]};
    const tickResult=await api.setOption(numeric,ticks,{notMerge:true,lazyUpdate:true});
    assert(tickResult.rendered===6 && valuesSeen.join()==='0,20,40,60,80,100','read actual numeric ticks');
    ec.dispatchAction({type:'dataZoom',start:20,end:80});
    await api.whenReady();await frame();
    assert(valuesSeen.slice(6).join()==='20,40,60,80' && images().length===4
      && ec.getOption().dataZoom[0].start===20,'numeric zoom without update loop');
    await api.setOption(numeric,[]);
    assert(images().length===0 && !ec.getOption().xAxis[0].axisLabel.formatter,'restore numeric axis');
    await api.setOption(liveOption,{...live,key:()=>1},{notMerge:true});
    assert(new Set(buttons().map(b=>b.dataset.row)).size===3,'live DOM never shared by equal bitmap keys');
    api.dispose();
    assert(!el.querySelector('[data-ehl-layer]') && !ec.isDisposed(),'dispose detaches DOM without disposing chart');
    api=createHtmlLabels(ec,{pixelRatio:3});

    let renders=0;
    const many={animation:false,xAxis:{},yAxis:{},series:[{type:'scatter',progressive:0,
      data:Array.from({length:500},(_,i)=>[i,i%10]),label:{show:true}}]};
    const auto={cache:'auto',width:8,height:12,render:p=>{renders++;return String(p.value[1])}};
    const initial=await api.setOption(many,auto,{notMerge:true});
    assert(initial.rendered===500,'500 HTML labels');
    const delta=await api.updateData([{seriesIndex:0,dataIndex:45,data:[45,9]}]);
    assert(delta.reused===499 && delta.rendered===1 && renders===501,'500 labels / 1 new bitmap');
    assert(!document.querySelector('canvas[data-echarts-html-label]'),'no leaked asset or paint canvas');
    const T=EChartsLabelTemplates;
    const cards=[T.badge('Hi'),T.trend(-3),T.progress(120),T.avatar('Lee'),T.sparkline([1,4,3]),
      T.ranking(1,'Win'),T.table([['A',5]]),T.kpi('New',6,{delta:3}),
      T.markdown('**OK** <img src=x>'),T.math('x^{12}')];
    assert(cards[2].textContent==='100%' && cards[8].querySelector('strong') && !cards[8].querySelector('img')
      && cards[9].querySelector('msup'),'safe template text, clamping and math');
    const templates=await api.setOption({animation:false,xAxis:{},yAxis:{},
      series:{type:'scatter',data:cards.map((_,i)=>[i,i])}},{render:p=>cards[p.dataIndex]},{notMerge:true});
    assert(templates.rendered===10,'ten template snapshots');
    api.dispose();
    const points=Array.from({length:10000},(_,i)=>[i,i%97]);
    ec.setOption({animation:false,xAxis:{min:0,max:10000},yAxis:{min:0,max:100},
      dataZoom:[{type:'inside',xAxisIndex:0}],series:{type:'scatter',progressive:0,data:points}},true);
    const seen=[];
    const view=EChartsViewportLabels.createViewportLabels(ec,{width:60,height:22,maxLabels:12,
      maxCacheEntries:13,pixelRatio:2,priority:p=>p.dataIndex===8504?1:0,render:p=>T.badge(p.dataIndex),
      compact:p=>{seen.push(p.dataIndex);return T.badge(p.dataIndex,{background:'#ff1100'})}});
    const cold=await view.whenReady();
    assert(cold.visible===10000 && cold.selected===12 && cold.rendered===12 && cold.compact
      && seen.length===12 && cold.atlasBytes<=13*120*44*4,'10000 points, bounded atlas and templates');
    const hot=await view.refresh();
    assert(hot.reused===12 && hot.rendered===0,'viewport warm cache');
    ec.dispatchAction({type:'dataZoom',start:0,end:25});
    ec.dispatchAction({type:'dataZoom',start:80,end:100});
    const zoomed=await view.whenReady();
    assert(zoomed.visible===2000 && !zoomed.failed && seen.at(-1)>=8000 && zoomed.entries===13,'latest viewport, raw indices and eviction');
    const layer=el.querySelector('[data-ehl-viewport]');
    const pixels=layer.getContext('2d').getImageData(0,0,layer.width,layer.height).data;
    const red=pixels.findIndex((v,i)=>i%4===0 && v===255 && pixels[i+1]===17 && pixels[i+3]===255);
    assert(red>=0,'visible atlas pixel');
    const picture=new Image();picture.src=view.getDataURL({pixelRatio:2});await picture.decode();
    out.width=picture.width;out.height=picture.height;ctx.drawImage(picture,0,0);
    const pos=Math.floor(red/4);
    assert(picture.width===layer.width && ctx.getImageData(pos%layer.width,Math.floor(pos/layer.width),1,1).data.slice(0,3).join()==='255,17,0','viewport export');
    ec.dispatchAction({type:'dataZoom',startValue:8500,endValue:8508});
    const detail=await view.whenReady();
    assert(!detail.compact && detail.visible===9 && detail.rendered>0,'detail level after zoom');
    const changed=points.slice();
    changed[8504]=[8504,65.001];
    ec.setOption({series:[{data:changed}]});
    const editedView=await view.whenReady();
    assert(editedView.visible===9 && editedView.rendered===1 && editedView.reused>0,'viewport incremental edit '+JSON.stringify(editedView));
    view.clearCache();
    assert(view.getStats().atlasBytes===0,'release atlas');
    const work=view.refresh();view.dispose();await work.catch(()=>{});
    assert(!el.querySelector('[data-ehl-viewport]') && !document.querySelector('canvas[data-echarts-html-label]'),'viewport cleanup');
    const bad=EChartsViewportLabels.createViewportLabels(ec,{width:40,height:20,priority(){throw Error('bad score')},render:()=>''});
    assert((await bad.whenReady()).error?.message==='bad score','viewport failure settles');
    bad.dispose();
    const duplicate=EChartsViewportLabels.createViewportLabels(ec,{width:30,height:15,key:()=>1,render:()=>'A'});
    const sharedTiles=await duplicate.whenReady();
    assert(sharedTiles.rendered===1 && sharedTiles.reused>0,'viewport duplicate keys share one atlas cell');
    duplicate.dispose();
    ec.dispose();init('svg');
    assert((await api.setOption(option,rule)).reason==='unsupported' && !!el.querySelector('svg'),'SVG fallback');
    assert(!document.querySelector('canvas[data-echarts-html-label]'),'temporary canvas cleanup');
    return log;
  } finally {api?.dispose();ec?.dispose();el.remove()}
}
const logNode=document.getElementById('results');
if(logNode) browserTest().then(x=>logNode.textContent='PASS\n'+x.join('\n')).catch(e=>logNode.textContent='FAIL\n'+e.stack);
