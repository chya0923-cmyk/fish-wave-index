# FWI Live Service

让指数从「GitHub Actions 每小时（实际每天 2–3 次）」变成「服务端每 5 分钟重算 + 前端 15 秒轮询」。

关键点：**这里没有第二份公式**。服务进程直接 import `backend/scripts` 里的
`collect_data / calculate_index / generate_json`，与 GitHub Actions 跑的是同一套代码，
所以线上不会出现两个不同的 FWI。

## 它做什么

| 组件 | 行为 |
|---|---|
| 刷新循环 | 每 `REFRESH_SECONDS`（默认 300）跑一次 collect → calculate → generate（**跳过耗时回测**） |
| 冷启动 | 镜像里已带 `public/data` 快照与 `data/raw` 历史 CSV，启动即可服务，不用等第一轮 |
| 失败保护 | 任何一轮失败都不动上一份 JSON，站点继续用上一次有效数据；`/v1/health` 标记 `degraded`；失败按 2/4 倍间隔退避，避免把交易所打到限流 |
| 接口 | `/v1/health`、`/v1/manifest.json`、`/v1/{latest,market,assets,factors,data_status,heatmap,events,attribution,mirror}.json` |
| CORS | 默认 `Access-Control-Allow-Origin: *`，并暴露 `X-FWI-Data-Age` / `X-FWI-Generated-At` 头 |

实测：一轮刷新约 **58 秒**（本机），5 分钟循环余量充足。

## 部署（二选一）

### A. Fly.io

```bash
fly launch --no-deploy --copy-config --name fwi-live --region hkg
fly deploy
```

建议挂一个 volume 保存 CSV 历史（否则重启后要重新回补近期 K 线）：

```bash
fly volumes create fwi_data --size 1 --region hkg
# 解开 fly.toml 末尾的 [mounts] 段再 fly deploy
```

拿到的地址形如 `https://fwi-live.fly.dev`。

### B. Render

仓库里有 `render.yaml`：Render → New → Blueprint → 选本仓库。
注意免费实例会休眠，休眠期间不会刷新，请用付费实例类型。

### C. 任意 VPS / Docker

```bash
docker build -f live_service/Dockerfile -t fwi-live .
docker run -d --restart=always -p 8080:8080 \
  -e REFRESH_SECONDS=300 \
  -v fwi_data:/app/data \
  fwi-live
```

## 接上前端（必做，否则站点仍走静态）

1. 在仓库 **Settings → Secrets and variables → Actions → Variables** 新增：
   `LIVE_API = https://fwi-live.fly.dev`（末尾不要带 `/`）
2. 触发一次 `Deploy FWI Site`（推一次 frontend 改动，或 Actions 里 Run workflow）。
   构建时会把该变量注入 `VITE_LIVE_API`。
3. 打开站点，市场概览右上角应显示绿点 **「实时 · xx 秒前」**。
   若显示琥珀色 **「快照」**，说明 `fetch` 失败（CORS / 服务未起 / 域名被墙），
   前端会在 3 次失败后自动回退到静态 JSON，不影响可用性。

## 本机自检

```bash
PORT=8099 SKIP_COLLECT=1 python live_service/server.py   # 不调外部 API，仅验证服务
curl -s localhost:8099/v1/health | jq
curl -sI localhost:8099/v1/latest.json | grep -i "x-fwi"
```

## 保留的静态通道

GitHub Actions 继续每小时生成快照并部署 Pages，作用有两个：

- 前端拿不到实时服务时的兜底数据；
- 回测、方法论、历史归档这些重资产仍然只在构建时生成，不进实时循环。

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `PORT` | `8080` | 监听端口 |
| `REFRESH_SECONDS` | `300` | 重算间隔；不建议低于 120（一场采集约 60s） |
| `ALLOW_ORIGIN` | `*` | 需要收紧时可设成站点域名 |
| `SKIP_COLLECT` | `0` | `1` = 只服务镜像内快照，不调外部 API |
| `MIN_REFRESH_OK_SECONDS` | `3×interval` | 超过则 health 报 `degraded` |
