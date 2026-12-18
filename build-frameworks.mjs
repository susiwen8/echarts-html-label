import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { build } from 'esbuild';
import { parse, compileScript, compileStyle } from 'vue/compiler-sfc';
import { compile } from 'svelte/compiler';

// Compile the same component sources shown in the demo and exercised in CI.
const components = {
  name: 'example-components',
  setup(builder) {
    builder.onLoad({filter:/\.svelte$/},({path})=>{
      const {js} = compile(readFileSync(path,'utf8'),{filename:basename(path),generate:'client',css:'injected'});
      return {contents:js.code,loader:'js'};
    });
    builder.onLoad({filter:/\.vue$/},({path})=>{
      const filename = basename(path);
      const {descriptor,errors} = parse(readFileSync(path,'utf8'),{filename});
      if (errors.length) throw errors[0];
      const id = 'data-v-ehl-sales';
      const {content} = compileScript(descriptor,{id,inlineTemplate:true,genDefaultAs:'Sales'});
      const css = descriptor.styles.map(style=>{
        const result = compileStyle({source:style.content,filename,id,scoped:style.scoped});
        if (result.errors.length) throw result.errors[0];
        return result.code;
      }).join('\n');
      return {loader:'ts',contents:content+'\nSales.__scopeId = '+JSON.stringify(id)+';\n'
        +'const style = document.createElement("style"); style.textContent = '+JSON.stringify(css)
        +'; document.head.append(style); export default Sales;'};
    });
  }
};
const options = {
  bundle:true, plugins:[components], minify:true, format:'iife', target:'es2022', platform:'browser',
  jsx:'automatic', define:{'process.env.NODE_ENV':'"production"',__VUE_OPTIONS_API__:'true',
    __VUE_PROD_DEVTOOLS__:'false',__VUE_PROD_HYDRATION_MISMATCH_DETAILS__:'false'}
};
for (const dir of ['examples/', 'examples/en/']) {
  await build({...options,entryPoints:[dir+'frameworks/main.ts'],outfile:dir+'frameworks.js'});
  const sources = Object.fromEntries(['labels.tsx','Sales.vue','Sales.tsx','Sales.svelte','main.ts']
    .map(file=>[file,readFileSync(dir+'frameworks/'+file,'utf8')]));
  writeFileSync(dir+'framework-sources.js','const exampleSources = '+JSON.stringify(sources)+';\n');
}
await build({...options,alias:{'echarts/core':'./examples/echarts-global.js'},entryPoints:['test/frameworks.tsx'],outfile:'test/frameworks.js'});
