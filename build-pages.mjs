import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// Keep the examples directly runnable from a checkout. Only publish the
// demo and its browser dependencies, with paths relative to the Pages site.
const assets = {
  '../node_modules/echarts/dist/echarts.min.js': 'echarts.min.js',
  '../dist/echarts-html-label.global.js': 'echarts-html-label.global.js',
  'icon.svg': 'icon.svg',
  'demo.css': 'demo.css',
  'demo.js': 'demo.js',
  'source-files.js': 'source-files.js',
  'source-viewer.js': 'source-viewer.js'
};
mkdirSync('_site', { recursive: true });
let html = readFileSync('examples/index.html', 'utf8');
for (const [src, dest] of Object.entries(assets)) {
  if (!html.includes('"' + src + '"')) throw new Error('Missing example asset: ' + src);
  copyFileSync('examples/' + src, '_site/' + dest);
  html = html.replace('"' + src + '"', '"' + dest + '"');
}
writeFileSync('_site/index.html', html);
copyFileSync('examples/demo.ts', '_site/demo.ts');
let bench = readFileSync('examples/benchmark.html', 'utf8');
for (const file of ['viewport.global.js','templates.global.js']) {
  copyFileSync('dist/'+file, '_site/'+file);
  bench = bench.replace('../dist/'+file, file);
}
for (const [src, dest] of Object.entries(assets)) bench = bench.replace('"'+src+'"','"'+dest+'"');
for (const file of ['benchmark.ts','benchmark.js']) copyFileSync('examples/'+file,'_site/'+file);
writeFileSync('_site/benchmark.html',bench);
copyFileSync('LICENSE', '_site/LICENSE');
copyFileSync('node_modules/echarts/LICENSE', '_site/echarts-LICENSE');
copyFileSync('node_modules/echarts/NOTICE', '_site/echarts-NOTICE');

const frameworks = readFileSync('examples/frameworks.html','utf8')
  .replace('../node_modules/echarts/dist/echarts.min.js','echarts.min.js');
writeFileSync('_site/frameworks.html',frameworks);
for (const file of ['frameworks.js','framework-sources.js']) copyFileSync('examples/'+file,'_site/'+file);
for (const lib of ['react','react-dom','scheduler','vue','svelte']) {
  copyFileSync('node_modules/'+lib+'/LICENSE'+(lib==='svelte'?'.md':''),'_site/'+lib+'-LICENSE');
}

let series = readFileSync('examples/series.html','utf8');
for (const [src,dest] of Object.entries(assets)) series=series.replace('"'+src+'"','"'+dest+'"');
writeFileSync('_site/series.html',series);
for (const file of ['series.css','series.js','series-sources.js']) copyFileSync('examples/'+file,'_site/'+file);
