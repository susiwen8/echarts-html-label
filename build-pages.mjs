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
copyFileSync('LICENSE', '_site/LICENSE');
copyFileSync('node_modules/echarts/LICENSE', '_site/echarts-LICENSE');
copyFileSync('node_modules/echarts/NOTICE', '_site/echarts-NOTICE');
