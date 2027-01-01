'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const file = 'bilibili-web-ai-chat.user.js';
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const escapeHtml = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function buildPages({ source, changelog, baseUrl, tag }) {
  const header = source.match(/^\/\/ ==UserScript==\r?\n[\s\S]*?^\/\/ ==\/UserScript==\r?$/m)?.[0];
  const version = header?.match(/^\/\/ @version[ \t]+(\d+\.\d+\.\d+)\r?$/m)?.[1];
  if (!version || tag !== 'v' + version) throw Error('标签与脚本版本不一致或缺少元数据');
  const sections = changelog.split(/^## +/m).filter(s => s.split(/\r?\n/)[0] === tag);
  const items = sections[0]?.split(/\r?\n/).filter(line => line.startsWith('- '));
  if (sections.length !== 1 || !items.length) throw Error('缺少唯一的更新说明 ' + tag);
  let canonical = '';
  if (baseUrl) {
    const url = new URL(baseUrl);
    if (url.protocol !== 'https:' || url.search || url.hash || url.username || url.password)
      throw Error('PAGES_BASE_URL 应为 HTTPS 站点地址');
    if (!url.pathname.endsWith('/')) url.pathname += '/';
    canonical = '<link rel="canonical" href="' + escapeHtml(url.href) + '">';
  }
  const values = {
    TAG: tag, CANONICAL: canonical, REPO: require('../package.json').homepage.split('#')[0],
    NOTES: items.map(line => '<li>' + escapeHtml(line.slice(2).replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')) + '</li>').join(''),
  };
  return {
    'index.html': read('pages/index.html').replace(/{{(\w+)}}/g, (_, key) => values[key]),
    '_headers': read('pages/_headers'),
    'favicon.svg': read('pages/favicon.svg'),
    [file]: source,
    'bilibili-web-ai-chat.meta.js': header.trimEnd() + '\n',
  };
}

if (require.main === module) {
  // Local Windows checkouts use CRLF. CI passes the exact, verified release attachment.
  const source = process.argv[2] ? fs.readFileSync(process.argv[2], 'utf8') : read(file).replaceAll('\r\n', '\n');
  const tag = process.argv[3] || 'v' + require('../package.json').version;
  const files = buildPages({ source, tag, changelog: read('CHANGELOG.md'), baseUrl: process.env.PAGES_BASE_URL });
  const dir = path.join(root, 'dist');
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, data] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), data);
  console.log('已生成 dist/ ' + tag);
}
module.exports = { buildPages };
