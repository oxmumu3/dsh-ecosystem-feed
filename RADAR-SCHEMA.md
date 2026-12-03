# Radar Schema (`radar.json`)

`radar.json` 是自动刷新的 DeepSeek Harness 生态客观快照，与手工整理的 `feed.json`（X 社区精选）互补，不改动 `feed.json` 既有字段契约。

## 顶层结构

```json
{
  "schema_version": 1,
  "name": "dsh-ecosystem-radar",
  "timezone": "Asia/Shanghai",
  "updated_at": "2026-12-03T22:20:00+08:00",
  "source_status": {
    "dsh_host": { "ok": true, "fallbackUsed": false },
    "deepseek_opensource": { "ok": true, "fallbackUsed": false },
    "deepseek_official": { "ok": true, "fallbackUsed": false },
    "awesome_dsh": { "ok": true, "fallbackUsed": false }
  },
  "dsh_host": {
    "package": "@deepseek-ai/dsh",
    "repo": "deepseek-ai/deepseek-harness",
    "github_stars": 290488,
    "npm_latest": "0.2.2-rc.5",
    "npm_latest_at": "2026-11-18T...",
    "npm_alpha": "0.2.3-alpha.3",
    "npm_alpha_at": "2026-11-28T...",
    "releases": [{ "tag": "...", "name": "...", "published_at": "...", "prerelease": true, "url": "...", "summary": "..." }]
  },
  "deepseek_opensource": {
    "org": "deepseek-ai",
    "repos": [
      {
        "name": "FlashMLA",
        "stars": 13336,
        "default_branch": "main",
        "pushed_at": "...",
        "default_branch_commit_at": "...",
        "commit_message": "...",
        "commit_sha": "abcdef1",
        "is_ref_only_push": false
      }
    ]
  },
  "deepseek_official": {
    "api_updates": [{ "date": "2026-11-13", "title": "发布全家桶应用 API", "url": "https://..." }],
    "official_news": [{ "title": "DeepSeek V4.1", "url": "https://www.deepseek.com/news/deepseek-v4-1-flash/" }]
  },
  "awesome_dsh": {
    "source_url": "https://awesome-dsh-plugin.com/plugins.json",
    "updated": "2026-12-02",
    "total_count": 14434,
    "top_categories": [{ "category": "ui", "count": 2866 }],
    "daily_added_7d": {
      "dates": ["2026-11-26", "..."],
      "counts": [169, "..."],
      "sum_7d": 1166,
      "avg_7d": 167,
      "peak": { "date": "2026-11-30", "count": 183 }
    },
    "rising_standalone_7d": [
      { "name": "dsh-world", "owner": "...", "added": "2026-11-30", "stars": 566, "downloads": 18229, "category": "agi", "summary_zh": "...", "url": "...", "page": "..." }
    ]
  }
}
```

## 约定

- **默认分支真实提交优先**：`deepseek_opensource.repos` 按 `default_branch_commit_at` 降序；若仅推送标签或辅助分支而默认分支超过 24 小时无提交，`is_ref_only_push` 为 `true`，消费方应避免将其误报为今日主干大更。
- **独立插件与大仓子路径分离**：`rising_standalone_7d` 排除 `name` 含 `#` 的大仓子路径插件，防止借父仓库 Star 虚高掩盖近期新增。
- **单源容错**：某个数据源瞬时失败时保留上一版该区块并标记 `source_status[key].fallbackUsed = true`。
