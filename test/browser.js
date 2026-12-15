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

    let renders=0;
    const many={animation:false,xAxis:{},yAxis:{},series:[{type:'scatter',progressive:0,
      data:Array.from({length:500},(_,i)=>[i,i%10]),label:{show:true}}]};
    const auto={cache:'auto',width:8,height:12,render:p=>{renders++;return String(p.value[1])}};
    const initial=await api.setOption(many,auto,{notMerge:true});
    assert(initial.rendered===500,'500 HTML labels');
    const delta=await api.updateData([{seriesIndex:0,dataIndex:45,data:[45,9]}]);
    assert(delta.reused===499 && delta.rendered===1 && renders===501,'500 labels / 1 new bitmap');
    assert(!document.querySelector('canvas[data-echarts-html-label]'),'no leaked asset or paint canvas');
    api.dispose();ec.dispose();init('svg');
    assert((await api.setOption(option,rule)).reason==='unsupported' && !!el.querySelector('svg'),'SVG fallback');
    assert(!document.querySelector('canvas[data-echarts-html-label]'),'temporary canvas cleanup');
    return log;
  } finally {api?.dispose();ec?.dispose();el.remove()}
}
const logNode=document.getElementById('results');
if(logNode) browserTest().then(x=>logNode.textContent='PASS\n'+x.join('\n')).catch(e=>logNode.textContent='FAIL\n'+e.stack);
