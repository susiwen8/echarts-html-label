import type { LabelParams } from 'echarts-html-label';
import { vueLabel } from 'echarts-html-label/vue';
import { reactLabel } from 'echarts-html-label/react';
import { svelteLabel } from 'echarts-html-label/svelte';

import VueSales from './Sales.vue';
import ReactSales from './Sales';
import SvelteSales from './Sales.svelte';

const props = (p: LabelParams) => ({ amount: Number(p.value) });

// Only import the adapter and component you use in your own project.
export const renderers = {
  vue: vueLabel(VueSales, props),
  react: reactLabel(p => <ReactSales {...props(p)} />),
  svelte: svelteLabel(SvelteSales, props)
};
