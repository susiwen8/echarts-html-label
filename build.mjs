import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
const require = createRequire(import.meta.url);
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.json'], {stdio:'inherit'});
const source = readFileSync('src/index.ts','utf8');
const cjs = ts.transpileModule(source,{compilerOptions:{
  target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS
}}).outputText;
writeFileSync('dist/index.cjs',cjs);
copyFileSync('dist/index.d.ts','dist/index.d.cts');
writeFileSync('dist/echarts-html-label.global.js',
  '(function(exports){\n'+cjs+'\n})(globalThis.EChartsHtmlLabel = {});\n');

// Compile the example against the freshly built public declarations.
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', 'examples/tsconfig.json'], {stdio:'inherit'});

// Bundle the actual example files as text so the viewer also works over file://.
const files = {};
for (const name of ['demo.ts', 'demo.js', 'demo.css']) {
  files[name] = readFileSync('examples/' + name, 'utf8');
}
writeFileSync('examples/source-files.js', 'const exampleSources = ' + JSON.stringify(files) + ';\n');
