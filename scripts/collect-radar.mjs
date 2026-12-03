import { mkdir, open, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { assertPublicText, projectRoot } from './validate.mjs';

const TARGET_RADAR_PATH = join(projectRoot, 'radar.json');
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const AWESOME_PLUGINS_URL = 'https://awesome-dsh-plugin.com/plugins.json';

function clip(text, limit) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= limit) return s;
  if (limit <= 1) return s.slice(0, limit);
  return `${s.slice(0, limit - 1).trimEnd()}…`;
}

function formatCstIso(date = new Date()) {
  const shifted = new Date(date.getTime() + 8 * 3600 * 1000);
  return `${shifted.toISOString().slice(0, 19)}+08:00`;
}

function isValidIsoDate(day) {
  if (typeof day !== 'string' || !ISO_DATE_RE.test(day)) return false;
  const ms = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === day;
}

function firstReleaseSummary(body) {
  const lines = String(body || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*#>\s]+/, '').trim())
    .filter((line) => line && !line.startsWith('**Full Changelog'));
  return clip(lines[0] || '', 120);
}

export function classifyRepoActivity({
  name,
  stars = 0,
  defaultBranch = 'main',
  pushedAt = null,
  defaultBranchCommitAt = null,
  commitMessage = '',
  commitSha = '',
}) {
  const pushedMs = Date.parse(pushedAt || '');
  const commitMs = Date.parse(defaultBranchCommitAt || '');
  const isRefOnlyPush =
    Number.isFinite(pushedMs) &&
    Number.isFinite(commitMs) &&
    pushedMs - commitMs > 24 * 3600 * 1000;
  const cleanMsg = clip(String(commitMessage || '').split(/\r?\n/)[0], 100);
  return {
    name: String(name || ''),
    stars: Number(stars) || 0,
    default_branch: String(defaultBranch || 'main'),
    pushed_at: pushedAt || null,
    default_branch_commit_at: defaultBranchCommitAt || null,
    commit_message: cleanMsg,
    commit_sha: String(commitSha || '').slice(0, 7),
    is_ref_only_push: isRefOnlyPush,
  };
}

export function parseApiUpdatesHtml(html, baseUrl = 'https://api-docs.deepseek.com/zh-cn/updates') {
  const headingMatches = [...String(html || '').matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi)];
  const updates = [];
  let currentDate = null;

  for (const match of headingMatches) {
    const rawHtml = match[1];
    const cleanText = rawHtml
      .replace(/<[^>]+>/g, ' ')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanText) continue;

    const dateMatch = cleanText.match(/(?:时间|Date)[:：]\s*(\d{4}-\d{2}-\d{2})/i) || cleanText.match(/^(\d{4}-\d{2}-\d{2})$/);
    if (dateMatch) {
      currentDate = dateMatch[1];
      continue;
    }

    if (currentDate && updates.length < 5) {
      const hrefMatch = rawHtml.match(/href=["']([^"']+)["']/i);
      const url = hrefMatch ? new URL(hrefMatch[1], baseUrl).toString() : baseUrl;
      updates.push({
        date: currentDate,
        title: clip(cleanText, 120),
        url,
      });
    }
  }
  return updates.slice(0, 5);
}

export function parseOfficialNewsHtml(html, baseUrl = 'https://www.deepseek.com/') {
  const linkMatches = [...String(html || '').matchAll(/<a[^>]+href=["']([^"']*\/news\/[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  const news = [];
  const seen = new Set();

  for (const match of linkMatches) {
    const url = new URL(match[1], baseUrl).toString();
    const title = match[2]
      .replace(/<[^>]+>/g, ' ')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!title || title === '更多' || title.toLowerCase() === 'more') continue;
    if (seen.has(url)) continue;
    seen.add(url);
    news.push({
      title: clip(title, 120),
      url,
    });
    if (news.length >= 5) break;
  }
  return news;
}

export function computeAwesomeStats(payload, { sourceUrl = AWESOME_PLUGINS_URL } = {}) {
  const plugins = Array.isArray(payload?.plugins) ? payload.plugins : [];
  const catCounts = new Map();
  const dailyAdded = new Map();

  for (const plugin of plugins) {
    if (!plugin || typeof plugin !== 'object') continue;
    const cat = String(plugin.category || 'other').trim() || 'other';
    catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
    const added = String(plugin.added || '').slice(0, 10);
    if (isValidIsoDate(added)) {
      dailyAdded.set(added, (dailyAdded.get(added) || 0) + 1);
    }
  }

  const topCategories = [...catCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([category, count]) => ({ category, count }));

  const sortedDates = [...dailyAdded.keys()].sort();
  const last7Dates = sortedDates.slice(-7);
  const last7Set = new Set(last7Dates);
  const counts = last7Dates.map((d) => dailyAdded.get(d) || 0);
  const sum7d = counts.reduce((acc, n) => acc + n, 0);
  const avg7d = counts.length ? Math.round(sum7d / counts.length) : 0;

  let peak = null;
  if (counts.length) {
    let maxIdx = 0;
    for (let i = 1; i < counts.length; i += 1) {
      if (counts[i] > counts[maxIdx]) maxIdx = i;
    }
    peak = { date: last7Dates[maxIdx], count: counts[maxIdx] };
  }

  const standaloneRecent = plugins.filter((p) => {
    if (!p || typeof p !== 'object') return false;
    const name = String(p.name || '');
    const added = String(p.added || '').slice(0, 10);
    return name && !name.includes('#') && last7Set.has(added);
  });

  const byDownloads = [...standaloneRecent].sort(
    (a, b) => (Number(b.downloads) || 0) - (Number(a.downloads) || 0) || (Number(b.stars) || 0) - (Number(a.stars) || 0)
  );
  const byStars = [...standaloneRecent].sort(
    (a, b) => (Number(b.stars) || 0) - (Number(a.stars) || 0) || (Number(b.downloads) || 0) - (Number(a.downloads) || 0)
  );

  // Interleave top stars and top downloads so rising community plugins include both high-star and high-download standouts
  const picked = [];
  const seenKeys = new Set();
  for (let i = 0; i < Math.max(byStars.length, byDownloads.length) && picked.length < 6; i += 1) {
    for (const candidate of [byStars[i], byDownloads[i]]) {
      if (!candidate || picked.length >= 6) continue;
      const key = `${candidate.owner || ''}/${candidate.name || ''}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      const descObj = candidate.description;
      const descRaw =
        descObj && typeof descObj === 'object'
          ? descObj.zh || descObj.en || ''
          : String(descObj || '');
      picked.push({
        name: String(candidate.name || ''),
        owner: String(candidate.owner || ''),
        added: String(candidate.added || '').slice(0, 10),
        stars: Number(candidate.stars) || 0,
        downloads: typeof candidate.downloads === 'number' ? candidate.downloads : null,
        category: String(candidate.category || ''),
        summary_zh: clip(descRaw, 100),
        url: String(candidate.url || ''),
        page: String(candidate.page || ''),
      });
    }
  }

  return {
    source_url: sourceUrl,
    updated: typeof payload?.updated === 'string' ? payload.updated : (last7Dates.at(-1) || null),
    total_count: Number(payload?.count) || plugins.length,
    top_categories: topCategories,
    daily_added_7d: {
      dates: last7Dates,
      counts,
      sum_7d: sum7d,
      avg_7d: avg7d,
      peak,
    },
    rising_standalone_7d: picked,
  };
}

export function validateRadar(radar) {
  if (!radar || typeof radar !== 'object') throw Error('Radar must be an object');
  if (radar.schema_version !== 1 || radar.name !== 'dsh-ecosystem-radar') {
    throw Error('Invalid radar schema_version or name');
  }
  if (radar.timezone !== 'Asia/Shanghai') throw Error('Radar timezone must be Asia/Shanghai');
  if (typeof radar.updated_at !== 'string' || !Number.isFinite(Date.parse(radar.updated_at))) {
    throw Error('Radar updated_at must be a valid ISO timestamp');
  }
  for (const section of ['dsh_host', 'deepseek_opensource', 'deepseek_official', 'awesome_dsh']) {
    if (!radar[section] || typeof radar[section] !== 'object') {
      throw Error(`Missing radar section: ${section}`);
    }
  }
  if (!Array.isArray(radar.dsh_host.releases)) throw Error('dsh_host.releases must be an array');
  if (!Array.isArray(radar.deepseek_opensource.repos)) throw Error('deepseek_opensource.repos must be an array');
  if (!Array.isArray(radar.deepseek_official.api_updates) || !Array.isArray(radar.deepseek_official.official_news)) {
    throw Error('deepseek_official lists must be arrays');
  }
  if (typeof radar.awesome_dsh.total_count !== 'number' || !Array.isArray(radar.awesome_dsh.rising_standalone_7d)) {
    throw Error('awesome_dsh requires total_count and rising_standalone_7d');
  }
  return {
    updatedAt: radar.updated_at,
    totalPlugins: radar.awesome_dsh.total_count,
    repoCount: radar.deepseek_opensource.repos.length,
  };
}

async function fetchJson(url, { timeoutMs = 20000, headers = {} } = {}) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'User-Agent': 'dsh-ecosystem-feed-radar/1.0',
      ...headers,
    },
  });
  if (!response.ok) {
    throw Error(`HTTP ${response.status} from ${url}`);
  }
  return response.json();
}

async function fetchText(url, { timeoutMs = 20000 } = {}) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; dsh-ecosystem-feed-radar/1.0)',
    },
  });
  if (!response.ok) {
    throw Error(`HTTP ${response.status} from ${url}`);
  }
  return response.text();
}

function githubHeaders() {
  const headers = { Accept: 'application/vnd.github+json' };
  const token = process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function collectDshHost() {
  const ghHeaders = githubHeaders();
  const [npmPkg, repoMeta, releases] = await Promise.all([
    fetchJson('https://registry.npmjs.org/@deepseek-ai/dsh', { timeoutMs: 20000 }),
    fetchJson('https://api.github.com/repos/deepseek-ai/deepseek-harness', { timeoutMs: 20000, headers: ghHeaders }),
    fetchJson('https://api.github.com/repos/deepseek-ai/deepseek-harness/releases?per_page=6', { timeoutMs: 20000, headers: ghHeaders }),
  ]);

  const distTags = npmPkg?.['dist-tags'] || {};
  const times = npmPkg?.time || {};
  const npmLatest = distTags.latest || null;
  const npmAlpha = distTags.alpha || null;

  return {
    package: '@deepseek-ai/dsh',
    repo: 'deepseek-ai/deepseek-harness',
    github_stars: Number(repoMeta?.stargazers_count) || 0,
    npm_latest: npmLatest,
    npm_latest_at: npmLatest ? (times[npmLatest] || null) : null,
    npm_alpha: npmAlpha,
    npm_alpha_at: npmAlpha ? (times[npmAlpha] || null) : null,
    releases: (Array.isArray(releases) ? releases : []).map((rel) => ({
      tag: String(rel?.tag_name || ''),
      name: String(rel?.name || rel?.tag_name || ''),
      published_at: rel?.published_at || null,
      prerelease: Boolean(rel?.prerelease),
      url: String(rel?.html_url || ''),
      summary: firstReleaseSummary(rel?.body),
    })),
  };
}

async function collectDeepseekOpensource() {
  const ghHeaders = githubHeaders();
  const orgRepos = await fetchJson('https://api.github.com/orgs/deepseek-ai/repos?sort=pushed&per_page=10', {
    timeoutMs: 20000,
    headers: ghHeaders,
  });

  const activeList = (Array.isArray(orgRepos) ? orgRepos : [])
    .filter((r) => r && !r.archived)
    .slice(0, 8);

  const enriched = await Promise.all(
    activeList.map(async (repo) => {
      const branch = repo.default_branch || 'main';
      let commitAt = repo.pushed_at || null;
      let commitMessage = '';
      let commitSha = '';
      try {
        const commits = await fetchJson(
          `https://api.github.com/repos/deepseek-ai/${encodeURIComponent(repo.name)}/commits?sha=${encodeURIComponent(branch)}&per_page=1`,
          { timeoutMs: 15000, headers: ghHeaders }
        );
        if (Array.isArray(commits) && commits[0]) {
          commitAt = commits[0]?.commit?.committer?.date || commits[0]?.commit?.author?.date || commitAt;
          commitMessage = commits[0]?.commit?.message || '';
          commitSha = commits[0]?.sha || '';
        }
      } catch {
        // Fallback silently to pushed_at if branch lookup fails
      }
      return classifyRepoActivity({
        name: repo.name,
        stars: repo.stargazers_count,
        defaultBranch: branch,
        pushedAt: repo.pushed_at,
        defaultBranchCommitAt: commitAt,
        commitMessage,
        commitSha,
      });
    })
  );

  enriched.sort((a, b) => (Date.parse(b.default_branch_commit_at || '') || 0) - (Date.parse(a.default_branch_commit_at || '') || 0));

  return {
    org: 'deepseek-ai',
    repos: enriched,
  };
}

async function collectDeepseekOfficial() {
  const [updatesHtml, homeHtml] = await Promise.all([
    fetchText('https://api-docs.deepseek.com/zh-cn/updates', { timeoutMs: 20000 }),
    fetchText('https://www.deepseek.com/', { timeoutMs: 20000 }),
  ]);
  return {
    api_updates: parseApiUpdatesHtml(updatesHtml),
    official_news: parseOfficialNewsHtml(homeHtml),
  };
}

async function collectAwesomeDsh() {
  const payload = await fetchJson(AWESOME_PLUGINS_URL, { timeoutMs: 60000 });
  return computeAwesomeStats(payload, { sourceUrl: AWESOME_PLUGINS_URL });
}

async function atomicWriteJson(targetPath, data) {
  await mkdir(dirname(targetPath), { recursive: true });
  const tempPath = join(dirname(targetPath), `.radar-${process.pid}.tmp`);
  const serialized = `${JSON.stringify(data, null, 2)}\n`;
  assertPublicText(serialized);
  const handle = await open(tempPath, 'w', 0o644);
  try {
    await handle.writeFile(serialized, 'utf8');
  } finally {
    await handle.close();
  }
  await rename(tempPath, targetPath);
}

export async function buildAndWriteRadar({ outputPath = TARGET_RADAR_PATH, now = new Date() } = {}) {
  let existing = {};
  try {
    existing = JSON.parse(await readFile(outputPath, 'utf8'));
  } catch {
    existing = {};
  }

  const sections = {};
  const sourceStatus = {};
  const collectors = [
    ['dsh_host', collectDshHost],
    ['deepseek_opensource', collectDeepseekOpensource],
    ['deepseek_official', collectDeepseekOfficial],
    ['awesome_dsh', collectAwesomeDsh],
  ];

  await Promise.all(
    collectors.map(async ([key, fn]) => {
      try {
        sections[key] = await fn();
        sourceStatus[key] = { ok: true, fallbackUsed: false };
      } catch (error) {
        if (existing[key] && typeof existing[key] === 'object') {
          sections[key] = existing[key];
          sourceStatus[key] = { ok: false, fallbackUsed: true, error: clip(error.message, 120) };
        } else {
          throw error;
        }
      }
    })
  );

  const radar = {
    schema_version: 1,
    name: 'dsh-ecosystem-radar',
    timezone: 'Asia/Shanghai',
    updated_at: formatCstIso(now),
    source_status: sourceStatus,
    ...sections,
  };

  const summary = validateRadar(radar);
  await atomicWriteJson(outputPath, radar);
  return summary;
}

async function main(args = process.argv.slice(2)) {
  if (args.includes('--validate')) {
    const raw = await readFile(TARGET_RADAR_PATH, 'utf8');
    assertPublicText(raw);
    const summary = validateRadar(JSON.parse(raw));
    console.log(JSON.stringify({ ok: true, ...summary }));
    return;
  }
  const summary = await buildAndWriteRadar();
  console.log(JSON.stringify({ ok: true, ...summary }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
