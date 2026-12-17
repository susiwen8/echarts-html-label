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

const seriesExamples:HtmlEChartsOption = {
  series:[
    {type:'graph',label:{renderMode:'html',htmlFormatter:p=>p.name},
      edgeLabel:{show:true,renderMode:'html',htmlFormatter:p=>p.edge?.source+' → '+p.edge?.target,
        htmlLayout:{avoidOverlap:true,gap:5,candidates:['current','bottom'],priority:p=>Number(p.value)}},
      emphasis:{edgeLabel:{htmlFormatter:p=>String(p.value)}}},
    {type:'tree',label:htmlLabel({position:'right',htmlFormatter:p=>p.name})},
    {type:'sankey',label:htmlLabel({htmlFormatter:p=>p.name}),
      edgeLabel:htmlLabel({htmlFormatter:p=>String(p.value),htmlLayout:{avoidOverlap:true}})},
    {type:'heatmap',coordinateSystem:'calendar',label:htmlLabel({htmlFormatter:p=>p.name})},
    {type:'funnel',label:htmlLabel({htmlFormatter:p=>p.name})},
    {type:'sunburst',label:htmlLabel({htmlFormatter:p=>p.name})},
    {type:'chord',label:htmlLabel({htmlFormatter:p=>p.name})},
    {type:'lines',label:htmlLabel({position:'middle',htmlFormatter:p=>p.name})},
    {type:'map',map:'test',label:htmlLabel({htmlFormatter:p=>p.name})},
    {type:'effectScatter',label:htmlLabel({htmlFormatter:p=>p.name})},
    {type:'pictorialBar',label:htmlLabel({htmlFormatter:p=>p.name})},
    {type:'treemap',upperLabel:{show:true,renderMode:'html',htmlFormatter:p=>p.name},
      label:htmlLabel({htmlFormatter:p=>String(p.availableWidth)})},
    {type:'radar',label:htmlLabel({htmlFormatter:p=>p.indicatorName+' '+p.dimensionValue})},
    {type:'gauge',title:htmlLabel({htmlFormatter:p=>p.name}),
      detail:{show:true,renderMode:'html',htmlFormatter:p=>String(p.value)}}
  ]
};
chart.setOption(seriesExamples);

const sharedRules:import('echarts-html-label').LabelRule[] = [
  {target:'series',labelRole:'upperLabel',placeholder:'previous',render:p=>p.name},
  {target:'xAxis',ticks:'auto',filter:p=>p.dataIndex!==0,render:p=>String(p.value)}
];
const unified:HtmlEChartsOption = {
  htmlLabels:{rules:sharedRules,maxLabels:100,maxBytes:1048576,overflowStrategy:'priority'},
  series:{type:'bar',label:htmlLabel({htmlFormatter:p=>p.name,
    htmlVisible:p=>p.value!=null,htmlFilter:p=>p.dataIndex>0,htmlPriority:p=>Number(p.value)})}
};
chart.setOption(unified);
