import { createHtmlLabels, supportsHtmlLabels, type LabelRenderer } from 'echarts-html-label';
import { createViewportLabels } from 'echarts-html-label/viewport';
import { vueLabel } from 'echarts-html-label/vue';
import { reactLabel } from 'echarts-html-label/react';
import { svelteLabel } from 'echarts-html-label/svelte';
import { h, defineComponent, onMounted, onUnmounted, version as vueVersion } from 'vue';
import { useLayoutEffect, version as reactVersion } from 'react';
import { renderers } from '../examples/frameworks/labels';
import Probe from './Probe.svelte';

declare const echarts: typeof import('echarts');
const results = document.querySelector('#results')!;
const log = ['React '+reactVersion+', Vue '+vueVersion];
function assert(ok:unknown,message:string) {
  if (!ok) throw Error(message);
  log.push(message);
}
async function check() {
  const chart = echarts.init(document.getElementById('chart')!);
  const labels = createHtmlLabels(chart,{pixelRatio:2});
  const option = {animation:false,xAxis:{type:'category',data:['A','B','C']},yAxis:{max:1000},
    series:{type:'bar',label:{show:true,position:'top'},data:[200,320,480]}};
  const noDom = () => !document.querySelector('[data-ehl-layer], canvas[data-echarts-html-label]');
  let mounted = 0, disposed = 0;
  const start = ()=>{mounted++;};
  const stop = ()=>{disposed++;};
  function ReactProbe() {
    useLayoutEffect(()=>{start();return stop;},[]);
    return <span>probe</span>;
  }
  const VueProbe = defineComponent({setup(){
    onMounted(start); onUnmounted(stop); return ()=>h('span','probe');
  }});
  const probes:Record<string,LabelRenderer> = {
    vue:vueLabel(VueProbe,()=>({})),
    react:reactLabel(()=><ReactProbe/>),
    svelte:svelteLabel(Probe,()=>({start,stop}))
  };
  try {
    if (!supportsHtmlLabels()) {
      for (const render of Object.values(probes)) {
        const result = await labels.setOption(option,{render});
        assert(result.reason==='unsupported' && !mounted && noDom(),'native fallback without mounting');
      }
      return;
    }
    const colors = {vue:'217,248,235',react:'223,243,255',svelte:'255,229,215'};
    for (const name of ['vue','react','svelte'] as const) {
      const rule = {render:renderers[name],cache:'auto' as const};
      const cold = await labels.setOption(option,rule,{notMerge:true});
      assert(cold.rendered===3 && !cold.issues,name+' compiled components '+JSON.stringify(cold));
      const images = chart.getZr().storage.getDisplayList(true).filter(el=>el.type==='image');
      assert(images.length===3 && images.every(el=>{
        const canvas=(el as any).style.image as HTMLCanvasElement;
        const pixel=canvas.getContext('2d')!.getImageData(12,12,1,1).data;
        return canvas.width>100 && canvas.height===60 && pixel.slice(0,3).join()===colors[name];
      }),name+' real CSS pixels at 2x');
      const hot = await labels.setOption(option,rule);
      assert(hot.reused===3 && hot.rendered===0 && noDom(),name+' warm cache without overlay');
      const edited = await labels.updateData([{seriesIndex:0,dataIndex:0,data:730}]);
      assert(edited.reused===2 && edited.rendered===1,name+' single edit');
      const before=mounted;
      const watched={render:probes[name],cache:'auto' as const};
      await labels.setOption(option,watched);
      await labels.setOption(option,watched);
      assert(mounted===before+3 && disposed===mounted && noDom(),name+' balanced mount/unmount, no remount on hit');
      const a=labels.setOption(option,{render:probes[name]});
      const b=labels.setOption(option,[]);
      await b;
      assert((await a).mode==='cancelled' && disposed===mounted && noDom(),name+' cancellation');
    }
    const mixed = await labels.setOption(option,{render:p=>Object.values(renderers)[p.dataIndex](p)});
    assert(mixed.rendered===3 && noDom(),'mixed frameworks in one paint');
    const broken = await labels.setOption(option,{render:reactLabel(p=>p.dataIndex===1?<Bad/>:<span>ok</span>)});
    function Bad():never { throw Error('expected failure'); }
    assert(broken.rendered===2 && broken.issues?.[0].dataIndex===1 && noDom(),'failed React sibling isolated');
    const conflict = await labels.setOption(option,{interactive:true,render:renderers.vue});
    assert(conflict.reason==='error' && noDom(),'component overlay rejected');
    chart.setOption({animation:false,xAxis:{min:0,max:100},yAxis:{min:0,max:100},
      series:{type:'scatter',data:[[20,40],[50,55],[80,70]]}},true);
    const view=createViewportLabels(chart,{width:90,height:30,render:reactLabel(p=><span>{p.x}</span>)});
    try {
      const stats=await view.whenReady();
      assert(stats.rendered===3 && (await view.refresh()).reused===3,'atlas with React');
    } finally { view.dispose(); }
    assert(noDom() && !document.querySelector('[data-ehl-viewport]'),'cleanup');
  } finally { labels.dispose(); chart.dispose(); }
}
check().then(()=>results.textContent='PASS\n'+log.join('\n'),e=>results.textContent='FAIL\n'+e.stack+'\n'+log.join('\n'));
