# 部署 / Deployment

> **FWI 2.0 补充（2026-11-29）**：`update-data.yml` 执行 collect → calculate → generate_json
> （含**历史合并保护**：已发布读数永不覆盖、仅刷新最后 3 根；按年分片；真实日/周/月快照）
> → validate → backtest_v2 → selftest → 自动提交。`deploy.yml` 构建前端并把 `public/data/`
> 全部 JSON 复制进产物。Pages 源为 **GitHub Actions**（非分支根部署）。
> 升级前已建立 `backup/v1.0` 分支与 `v1.0` 标签，可随时回滚。

## GitHub Pages（推荐，免费）

1. 仓库 Settings → Pages → Build and deployment → Source 选择 **GitHub Actions**。
2. 确保仓库 Actions 权限：Settings → Actions → General → Workflow permissions 选择 **Read and write permissions**，并勾选允许创建/批准 PR（如需要）。
3. 推送代码后，以下任一方式触发部署：
   - 手动：Actions → "Deploy FWI Site" → Run workflow
   - 前端变更：push 到 main 自动触发 `deploy.yml`
   - 数据更新：每 6 小时 / 每日 00:30 UTC 触发 `update-data.yml`，采集后自动重建并部署

4. 访问地址：`https://<用户名>.github.io/fish-wave-index/`

## 权限说明

`update-data.yml` 使用 `contents: write`（提交数据）、`pages: write`、`id-token: write`（部署 Pages）。
`deploy.yml` 仅用 `pages: write`、`id-token: write`。
前端**不含任何 API Key 或 Token**；所有行情接口为公开无需鉴权。

## 本地预览

```bash
cd frontend
npm run build   # 自动把 ../public/data/*.json 复制进 dist/data
npm run preview
```

## 数据更新流程

```
GitHub Actions 定时/手动触发
  → Python 采集免费公开 API
  → 清洗 / 校验 / 去重
  → 计算五大因子 + FWI/CM/FRI
  → 生成 public/data/*.json（含快照）
  → 校验结构（失败则保留上次有效数据）
  → git commit 数据
  → 构建前端（内嵌最新 JSON）
  → 部署 GitHub Pages
```

## 故障保护

- 任一数据源失败：其他源继续，状态写入 data_status.json。
- 全部数据源失败：不更新指数，保留上次有效数据（backup 机制），标记异常。
- 计算失败：run_pipeline.py 回滚 last_good 备份，不生成假分数。
