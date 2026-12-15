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

// Compile the example against the freshly built public declarations.
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', 'examples/tsconfig.json'], {stdio:'inherit'});

// Bundle the actual example files as text so the viewer also works over file://.
const files = {};
for (const name of ['demo.ts', 'demo.js', 'demo.css']) {
  files[name] = readFileSync('examples/' + name, 'utf8');
}
writeFileSync('examples/source-files.js', 'const exampleSources = ' + JSON.stringify(files) + ';\n');
