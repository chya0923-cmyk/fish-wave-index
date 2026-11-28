# FISH WAVE INDEX · 鱼波周期指数 (FWI 2.0)

> **人生发财靠康波，币圈发财靠鱼波。**
> READ THE CYCLE. NOT JUST THE PRICE. · 不预测价格，只识别周期。

| 项目 | 地址 |
|---|---|
| 正式网站 | https://chya0923-cmyk.github.io/fish-wave-index/ |
| GitHub 仓库 | https://github.com/chya0923-cmyk/fish-wave-index |
| 备份分支 | `backup/v1.0`（升级前快照，可回滚）· 标签 `v1.0` |

一个基于**免费公开数据**的独立加密货币市场周期研究平台。所有指数由 Python 引擎离线计算并固化为 JSON，
前端只读展示，不在浏览器里重算指数，不使用随机数、模拟行情或写死分数。

---

## 2.0 相对 1.0 的升级

| 模块 | 1.0 | 2.0 |
|---|---|---|
| 数据质量 | 覆盖率硬报 100% | 三态分离 `MODEL_STATUS` / `DATA_COVERAGE` / `HISTORY_STATUS`，真实加权覆盖 86% |
| 历史数据 | 每次全量覆盖 | 合并保护：已发布读数永不覆盖，仅刷新最后 3 根；按年分片 |
| 周期仪表盘 | 折线 + 数字 | 大型半圆仪表盘 + 五阶段配色 + 24h/7d 变化 |
| 研究功能 | 回放 | **周期镜像 / 变化归因 / 温度地图 / 每日报告 / 历史事件 / Walk-forward 回测** |
| 图表 | 日线 | 真实日线 / 周线 / 月线聚合 + 事件标记 |
| 模型透明 | 简版说明 | 独立模型说明页 + `methodology.json` + `model_versions.json` |
| 回测 | 单窗口描述 | 分区间 + 5 折 Walk-forward + 样本外 + 重叠样本提示 |

**公式与历史读数未改动**：`FORMULA_VERSION = FWI-1.0.0`，`MODEL_VERSION = FWI-2.0.0`。
升级只修正了覆盖率统计与展示口径，没有为了让曲线更漂亮而重写历史结果。

---

## 网站页面

| 路由 | 页面 | 内容 |
|---|---|---|
| `#/` | 首页 Dashboard | 半圆仪表盘、三大指数曲线卡片、五大因子详情、市场概况、带事件标记的历史曲线、数据质量条 |
| `#/cycle` | 周期分析 | 变化归因瀑布图、周期镜像、温度地图、每日报告、Walk-forward 回测（5 个 Tab） |
| `#/breadth` | 市场广度 | TOP-20 表现、EMA50/SMA200 占比、BTC/ETH 与山寨强弱 |
| `#/flow` | 资金结构 | 主动买卖代理、OI、资金费率、跨交易所交叉验证 |
| `#/replay` | 历史回放 | 任选历史日期，区分「当时真实快照」与「事后研究结果」，展示 7/30/90 日真实表现 |
| `#/methodology` | 模型说明 | 公式、权重、标准化、缺失处理、周期阶段、版本记录、局限性 |
| `#/sources` | 数据来源 | 五大数据源状态、更新时间、完整度、代理指标与历史覆盖限制 |

---

## 核心指数

```
FWI = 0.25·T + 0.20·B + 0.20·S + 0.15·L + 0.20·V      范围 0–100
CM  = 0.60·Z(28日 FWI 变化) + 0.40·Z(28日 趋势变化)      范围 -100–100
FRI = 0.40·L + 0.25·R + 0.20·D + 0.15·Q                 范围 0–100
```

| 因子 | 权重 | 主要来源 |
|---|---:|---|
| 趋势结构 T | 25% | Binance BTC/ETH 1D K 线、CoinPaprika 总市值 |
| 市场广度 B | 20% | Binance TOP-20 现货 K 线 |
| 现货资金 S | 20% | Binance taker buy volume 代理 |
| 杠杆风险 L | 15% | Binance 资金费率 / OI / 合约成交量 |
| 情绪估值 V | 20% | Alternative.me F&G、BTC 200D/200W 均线偏离 |

所有子指标先做**过去 3 年滚动百分位**（仅用历史窗口，不含未来数据），极端值缩尾，再线性映射到 0–100。
历史样本不足时输出 NaN 并显示 `WARMING UP`，**绝不填默认分数**。

## 周期阶段

| FWI | 阶段 | | FWI | 阶段 |
|---:|---|:-:|---:|---|
| 0–20 | 冰封期 | | 60–80 | 扩张期 |
| 20–40 | 蓄势期 | | 80–100 | 过热期 |
| 40–60 | 修复期 | | | |

阶段只描述状态，**不代表必然上涨或下跌**；需结合 CM 方向判断改善/恶化。

## 数据质量三态

- `MODEL_STATUS`：`NORMAL` / `WARMING UP` / `DATA INSUFFICIENT` / `API ERROR` / `STALE DATA`
- `DATA_COVERAGE`：`Σ(因子权重 × 子指标覆盖率)`，当前 0.86；低于 70% 的因子标记 `DEGRADED`
- `HISTORY_STATUS`：滚动窗口是否完成 3 年预热

正式发布条件：≥4 个因子有效、有效权重覆盖 ≥80%、BTC 核心行情有效、时间戳一致性通过。
缺失因子按有效权重重新归一化并**显式标注非完整模型读数**，不用零填充、不用上次数据冒充最新。

---

## 数据源（全部免费、无 Key）

| 数据源 | 用途 | 限制 |
|---|---|---|
| Binance Spot / Futures | K 线、taker 买卖量、资金费率、OI | CI 地域封锁 451，行情经 OKX 回退 |
| OKX | 交叉验证 + CI 行情回退源 | 来源单独标注，不与 Binance 静默混合 |
| Bybit | 交叉验证 | CI 环境 403，本地可用 |
| CoinPaprika | 总市值、成交量、BTC 占比、TOP-20 名单 | 免费历史仅约 90 天 |
| Alternative.me | 恐惧贪婪指数 | 无付费档 |

**未伪造的数据**：TOTAL3、MVRV / NUPL、ETF 净流量、全市场真实 CVD 无可靠免费源，
使用公开代理指标并在页面标注局限。Binance OI 免费历史仅约 30 天，覆盖率如实标记为 0.4。

---

## 技术架构

```
免费公开 API → GitHub Actions(每6h/日/周/月) → Python 引擎(采集/五因子/FWI·CM·FRI/分析/回测)
            → JSON 固化到仓库 → GitHub Pages(静态) → React + ECharts 只读展示
```

- 前端：React 18 + TypeScript + Vite 5 + Tailwind CSS + Apache ECharts
- 后端：Python 3.13 + Pandas + NumPy + Requests
- 存储：JSON（`public/data/`）+ CSV 历史备份（`data/raw/`）
- 自动化：`.github/workflows/update-data.yml`、`deploy.yml`
- 前端**不含任何密钥**；Actions 使用仓库内置 `GITHUB_TOKEN`（`contents: write` / `pages: write`）

## 本地运行

```bash
# 后端：采集 + 计算 + 生成 JSON + 校验 + 回测
cd backend && pip install -r requirements.txt
python scripts/run_pipeline.py
python scripts/selftest.py          # 26 项自检（公式/范围/归因/缺失/API故障/历史不丢失）

# 前端
cd frontend && npm install && npm run build
npm run preview                     # http://127.0.0.1:4173
```

## 目录结构

```
fish-wave-index/
├── frontend/src/{components,pages,charts,hooks,services,types,utils}
├── backend/
│   ├── collectors/      # binance / bybit / okx / coinpaprika / fear_greed
│   ├── indicators/      # trend / breadth / spot_flow / leverage / valuation / normalization
│   ├── engine/          # fwi / cm / fri / cycle_state
│   ├── analytics/       # status / events / attribution / mirror / heatmap / daily_report
│   ├── backtest/        # metrics / backtest / backtest_v2 (walk-forward)
│   └── scripts/         # collect_data / calculate_index / generate_json / validate_data / selftest / run_pipeline
├── public/data/         # latest / history / history_weekly / history_monthly / market / factors /
│                        # data_status / assets / attribution / mirror / heatmap / events / report /
│                        # methodology / model_versions / backtest / history_segments / snapshots
├── data/raw/            # 原始 CSV 历史备份
├── .github/workflows/
├── docs/
└── legacy/              # 1.0 之前的原始静态 demo，完整保留
```

## 模型版本记录

| 版本 | 日期 | 变化 |
|---|---|---|
| `FWI-1.0.0` | 2026-11-28 | 初始公式与五因子权重 |
| `FWI-2.0.0` | 2026-11-29 | 公式与历史读数**未改**；修正覆盖率统计、新增三态体系与分析模块、历史合并保护 |

详见 `/data/model_versions.json` 与网站「模型说明」页。

## 免责声明

本网站仅供周期研究参考，**不预测价格，不构成投资建议，不宣称任何预测准确率**。
回测为重叠窗口的描述性统计，样本并非独立，统计显著性有限；不夸大任何收益差异。
单一交易所成交代理不等于全市场真实 CVD；当前成分回溯的 TOP-20 存在幸存者偏差。
