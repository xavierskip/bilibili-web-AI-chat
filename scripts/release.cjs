'use strict';

const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const { version } = require('../package.json');

process.chdir(join(__dirname, '..'));
const script = 'bilibili-web-ai-chat.user.js';
const read = file => fs.readFileSync(file, 'utf8');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function notes(tag) {
  const sections = read('CHANGELOG.md').split(/^## +/m).slice(1);
  const matches = sections.filter(section => section.split(/\r?\n/)[0] === tag);
  const body = matches[0]?.split('\n').slice(1).join('\n').trim();
  if (matches.length !== 1 || !body) throw Error('请在 CHANGELOG.md 中填写唯一的 ## ' + tag + ' 章节');
  return body;
}

function release(next) {
  if (!stable.test(next) || next.localeCompare(version, 'en', { numeric: true }) <= 0)
    throw Error('请指定更高的正式版本号，例如 npm run release -- 0.13.5');
  const tag = 'v' + next;
  notes(tag);
  if (git('branch', '--show-current') !== 'main' || git('status', '--porcelain'))
    throw Error('请先提交更新日志和代码，并在干净的 main 分支上发布');
  if (git('tag', '--list', tag)) throw Error('本地标签已存在 ' + tag);
  if (git('ls-remote', '--refs', 'origin', 'refs/tags/' + tag))
    throw Error('远端标签已存在 ' + tag + '，请检查 Actions 或按原标签补发');

  const pkg = read('package.json');
  const source = read(script);
  const updated = source.replace(/^(\/\/ @version[ \t]+)[\d.]+$/m, '$1' + next)
    .replace("const APP_VERSION = '" + version + "';", "const APP_VERSION = '" + next + "';");
  try {
    fs.writeFileSync('package.json', pkg.replace('"version": "' + version + '"', '"version": "' + next + '"'));
    fs.writeFileSync(script, updated);
    if (JSON.parse(read('package.json')).version !== next) throw Error('package.json 版本更新失败');
    for (const task of ['check', 'test'])
      execFileSync(process.execPath, [process.env.npm_execpath, 'run', task], { stdio: 'inherit' });
  } catch (error) {
    fs.writeFileSync('package.json', pkg);
    fs.writeFileSync(script, source);
    throw error;
  }
  git('commit', '-m', 'release: ' + tag, '--', 'package.json', script);
  git('tag', '-a', tag, '-m', tag);
  git('push', '--atomic', '--no-follow-tags', 'origin', 'HEAD:refs/heads/main', 'refs/tags/' + tag);
  console.log('已推送 ' + tag + '，请查看发布结果：https://github.com/xavierskip/bilibili-web-AI-chat/actions/workflows/release.yml');
}

try {
  const args = process.argv.slice(2);
  if (args.length === 2 && args[0] === '--notes') {
    if (!stable.test(version) || args[1] !== 'v' + version) throw Error('标签与 package.json 版本不一致');
    console.log(notes(args[1]));
  } else if (args.length === 1) {
    release(args[0]);
  } else throw Error('用法：npm run release -- 0.13.5');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
