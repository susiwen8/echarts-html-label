import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { execFileSync } from 'node:child_process';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('language links preserve the current page, query and selected chart or framework', () => {
  execFileSync(process.execPath, ['build-pages.mjs'], {cwd:new URL('../', import.meta.url)});
  for (const [folder, lang, dir, prefix] of [
    ['examples/', 'zh-CN', '', 'en/'], ['examples/', 'en', 'en/', '../'],
    ['_site/', 'en', '', 'zh/'], ['_site/', 'en', 'en/', '../zh/'], ['_site/', 'zh-CN', 'zh/', '../']
  ]) {
    for (const page of ['', 'index.html', 'lab.html', 'modes.html', 'frameworks.html', 'benchmark.html']) {
      const file = page || 'index.html';
      const html = read(folder + dir + file);
      assert.ok(html.includes('lang="' + lang + '"'));
      assert.ok(html.includes('language.js'));
      const location = { pathname: '/echarts-html-label/' + dir + page, search: '?test=1', hash: '#graph' };
      let link, onHash;
      runInNewContext(read(folder + 'language.js'), {
        location,
        document: {
          currentScript: {dataset:{alternate:html.match(/data-alternate="([^"]+)"/)?.[1]}},
          documentElement: {lang}, createElement: () => ({}),
          querySelector: () => ({append: anchor => { link = anchor; }})
        },
        window: {addEventListener: (name, callback) => { if (name === 'hashchange') onHash = callback; }}
      });
      assert.equal(link.href, prefix + file + '?test=1#graph');
      assert.equal(link.hreflang, lang === 'en' ? 'zh-CN' : 'en');
      location.hash = page === 'frameworks.html' ? '#svelte' : '#avoidance';
      onHash();
      assert.equal(link.href, prefix + file + '?test=1' + location.hash);
    }
  }
});

test('the English viewer embeds the actual localized sources and all chart shortcuts', () => {
  const files = runInNewContext(read('examples/en/source-files.js') + '\nexampleSources');
  for (const [file, body] of Object.entries(files)) {
    assert.equal(body, read('examples/en/' + file));
    assert.doesNotMatch(body, /\p{Script=Han}/u);
  }
  const components = runInNewContext(read('examples/en/framework-sources.js') + '\nexampleSources');
  for (const [file, body] of Object.entries(components)) {
    assert.equal(body, read('examples/en/frameworks/' + file));
  }
  for (const ext of ['ts','js']) {
    const source = ['demo','scenes','avoidance'].map(base => files[base + '.' + ext]).join('\n');
    const markers = Array.from(source.matchAll(/^\s*\/\/ (.+) options\s*$/gm), match => match[1]);
    assert.equal(new Set(markers).size, 24);
    for (const label of markers) assert.ok(source.includes("'" + label + "'"), label);
    assert.ok(files['benchmark.' + ext].includes('// Benchmark options'));
  }
});

test('both READMEs include the same example links and code blocks', () => {
  const zh = read('README.md'), en = read('README.en.md');
  assert.ok(zh.includes('(README.en.md)') && en.includes('(README.md)'));
  assert.ok(en.includes('## Declarative labels'));
  assert.doesNotMatch(en.replace('[简体中文]', ''), /\p{Script=Han}/u);
  const blocks = text => Array.from(text.matchAll(/^`{3}(\w+)$/gm), m => m[1]);
  assert.deepEqual(blocks(en), blocks(zh));
  for (const [, page] of zh.matchAll(/github\.io\/echarts-html-label\/(?!(?:en|zh)\/)([^)]*)\)/g)) {
    assert.ok(en.includes('github.io/echarts-html-label/en/' + page + ')'), page);
  }
});
