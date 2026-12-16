import * as echarts from 'echarts';
import * as core from 'echarts/core';
import { htmlLabel, install, whenHtmlLabelsReady, type HtmlEChartsOption } from 'echarts-html-label';
import { reactLabel } from 'echarts-html-label/react';

echarts.use(install);
core.use([install]);
const option:HtmlEChartsOption = {
  series:[{type:'bar',data:[10],label:{show:true,renderMode:'html',htmlFormatter:p=>p.name},
    emphasis:{label:{htmlFormatter:p=>String(p.value)}}},
    {type:'pie',label:{show:true,renderMode:'html',htmlFormatter:reactLabel(p=><b>{p.name}</b>)}},
    {type:'line',label:{show:true,renderMode:'html',htmlFormatter:p=>String(p.dataIndex)}},
    {type:'scatter',label:{show:true,renderMode:'html',htmlFormatter:p=>String(p.value)}}]
};
const native:echarts.EChartsOption = {series:[{type:'bar',label:htmlLabel({
  position:'top',formatter:'{c}',htmlFormatter:p=>String(p.value),htmlCache:'auto'
})}]};
declare const chart:echarts.ECharts;
chart.setOption(option);
chart.setOption(native);
whenHtmlLabelsReady(chart).then(r=>r.rendered);
// @ts-expect-error unsupported content
htmlLabel({htmlFormatter:()=>42});
