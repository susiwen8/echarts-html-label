import type { createHtmlLabels, LabelRenderer, LabelRule } from 'echarts-html-label';
import type { createViewportLabels, Point, ViewportOptions, ViewportStats } from 'echarts-html-label/viewport';
import { vueLabel } from 'echarts-html-label/vue';
import { reactLabel } from 'echarts-html-label/react';
import { svelteLabel } from 'echarts-html-label/svelte';
import { defineComponent } from 'vue';
import type { Component } from 'svelte';

const Sales = defineComponent({props:{value:{type:Number,required:true}}});
declare const S: Component<{name:string}>;
const vue:LabelRenderer = vueLabel(Sales,p=>({value:Number(p.value)}));
const react:LabelRenderer = reactLabel(p=><span>{p.name}</span>);
const svelte:LabelRenderer = svelteLabel(S,p=>({name:p.name}));
const point:ViewportOptions['render'] = vueLabel(Sales,(p:Point)=>({value:p.x}));
// @ts-expect-error Wrong Vue prop type
vueLabel(Sales,()=>({value:'wrong'}));
// @ts-expect-error Missing required Svelte prop
svelteLabel(S,()=>({}));
// @ts-expect-error React cannot render this object
reactLabel(()=>({wrong:true}));

// Check the generated public declarations, including optional keys.
type Absent<T extends never> = T;
type RemovedRules = Absent<Extract<keyof LabelRule, 'interactive' | 'observeSize' | 'layout' | 'anchor'>>;
type RemovedExports = Absent<Extract<keyof ReturnType<typeof createHtmlLabels>
  | keyof ReturnType<typeof createViewportLabels>, 'getDataURL'>>;
type RemovedStats = Absent<Extract<keyof ViewportStats, 'layerBytes'>>;
