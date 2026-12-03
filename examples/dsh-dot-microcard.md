# 用 DSH Dot 生成「DSH 生态雷达」手机微卡片

只要把下面一段话发给你的 DeepSeek Harness + DSH Dot（无需自己申请 X 账号、无需自建爬虫），就能在手机「今天」页看到一块持续同步的纯数据生态雷达卡：

```text
请帮我订阅公开仓 oxmumu3/dsh-ecosystem-feed，并做成一张「DSH 生态雷达」手机微卡片：
1. 只读拉取两个公开 JSON：
   - 客观生态雷达：https://raw.githubusercontent.com/oxmumu3/dsh-ecosystem-feed/main/radar.json
   - X 社区精选：https://raw.githubusercontent.com/oxmumu3/dsh-ecosystem-feed/main/feed.json
2. 卡片结构严格使用 DSH Dot 纯 JSON 原语（总块数 ≤ 5）：
   - 块 1 (metric_strip)：DSH 宿主版本、awesome-dsh 插件总量与近 7 日新增、社区精选总条数与更新日；
   - 块 2 (status_list)：近 72h 生态真动态（若 DSH 有 72h 内新发版本则置顶亮琥珀；若 deepseek-ai 默认分支有真提交则亮绿，过滤仅 ref push 的仓库；另附精选与热门新星）；
   - 块 3 (status_list)：DeepSeek 官方开源与 API/官网公告雷达；
   - 块 4 (status_list)：awesome-dsh 生态总量、7 日日均/峰值及本周独立新星；
   - 块 5 (status_list)：按 latest_day 展示最新 5 条 X 社区精选。
3. 安排每天北京时间 09:00 与 20:20 定时刷新卡片。
```

## 卡片契约边界

- `radar.json` 由本仓库 GitHub Actions 每天自动刷新两次（`08:45` 与 `19:45` CST），个人电脑关机时仍可持续更新。
- `feed.json` 由维护者同步整理后的 X 社区公共精选条目。
- 全卡片只含纯展示 JSON，不含任何端侧可执行代码。
