import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyRepoActivity,
  computeAwesomeStats,
  parseApiUpdatesHtml,
  parseOfficialNewsHtml,
  validateRadar,
} from '../scripts/collect-radar.mjs';
import { assertPublicText } from '../scripts/validate.mjs';

test('classifyRepoActivity flags ref-only pushes when pushed_at is over 24h newer than default branch commit', () => {
  const realCommit = classifyRepoActivity({
    name: 'DeepInfer',
    stars: 27626,
    pushedAt: '2026-12-02T03:25:51Z',
    defaultBranchCommitAt: '2026-12-02T03:25:51Z',
    commitMessage: 'fix: disable NPU task queue\nbody line',
    commitSha: 'abcdef12345',
  });
  assert.equal(realCommit.is_ref_only_push, false);
  assert.equal(realCommit.commit_sha, 'abcdef1');
  assert.equal(realCommit.commit_message, 'fix: disable NPU task queue');

  const refOnly = classifyRepoActivity({
    name: 'DeepJIT',
    stars: 484,
    pushedAt: '2026-12-03T06:00:00Z',
    defaultBranchCommitAt: '2026-11-24T05:13:08Z',
    commitMessage: 'Migrate Ascend stream query',
  });
  assert.equal(refOnly.is_ref_only_push, true);
});

test('parseApiUpdatesHtml and parseOfficialNewsHtml extract structured entries', () => {
  const updatesHtml = `
    <h2>时间: 2026-11-13\u200b</h2>
    <h3><a href="/zh-cn/news/news261113/">发布全家桶应用 API</a></h3>
    <h2>时间: 2026-10-17</h2>
    <h3>开放自研搜索 API</h3>
  `;
  const updates = parseApiUpdatesHtml(updatesHtml);
  assert.deepEqual(updates, [
    { date: '2026-11-13', title: '发布全家桶应用 API', url: 'https://api-docs.deepseek.com/zh-cn/news/news261113/' },
    { date: '2026-10-17', title: '开放自研搜索 API', url: 'https://api-docs.deepseek.com/zh-cn/updates' },
  ]);

  const homeHtml = `
    <a href="/news/deepseek-v4-1-flash/"><span>DeepSeek V4.1</span></a>
    <a href="/news/v4-preview/">DeepSeek V4</a>
    <a href="/news/">更多</a>
  `;
  const news = parseOfficialNewsHtml(homeHtml);
  assert.deepEqual(news, [
    { title: 'DeepSeek V4.1', url: 'https://www.deepseek.com/news/deepseek-v4-1-flash/' },
    { title: 'DeepSeek V4', url: 'https://www.deepseek.com/news/v4-preview/' },
  ]);
});

test('computeAwesomeStats excludes monorepo # subpaths from standalone rising picks and builds 7d trend', () => {
  const sample = {
    updated: '2026-12-02',
    count: 14434,
    plugins: [
      { name: 'mono#sub', owner: 'org', added: '2026-12-02', stars: 99999, downloads: 100, category: 'tools' },
      { name: 'dsh-world', owner: 'chen', added: '2026-11-30', stars: 566, downloads: 18229, category: 'agi', description: { zh: '陪伴场景插件' } },
      { name: 'dsh-flash-presets', owner: 'larry', added: '2026-12-02', stars: 252, downloads: 9338, category: 'workflow', description: { zh: 'V4.1 精简预设' } },
      { name: 'old-plug', owner: 'old', added: '2026-11-01', stars: 800, downloads: 50000, category: 'ui' },
    ],
  };
  const stats = computeAwesomeStats(sample);
  assert.equal(stats.total_count, 14434);
  assert.equal(stats.daily_added_7d.sum_7d, 4);
  const pickedNames = stats.rising_standalone_7d.map((p) => p.name);
  assert.equal(pickedNames.includes('mono#sub'), false);
  assert.equal(pickedNames.includes('dsh-world'), true);
  assert.equal(pickedNames.includes('dsh-flash-presets'), true);
});

test('validateRadar and assertPublicText accept valid radar and reject private path leaks', () => {
  const radar = {
    schema_version: 1,
    name: 'dsh-ecosystem-radar',
    timezone: 'Asia/Shanghai',
    updated_at: '2026-12-03T22:20:00+08:00',
    dsh_host: { releases: [] },
    deepseek_opensource: { repos: [] },
    deepseek_official: { api_updates: [], official_news: [] },
    awesome_dsh: { total_count: 14434, rising_standalone_7d: [] },
  };
  assert.equal(validateRadar(radar).totalPlugins, 14434);
  assert.doesNotThrow(() => assertPublicText(JSON.stringify(radar)));
  assert.throws(() => assertPublicText('/Users/private/secret.json'));
});
