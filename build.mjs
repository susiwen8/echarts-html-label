import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
const require = createRequire(import.meta.url);
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.json'], {stdio:'inherit'});
// ESM stays modular. Bundle both single-file entry points without runtime dependencies.
const bundle = { entryPoints:['src/index.ts'], bundle:true, target:'es2020', platform:'neutral' };
buildSync({...bundle,format:'cjs',outfile:'dist/index.cjs'});
buildSync({...bundle,format:'iife',globalName:'EChartsHtmlLabel',outfile:'dist/echarts-html-label.global.js'});
copyFileSync('dist/index.d.ts','dist/index.d.cts');

for (const name of ['templates','viewport']) {
  const inputs = {...bundle,entryPoints:['src/'+name+'.ts']};
  buildSync({...inputs,packages:'external',format:'cjs',outfile:'dist/'+name+'.cjs'});
  const globalName = name === 'templates' ? 'EChartsLabelTemplates' : 'EChartsViewportLabels';
  buildSync({...inputs,alias:{'echarts/core':'./examples/echarts-global.js'},format:'iife',globalName,outfile:'dist/'+name+'.global.js'});
  copyFileSync('dist/'+name+'.d.ts','dist/'+name+'.d.cts');
}

// Keep all host frameworks external, including in CommonJS builds.
for (const name of ['vue','react','svelte']) {
  buildSync({...bundle,entryPoints:['src/'+name+'.ts'],format:'cjs',packages:'external',outfile:'dist/'+name+'.cjs'});
  copyFileSync('dist/'+name+'.d.ts','dist/'+name+'.d.cts');
}

await import('./build-english.mjs');
for (const dir of ['examples/', 'examples/en/']) {
  // Compile the example against the freshly built public declarations.
  execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', dir + 'tsconfig.json'], {stdio:'inherit'});

  // Bundle the actual example files as text so the viewer also works over file://.
  const files = {};
  for (const name of ['demo.ts', 'demo.js', 'scenes.ts', 'scenes.js', 'avoidance.ts', 'avoidance.js', 'demo.css', 'benchmark.ts', 'benchmark.js', 'modes.ts', 'modes.js', 'lab.ts', 'lab.js']) {
    files[name] = readFileSync(dir + name, 'utf8');
  }
  writeFileSync(dir + 'source-files.js', 'const exampleSources = ' + JSON.stringify(files) + ';\n');

  execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', dir + 'frameworks/tsconfig.json'], {stdio:'inherit'});
}
await import('./build-frameworks.mjs');
