import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// Translate before TypeScript and component compilation. The source viewer
// then displays exactly the files used to build each locale, even on file://.
const translations = JSON.parse(readFileSync('examples/en.json', 'utf8'));
const terms = Object.keys(translations).sort((a, b) => b.length - a.length);
const pattern = new RegExp(terms.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gu');
const dest = 'examples/en/';
mkdirSync(dest + 'frameworks', {recursive:true});
const files = [
  'lab.ts', 'lab.html', 'modes.ts', 'modes.html', 'index.html', 'series.html', 'benchmark.html', 'frameworks.html',
  'source-viewer.js', 'demo.css', 'demo.ts', 'scenes.ts', 'avoidance.ts', 'benchmark.ts',
  'frameworks/main.ts', 'frameworks/labels.tsx', 'frameworks/Sales.vue', 'frameworks/Sales.tsx',
  'frameworks/Sales.svelte', 'frameworks/Sales.d.svelte.ts', 'frameworks/modules.d.ts'
];
for (const file of files) {
  let source = readFileSync('examples/' + file, 'utf8').replace(pattern, key => translations[key]);
  if (file.endsWith('.html')) {
    source = source.replaceAll('src="../', 'src="../../').replaceAll('"icon.svg"', '"../icon.svg"')
      .replace('src="language.js"', 'src="../language.js"');
  }
  const missing = source.split('\n').filter(line => /\p{Script=Han}/u.test(line));
  if (missing.length) throw new Error('Missing English text in ' + file + '\n' + missing.join('\n'));
  writeFileSync(dest + file, source);
}
for (const file of ['tsconfig.json','frameworks/tsconfig.json']) {
  const config = JSON.parse(readFileSync('examples/' + file, 'utf8'));
  config.extends = '../' + config.extends;
  if (file.startsWith('frameworks/')) {
    config.compilerOptions.rootDir = '../../..';
    config.include = ['*.ts', '*.tsx'];
  }
  writeFileSync(dest + file, JSON.stringify(config, null, 2));
}
