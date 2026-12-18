import { existsSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

// Keep vendor bundles at the site root. Each locale has its own compiled
// examples, source viewer content and relative links for project Pages.
const shared = [
  'node_modules/echarts/dist/echarts.min.js', 'dist/echarts-html-label.global.js',
  'dist/viewport.global.js', 'dist/templates.global.js', 'examples/icon.svg', 'examples/language.js'
];
mkdirSync('_site', {recursive:true});
for (const path of shared) copyFileSync(path, '_site/' + basename(path));

// Keep /en/ as a bookmark-compatible alias for the English default.
for (const locale of ['', 'en/', 'zh/']) {
  const english = locale !== 'zh/';
  const src = english ? 'examples/en/' : 'examples/';
  const dest = '_site/' + locale;
  mkdirSync(dest, {recursive:true});
  const pages = ['lab.html','modes.html','index.html','benchmark.html','frameworks.html','series.html'];
  for (const name of pages) {
    const html = readFileSync(src + name, 'utf8');
    const root = locale ? '../' : '';
    const alternate = english ? root + 'zh/' : '../';
    // Source previews and published pages have different asset depths.
    const page = html.replaceAll(/src="(?:\.\.\/)+(?:node_modules\/echarts\/dist|dist)\//g, 'src="' + root)
      .replaceAll(/"(?:\.\.\/)?icon\.svg"/g, '"' + root + 'icon.svg"')
      .replace(/src="(?:\.\.\/)?language\.js"/, `data-alternate="${alternate}" src="${root}language.js"`);
    writeFileSync(dest + name, page);
  }
  for (const file of ['demo.css', 'source-files.js', 'source-viewer.js', 'frameworks.js', 'framework-sources.js',
    'lab.js', 'lab.ts', 'modes.js', 'modes.ts', 'demo.ts', 'demo.js', 'scenes.ts', 'scenes.js', 'avoidance.ts', 'avoidance.js', 'benchmark.ts', 'benchmark.js']) {
    copyFileSync(src + file, dest + file);
  }
  for (const name of pages) {
    const page = readFileSync(dest + name, 'utf8');
    for (const [, link] of page.matchAll(/(?:src|href)="([^"#?]+)/g)) {
      if (!link.startsWith('https:') && !existsSync(resolve(dest, link))) {
        throw new Error('Missing site asset in ' + dest + name + ': ' + link);
      }
    }
  }
}
copyFileSync('LICENSE', '_site/LICENSE');
copyFileSync('node_modules/echarts/LICENSE', '_site/echarts-LICENSE');
copyFileSync('node_modules/echarts/NOTICE', '_site/echarts-NOTICE');
for (const lib of ['react','react-dom','scheduler','vue','svelte']) {
  copyFileSync('node_modules/'+lib+'/LICENSE'+(lib==='svelte'?'.md':''),'_site/'+lib+'-LICENSE');
}
