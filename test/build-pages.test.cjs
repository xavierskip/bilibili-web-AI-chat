'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { buildPages } = require('../scripts/build-pages.cjs');

const file = 'bilibili-web-ai-chat.user.js';
const source = fs.readFileSync(file, 'utf8');
const tag = 'v' + require('../package.json').version;
const changelog = fs.readFileSync('CHANGELOG.md', 'utf8');
const options = { source, tag, changelog };

test('分发包保留正式版脚本和更新地址，元数据只包含完整头部', () => {
  const output = buildPages(options);
  assert.equal(output[file], source);
  const meta = output['bilibili-web-ai-chat.meta.js'];
  assert.equal(meta.trimEnd(), source.split('// ==/UserScript==')[0] + '// ==/UserScript==');
  for (const [key, ext] of [['updateURL', 'meta'], ['downloadURL', 'user']]) {
    const address = meta.split(/\r?\n/).find(line => line.startsWith('// @' + key + ' ')).split(/\s+/).pop();
    const url = new URL(address);
    assert.equal(url.origin, 'https://bili.xavierskip.com');
    assert.equal(output[url.pathname.slice(1)], ext === 'meta' ? meta : source);
  }
  const page = output['index.html'];
  assert.ok(page.includes('href="./favicon.svg"'));
  assert.match(output['favicon.svg'], /^<svg /);
  assert.match(output['_headers'], /img-src 'self'/);
  assert.ok(page.includes('href="./' + file + '"'));
  assert.ok(page.includes('/releases/download/' + tag + '/' + file));
  assert.doesNotMatch(page, /{{\w+}}|rel="canonical"/);
});

test('可选站点地址只用于 canonical，更新说明仅包含指定版本并转义 HTML', () => {
  const output = buildPages({ ...options, baseUrl: 'https://example.org/bili',
    changelog: '## ' + tag + '\n- <b>消息</b>\n## v0.0.1\n- 旧内容' });
  assert.match(output['index.html'], /href="https:\/\/example.org\/bili\/"/);
  assert.match(output['index.html'], /&lt;b&gt;消息/);
  assert.doesNotMatch(output['index.html'], /旧内容/);
  assert.equal(output[file], source);
});

test('拒绝版本错配、缺失或重复日志和非 HTTPS 站点地址', () => {
  for (const patch of [{ tag: 'v0.0.0' }, { source: '' }, { changelog: '' },
    { changelog: changelog + '\n' + changelog }, { baseUrl: 'http://example.org' }]) {
    assert.throws(() => buildPages({ ...options, ...patch }));
  }
});
